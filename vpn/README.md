# qvpn (in Lodica)

The QUIC VPN client Lodica uses for Settings > VPN. It is the desktop client of the author's own qvpn: a local SOCKS5/HTTP proxy that tunnels over QUIC (quinn, BBR) to your own qvpn server. It needs no admin rights. Lodica starts it for you and points its pages at it.

- `crates/proto`: the link format (`qvpn://<token>@<server>:443?pin=<sha256>`) and the wire protocol.
- `crates/client`: the QUIC client and the local proxy.
- `crates/desktop`: the `qvpn` program Lodica runs (`qvpn run --link ... --listen 127.0.0.1:PORT`).

Build: `cargo build --release -p qvpn --manifest-path vpn/Cargo.toml` (the release workflow does this and bundles the result).
The server side is not part of this repo: ask whoever runs your VPS for a link.
