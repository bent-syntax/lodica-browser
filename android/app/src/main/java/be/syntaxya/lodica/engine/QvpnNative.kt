package be.syntaxya.lodica.engine

/** The qvpn client (Rust, see /vpn): turns the VPN service's TUN device into a QUIC tunnel. Loaded only when the VPN is used. */
object QvpnNative {
    @Volatile private var loaded = false

    /** False when this build has no native library (a build made without the Rust step). */
    fun load(): Boolean {
        if (!loaded) loaded = runCatching { System.loadLibrary("qvpn_android"); true }.getOrDefault(false)
        return loaded
    }

    /** Takes ownership of both fds. Throws IllegalStateException with the reason on error. */
    @JvmStatic external fun start(tunFd: Int, link: String, sockFd: Int, mtu: Int): Int

    /** "connecting", "connected" or "error: ...". */
    @JvmStatic external fun status(): String

    @JvmStatic external fun stop()
}
