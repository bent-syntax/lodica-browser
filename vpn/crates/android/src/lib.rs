//! JNI entry for the Android app: VpnService TUN fd -> ipstack -> qvpn QUIC client.

use std::{
    io,
    os::fd::{FromRawFd, OwnedFd, RawFd},
    pin::Pin,
    sync::{
        atomic::{AtomicI32, Ordering},
        Arc, Mutex,
    },
    task::{ready, Context, Poll},
    time::Duration,
};

use anyhow::Result;
use ipstack::{IpStack, IpStackConfig, IpStackStream};
use jni::{
    objects::{JClass, JString},
    sys::{jint, jstring},
    EnvUnowned,
};
use qvpn_client::Client;
use qvpn_proto::{Addr, Link};
use tokio::{
    io::{unix::AsyncFd, AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt, ReadBuf},
    runtime::Runtime,
};

static RT: Mutex<Option<Runtime>> = Mutex::new(None);
/// TUN fd number owned by the running stack, -1 if none. Only touched under the RT lock.
static TUN_FD: AtomicI32 = AtomicI32::new(-1);
/// Shown in the app; updated by the probe task in `start`.
static STATUS: Mutex<String> = Mutex::new(String::new());

/// Takes ownership of both fds. Returns 0, or -1 on error (details in the thrown exception).
#[unsafe(no_mangle)]
pub extern "system" fn Java_be_syntaxya_lodica_engine_QvpnNative_start<'c>(
    mut env: EnvUnowned<'c>,
    _class: JClass<'c>,
    tun_fd: jint,
    link: JString<'c>,
    sock_fd: jint,
    mtu: jint,
) -> jint {
    env.with_env(|env| -> Result<jint, jni::errors::Error> {
        let link: String = link.try_to_string(env)?;
        // Catch panics so a bug shows as an error in the app instead of killing it.
        let r = std::panic::catch_unwind(|| start(tun_fd, &link, sock_fd, mtu as u16))
            .unwrap_or_else(|p| Err(anyhow::anyhow!("panic: {}", panic_msg(&p))));
        if let Err(e) = r {
            env.throw_new(jni::jni_str!("java/lang/IllegalStateException"), jni::strings::JNIString::new(format!("{e:#}")))?;
            return Ok(-1);
        }
        Ok(0)
    })
    .resolve::<jni::errors::ThrowRuntimeExAndDefault>()
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_be_syntaxya_lodica_engine_QvpnNative_status<'c>(mut env: EnvUnowned<'c>, _class: JClass<'c>) -> jstring {
    let s = lock(&STATUS).clone();
    env.with_env(|env| -> Result<jstring, jni::errors::Error> { Ok(env.new_string(s)?.into_raw()) })
        .resolve::<jni::errors::ThrowRuntimeExAndDefault>()
}

#[unsafe(no_mangle)]
pub extern "system" fn Java_be_syntaxya_lodica_engine_QvpnNative_stop<'c>(_env: EnvUnowned<'c>, _class: JClass<'c>) {
    let _ = std::panic::catch_unwind(|| {
        stop_rt(&mut lock(&RT));
    });
}

/// Android keeps the VPN up while any copy of the TUN fd is open, and runtime shutdown drops
/// tasks lazily. dup2 /dev/null over the fd closes the TUN now; AsyncFd later closes /dev/null.
fn stop_rt(slot: &mut Option<Runtime>) {
    let fd = TUN_FD.swap(-1, Ordering::SeqCst);
    if fd >= 0 {
        unsafe {
            let null = libc::open(c"/dev/null".as_ptr(), libc::O_RDWR | libc::O_CLOEXEC);
            if null >= 0 {
                libc::dup2(null, fd);
                libc::close(null);
            }
        }
    }
    if let Some(rt) = slot.take() {
        rt.shutdown_background();
    }
}

/// A panic while holding a lock must not turn every later JNI call into a panic too.
fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

fn panic_msg(p: &(dyn std::any::Any + Send)) -> String {
    p.downcast_ref::<&str>().map(|s| s.to_string()).or_else(|| p.downcast_ref::<String>().cloned()).unwrap_or_default()
}

fn start(tun_fd: RawFd, link: &str, sock_fd: RawFd, mtu: u16) -> Result<()> {
    // Own the fds first so they are closed on every error path.
    let tun = unsafe { OwnedFd::from_raw_fd(tun_fd) };
    let sock = unsafe { std::net::UdpSocket::from_raw_fd(sock_fd) };
    let link = Link::parse(link)?;
    let mut slot = lock(&RT);
    stop_rt(&mut slot);
    let rt = tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build()?;
    let _g = rt.enter();
    let client = Client::new(link, None, Some(sock))?;
    *lock(&STATUS) = "connecting".into();
    let probe = client.clone();
    rt.spawn(async move {
        loop {
            let s = match probe.conn().await {
                Ok(_) => "connected".to_string(),
                Err(e) => format!("error: {e:#}"),
            };
            *lock(&STATUS) = s;
            tokio::time::sleep(Duration::from_secs(3)).await;
        }
    });
    let mut cfg = IpStackConfig::default();
    cfg.mtu_unchecked(mtu).udp_timeout(Duration::from_secs(60));
    let mut stack = IpStack::new(cfg, Tun::new(tun)?);
    rt.spawn(async move {
        while let Ok(s) = stack.accept().await {
            tokio::spawn(handle(client.clone(), s));
        }
    });
    TUN_FD.store(tun_fd, Ordering::SeqCst);
    *slot = Some(rt);
    Ok(())
}

async fn handle(client: Arc<Client>, s: IpStackStream) -> Result<()> {
    match s {
        IpStackStream::Tcp(t) => {
            let (mut qw, mut qr) = client.open_tcp(&Addr::Ip(t.peer_addr())).await?;
            let (mut tr, mut tw) = tokio::io::split(t);
            let up = async {
                tokio::io::copy(&mut tr, &mut qw).await?;
                qw.finish()?;
                anyhow::Ok(())
            };
            let down = async {
                tokio::io::copy(&mut qr, &mut tw).await?;
                tw.shutdown().await?;
                anyhow::Ok(())
            };
            tokio::try_join!(up, down)?;
        }
        IpStackStream::Udp(u) => {
            let dst = Addr::Ip(u.peer_addr());
            let (flow, mut rx) = client.register_flow();
            let (mut ur, mut uw) = tokio::io::split(u);
            let up = async {
                let mut buf = vec![0u8; 65535];
                loop {
                    let n = ur.read(&mut buf).await?;
                    if n == 0 {
                        return anyhow::Ok(());
                    }
                    client.send_udp(&flow, &dst, &buf[..n]).await?;
                }
            };
            let down = async {
                // shortcut: replies are written back as from `dst` regardless of their source; fine for DNS/QUIC, not for STUN-style multi-peer UDP.
                while let Some((_, p)) = rx.recv().await {
                    uw.write_all(&p).await?;
                }
                anyhow::Ok(())
            };
            // Either side ending (ipstack idle timeout or server gone) ends the flow.
            tokio::select! { r = up => r?, r = down => r? }
        }
        _ => {}
    }
    Ok(())
}

/// Non-blocking TUN fd driven by the tokio reactor; one read or write = one IP packet.
struct Tun(AsyncFd<OwnedFd>);

impl Tun {
    fn new(fd: OwnedFd) -> io::Result<Tun> {
        use std::os::fd::AsRawFd;
        let raw = fd.as_raw_fd();
        unsafe {
            let fl = libc::fcntl(raw, libc::F_GETFL);
            if fl < 0 || libc::fcntl(raw, libc::F_SETFL, fl | libc::O_NONBLOCK) < 0 {
                return Err(io::Error::last_os_error());
            }
        }
        // SAFETY: we own the fd and it lives inside the AsyncFd until drop.
        Ok(Tun(unsafe { AsyncFd::register(fd) }.map_err(io::Error::from)?))
    }
}

fn cvt(n: isize) -> io::Result<usize> {
    if n < 0 { Err(io::Error::last_os_error()) } else { Ok(n as usize) }
}

impl AsyncRead for Tun {
    fn poll_read(self: Pin<&mut Self>, cx: &mut Context<'_>, buf: &mut ReadBuf<'_>) -> Poll<io::Result<()>> {
        loop {
            let mut g = ready!(self.0.poll_read_ready(cx))?;
            let un = buf.initialize_unfilled();
            match g.try_io(|fd| {
                use std::os::fd::AsRawFd;
                cvt(unsafe { libc::read(fd.as_raw_fd(), un.as_mut_ptr().cast(), un.len()) })
            }) {
                Ok(r) => {
                    let n = r?;
                    buf.advance(n);
                    return Poll::Ready(Ok(()));
                }
                Err(_would_block) => continue,
            }
        }
    }
}

impl AsyncWrite for Tun {
    fn poll_write(self: Pin<&mut Self>, cx: &mut Context<'_>, b: &[u8]) -> Poll<io::Result<usize>> {
        loop {
            let mut g = ready!(self.0.poll_write_ready(cx))?;
            match g.try_io(|fd| {
                use std::os::fd::AsRawFd;
                cvt(unsafe { libc::write(fd.as_raw_fd(), b.as_ptr().cast(), b.len()) })
            }) {
                Ok(r) => return Poll::Ready(r),
                Err(_would_block) => continue,
            }
        }
    }
    fn poll_flush(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<io::Result<()>> {
        Poll::Ready(Ok(()))
    }
    fn poll_shutdown(self: Pin<&mut Self>, _: &mut Context<'_>) -> Poll<io::Result<()>> {
        Poll::Ready(Ok(()))
    }
}
