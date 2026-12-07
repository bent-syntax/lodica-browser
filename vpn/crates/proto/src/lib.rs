//! qvpn wire format.
//!
//! Connection start: client opens one bi stream and sends `Hello`; server answers one status byte.
//! TCP: each proxied connection is a client-opened bi stream starting with `Addr`, then raw bytes.
//!      No status byte (saves an RTT): on connect failure the server resets the stream with `ERR_CONNECT`.
//! Reverse: server-opened bi stream starting with the u16 local port the client should dial on 127.0.0.1.
//! UDP: QUIC datagram = u32 flow id + `Addr` + payload (both directions; on replies `Addr` is the source).

use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};

use anyhow::{bail, Result};
use tokio::io::{AsyncRead, AsyncReadExt};

pub const ALPN: &[u8] = b"h3";
pub const TOKEN_LEN: usize = 32;
pub const OK: u8 = 0;
pub const ERR_AUTH: u8 = 1;
pub const ERR_CONNECT: u8 = 2;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Addr {
    Ip(SocketAddr),
    Domain(String, u16),
}

impl Addr {
    pub fn port(&self) -> u16 {
        match self {
            Addr::Ip(s) => s.port(),
            Addr::Domain(_, p) => *p,
        }
    }

    pub fn encode(&self, out: &mut Vec<u8>) {
        match self {
            Addr::Ip(SocketAddr::V4(a)) => {
                out.push(1);
                out.extend_from_slice(&a.ip().octets());
            }
            Addr::Ip(SocketAddr::V6(a)) => {
                out.push(4);
                out.extend_from_slice(&a.ip().octets());
            }
            Addr::Domain(d, _) => {
                let d = &d.as_bytes()[..d.len().min(255)];
                out.push(3);
                out.push(d.len() as u8);
                out.extend_from_slice(d);
            }
        }
        out.extend_from_slice(&self.port().to_be_bytes());
    }

    /// Decode from a byte slice; returns the address and the bytes consumed.
    pub fn decode(b: &[u8]) -> Result<(Addr, usize)> {
        let need = |n: usize| if b.len() < n { bail!("short addr") } else { Ok(()) };
        need(1)?;
        let (addr, n) = match b[0] {
            1 => {
                need(7)?;
                let ip = Ipv4Addr::new(b[1], b[2], b[3], b[4]);
                (Addr::Ip(SocketAddr::new(IpAddr::V4(ip), u16::from_be_bytes([b[5], b[6]]))), 7)
            }
            4 => {
                need(19)?;
                let ip: [u8; 16] = b[1..17].try_into().unwrap();
                (Addr::Ip(SocketAddr::new(IpAddr::V6(Ipv6Addr::from(ip)), u16::from_be_bytes([b[17], b[18]]))), 19)
            }
            3 => {
                need(2)?;
                let l = b[1] as usize;
                need(4 + l)?;
                let d = std::str::from_utf8(&b[2..2 + l])?.to_string();
                (Addr::Domain(d, u16::from_be_bytes([b[2 + l], b[3 + l]])), 4 + l)
            }
            t => bail!("bad addr type {t}"),
        };
        Ok((addr, n))
    }

    pub async fn read<R: AsyncRead + Unpin>(r: &mut R) -> Result<Addr> {
        let t = r.read_u8().await?;
        let addr = match t {
            1 => {
                let mut ip = [0u8; 4];
                r.read_exact(&mut ip).await?;
                Addr::Ip(SocketAddr::new(IpAddr::V4(ip.into()), r.read_u16().await?))
            }
            4 => {
                let mut ip = [0u8; 16];
                r.read_exact(&mut ip).await?;
                Addr::Ip(SocketAddr::new(IpAddr::V6(ip.into()), r.read_u16().await?))
            }
            3 => {
                let mut d = vec![0u8; r.read_u8().await? as usize];
                r.read_exact(&mut d).await?;
                Addr::Domain(String::from_utf8(d)?, r.read_u16().await?)
            }
            t => bail!("bad addr type {t}"),
        };
        Ok(addr)
    }
}

impl std::fmt::Display for Addr {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Addr::Ip(s) => write!(f, "{s}"),
            Addr::Domain(d, p) => write!(f, "{d}:{p}"),
        }
    }
}

/// First message on the auth stream. `reverse` asks the server to listen on
/// 127.0.0.1:`remote` and forward each connection to the client's 127.0.0.1:`local`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Hello {
    pub token: [u8; TOKEN_LEN],
    pub reverse: Option<(u16, u16)>,
}

impl Hello {
    pub fn encode(&self) -> Vec<u8> {
        let mut v = self.token.to_vec();
        let (r, l) = self.reverse.unwrap_or((0, 0));
        v.extend_from_slice(&r.to_be_bytes());
        v.extend_from_slice(&l.to_be_bytes());
        v
    }

    pub async fn read<R: AsyncRead + Unpin>(r: &mut R) -> Result<Hello> {
        let mut token = [0u8; TOKEN_LEN];
        r.read_exact(&mut token).await?;
        let (remote, local) = (r.read_u16().await?, r.read_u16().await?);
        Ok(Hello { token, reverse: (remote != 0).then_some((remote, local)) })
    }
}

pub fn encode_datagram(flow: u32, addr: &Addr, payload: &[u8]) -> Vec<u8> {
    let mut v = Vec::with_capacity(4 + 19 + payload.len());
    v.extend_from_slice(&flow.to_be_bytes());
    addr.encode(&mut v);
    v.extend_from_slice(payload);
    v
}

/// Returns (flow, addr, payload offset).
pub fn decode_datagram(b: &[u8]) -> Result<(u32, Addr, usize)> {
    if b.len() < 5 {
        bail!("short datagram");
    }
    let flow = u32::from_be_bytes(b[..4].try_into().unwrap());
    let (addr, n) = Addr::decode(&b[4..])?;
    Ok((flow, addr, 4 + n))
}

/// Connection link: `qvpn://<hex token>@host:port?pin=<hex sha256 of server cert>`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Link {
    pub token: [u8; TOKEN_LEN],
    pub server: String,
    pub pin: [u8; 32],
}

impl Link {
    pub fn parse(s: &str) -> Result<Link> {
        let Some(rest) = s.trim().strip_prefix("qvpn://") else { bail!("link must start with qvpn://") };
        let Some((tok, rest)) = rest.split_once('@') else { bail!("missing @") };
        let Some((server, pin)) = rest.split_once("?pin=") else { bail!("missing ?pin=") };
        let mut token = [0u8; TOKEN_LEN];
        let mut p = [0u8; 32];
        hex::decode_to_slice(tok, &mut token)?;
        hex::decode_to_slice(pin, &mut p)?;
        Ok(Link { token, server: server.to_string(), pin: p })
    }
}

impl std::fmt::Display for Link {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "qvpn://{}@{}?pin={}", hex::encode(self.token), self.server, hex::encode(self.pin))
    }
}

/// Pipe a QUIC stream pair and a TCP stream into each other until both sides finish.
pub async fn splice<R, W>(qr: R, mut qw: W, tcp: tokio::net::TcpStream)
where
    R: AsyncRead + Unpin,
    W: tokio::io::AsyncWrite + Unpin,
{
    use tokio::io::{AsyncWriteExt, BufReader};
    let _ = tcp.set_nodelay(true);
    let (tr, mut tw) = tcp.into_split();
    let up = async {
        let _ = tokio::io::copy_buf(&mut BufReader::with_capacity(64 << 10, qr), &mut tw).await;
        let _ = tw.shutdown().await;
    };
    let down = async {
        let _ = tokio::io::copy_buf(&mut BufReader::with_capacity(64 << 10, tr), &mut qw).await;
        let _ = qw.shutdown().await;
    };
    tokio::join!(up, down);
}

/// Shared QUIC tuning for both ends: BBR, big windows for high-BDP links, 30 s idle.
pub fn transport() -> quinn::TransportConfig {
    use std::{sync::Arc, time::Duration};
    let mut t = quinn::TransportConfig::default();
    t.congestion_controller_factory(Arc::new(quinn::congestion::BbrConfig::default()))
        .stream_receive_window(quinn::VarInt::from_u32(16 << 20))
        .receive_window(quinn::VarInt::from_u32(32 << 20))
        .send_window(32 << 20)
        .max_concurrent_bidi_streams(quinn::VarInt::from_u32(1024))
        .max_concurrent_uni_streams(quinn::VarInt::from_u32(0))
        .keep_alive_interval(Some(Duration::from_secs(10)))
        .max_idle_timeout(Some(quinn::VarInt::from_u32(30_000).into()))
        .datagram_receive_buffer_size(Some(4 << 20))
        .datagram_send_buffer_size(4 << 20);
    t
}

pub fn cert_pin(der: &[u8]) -> [u8; 32] {
    use sha2::Digest;
    sha2::Sha256::digest(der).into()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn addr_roundtrip() {
        for a in [
            Addr::Ip("1.2.3.4:80".parse().unwrap()),
            Addr::Ip("[2001:db8::1]:443".parse().unwrap()),
            Addr::Domain("example.com".into(), 8080),
        ] {
            let mut v = Vec::new();
            a.encode(&mut v);
            assert_eq!(Addr::decode(&v).unwrap(), (a.clone(), v.len()));
            assert_eq!(Addr::read(&mut &v[..]).await.unwrap(), a);
        }
        assert!(Addr::decode(&[1, 2]).is_err());
        assert!(Addr::decode(&[9]).is_err());
    }

    #[tokio::test]
    async fn hello_and_datagram_roundtrip() {
        let h = Hello { token: [7; 32], reverse: Some((15555, 5555)) };
        assert_eq!(Hello::read(&mut &h.encode()[..]).await.unwrap(), h);
        let h = Hello { token: [1; 32], reverse: None };
        assert_eq!(Hello::read(&mut &h.encode()[..]).await.unwrap(), h);

        let a = Addr::Domain("dns.google".into(), 53);
        let d = encode_datagram(42, &a, b"hi");
        let (f, a2, off) = decode_datagram(&d).unwrap();
        assert_eq!((f, a2, &d[off..]), (42, a, &b"hi"[..]));
    }

    #[test]
    fn link_roundtrip() {
        let l = Link { token: [0xab; 32], server: "192.0.2.1:443".into(), pin: [0xcd; 32] };
        assert_eq!(Link::parse(&l.to_string()).unwrap(), l);
        assert!(Link::parse("http://x").is_err());
    }
}
