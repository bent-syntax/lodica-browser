package be.syntaxya.lodica.engine

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Handler
import android.os.Looper
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import be.syntaxya.lodica.tabs.TabManager
import be.syntaxya.lodica.ui.Ui
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import org.json.JSONObject
import java.io.ByteArrayOutputStream

/**
 * Share page live: two people look at the same page. The sharer sends small pictures of the page they are on, the viewer sends pictures
 * of their own page back. Only pictures travel, so nobody can touch the other person's page. Sharing pauses (the viewer's window
 * disappears) when the sharer leaves the shared site or the app. See relay/src/live.js.
 */
object Live {
    class Invite(val sid: String, val name: String, val url: String)

    var role by mutableStateOf("")            // "" | "owner" | "viewer"
    var sid by mutableStateOf("")
    var title by mutableStateOf("")
    var url by mutableStateOf("")
    var away by mutableStateOf(false)         // the sharer left the site (viewers hide the window)
    var other by mutableStateOf<Bitmap?>(null) // the other person's page
    var mine by mutableStateOf<Bitmap?>(null)  // my own page, shown small while the shared page is fullscreen
    var otherName by mutableStateOf("")
    var fullscreen by mutableStateOf(false)
    var invite by mutableStateOf<Invite?>(null)

    @Volatile var foreground = false
    private val main = Handler(Looper.getMainLooper())
    private var job: Job? = null
    private var host = ""
    private var ownerDev = ""
    private var viewerDev = ""
    private var seen = HashSet<String>()
    private var discovering: Job? = null
    val active get() = role.isNotEmpty()

    private fun dev() = Room.deviceId(appCtx ?: error("no context"))
    private var appCtx: android.content.Context? = null
    fun bind(ctx: android.content.Context) { appCtx = ctx.applicationContext ?: ctx }
    private fun me() = appCtx?.let { Room.name(it) } ?: "Someone"
    private fun hostOf(u: String) = runCatching { Uri.parse(u).host.orEmpty() }.getOrDefault("")

    private fun call(body: JSONObject): Pair<Int, String> =
        Relay.request("POST", "/api/live", body.put("dev", dev()).put("name", me()).toString().toByteArray(), "application/json")

    /** One small JPEG of the current page, or null. Runs the capture on the main thread. */
    private suspend fun grab(): ByteArray? {
        val done = CompletableDeferred<Bitmap?>()
        main.post {
            val g = Ui.gecko
            if (g == null || g.session == null) done.complete(null)
            else g.capturePixels().accept({ b -> done.complete(b) }, { _ -> done.complete(null) })
        }
        val b = withTimeoutOrNull(4000) { done.await() } ?: return null
        val w = 480
        val s = if (b.width > w) Bitmap.createScaledBitmap(b, w, (b.height * w.toFloat() / b.width).toInt().coerceAtLeast(1), true) else b
        val out = ByteArrayOutputStream()
        s.compress(Bitmap.CompressFormat.JPEG, 55, out)
        val bytes = out.toByteArray()
        if (s !== b) s.recycle()
        if (b.width > 0) main.post { mine = BitmapFactory.decodeByteArray(bytes, 0, bytes.size) }
        return bytes
    }

    /** Share the page of the current tab (a normal web page). Returns null on success, else a message. */
    fun start(ctx: android.content.Context): String? {
        bind(ctx)
        val t = TabManager.current
        if (t == null || t.private || !(t.url.startsWith("http://") || t.url.startsWith("https://"))) return "Open a web page in a normal tab first"
        if (!Relay.available) return "Link a Lodica server first"
        stop()
        val url0 = t.url; val title0 = t.title
        Relay.scope.launch {
            val (code, body) = runCatching { call(JSONObject().put("action", "start").put("url", url0).put("title", title0)) }.getOrDefault(0 to "")
            if (code != 200) { main.post { android.widget.Toast.makeText(ctx, "Could not start sharing", android.widget.Toast.LENGTH_SHORT).show() }; return@launch }
            val s = JSONObject(body).getString("sid")
            main.post { role = "owner"; sid = s; url = url0; title = title0; away = false; other = null; otherName = ""; fullscreen = false }
            host = hostOf(url0); seen.add(s)
            // The link works in any browser: the server shows the page read-only. It is copied so it can be pasted straight into a message.
            main.post {
                runCatching {
                    (ctx.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager)
                        .setPrimaryClip(android.content.ClipData.newPlainText("Live link", Relay.API + "/live/" + s))
                    android.widget.Toast.makeText(ctx, "Live link copied: send it to anyone", android.widget.Toast.LENGTH_LONG).show()
                }
            }
            loop("owner")
        }
        return null
    }

    /** Watch somebody's shared page. */
    fun watch(ctx: android.content.Context, inv: Invite) {
        bind(ctx)
        stop()
        Relay.scope.launch {
            val (code, body) = runCatching { call(JSONObject().put("action", "join").put("sid", inv.sid)) }.getOrDefault(0 to "")
            if (code != 200) { main.post { android.widget.Toast.makeText(ctx, "That share has ended", android.widget.Toast.LENGTH_SHORT).show() }; return@launch }
            val o = JSONObject(body)
            ownerDev = o.getJSONObject("owner").getString("dev")
            main.post { role = "viewer"; sid = inv.sid; url = o.optString("url"); title = o.optString("title"); otherName = inv.name; away = false; other = null; fullscreen = false; invite = null }
            seen.add(inv.sid)
            loop("viewer")
        }
    }

    fun stop() {
        val was = sid
        val r = role
        job?.cancel(); job = null
        main.post { role = ""; sid = ""; other = null; mine = null; fullscreen = false; away = false }
        if (was.isNotEmpty() && appCtx != null) Relay.scope.launch { runCatching { call(JSONObject().put("action", "stop").put("sid", was)) } }
        if (r.isNotEmpty()) viewerDev = ""
    }

    private fun loop(r: String) {
        job?.cancel()
        job = Relay.scope.launch {
            var n = 0
            while (isActive) {
                n++
                runCatching { tick(r, n) }
                delay(900)
            }
        }
    }

    private suspend fun tick(r: String, n: Int) {
        val s = sid
        val t = TabManager.current
        val ok = foreground && t != null && !t.private
        if (r == "owner") {
            val on = ok && hostOf(t!!.url) == host
            if (!on) {
                if (!away) { main.post { away = true }; call(JSONObject().put("action", "state").put("sid", s).put("away", true)) }
                return
            }
            if (away || n % 5 == 1) { main.post { away = false }; call(JSONObject().put("action", "state").put("sid", s).put("away", false).put("url", t!!.url).put("title", t.title)) }
            grab()?.let { Relay.requestBytes("PUT", "/api/live/frame?sid=$s&dev=${dev()}&plat=phone", it, "image/jpeg") }
            if (n % 3 == 1) {
                val (c, b) = Relay.request("GET", "/api/live/info?sid=$s")
                if (c == 200) { val o = JSONObject(b); if (!o.optBoolean("active")) { stop(); return }; val v = o.optJSONArray("viewers"); viewerDev = v?.optJSONObject(0)?.optString("dev").orEmpty(); main.post { otherName = v?.optJSONObject(0)?.optString("name").orEmpty() } }
            }
            if (viewerDev.isNotEmpty()) {
                val (c, bytes) = Relay.requestBytes("GET", "/api/live/frame?sid=$s&of=$viewerDev")
                if (c == 200) BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.let { bm -> main.post { other = bm } }
            }
        } else {
            if (ok) grab()?.let { Relay.requestBytes("PUT", "/api/live/frame?sid=$s&dev=${dev()}&plat=phone", it, "image/jpeg") }
            val (c, bytes) = Relay.requestBytes("GET", "/api/live/frame?sid=$s&of=$ownerDev")
            if (c == 404) { stop(); return }
            if (c == 200) BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.let { bm -> main.post { other = bm } }
            if (n % 3 == 1) {
                val (ic, ib) = Relay.request("GET", "/api/live/info?sid=$s")
                if (ic == 200) { val o = JSONObject(ib); if (!o.optBoolean("active")) { stop(); return }; main.post { away = o.optBoolean("away"); url = o.optString("url"); title = o.optString("title") } }
            }
        }
    }

    /** Looks for shares by other people (every few seconds, only while the app is open and nothing is shared). */
    fun discover(ctx: android.content.Context) {
        bind(ctx)
        if (discovering?.isActive == true) return
        discovering = Relay.scope.launch {
            while (isActive) {
                delay(6000)
                if (!foreground || !Relay.available || active || invite != null) continue
                runCatching {
                    val (c, b) = Relay.request("GET", "/api/live/list")
                    if (c != 200) return@runCatching
                    val arr = JSONObject(b).optJSONArray("sessions") ?: return@runCatching
                    for (i in 0 until arr.length()) {
                        val o = arr.getJSONObject(i); val sd = o.getString("sid")
                        if (o.getJSONObject("owner").getString("dev") == dev() || o.optBoolean("away") || sd in seen) continue
                        seen.add(sd)
                        main.post { invite = Invite(sd, o.getJSONObject("owner").optString("name", "Someone"), o.optString("url")) }
                        break
                    }
                }
            }
        }
    }
}
