//! qvpn client core: one QUIC connection to the server, TCP over streams, UDP over datagrams,
//! and a local SOCKS5/HTTP proxy for desktops.

use std::{
    collections::HashMap,
    net::{IpAddr, SocketAddr},
    sync::{
        atomic::{AtomicU32, Ordering},
        Arc, Mutex, Weak,
    },
    time::Duration,
};

use anyhow::{bail, Context, Result};
use bytes::Bytes;
use qvpn_proto::{Addr, Hello, Link, ERR_CONNECT, OK};
use quinn::{Connection, Endpoint, RecvStream, SendStream, VarInt};
use rustls::{
    client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier},
    crypto::CryptoProvider,
    pki_types::{CertificateDer, ServerName, UnixTime},
    DigitallySignedStruct, SignatureScheme,
};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::{TcpListener, TcpStream, UdpSocket},
    sync::mpsc,
    time::timeout,
};
use tracing::{debug, info, warn};

type Flows = Arc<Mutex<HashMap<u32, mpsc::Sender<(Addr, Bytes)>>>>;

pub struct Client {
    link: Link,
    reverse: Option<(u16, u16)>,
    endpoint: Endpoint,
    conn: tokio::sync::Mutex<Option<Connection>>,
    flows: Flows,
    next_flow: AtomicU32,
}

impl Client {
    /// `socket`: an already bound UDP socket (Android passes a protected one); `None` binds 0.0.0.0:0.
    /// With `reverse` set the client stays connected so the server-side port is always up.
    pub fn new(link: Link, reverse: Option<(u16, u16)>, socket: Option<std::net::UdpSocket>) -> Result<Arc<Client>> {
        // shortcut: default socket is IPv4 only, matching the server; bind [::]:0 if a v6 server is needed.
        let socket = match socket {
            Some(s) => s,
            None => std::net::UdpSocket::bind("0.0.0.0:0")?,
        };
        socket.set_nonblocking(true)?;
        let mut endpoint = Endpoint::new(quinn::EndpointConfig::default(), None, socket, Arc::new(quinn::TokioRuntime))?;
        endpoint.set_default_client_config(client_config(link.pin)?);
        let c = Arc::new(Client {
            link,
            reverse,
            endpoint,
            conn: Default::default(),
            flows: Default::default(),
            next_flow: AtomicU32::new(1),
        });
        if reverse.is_some() {
            tokio::spawn(supervise(Arc::downgrade(&c)));
        }
        Ok(c)
    }

    /// Current connection, reconnecting if it died.
    pub async fn conn(&self) -> Result<Connection> {
        let mut g = self.conn.lock().await;
        if let Some(c) = g.as_ref().filter(|c| c.close_reason().is_none()) {
            return Ok(c.clone());
        }
        let c = timeout(Duration::from_secs(10), self.connect()).await.context("connect timeout")??;
        *g = Some(c.clone());
        Ok(c)
    }

    async fn connect(&self) -> Result<Connection> {
        let v4 = self.endpoint.local_addr()?.is_ipv4();
        let server = tokio::net::lookup_host(&self.link.server)
            .await?
            .find(|a| !v4 || a.is_ipv4())
            .with_context(|| format!("no usable address for {}", self.link.server))?;
        let conn = self.endpoint.connect(server, "qvpn")?.await?;
        let (mut s, mut r) = conn.open_bi().await?;
        s.write_all(&Hello { token: self.link.token, reverse: self.reverse }.encode()).await?;
        let _ = s.finish();
        if r.read_u8().await.ok() != Some(OK) {
            bail!("server rejected token: {:?}", conn.close_reason());
        }
        info!("connected to {server}");
        tokio::spawn(dispatch(conn.clone(), self.flows.clone()));
        tokio::spawn(serve_reverse(conn.clone(), self.reverse.map(|r| r.1)));
        Ok(conn)
    }

    /// Open a proxied TCP connection; the server dials `addr`. A failed dial shows up as a stream reset.
    pub async fn open_tcp(&self, addr: &Addr) -> Result<(SendStream, RecvStream)> {
        let (mut s, r) = self.conn().await?.open_bi().await?;
        let mut v = Vec::new();
        addr.encode(&mut v);
        s.write_all(&v).await?;
        Ok((s, r))
    }

    /// A UDP flow: replies arrive on the receiver as (source, payload). Dropping the `Flow` unregisters it.
    pub fn register_flow(&self) -> (Flow, mpsc::Receiver<(Addr, Bytes)>) {
        let id = self.next_flow.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = mpsc::channel(256);
        self.flows.lock().unwrap().insert(id, tx);
        (Flow { id, flows: self.flows.clone() }, rx)
    }

    pub async fn send_udp(&self, flow: &Flow, addr: &Addr, payload: &[u8]) -> Result<()> {
        self.conn().await?.send_datagram(qvpn_proto::encode_datagram(flow.id, addr, payload).into())?;
        Ok(())
    }
}

impl Drop for Client {
    fn drop(&mut self) {
        self.endpoint.close(VarInt::from_u32(0), b"bye");
    }
}

pub struct Flow {
    pub id: u32,
    flows: Flows,
}

impl Drop for Flow {
    fn drop(&mut self) {
        self.flows.lock().unwrap().remove(&self.id);
    }
}

/// Keep a connection up while the client lives (needed for the reverse port).
async fn supervise(c: Weak<Client>) {
    let mut backoff = 1;
    loop {
        let Some(cl) = c.upgrade() else { return };
        let r = cl.conn().await;
        drop(cl);
        match r {
            Ok(conn) => {
                backoff = 1;
                conn.closed().await;
            }
            Err(e) => {
                warn!("connect: {e:#}");
                tokio::time::sleep(Duration::from_secs(backoff)).await;
                backoff = (backoff * 2).min(30);
            }
        }
    }
}

async fn dispatch(conn: Connection, flows: Flows) {
    while let Ok(d) = conn.read_datagram().await {
        let Ok((flow, addr, off)) = qvpn_proto::decode_datagram(&d) else { continue };
        let tx = flows.lock().unwrap().get(&flow).cloned();
        if let Some(tx) = tx {
            let _ = tx.try_send((addr, d.slice(off..)));
        }
    }
}

/// Server-opened streams carry the local port to dial; only the configured one is allowed.
async fn serve_reverse(conn: Connection, local: Option<u16>) {
    while let Ok((mut s, mut r)) = conn.accept_bi().await {
        tokio::spawn(async move {
            let Ok(port) = r.read_u16().await else { return };
            if Some(port) != local {
                let _ = s.reset(VarInt::from_u32(ERR_CONNECT as u32));
                return;
            }
            match TcpStream::connect(("127.0.0.1", port)).await {
                Ok(t) => qvpn_proto::splice(r, s, t).await,
                Err(_) => {
                    let _ = s.reset(VarInt::from_u32(ERR_CONNECT as u32));
                }
            }
        });
    }
}

// ---------- TLS: trust exactly the pinned server cert ----------

fn client_config(pin: [u8; 32]) -> Result<quinn::ClientConfig> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let mut tls = rustls::ClientConfig::builder_with_provider(provider.clone())
        .with_protocol_versions(&[&rustls::version::TLS13])?
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(Pin(pin, provider)))
        .with_no_client_auth();
    tls.alpn_protocols = vec![qvpn_proto::ALPN.to_vec()];
    let mut cfg = quinn::ClientConfig::new(Arc::new(quinn::crypto::rustls::QuicClientConfig::try_from(tls)?));
    cfg.transport_config(Arc::new(qvpn_proto::transport()));
    Ok(cfg)
}

#[derive(Debug)]
struct Pin([u8; 32], Arc<CryptoProvider>);

impl ServerCertVerifier for Pin {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        _: &[CertificateDer<'_>],
        _: &ServerName<'_>,
        _: &[u8],
        _: UnixTime,
    ) -> Result<ServerCertVerified, rustls::Error> {
        if qvpn_proto::cert_pin(end_entity) == self.0 {
            Ok(ServerCertVerified::assertion())
        } else {
            Err(rustls::Error::General("server cert does not match pin".into()))
        }
    }

    fn verify_tls12_signature(
        &self,
        _: &[u8],
        _: &CertificateDer<'_>,
        _: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        Err(rustls::Error::General("TLS 1.2 not supported".into()))
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        rustls::crypto::verify_tls13_signature(message, cert, dss, &self.1.signature_verification_algorithms)
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.1.signature_verification_algorithms.supported_schemes()
    }
}

// ---------- local proxy ----------

/// SOCKS5 (CONNECT, UDP ASSOCIATE) and HTTP (CONNECT and plain) on one listener.
pub async fn serve_proxy(client: Arc<Client>, l: TcpListener) -> Result<()> {
    loop {
        let (s, peer) = l.accept().await?;
        let c = client.clone();
        tokio::spawn(async move {
            let mut first = [0u8; 1];
            let r = match s.peek(&mut first).await {
                Ok(1) if first[0] == 5 => socks5(c, s).await,
                Ok(1) => http(c, s).await,
                _ => Ok(()),
            };
            if let Err(e) = r {
                debug!("{peer}: {e:#}");
            }
        });
    }
}

async fn socks5(c: Arc<Client>, mut s: TcpStream) -> Result<()> {
    let mut h = [0u8; 2];
    s.read_exact(&mut h).await?;
    let mut methods = vec![0u8; h[1] as usize];
    s.read_exact(&mut methods).await?;
    if !methods.contains(&0) {
        s.write_all(&[5, 0xff]).await?;
        bail!("socks: no-auth not offered");
    }
    s.write_all(&[5, 0]).await?;
    let mut req = [0u8; 3];
    s.read_exact(&mut req).await?;
    let addr = Addr::read(&mut s).await?;
    match req[1] {
        1 => {
            let (qs, qr) = match c.open_tcp(&addr).await {
                Ok(x) => x,
                Err(e) => {
                    socks_reply(&mut s, 1, None).await?;
                    return Err(e);
                }
            };
            socks_reply(&mut s, 0, None).await?;
            qvpn_proto::splice(qr, qs, s).await;
            Ok(())
        }
        3 => udp_associate(c, s).await,
        cmd => {
            socks_reply(&mut s, 7, None).await?;
            bail!("socks: unsupported command {cmd}")
        }
    }
}

async fn socks_reply(s: &mut TcpStream, code: u8, bound: Option<SocketAddr>) -> Result<()> {
    let mut v = vec![5, code, 0];
    Addr::Ip(bound.unwrap_or_else(|| ([0, 0, 0, 0], 0).into())).encode(&mut v);
    s.write_all(&v).await?;
    Ok(())
}

/// UDP relay for one SOCKS5 association; it lives as long as the control TCP connection.
async fn udp_associate(c: Arc<Client>, mut s: TcpStream) -> Result<()> {
    let u = UdpSocket::bind((s.local_addr()?.ip(), 0)).await?;
    socks_reply(&mut s, 0, Some(u.local_addr()?)).await?;
    let owner = s.peer_addr()?.ip();
    let (flow, mut rx) = c.register_flow();
    let mut app: Option<SocketAddr> = None;
    let mut buf = vec![0u8; 65536];
    let mut ctl = [0u8; 1];
    loop {
        tokio::select! {
            r = s.read(&mut ctl) => if !matches!(r, Ok(n) if n > 0) { return Ok(()) },
            r = u.recv_from(&mut buf) => {
                let (n, from) = r?;
                // [RSV RSV FRAG addr data]; fragments are unsupported and dropped (RFC 1928 allows that).
                if n < 4 || buf[2] != 0 || from.ip() != owner {
                    continue;
                }
                app = Some(from);
                let Ok((addr, off)) = Addr::decode(&buf[3..n]) else { continue };
                let _ = c.send_udp(&flow, &addr, &buf[3 + off..n]).await;
            }
            Some((addr, data)) = rx.recv() => {
                let Some(app) = app else { continue };
                let mut v = vec![0, 0, 0];
                addr.encode(&mut v);
                v.extend_from_slice(&data);
                let _ = u.send_to(&v, app).await;
            }
        }
    }
}

async fn http(c: Arc<Client>, mut s: TcpStream) -> Result<()> {
    let mut head = Vec::with_capacity(1024);
    let mut buf = [0u8; 4096];
    let end = loop {
        let n = s.read(&mut buf).await?;
        if n == 0 {
            bail!("eof in http head");
        }
        head.extend_from_slice(&buf[..n]);
        if let Some(i) = head.windows(4).position(|w| w == b"\r\n\r\n") {
            break i + 4;
        }
        if head.len() > 64 << 10 {
            bail!("http head too big");
        }
    };
    let text = std::str::from_utf8(&head[..end])?;
    let mut lines = text.split("\r\n");
    let mut first = lines.next().unwrap_or("").split(' ');
    let (method, target, ver) = (first.next().unwrap_or(""), first.next().unwrap_or(""), first.next().unwrap_or("HTTP/1.1"));

    if method == "CONNECT" {
        let (mut qs, qr) = c.open_tcp(&parse_host(target, 443)?).await?;
        s.write_all(b"HTTP/1.1 200 Connection established\r\n\r\n").await?;
        qs.write_all(&head[end..]).await?;
        qvpn_proto::splice(qr, qs, s).await;
        return Ok(());
    }
    let Some(rest) = target.strip_prefix("http://") else {
        s.write_all(b"HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n").await?;
        bail!("http: bad target {target}");
    };
    let (host, path) = rest.split_at(rest.find('/').unwrap_or(rest.len()));
    let mut out = format!("{method} {} {ver}\r\n", if path.is_empty() { "/" } else { path });
    for l in lines.filter(|l| !l.is_empty()) {
        let k = l.split(':').next().unwrap_or("").trim().to_ascii_lowercase();
        if !matches!(k.as_str(), "connection" | "proxy-connection" | "keep-alive") {
            out.push_str(l);
            out.push_str("\r\n");
        }
    }
    // One request per proxy connection: a kept-alive socket's next request could target another host.
    out.push_str("Connection: close\r\n\r\n");
    let (mut qs, qr) = c.open_tcp(&parse_host(host, 80)?).await?;
    qs.write_all(out.as_bytes()).await?;
    qs.write_all(&head[end..]).await?;
    qvpn_proto::splice(qr, qs, s).await;
    Ok(())
}

/// "host", "host:port", "1.2.3.4:5", "[::1]", "[::1]:5".
fn parse_host(s: &str, default_port: u16) -> Result<Addr> {
    let (h, p) = match s.rsplit_once(':') {
        Some((h, p)) if !s.ends_with(']') && (!h.contains(':') || h.ends_with(']')) => (h, p.parse()?),
        _ => (s, default_port),
    };
    let h = h.trim_start_matches('[').trim_end_matches(']');
    if h.is_empty() {
        bail!("empty host");
    }
    Ok(match h.parse::<IpAddr>() {
        Ok(ip) => Addr::Ip(SocketAddr::new(ip, p)),
        Err(_) => Addr::Domain(h.into(), p),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn host_parsing() {
        let d = |h: &str, p| Addr::Domain(h.into(), p);
        assert_eq!(parse_host("example.com", 80).unwrap(), d("example.com", 80));
        assert_eq!(parse_host("example.com:8080", 80).unwrap(), d("example.com", 8080));
        assert_eq!(parse_host("1.2.3.4:5", 80).unwrap(), Addr::Ip("1.2.3.4:5".parse().unwrap()));
        assert_eq!(parse_host("[::1]", 443).unwrap(), Addr::Ip("[::1]:443".parse().unwrap()));
        assert_eq!(parse_host("[::1]:5", 443).unwrap(), Addr::Ip("[::1]:5".parse().unwrap()));
        assert!(parse_host("", 80).is_err());
    }
}
