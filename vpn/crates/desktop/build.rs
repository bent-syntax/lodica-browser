fn main() {
    // Version info + manifest in the exe: unsigned binaries without metadata score worse with Defender/SmartScreen.
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("windows") {
        embed_resource::compile("qvpn.rc", embed_resource::NONE).manifest_required().unwrap();
    }
}
