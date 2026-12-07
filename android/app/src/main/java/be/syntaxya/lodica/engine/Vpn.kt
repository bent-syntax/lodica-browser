package be.syntaxya.lodica.engine

import android.content.Context
import android.content.Intent
import android.net.VpnService
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/** Settings side of the full-device VPN: the saved link, the state shown in Settings, start and stop. See [LodicaVpnService]. */
object Vpn {
    /** "off", "connecting", "on" or "error". */
    var state by mutableStateOf("off")
    var error by mutableStateOf("")
    var hasLink by mutableStateOf(false)
    private var job: Job? = null
    private val scope = CoroutineScope(Dispatchers.Main)

    private val LINK = Regex("^qvpn://[^\\s@]+@[^\\s:]+:\\d+\\?pin=[0-9a-fA-F]{16,}$")
    fun linkOk(l: String) = LINK.matches(l.trim())

    fun init() { hasLink = !Secret.get("vpnlink").isNullOrBlank() }

    fun saveLink(l: String): Boolean {
        if (!linkOk(l)) return false
        Secret.put("vpnlink", l.trim()); hasLink = true; error = ""; return true
    }

    fun forget(ctx: Context) { stop(ctx); Secret.put("vpnlink", null); hasLink = false; state = "off"; error = "" }

    /** The consent intent Android needs once, or null when it is already given. */
    fun consent(ctx: Context): Intent? = VpnService.prepare(ctx)

    /** Starts the tunnel (consent already given). */
    fun start(ctx: Context) {
        if (!QvpnNative.load()) { state = "error"; error = "This build has no VPN engine"; return }
        if (!hasLink) { state = "error"; error = "Save your qvpn link first"; return }
        state = "connecting"; error = ""
        ctx.startService(Intent(ctx, LodicaVpnService::class.java))
        watch(ctx.applicationContext)
    }

    fun stop(ctx: Context) {
        job?.cancel()
        runCatching { ctx.startService(Intent(ctx, LodicaVpnService::class.java).setAction(LodicaVpnService.STOP)) }
        state = "off"; error = ""
    }

    /** Follows the engine's status while the tunnel is starting or up. */
    private fun watch(app: Context) {
        job?.cancel()
        job = scope.launch {
            var waited = 0
            while (isActive) {
                delay(1000); waited++
                val err = LodicaVpnService.lastError
                if (err != null) { state = "error"; error = err; return@launch }
                if (!LodicaVpnService.running) { if (waited > 6) { state = "off"; return@launch }; continue }
                val s = runCatching { QvpnNative.status() }.getOrDefault("")
                when {
                    s == "connected" -> { state = "on"; error = "" }
                    s.startsWith("error") -> { state = "connecting"; error = s.removePrefix("error:").trim().take(160) } // keeps retrying
                    else -> state = "connecting"
                }
                if (waited > 25 && state == "connecting" && error.isNotEmpty()) { state = "error"; stop(app); return@launch }
            }
        }
    }
}
