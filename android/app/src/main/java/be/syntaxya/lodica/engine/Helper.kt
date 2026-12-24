package be.syntaxya.lodica.engine

import androidx.compose.ui.graphics.toArgb
import android.content.Context
import android.net.Uri
import android.util.Log
import android.widget.Toast
import org.json.JSONArray
import org.json.JSONObject
import org.mozilla.geckoview.GeckoResult
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.WebExtension
import be.syntaxya.lodica.tabs.Tab
import be.syntaxya.lodica.tabs.TabManager
import be.syntaxya.lodica.ui.Prompts
import be.syntaxya.lodica.ui.Ui
import java.lang.ref.WeakReference
import java.security.SecureRandom
import java.util.WeakHashMap

/**
 * The built-in helper extension (assets/extensions/helper). Its background script owns
 * proxy.onRequest for VPS routing; its content script reports email fields and fills aliases.
 * Both talk to the app over native messaging on the "lodica" channel.
 */
object Helper {
    private const val TAG = "LodicaHelper"
    const val ID = "helper@lodica.example.com"
    private const val APP = "lodica"

    private lateinit var app: Context
    var ext: WebExtension? = null
        private set
    private var runtime: GeckoRuntime? = null
    private var background: WebExtension.Port? = null
    private val sessions = WeakHashMap<GeckoSession, Tab>()
    private val frames = HashMap<Tab, MutableList<Frame>>()
    private val pending = HashMap<Tab, Fill>()
    private val owners = HashMap<String, WeakReference<Tab>>() // alias address -> tab it was filled in
    private val users = WeakHashMap<Tab, Pair<String, String>>() // tab -> (base domain, last username typed or filled)
    private val signups = WeakHashMap<Tab, Signup>() // tab -> identity being signed up with, for multi-step forms
    private val rnd = SecureRandom()

    /** Everything a sign-up form may ask for, generated with the alias so the user types nothing. */
    private class Signup(val alias: Alias, val pass: String, val user: String, val first: String, val last: String) {
        val until = System.currentTimeMillis() + 15 * 60_000
        var saved = ""
        fun json(type: String): JSONObject = JSONObject().put("type", type).put("value", alias.address).put("pass", pass)
            .put("user", user).put("first", first).put("last", last)
    }

    /** One connected content script: the top frame, or a subframe that holds a field. */
    private class Frame(val port: WebExtension.Port) {
        var form = false
        var focus = false
        var signup = false
    }

    /** An alias waiting for its frames to report whether they could fill it. */
    private class Fill(val alias: Alias, val signup: Signup, val waiting: MutableSet<WebExtension.Port>, val fresh: Boolean = true) {
        var ok = false
    }

    fun install(ctx: Context, rt: GeckoRuntime) {
        app = ctx.applicationContext
        runtime = rt
        rt.webExtensionController
            .ensureBuiltIn("resource://android/assets/extensions/helper/", ID)
            .then<WebExtension> { e -> if (e == null) GeckoResult.fromValue(null) else rt.webExtensionController.setAllowedInPrivateBrowsing(e, true) }
            .accept({ e ->
                if (e == null) return@accept
                ext = e
                e.setMessageDelegate(Background, APP)
                for ((s, tab) in sessions.entries.toList()) bind(tab, s, e)
            }, { t -> Log.w(TAG, "helper failed to load", t) })
    }

    private val popupAsks = HashMap<Int, () -> Unit>()
    private var popupSeq = 0

    /** Main thread. Runs [ad] when uBlock's rules call [url], opened by the page [opener], a pop-up ad. */
    fun askPopup(url: String, opener: String, ad: () -> Unit) {
        val p = background ?: return
        popupAsks[++popupSeq] = ad
        p.postMessage(JSONObject().put("type", "popup").put("id", popupSeq).put("url", url).put("opener", opener))
    }

    /** Ad blocking on or off for the page's site, in uBlock. */
    fun adblock(url: String, on: Boolean) { background?.postMessage(JSONObject().put("type", "trust").put("url", url).put("on", on)) }

    /** Send the current routing config to the background script. Safe before it connects. */
    fun push(target: WebExtension.Port? = null) {
        val p = target ?: background ?: run { Log.w(TAG, "push skipped, helper not connected yet"); return }
        Log.i(TAG, "push api=${Relay.available} domain=${Relay.DOMAIN} ai=${Ai.connected} key=${Ai.hasKey}")
        val on = Relay.available && Prefs.routeVps && Relay.up
        val msg = try { JSONObject().put("type", "config").put("enabled", on).put("auth", if (on) Relay.proxyAuth else "")
                .put("direct", JSONArray(Prefs.direct.toList()))
                .put("lite", JSONArray(Prefs.lite.toList()))
                .put("page", JSONObject().put("route", Relay.available && Prefs.routeVps).put("cookies", Prefs.cookieReject).put("msLogin", Prefs.smartschoolMs).put("dark", Prefs.darkMode == DarkMode.FORCED)
                    .put("scheme", when (Prefs.darkMode) {
                        DarkMode.LIGHT -> "light"
                        DarkMode.FORCED -> "dark"
                        DarkMode.SYSTEM -> if (be.syntaxya.lodica.ui.theme.ThemeState.systemDark) "dark" else "light"
                    })
                    .put("spell", JSONObject().put("on", Prefs.spell).put("auto", Prefs.spellAuto).put("langs", JSONArray(Prefs.spellLangs.toList()))).put("speed", Prefs.speed.toDouble())
                    .put("quality", Prefs.quality).put("qualities", JSONObject(Prefs.qualities as Map<*, *>)).put("theme", themeJson()).put("googleTheme", Prefs.googleTheme).put("mobileFit", Prefs.mobileFit))
                .put("api", if (Relay.available) Relay.apiToken else "")
                .put("domain", Relay.DOMAIN)
                .put("legacy", Relay.legacyPorts).put("mode", Prefs.mode.name)
                .put("dns", JSONArray(Prefs.dnsPairs().map { JSONArray(it) }))
                .put("ai", Ai.connected)
                .put("aiAlways", Prefs.aiAlways)
                .put("planner", Prefs.plannerIcs)
                .put("plannerOpts", JSONObject().put("colors", Prefs.plannerColors).put("tz", Prefs.plannerTz).put("slots", Prefs.plannerSlots))
                .put("notes", Prefs.startNotes)
                .put("showPlan", Prefs.startPlanner)
                .put("pos", JSONObject().put("plan", Prefs.plannerPos).put("notes", Prefs.notesPos))
                // The engine picked in Settings. Empty means Lodica Search, so the search page keeps its own results.
                .put("engine", if (Prefs.search != SearchEngine.LODICA) Prefs.search.query else if (Relay.available) "" else Prefs.searchFallback.query)
                .put("fallback", Prefs.searchFallback.query)
                .put("theme", themeJson())
        } catch (e: Throwable) { Log.w(TAG, "push build failed", e); JSONObject().put("type", "config").put("ai", Ai.connected).put("aiAlways", Prefs.aiAlways) }
        // Gecko drops the first message on a fresh port, so a small config goes first and the full one follows.
        Thread { try { p.postMessage(JSONObject().put("type", "config").put("ai", Ai.connected).put("aiAlways", Prefs.aiAlways)); Thread.sleep(200); try { p.postMessage(JSONObject().put("type", "page").put("page", msg.optJSONObject("page") ?: JSONObject())) } catch (e: Throwable) { Log.w(TAG, "page post failed", e) }; Thread.sleep(200); p.postMessage(msg); Log.i(TAG, "push sent ${msg.toString().length}") } catch (e: Throwable) { Log.w(TAG, "push post failed", e) } }.start()
    }

    /** Palette colours for the start page, so it matches the app theme. */
    /** Colours as one URL parameter (bg,raised,high,text,muted,accent,accent2 without #, then d or l), read by theme.js before first paint. */
    fun themeParam(): String {
        val p = be.syntaxya.lodica.ui.theme.ThemeState.palette
        fun h(c: Long) = String.format("%06X", c and 0xFFFFFF)
        return listOf(startBg(p.bg), p.raised, p.high, p.text, p.muted, p.accent, p.accent2).joinToString(",") { h(it) } + "," + (if (p.dark) "d" else "l")
    }

    /** The start page's flat colour, so results match it; gradient and image starts keep the palette colour. */
    private fun startBg(fallback: Long): Long {
        val c = when (be.syntaxya.lodica.engine.Prefs.startBg) {
            "color" -> be.syntaxya.lodica.ui.StartBg.parseColor(be.syntaxya.lodica.engine.Prefs.startBgValue)
            "gradient", "image" -> return fallback
            else -> be.syntaxya.lodica.ui.theme.customExtraColor("startBg") ?: return fallback
        }
        return c.toArgb().toLong() and 0xFFFFFF
    }

    private fun themeJson(): JSONObject {
        val p = be.syntaxya.lodica.ui.theme.ThemeState.palette
        fun hex(c: Long) = String.format("#%06X", c and 0xFFFFFF)
        return JSONObject().put("dark", p.dark).put("bg", hex(startBg(p.bg))).put("raised", hex(p.raised)).put("high", hex(p.high))
            .put("text", hex(p.text)).put("muted", hex(p.muted)).put("amber", hex(p.accent)).put("coral", hex(p.accent2))
    }

    /** moz-extension:// base of the helper, where the Lodica Search page lives; null until it loads. */
    val searchBase: String? get() = ext?.metaData?.baseUrl

    /** Called for every new GeckoSession so content scripts in it can reach us. */
    fun attach(tab: Tab, s: GeckoSession) {
        sessions[s] = tab
        ext?.let { bind(tab, s, it) }
    }

    private fun bind(tab: Tab, s: GeckoSession, e: WebExtension) {
        s.webExtensionController.setMessageDelegate(e, Content(tab), APP)
    }

    /** The frames of the tab's own site. Embedded frames of other sites (ads) get no codes or personal details. */
    private fun own(tab: Tab): List<Frame> = frames[tab].orEmpty().filter {
        it.port.sender.isTopLevel || Relay.baseDomain(Uri.parse(it.port.sender.url).host.orEmpty()) == Relay.baseDomain(tab.host)
    }

    /**
     * Creates a hidden alias for the tab's site and asks the page to fill it.
     * Frames with a focused email field get it first, otherwise every connected frame does.
     * Returns false when no content script is connected for the tab.
     */
    fun fill(tab: Tab): Boolean {
        if (!Relay.available) return false
        val list = frames[tab]?.takeIf { it.isNotEmpty() } ?: return false
        val targets = list.filter { it.focus }.ifEmpty { own(tab) }.ifEmpty { return false }
        pending.remove(tab)?.let { if (!it.ok && it.fresh) Relay.forget(it.alias) }
        val before = Relay.aliases.size
        val alias = Relay.newAlias(tab.host.ifBlank { "site" })
        val fresh = Relay.aliases.size > before
        val signup = Signup(alias, password(), username(), FIRST.pick(), LAST.pick())
        pending[tab] = Fill(alias, signup, targets.mapTo(HashSet()) { it.port }, fresh)
        val msg = signup.json("fill")
        for (f in targets) f.port.postMessage(msg)
        return true
    }

    /** Fills a sign-up form with the details saved in Settings (no hidden-email alias, no random identity). */
    fun fillSaved(tab: Tab): Boolean {
        val list = frames[tab]?.takeIf { it.isNotEmpty() } ?: return false
        val targets = list.filter { it.focus }.ifEmpty { own(tab) }.ifEmpty { return false }
        val p = Profile.values
        val email = p["email"].orEmpty()
        if (email.isBlank()) return false
        val msg = JSONObject().put("type", "fill").put("value", email).put("pass", password())
            .put("user", p["username"].orEmpty().ifBlank { email.substringBefore('@') })
            .put("first", p["first"].orEmpty().ifBlank { FIRST.pick() }).put("last", p["last"].orEmpty().ifBlank { LAST.pick() })
        p["phone"]?.let { msg.put("phone", it) }
        Profile.addr()?.let { msg.put("addr", it) }
        Profile.bday()?.let { msg.put("bday", it) }
        for (f in targets) f.port.postMessage(msg)
        return true
    }

    private fun <T> List<T>.pick(): T = this[rnd.nextInt(size)]

    /** 18 chars with every class most sites demand; symbols limited to ones rarely rejected. */
    private fun password(): String {
        val sets = listOf("abcdefghijkmnopqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!#%*-_.@")
        val out = sets.map { it[rnd.nextInt(it.length)] }.toMutableList()
        val all = sets.joinToString("")
        while (out.size < 18) out += all[rnd.nextInt(all.length)]
        for (i in out.indices.reversed()) { val j = rnd.nextInt(i + 1); out[i] = out[j].also { out[j] = out[i] } }
        // Some sites refuse a leading symbol or digit.
        val k = out.indexOfFirst { it.isLetter() }
        out[0] = out[k].also { out[k] = out[0] }
        return out.joinToString("")
    }

    private fun username() = WORDS.pick() + WORDS.pick().replaceFirstChar { it.uppercase() } + (100 + rnd.nextInt(9900))

    private val WORDS = listOf(
        "amber", "brisk", "cedar", "delta", "ember", "fable", "glint", "harbor", "ivory", "juniper", "kestrel", "lumen",
        "maple", "nova", "orbit", "pebble", "quartz", "raven", "sable", "tidal", "umber", "vale", "willow", "zephyr",
    )
    private val FIRST = listOf("Alex", "Sam", "Robin", "Jamie", "Noah", "Emma", "Lucas", "Mila", "Leo", "Nora", "Finn", "Lena")
    private val LAST = listOf("Peeters", "Jansen", "Maes", "Claes", "Wouters", "Martin", "Dubois", "Smith", "Meyer", "Vos")

    /**
     * Fills a one-time code from mail sent to [alias] into the tab that used it,
     * else into an open tab on the same site. [from] is the sender of the mail.
     */
    fun code(alias: Alias, value: String, from: String) {
        val site = alias.site
        fun same(t: Tab) = t.host.isNotEmpty() && (t.host == site || t.host.endsWith(".$site") || site.endsWith(".${t.host}"))
        if (!alias.own.isNullOrEmpty()) {
            val cur = TabManager.current?.takeIf { !it.private && frames[it] != null } ?: return
            // A code from the user's own mailbox can be for any site: only a page of the site that sent the mail gets it.
            val sender = Relay.baseDomain(from.substringAfterLast('@', "").trimEnd('>', ' '))
            if (sender.isEmpty() || sender != Relay.baseDomain(cur.host)) return
            val msg = JSONObject().put("type", "code").put("value", value)
            for (f in own(cur)) f.port.postMessage(msg)
            return
        }
        val tab = owners[alias.address]?.get()?.takeIf { frames[it] != null && same(it) }
            ?: TabManager.current?.takeIf { frames[it] != null && same(it) }
            ?: TabManager.tabs.firstOrNull { frames[it] != null && same(it) }
            ?: return
        val msg = JSONObject().put("type", "code").put("value", value)
        for (f in own(tab)) f.port.postMessage(msg)
    }

    /** A verification-code field got focus on [host]: answer with the current authenticator code saved for that site. */
    private fun totpFill(host: String, port: WebExtension.Port, auto: Boolean = false) {
        if (host.isEmpty()) return
        fun send(e: TotpEntry) {
            val code = Totp.code(e) ?: return
            port.postMessage(JSONObject().put("type", "code").put("value", code))
        }
        Vault.totpFor(host).accept({ list ->
            val hit = list?.firstOrNull { Totp.code(it) != null }
            if (hit != null) { send(hit); return@accept }
            if (auto) return@accept // found on load: fill only a code we already hold for this site, never ask
            if (Prefs.totpSkipped(host) || Ui.totpAsk != null) return@accept
            Vault.totpAll().accept({ all ->
                if (all.isNullOrEmpty()) return@accept
                Ui.totpAsk = Ui.TotpAsk(host, all) { pick ->
                    if (pick == null) Prefs.setTotpSkip(host, true)
                    else Vault.totpSetHost(pick.id, host.removePrefix("www.")).accept({ send(pick.copy(host = host)) }, { })
                }
            }, { })
        }, { })
    }

    /** Sends one agent operation (JSON text) to the tab's frames; only the top frame acts on it. */
    fun agent(tab: Tab, op: JSONObject): Boolean {
        val list = frames[tab]?.takeIf { it.isNotEmpty() } ?: return false
        val msg = JSONObject().put("type", "agent").put("value", op.toString())
        for (f in list) f.port.postMessage(msg)
        return true
    }

    /** Asks the tab's top frame for its main text; the answer arrives as an "article" message. */
    fun reader(tab: Tab): Boolean {
        Log.i(TAG, "reader tab=${System.identityHashCode(tab)} frames=${frames.size}")
        val list = frames[tab]?.takeIf { it.isNotEmpty() } ?: return false
        val msg = JSONObject().put("type", "reader").put("value", "")
        for (f in list) f.port.postMessage(msg)
        return true
    }

    /** Remember the site so its future requests skip the VPS. */
    /** A bot challenge blocked the page: turn on compatibility mode for the site once and reload. */
    private fun challenge(tab: Tab) {
        val host = tab.host.removePrefix("www.")
        if (host.isBlank() || Prefs.isCompat(host)) return
        be.syntaxya.lodica.tabs.TabManager.setCompat(tab, true)
        Toast.makeText(app, "Compatibility mode on for $host", Toast.LENGTH_SHORT).show()
    }

    private fun signedIn(tab: Tab, host: String) {
        if (tab.private) return // the list is saved
        Prefs.addDirect(listOf(host, tab.host).filter { it.isNotBlank() }.map { Relay.baseDomain(it) })
    }

    /** Sites that sign in by themselves with the saved login. */
    private val autoLoginHost = Regex("(^|\\.)pelckmansportaal\\.be$", RegexOption.IGNORE_CASE)
    private val autoTried = HashSet<String>()

    private fun autoLogin(tab: Tab, frame: Frame) {
        val at = Uri.parse(frame.port.sender.url)
        val host = at.host.orEmpty().removePrefix("www.")
        // Only the site itself gets a saved login: not an embedded frame of another site, not a neighbour on the same hosting domain.
        if (tab.private || host.isEmpty() || (!frame.port.sender.isTopLevel && host != tab.host)) return
        if (!autoTried.add(System.identityHashCode(tab).toString() + host)) return
        val auto = at.scheme == "https" && autoLoginHost.containsMatchIn(host)
        fun same(origin: String): Boolean {
            val o = Uri.parse(origin)
            return o.host.orEmpty().removePrefix("www.") == host && Vault.portOf(o) == Vault.portOf(at) && (o.scheme == at.scheme || at.scheme == "https")
        }
        Vault.all().then<Unit>({ list ->
            // Other sites: fill only, and only when exactly one login is saved for the site.
            val hits = list?.filter { same(it.origin) } ?: emptyList()
            val e = if (auto) list?.firstOrNull { autoLoginHost.containsMatchIn(Uri.parse(it.origin).host ?: "") } else hits.singleOrNull()
            if (e != null) frame.port.postMessage(JSONObject().put("type", "autologin").put("value", e.username).put("pass", e.password).put("submit", auto))
            GeckoResult.fromValue(Unit)
        }, { GeckoResult.fromValue(Unit) })
    }

    private fun remember(tab: Tab, host: String, value: String) {
        val v = value.trim()
        if (v.isNotEmpty()) users[tab] = Relay.baseDomain(host.ifBlank { tab.host }) to v
    }

    /** The username last typed or filled on [origin]'s site in this session's tab, for two-step logins. */
    fun userFor(s: GeckoSession, origin: String): String {
        val tab = sessions[s] ?: return ""
        val (site, user) = users[tab] ?: return ""
        val host = Uri.parse(origin).host ?: return ""
        return if (Relay.baseDomain(host) == site) user else ""
    }

    /** True when the origin a message claims is the origin of the frame that sent it, so a page cannot save a login for another site. */
    private fun fromFrame(port: WebExtension.Port, m: JSONObject): Boolean =
        (port.sender.url + "/").startsWith(m.optString("origin") + "/")

    /** A login the page sent. Gecko only offers to save classic form posts, so offer it here too. */
    private fun creds(tab: Tab, m: JSONObject) {
        val origin = m.optString("origin")
        val pass = m.optString("pass")
        if (pass.isEmpty() || !(origin.startsWith("https://") || origin.startsWith("http://"))) return
        val s = tab.session ?: return
        val user = m.optString("user").trim().ifBlank { userFor(s, origin) }
        remember(tab, Uri.parse(origin).host.orEmpty(), user)
        // Same login already stored: nothing to offer.
        Vault.all().then<Unit>({ list ->
            val host = Uri.parse(origin).host.orEmpty()
            val known = list?.any { it.password == pass && (it.username == user || user.isBlank() || it.username.isBlank()) && Relay.baseDomain(Uri.parse(it.origin).host.orEmpty()) == Relay.baseDomain(host) &&
                Vault.portOf(Uri.parse(it.origin)) == Vault.portOf(Uri.parse(origin)) } == true
            if (!known) Prompts.offerSave(s, origin, user, pass)
            GeckoResult.fromValue(Unit)
        }, { Prompts.offerSave(s, origin, user, pass); GeckoResult.fromValue(Unit) })
    }

    /** The page took the generated password; store it with the alias right away, no prompt. */
    private fun signed(tab: Tab, m: JSONObject) {
        val su = signups[tab] ?: return
        val origin = m.optString("origin")
        val pass = m.optString("pass")
        if (pass.isEmpty() || tab.private || !(origin.startsWith("https://") || origin.startsWith("http://"))) return
        val key = origin + "\n" + pass
        if (su.saved == key) return
        su.saved = key
        Vault.save(null, origin, null, null, su.alias.address, pass)
        Toast.makeText(app, "Login saved for ${Uri.parse(origin).host.orEmpty().removePrefix("www.")}", Toast.LENGTH_SHORT).show()
    }

    /** A new frame on the same site during a sign-up gets the identity too, for forms split over pages. */
    private fun resume(tab: Tab, port: WebExtension.Port) {
        val su = signups[tab] ?: return
        if (System.currentTimeMillis() > su.until) { signups.remove(tab); return }
        val site = Relay.baseDomain(tab.host)
        if (site.isEmpty() || site != Relay.baseDomain(su.alias.site)) return
        port.postMessage(su.json("signup"))
    }

    private fun sync(tab: Tab) {
        val list = frames[tab].orEmpty()
        tab.emailForm = list.any { it.form }
        tab.emailFocus = list.any { it.focus }
        tab.emailSignup = list.any { it.focus && it.signup }
    }

    private object Background : WebExtension.MessageDelegate {
        override fun onConnect(port: WebExtension.Port) {
            background = port
            port.setDelegate(object : WebExtension.PortDelegate {
                override fun onPortMessage(message: Any, port: WebExtension.Port) {
                    val m = message as? JSONObject ?: return
                    when (m.optString("type")) {
                        "config?" -> push(port)
                        "popup" -> { val ad = m.optBoolean("ad"); Log.i(TAG, "popup ad=$ad"); popupAsks.remove(m.optInt("id"))?.let { if (ad) it() } }
                        "saved" -> Meter.saved(m.optString("host"), m.optInt("count"))
                        // Search page suggestions and top sites, from local history.
                        "suggest", "top" -> {
                            val id = m.optInt("id"); val q = m.optString("q"); val kind = m.optString("type")
                            Thread {
                                val items = org.json.JSONArray()
                                if (kind == "top") History.topSites().forEach { items.put(JSONObject().put("url", it.url).put("title", it.title)) }
                                else {
                                    History.suggestSearches(q).forEach { items.put(JSONObject().put("title", it)) }
                                    History.suggest(q).forEach { items.put(JSONObject().put("url", it.url).put("title", it.title)) }
                                }
                                port.postMessage(JSONObject().put("type", "reply").put("id", id).put("items", items))
                            }.start()
                        }
                        // Start page Notes card: the chosen Notebook note (pref notesBook), else the newest notes as a title and a preview line.
                        "notes" -> {
                            val id = m.optInt("id")
                            Thread {
                                val items = org.json.JSONArray()
                                var book = false
                                if (Prefs.startNotes) {
                                    val all = Notebook.list()
                                    val pick = all.firstOrNull { it.id == Prefs.notesBook }
                                    if (pick != null) {
                                        book = true
                                        val lines = (Notebook.get(pick.id)?.text ?: "").lines().map { it.trim() }.filter { it.isNotEmpty() }
                                        lines.take(60).forEachIndexed { i, l ->
                                            items.put(if (i == 0) JSONObject().put("title", l.take(200)).put("more", "") else JSONObject().put("title", "").put("more", l.take(400)))
                                        }
                                    } else all.take(5).forEach { info ->
                                        val lines = (Notebook.get(info.id)?.text ?: "").lines().map { it.trim() }.filter { it.isNotEmpty() }
                                        items.put(JSONObject().put("title", (lines.getOrNull(0) ?: info.title.ifBlank { "New note" }).take(80)).put("more", (lines.getOrNull(1) ?: "").take(120)))
                                    }
                                }
                                port.postMessage(JSONObject().put("type", "reply").put("id", id).put("items", items).put("book", book))
                            }.start()
                        }
                        // Quick note from the start page: appends a line to the chosen note, else the newest note, else a new one.
                        "noteAdd" -> {
                            val id = m.optInt("id"); val text = m.optString("text").trim().take(500)
                            Thread {
                                var ok = false
                                if (text.isNotEmpty()) runCatching {
                                    val all = Notebook.list()
                                    var nid = (all.firstOrNull { it.id == Prefs.notesBook } ?: all.firstOrNull())?.id
                                    if (nid == null) nid = Notebook.create().id
                                    for (i in 0 until 2) {
                                        val cur = Notebook.get(nid) ?: break
                                        val r = Notebook.put(nid, (if (cur.text.isNotEmpty() && !cur.text.endsWith("\n")) cur.text + "\n" else cur.text) + text, cur.rev)
                                        if (r.gone) break
                                        if (!r.conflict) { ok = true; break }
                                    }
                                }
                                port.postMessage(JSONObject().put("type", "reply").put("id", id).put("ok", ok))
                            }.start()
                        }
                        // Lodica Search results: fetched by the app itself with its own token, so the page never needs the relay credentials.
                        "search" -> {
                            val id = m.optInt("id"); val qs = m.optString("qs")
                            val path = when (m.optString("path")) { "/api/shop" -> "/api/shop"; "/api/coupons" -> "/api/coupons"; else -> "/api/search" }
                            Thread {
                                val out = JSONObject().put("type", "found").put("id", id)
                                try {
                                    if (!Relay.available) out.put("error", "Lodica Search needs a linked server. Link one in Settings, or pick another search engine.")
                                    else {
                                        val (code, body) = Relay.request("GET", "$path?$qs", readTimeoutMs = if (path == "/api/search") 20_000 else 40_000)
                                        if (code == 200) out.put("data", JSONObject(body)) else out.put("error", "Search failed ($code)")
                                    }
                                } catch (e: Exception) {
                                    Log.w(TAG, "search failed", e)
                                    out.put("error", "Search server unreachable")
                                }
                                port.postMessage(out)
                            }.start()
                        }
                        // The search page's AI box: answered on the phone, never through the VPS.
                        "ask" -> {
                            val id = m.optInt("id")
                            if (!Ai.connected) { port.postMessage(JSONObject().put("type", "answer").put("id", id).put("error", "AI not connected")); return }
                            val prior = m.optJSONArray("history")
                            val turns = buildList {
                                if (prior != null) for (k in maxOf(0, prior.length() - 10) until prior.length()) {
                                    val t = prior.optJSONObject(k) ?: continue
                                    add((if (t.optString("role") == "assistant") "assistant" else "user") to t.optString("text"))
                                }
                            }
                            val done = { r: Result<String> ->
                                val out = JSONObject().put("type", "answer").put("id", id)
                                r.onSuccess { out.put("text", it) }.onFailure { out.put("error", it.message ?: "AI failed") }
                                port.postMessage(out)
                            }
                            Ai.ask(m.optString("q"), m.optString("ctx"), turns, done)
                        }
                    }
                }
                override fun onDisconnect(port: WebExtension.Port) { if (background === port) background = null }
            })
            push()
        }
    }

    private class Content(val tab: Tab) : WebExtension.MessageDelegate {
        override fun onConnect(port: WebExtension.Port) {
            val frame = Frame(port)
            Log.i(TAG, "content connected tab=${System.identityHashCode(tab)}")
            frames.getOrPut(tab) { ArrayList() }.add(frame)
            resume(tab, port)
            port.setDelegate(object : WebExtension.PortDelegate {
                override fun onPortMessage(message: Any, port: WebExtension.Port) {
                    val m = message as? JSONObject ?: return
                    when (m.optString("type")) {
                        "email" -> { frame.form = true; frame.focus = m.optBoolean("focused"); frame.signup = m.optBoolean("signup"); sync(tab) }
                        "focus" -> { frame.form = true; frame.focus = m.optBoolean("on"); frame.signup = m.optBoolean("signup"); sync(tab) }
                        "shop" -> searchBase?.let { b -> android.os.Handler(android.os.Looper.getMainLooper()).post { TabManager.load(b + "search.html?c=shop&q=" + java.net.URLEncoder.encode(m.optString("q"), "UTF-8"), tab) } }
                        "filled" -> filled(port, m.optBoolean("ok"))
                        "login" -> { signedIn(tab, m.optString("host")); autoLogin(tab, frame) }
                        "user" -> remember(tab, m.optString("host"), m.optString("value"))
                        "creds" -> if (fromFrame(port, m)) creds(tab, m)
                        "signed" -> if (fromFrame(port, m)) signed(tab, m)
                        "agent" -> AiAgent.onReply(tab, m.optString("value"))
                        "article" -> be.syntaxya.lodica.ui.Ui.reader = m.optString("title") to m.optString("text")
                        "data" -> if (!tab.private) Meter.used(m.optString("host"), m.optLong("used"))
                        "challenge" -> challenge(tab)
                        "icons" -> m.optJSONArray("list")?.let { a ->
                            tab.icons = (0 until a.length()).map { a.optString(it) }
                                .filter { it.startsWith("https://") || it.startsWith("http://") || it.startsWith("data:image/") }
                                .distinct().take(12)
                        }
                        "codefield" -> totpFill(m.optString("host"), port, m.optBoolean("auto"))
                        "coded" -> if (m.optBoolean("ok")) Toast.makeText(app, "Code filled in", Toast.LENGTH_SHORT).show()
                    }
                }

                override fun onDisconnect(port: WebExtension.Port) {
                    frames[tab]?.let { it.remove(frame); if (it.isEmpty()) frames.remove(tab) }
                    sync(tab)
                    filled(port, false)
                }
            })
        }

        private fun filled(port: WebExtension.Port, ok: Boolean) {
            val f = pending[tab] ?: return
            if (!f.waiting.remove(port)) return
            if (ok && !f.ok) {
                f.ok = true
                owners[f.alias.address] = WeakReference(tab)
                signups[tab] = f.signup
                remember(tab, "", f.alias.address)
                signedIn(tab, "")
                Relay.watch(f.alias)
                Toast.makeText(app, "Using ${f.alias.address}", Toast.LENGTH_SHORT).show()
            }
            if (f.waiting.isNotEmpty()) return
            pending.remove(tab)
            if (!f.ok) {
                Relay.forget(f.alias)
                Toast.makeText(app, "No email field on this page", Toast.LENGTH_SHORT).show()
            }
        }
    }
}
