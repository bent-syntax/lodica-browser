package be.syntaxya.lodica.engine

import android.content.Intent
import android.net.VpnService
import android.os.ParcelFileDescriptor
import android.util.Log
import java.net.DatagramSocket

/**
 * Full-device VPN: every app's traffic goes through the user's own qvpn server over QUIC (see /vpn). Android asks for consent once.
 * The link (a password) comes from [Secret]; the QUIC socket is protected so it does not loop back into the tunnel.
 */
class LodicaVpnService : VpnService() {
    companion object {
        const val MTU = 1500
        const val STOP = "be.syntaxya.lodica.vpn.stop"
        @Volatile var running = false
        @Volatile var lastError: String? = null
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == STOP) { shutdown(); return START_NOT_STICKY }
        val link = Secret.get("vpnlink")
        if (link.isNullOrBlank()) { lastError = "No VPN link saved"; shutdown(); return START_NOT_STICKY }
        if (!QvpnNative.load()) { lastError = "This build has no VPN engine"; shutdown(); return START_NOT_STICKY }
        try {
            val s = DatagramSocket()
            protect(s)
            val sockFd = ParcelFileDescriptor.fromDatagramSocket(s).detachFd()
            val tun = Builder()
                .setSession("Lodica VPN")
                .setMtu(MTU)
                .addAddress("10.111.0.2", 32)
                .addAddress("fd00:111::2", 128)
                .addRoute("0.0.0.0", 0)
                .addRoute("::", 0)
                .addDnsServer("1.1.1.1")
                .establish() ?: throw IllegalStateException("VPN permission not granted")
            QvpnNative.start(tun.detachFd(), link, sockFd, MTU)
            running = true; lastError = null
            Log.i("LodicaVpn", "started")
        } catch (e: Throwable) {
            Log.e("LodicaVpn", "start failed", e)
            lastError = e.message ?: e.toString()
            shutdown()
            return START_NOT_STICKY
        }
        return START_STICKY
    }

    private fun shutdown() {
        runCatching { if (QvpnNative.load()) QvpnNative.stop() }
        running = false
        stopSelf()
    }

    override fun onRevoke() { shutdown() }

    override fun onDestroy() {
        if (running) shutdown()
        super.onDestroy()
    }
}
