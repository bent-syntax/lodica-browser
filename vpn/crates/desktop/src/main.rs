use std::net::SocketAddr;

use anyhow::{bail, Context, Result};
use clap::Parser;
use qvpn_proto::Link;

#[derive(Parser)]
#[command(version, about = "qvpn desktop client: local SOCKS5/HTTP proxy tunneled over QUIC")]
struct Args {
    #[command(subcommand)]
    cmd: Option<Cli>,
}

#[derive(clap::Subcommand)]
enum Cli {
    /// Default when double-clicked: connect with the saved link and route this user's apps through it
    Start {
        /// qvpn:// link; saved for next time
        link: Option<String>,
        #[arg(long, default_value = "127.0.0.1:1080")]
        listen: SocketAddr,
    },
    /// Connect and serve the local proxy
    Run {
        #[arg(long, env = "QVPN_LINK", hide_env_values = true)]
        link: String,
        #[arg(long, default_value = "127.0.0.1:1080")]
        listen: SocketAddr,
        /// remote:local: the server's 127.0.0.1:remote reaches this machine's 127.0.0.1:local
        #[arg(long)]
        reverse: Option<String>,
    },
    /// Point this user's system proxy at qvpn (no admin needed)
    On {
        #[arg(long, default_value = "127.0.0.1:1080")]
        listen: SocketAddr,
    },
    /// Turn the system proxy off again
    Off,
}

#[tokio::main]
async fn main() -> Result<()> {
    let cmd = Args::parse().cmd.unwrap_or(Cli::Start { link: None, listen: "127.0.0.1:1080".parse()? });
    match cmd {
        Cli::Start { link, listen } => {
            let saved = config_file();
            let link = match link {
                Some(l) => {
                    let _ = std::fs::create_dir_all(saved.parent().unwrap());
                    std::fs::write(&saved, &l)?;
                    l
                }
                None => match std::fs::read_to_string(&saved) {
                    Ok(l) => l.trim().to_string(),
                    Err(_) => bail!("no saved link: run  qvpn start qvpn://...  once"),
                },
            };
            let client = qvpn_client::Client::new(Link::parse(&link)?, None, None)?;
            client.conn().await.context("cannot reach the server")?;
            let l = tokio::net::TcpListener::bind(listen).await?;
            set_proxy(Some(listen))?;
            eprintln!("qvpn: connected. Browser traffic now goes through the VPN. Close this window or press Ctrl+C to disconnect.");
            tokio::select! {
                r = qvpn_client::serve_proxy(client, l) => r?,
                _ = quit() => {}
            }
            set_proxy(None)?;
        }
        Cli::Run { link, listen, reverse } => {
            tracing_subscriber::fmt()
                .with_env_filter(tracing_subscriber::EnvFilter::try_from_default_env().unwrap_or_else(|_| "info".into()))
                .init();
            let reverse = reverse
                .map(|r| -> Result<(u16, u16)> {
                    let (a, b) = r.split_once(':').context("--reverse wants remote:local")?;
                    Ok((a.parse()?, b.parse()?))
                })
                .transpose()?;
            let client = qvpn_client::Client::new(Link::parse(&link)?, reverse, None)?;
            client.conn().await?;
            let l = tokio::net::TcpListener::bind(listen).await?;
            eprintln!("qvpn: SOCKS5/HTTP proxy on {listen}");
            tokio::select! {
                r = qvpn_client::serve_proxy(client, l) => r?,
                _ = tokio::signal::ctrl_c() => {}
            }
        }
        Cli::On { listen } => {
            if std::net::TcpStream::connect_timeout(&listen, std::time::Duration::from_millis(500)).is_err() {
                bail!("nothing is listening on {listen}: start `qvpn run` first (or just use `qvpn start`), otherwise the browser reports a proxy error");
            }
            set_proxy(Some(listen))?
        }
        Cli::Off => set_proxy(None)?,
    }
    Ok(())
}

fn config_file() -> std::path::PathBuf {
    let base = std::env::var_os("APPDATA")
        .or_else(|| std::env::var_os("XDG_CONFIG_HOME"))
        .map(std::path::PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| std::path::PathBuf::from(h).join(".config")))
        .unwrap_or_default();
    base.join("qvpn").join("link")
}

/// Ctrl+C, or on Windows also the console window being closed.
async fn quit() {
    #[cfg(windows)]
    {
        let mut c = tokio::signal::windows::ctrl_close().expect("ctrl_close");
        tokio::select! { _ = tokio::signal::ctrl_c() => {}, _ = c.recv() => {} }
    }
    #[cfg(not(windows))]
    let _ = tokio::signal::ctrl_c().await;
}

#[cfg(windows)]
fn set_proxy(on: Option<SocketAddr>) -> Result<()> {
    // Registry API instead of spawning reg.exe: a hidden reg.exe proxy edit is a classic AV heuristic.
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    let (k, _) = RegKey::predef(HKEY_CURRENT_USER).create_subkey(r"Software\Microsoft\Windows\CurrentVersion\Internet Settings")?;
    match on {
        Some(a) => {
            k.set_value("ProxyServer", &a.to_string())?;
            k.set_value("ProxyOverride", &"<local>")?;
            k.set_value("ProxyEnable", &1u32)?;
        }
        None => k.set_value("ProxyEnable", &0u32)?,
    }
    println!("done; restart open browsers to pick it up");
    Ok(())
}

#[cfg(not(windows))]
fn set_proxy(on: Option<SocketAddr>) -> Result<()> {
    use std::process::Command;
    let gs = |args: &[&str]| Command::new("gsettings").args(args).status().is_ok_and(|s| s.success());
    let ok = match on {
        Some(a) => {
            let (host, port) = (a.ip().to_string(), a.port().to_string());
            ["http", "https"].iter().all(|p| {
                let schema = format!("org.gnome.system.proxy.{p}");
                gs(&["set", &schema, "host", &host]) && gs(&["set", &schema, "port", &port])
            }) && gs(&["set", "org.gnome.system.proxy", "mode", "manual"])
        }
        None => gs(&["set", "org.gnome.system.proxy", "mode", "none"]),
    };
    if !ok {
        match on {
            Some(a) => println!("gsettings not available; per shell use:\n  export ALL_PROXY=socks5h://{a} HTTPS_PROXY=http://{a} HTTP_PROXY=http://{a}"),
            None => println!("gsettings not available; per shell use:\n  unset ALL_PROXY HTTPS_PROXY HTTP_PROXY"),
        }
    }
    Ok(())
}
