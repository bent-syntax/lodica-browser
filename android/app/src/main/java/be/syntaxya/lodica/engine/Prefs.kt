package be.syntaxya.lodica.engine

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/** Speed against protection. FAST drops uBlock and the strict tracking rules, FEATURES runs the helper in every frame. */
enum class Mode(val label: String, val blurb: String) {
    FAST("Fast", "Quickest pages. Standard tracking protection, no ad blocker."),
    MEDIUM("Medium", "Strict tracking protection and the ad blocker. The default."),
    FEATURES("Features", "Everything on, also inside embedded frames. Slowest."),
}

enum class SearchEngine(val label: String, val query: String, val suggest: String?) {
    DUCKDUCKGO("DuckDuckGo", "https://duckduckgo.com/?q=%s", "https://duckduckgo.com/ac/?type=list&q=%s"),
    STARTPAGE("Startpage", "https://www.startpage.com/do/search?q=%s", null),
    BRAVE("Brave", "https://search.brave.com/search?q=%s", null),
    GOOGLE("Google", "https://www.google.com/search?q=%s", "https://suggestqueries.google.com/complete/search?client=firefox&q=%s"),
    /** SearXNG on the VPS, rendered by the helper extension's search page; falls back to DuckDuckGo. */
    LODICA("Lodica Search", "", null),
}

enum class UserAgent(val label: String, val value: String?) {
    DEFAULT("Lodica (default)", null),
    CHROME_ANDROID("Chrome on Android", "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36"),
    SAFARI_IPHONE("Safari on iPhone", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1"),
    CHROME_DESKTOP("Chrome on Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36"),
    FIREFOX_DESKTOP("Firefox on Windows", "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:143.0) Gecko/20100101 Firefox/143.0"),
}

/** Light always shows pages a light scheme. System follows the phone's own theme, and sites switch to their own dark mode when
 * they have one. Forced always shows dark, and also recolours sites that have no dark mode of their own. */
enum class DarkMode(val label: String) { LIGHT("Light"), SYSTEM("System default"), FORCED("Forced dark") }

/** Language pages are asked for: sets Accept-Language and Google's hl parameter. */
enum class Language(val label: String, val code: String, val accept: Array<String>) {
    EN("English", "en", arrayOf("en-US", "en")),
    NL("Nederlands (België)", "nl-BE", arrayOf("nl-BE", "nl", "en")),
}

/** User-made theme: four #RRGGBB colours plus the time they were last changed, so devices can sync newest-wins. */
data class CustomTheme(
    val bg: String, val text: String, val accent: String, val accent2: String, val at: Long,
    /** Optional variant used while the system is light: bg, text, accent, accent2 (empty when none). */
    val light: List<String> = emptyList(),
    /** Optional animation preset, one of [ANIMS], or empty. */
    val anim: String = "",
    /** Optional extras by key: colours raised, high, muted, danger, tab, tabText, tabEdge, startBg, barBg (search bar), tileBg (shortcut tiles), and the patterns tabTex, startTex, barTex, tileTex (each from [TEXTURES]). */
    val extra: Map<String, String> = emptyMap(),
) {
    /** This theme with its light variant swapped in, when it has one. */
    fun forLight() = if (light.size == 4) copy(bg = light[0], text = light[1], accent = light[2], accent2 = light[3], light = emptyList()) else this
    companion object {
        private val HEX = Regex("^#[0-9a-fA-F]{6}$")
        val ANIMS = listOf("pulse", "glow", "drift", "float", "shimmer")
        fun valid(vararg c: String) = c.all { HEX.matches(it) }
        fun validLight(l: List<String>) = l.size == 4 && valid(*l.toTypedArray())
        /** Patterns the tab cards draw themselves; no image is ever loaded. */
        val TEXTURES = listOf("stripes", "dots", "grid", "checker", "planks", "gradient")
        val EXTRA_KEYS = listOf("raised", "high", "muted", "danger", "tab", "tabText", "tabEdge", "startBg", "tabTex", "startTex", "barBg", "barTex", "tileBg", "tileTex")
        val TEX_KEYS = listOf("tabTex", "startTex", "barTex", "tileTex")
        /** Entrance and exit motions a theme can pick for opening tabs, the app start and closing pages. Fixed list, so a theme never carries code. */
        val MOTIONS = listOf("fade", "slide", "zoom", "flip", "bounce", "drop", "spin", "rise")
        val MOTION_KEYS = listOf("openAnim", "startAnim", "closeAnim")
        fun cleanExtra(m: Map<String, String>) = m.filter { (k, v) ->
            (k in EXTRA_KEYS && (if (k in TEX_KEYS) v in TEXTURES else HEX.matches(v))) || (k in MOTION_KEYS && v in MOTIONS)
        }
        fun pack(c: CustomTheme) = listOf(c.bg, c.text, c.accent, c.accent2, c.at.toString()) +
            (if (c.light.size == 4 || c.anim.isNotEmpty() || c.extra.isNotEmpty()) (if (c.light.size == 4) c.light else List(4) { "-" }) + c.anim else emptyList()) +
            c.extra.map { (k, v) -> "$k=$v" }
        fun unpack(p: List<String>): CustomTheme? {
            if (p.size < 5 || !valid(p[0], p[1], p[2], p[3])) return null
            val l = if (p.size >= 10) p.subList(5, 9).takeIf { validLight(it) } ?: emptyList() else emptyList()
            val a = if (p.size >= 10 && p[9] in ANIMS) p[9] else ""
            val x = p.drop(10).mapNotNull { it.split('=', limit = 2).takeIf { kv -> kv.size == 2 }?.let { kv -> kv[0] to kv[1] } }.toMap()
            return CustomTheme(p[0], p[1], p[2], p[3], p[4].toLongOrNull() ?: 0L, l, a, cleanExtra(x))
        }
    }
}

/** A named custom theme kept in the saved list. */
data class SavedTheme(val name: String, val bg: String, val text: String, val accent: String, val accent2: String,
                      val light: List<String> = emptyList(), val anim: String = "",
                      val extra: Map<String, String> = emptyMap())

/** App preferences, observable from Compose. */
object Prefs {
    private lateinit var sp: SharedPreferences

    /** Null until the user picks one; the picker dialog shows while it is null. */
    var modePicked by mutableStateOf<Mode?>(null); private set
    val mode: Mode get() = modePicked ?: Mode.MEDIUM

    private var searchChosen by mutableStateOf<SearchEngine?>(null)
    /** Chosen engine; until the user picks one, Lodica Search while a server is linked, DuckDuckGo otherwise. */
    val search: SearchEngine get() = searchChosen ?: SearchEngine.GOOGLE
    /** The engine the user picked, or null while it is still the automatic choice. */
    val searchPicked: SearchEngine? get() = searchChosen
    /** Used when Lodica Search is the engine but the server cannot be reached. */
    var searchFallback by mutableStateOf(SearchEngine.GOOGLE); private set
    var darkMode by mutableStateOf(DarkMode.SYSTEM); private set
    var httpsOnly by mutableStateOf(true); private set
    var dummyLogin by mutableStateOf(true); private set
    var pinPhonePasswords by mutableStateOf(true); private set
    var liveChat by mutableStateOf(true); private set
    /** The user's own names, one per line: "name target". [name] may be ".tld" or "*.suffix"; [target] is a host, IP or URL. */
    var dnsRules by mutableStateOf(""); private set
    /** Typed words that open a site: one "word url" per line. */
    var searchWords by mutableStateOf(""); private set
    /** Built-in shortcut: typing "lodica" opens the Lodica project page instead of searching. */
    var lodicaKeyword by mutableStateOf(true); private set
    /** Experimental: a typed word that matches sites you visit opens the one you visit most instead of searching (amazon -> amazon.de). */
    var sitePreference by mutableStateOf(false); private set
    /** The first-run tour is only for a brand-new profile; it can always be replayed from Settings. */
    var tourDone by mutableStateOf(true); private set
    var showRedirectOrigin by mutableStateOf(false); private set
    var aiAlways by mutableStateOf(false); private set
    /** How much the AI may do on its own in the browser: read, plan, edit or auto. */
    var aiAgentMode by mutableStateOf("edit"); private set
    /** Model that answers AI chat and agent steps. */
    var aiModel by mutableStateOf(Ai.MODEL); private set
    /** Most actions the AI may take in one browser task. */
    var aiAgentMaxSteps by mutableStateOf(20); private set
    var googleOverview by mutableStateOf(false); private set
    /** Smartschool planner ICS link shown on the start page; empty means not added. */
    var plannerIcs by mutableStateOf(""); private set
    /** Show the newest Notebook notes on the start page. */
    var startNotes by mutableStateOf(true); private set
    var startPlanner by mutableStateOf(false); private set
    /** Planner: yellow tasks and red tests, time zone ("" is Brussels, "local" is the device) and a subject per time slot, one "Mon 08:30-09:20 Maths" per line. */
    var plannerColors by mutableStateOf(true); private set
    var plannerTz by mutableStateOf(""); private set
    var plannerSlots by mutableStateOf(""); private set
    /** Planner widget: "full" lists lessons, tasks and tests; "tasks" only tasks and tests. Backdrop opacity 0..1 (0 is see-through). */
    var plannerWidgetMode by mutableStateOf("full"); private set
    var plannerWidgetAlpha by mutableStateOf(0.85f); private set
    /** How many planner rows the start page shows before it scrolls; the grip on the card changes it. */
    var plannerRows by mutableStateOf(6); private set
    var notesX by mutableStateOf(0f); private set
    var notesY by mutableStateOf(0f); private set
    var notesW by mutableStateOf(0f); private set
    var plannerX by mutableStateOf(0f); private set
    var plannerY by mutableStateOf(0f); private set
    var plannerW by mutableStateOf(0f); private set
    var chatScale by mutableStateOf(100); private set
    /** Local chat bubble looks by sender name ("" = own bubble). Value is "colour|shape", colour as #RRGGBB or empty. */
    val bubbleStyles = androidx.compose.runtime.mutableStateMapOf<String, String>()
    var notesBook by mutableStateOf(""); private set
    var plannerDone by mutableStateOf(setOf<String>()); private set
    private val PLACES = listOf("left", "right", "below")
    /** Where the planner and the notes sit on the start page: "left", "right" or "below" the search bar. They never share a place. */
    var plannerPos by mutableStateOf("below"); private set
    var notesPos by mutableStateOf("left"); private set
    /** Start-page shortcuts the user added: one "url<TAB>name" per line. */
    var quickSites by mutableStateOf(""); private set
    var quickAuto by mutableStateOf(true); private set
    var shortcutNames by mutableStateOf(true); private set
    /** Hosts of auto shortcuts the user removed, one per line. */
    var quickHidden by mutableStateOf(""); private set
    /** Own DNS-over-HTTPS server; blank keeps the built-in one. */
    var dnsServer by mutableStateOf(""); private set
    var autoArchiveDays by mutableStateOf(14); private set
    var desktopDefault by mutableStateOf(false); private set
    var betaUnlocked by mutableStateOf(false); private set
    var betaEnabled by mutableStateOf(false); private set
    var routeVps by mutableStateOf(false); private set
    /** Base domains the user signed in or up on. Always loaded direct, never through the VPS. */
    var direct by mutableStateOf<Set<String>>(emptySet()); private set

    var cookieReject by mutableStateOf(true); private set
    var smartschoolMs by mutableStateOf(false); private set
    var spell by mutableStateOf(true); private set
    var spellAuto by mutableStateOf(false); private set
    var googleTheme by mutableStateOf(false); private set
    var mobileFit by mutableStateOf(true); private set
    var spellLangs by mutableStateOf(setOf("en")); private set
    /** Sites where the "use dummy mail" chip is hidden. */
    /** The user-made theme, or null until one is saved. Used when [theme] is "custom". */
    var customTheme by mutableStateOf<CustomTheme?>(null); private set
    var savedThemes by mutableStateOf<List<SavedTheme>>(emptyList()); private set
    /** Menu items pinned to the quick menu (keys from MenuSheet). */
    var menuPins by mutableStateOf(setOf("find", "downloads", "history", "passwords", "settings", "compat")); private set
    var noDummy by mutableStateOf<Set<String>>(emptySet()); private set
    /** Sites where the user chose not to auto-fill an authenticator code. */
    var totpSkip by mutableStateOf<Set<String>>(emptySet()); private set
    /** Home-screen search widget: hint text and corner shape ("pill", "rounded", "square"). */
    var widgetText by mutableStateOf(""); private set
    var widgetShape by mutableStateOf("pill"); private set
    var speed by mutableStateOf(1f); private set
    val QUALITIES = listOf(144, 240, 360, 480, 720, 1080, 1440, 2160)
    /** Default YouTube quality as a height in pixels; [qualities] overrides it per host. */
    var quality by mutableStateOf(720); private set
    var qualities by mutableStateOf<Map<String, Int>>(emptyMap()); private set
    var userAgent by mutableStateOf(UserAgent.DEFAULT); private set
    /** Hosts opened in lite mode: no images, media, fonts or scripts. */
    var lite by mutableStateOf<Set<String>>(emptySet()); private set
    /** Hosts in compatibility mode: no fingerprinting protection or user-agent spoof, so bot checks pass. */
    var compat by mutableStateOf<Set<String>>(emptySet()); private set
    var language by mutableStateOf(Language.EN); private set
    /** UI theme key: "system" or a palette key from ui.theme.Palettes. */
    var theme by mutableStateOf("dark"); private set
    /** Holiday themes the user claimed (ids from ui.theme.Holidays). A claim is permanent. */
    var claimedThemes by mutableStateOf<Set<String>>(emptySet()); private set
    /** Falling snow, confetti, bats or hearts while a claimed holiday theme is active. */
    var holidayFx by mutableStateOf(true); private set
    /** Suggest history pages and past searches in the address bar. Local only. */
    var historySuggest by mutableStateOf(true); private set
    var autoCorrect by mutableStateOf(false); private set
    /** Start page background kind: "none", "gradient", "image" or "color". */
    var startBg by mutableStateOf("none"); private set
    /** Gradient key, or colour as #RRGGBB, depending on [startBg]. The image lives in the app files dir. */
    var startBgValue by mutableStateOf(""); private set
    var startDim by mutableStateOf(0.3f); private set
    var startBlur by mutableStateOf(0f); private set
    /** Bumped when the custom start image file is replaced, so the start page reloads it. */
    var startImageRev by mutableStateOf(0); private set
    /** Gesture toggles for the Keybinds and controls section. */
    var gestureSwipeTabs by mutableStateOf(true); private set
    var gestureBarHide by mutableStateOf(true); private set
    var fastRender by mutableStateOf(true); private set
    /** Tilt rotate: the page turns against the phone so it stays upright. The screen stays in portrait. */
    var tiltRotate by mutableStateOf(false); private set
    /** Lets support start a visible test session (see TestSession). Off by default. */
    var remoteTest by mutableStateOf(false); private set
    var testUnlocked by mutableStateOf(false); private set
    var testCode = ""; private set
    /** Percent of a 90 degree turn that does nothing before the page starts to follow. */
    var tiltDeadZone by mutableStateOf(15f); private set
    /** 0 shows the whole page with borders while it is turned, 1 fills the screen and crops the edges. */
    var tiltZoom by mutableStateOf(0.5f); private set
    /** Chosen action per gesture slot (see GestureSlot); missing means the slot's default. */
    var gestureActions by mutableStateOf<Map<String, String>>(emptyMap()); private set

    private var appCtx: Context? = null

    fun init(ctx: Context, force: Boolean = false) {
        if (::sp.isInitialized && !force) return
        sp = ctx.getSharedPreferences("prefs", Context.MODE_PRIVATE)
        // An empty prefs file means this install has never been used; an upgraded profile has other keys and skips the tour.
        val freshInstall = sp.all.isEmpty()
        // Device-gate enrollment was removed in 1.7.7: drop the old per-device token and host list.
        Secret.init(ctx); Secret.put("deviceGate", null); sp.edit().remove("gatedHosts").apply()
        appCtx = ctx.applicationContext
        searchChosen = runCatching { SearchEngine.valueOf(sp.getString("search", "")!!) }.getOrNull()
        modePicked = runCatching { Mode.valueOf(sp.getString("mode", "")!!) }.getOrNull()
        searchFallback = runCatching { SearchEngine.valueOf(sp.getString("searchFallback", "")!!) }.getOrNull()?.takeIf { it != SearchEngine.LODICA } ?: SearchEngine.GOOGLE
        // 1.23: "Dark mode" and "Force dark" merged into one three-way choice.
        darkMode = runCatching { DarkMode.valueOf(sp.getString("darkMode", "")!!) }.getOrNull()
            ?: if (sp.contains("darkPages") || sp.contains("forceDark")) {
                if (sp.getBoolean("forceDark", false)) DarkMode.FORCED else if (!sp.getBoolean("darkPages", true)) DarkMode.LIGHT else DarkMode.SYSTEM
            } else DarkMode.SYSTEM
        httpsOnly = sp.getBoolean("httpsOnly", true)
        dummyLogin = sp.getBoolean("dummyLogin", true)
        pinPhonePasswords = sp.getBoolean("pinPhonePasswords", true)
        liveChat = sp.getBoolean("liveChat", true)
        dnsRules = sp.getString("dnsRules", "") ?: ""
        searchWords = sp.getString("searchWords", "") ?: ""
        lodicaKeyword = sp.getBoolean("lodicaKeyword", true)
        sitePreference = sp.getBoolean("sitePreference", false)
        tourDone = if (sp.contains("tourDone")) sp.getBoolean("tourDone", false) else !freshInstall
        showRedirectOrigin = sp.getBoolean("showRedirectOrigin", false)
        aiAlways = sp.getBoolean("aiAlways", false)
        googleOverview = sp.getBoolean("googleOverview", false)
        aiModel = sp.getString("aiModel", Ai.MODEL).orEmpty().takeIf { it in Ai.MODELS } ?: Ai.MODEL
        aiAgentMode = sp.getString("aiAgentMode", "edit").orEmpty().takeIf { it in AiAgent.MODES } ?: "edit"
        aiAgentMaxSteps = sp.getInt("aiAgentMaxSteps", 20).coerceAtLeast(1)
        plannerIcs = sp.getString("plannerIcs", "") ?: ""
        startNotes = sp.getBoolean("startNotes", true)
        startPlanner = sp.getBoolean("startPlanner", false)
        plannerColors = sp.getBoolean("plannerColors", true)
        plannerTz = sp.getString("plannerTz", "") ?: ""
        plannerSlots = sp.getString("plannerSlots", "") ?: ""
        plannerWidgetMode = if (sp.getString("plannerWidgetMode", "full") == "tasks") "tasks" else "full"
        plannerWidgetAlpha = sp.getFloat("plannerWidgetAlpha", 0.85f).coerceIn(0f, 1f)
        plannerRows = sp.getInt("plannerRows", 6).coerceIn(2, 14)
        notesX = sp.getFloat("notesX", 0f); notesY = sp.getFloat("notesY", 0f); notesW = sp.getFloat("notesW", 0f)
        plannerX = sp.getFloat("plannerX", 0f); plannerY = sp.getFloat("plannerY", 0f); plannerW = sp.getFloat("plannerW", 0f)
        chatScale = sp.getInt("chatScale", 100).coerceIn(80, 250)
        bubbleStyles.clear()
        sp.getStringSet("bubbleStyles", emptySet())?.forEach { e -> e.split("\t", limit = 2).let { if (it.size == 2) bubbleStyles[it[0]] = it[1] } }
        notesBook = sp.getString("notesBook", "") ?: ""
        plannerDone = sp.getStringSet("plannerDone", emptySet())?.toSet() ?: emptySet()
        plannerPos = sp.getString("plannerPos", "below")?.takeIf { it in PLACES } ?: "below"
        notesPos = sp.getString("notesPos", "left")?.takeIf { it in PLACES } ?: "left"
        if (notesPos == plannerPos) notesPos = PLACES.first { it != plannerPos }
        quickSites = sp.getString("quickSites", "") ?: ""
        quickAuto = sp.getBoolean("quickAuto", true)
        shortcutNames = sp.getBoolean("shortcutNames", true)
        quickHidden = sp.getString("quickHidden", "") ?: ""
        dnsServer = sp.getString("dnsServer", "") ?: ""
        autoArchiveDays = sp.getInt("autoArchiveDays", 14)
        desktopDefault = sp.getBoolean("desktopDefault", false)
        betaUnlocked = sp.getBoolean("betaUnlocked", false)
        betaEnabled = betaUnlocked && sp.getBoolean("betaEnabled", false)
        routeVps = sp.getBoolean("routeVps", false)
        direct = sp.getStringSet("direct", emptySet())!!.toSet()
        cookieReject = sp.getBoolean("cookieReject", true)
        smartschoolMs = sp.getBoolean("smartschoolMs", false)
        spell = sp.getBoolean("spell", true)
        spellAuto = sp.getBoolean("spellAuto", false)
        googleTheme = sp.getBoolean("googleTheme", false)
        mobileFit = sp.getBoolean("mobileFit", true)
        spellLangs = sp.getStringSet("spellLangs", null) ?: setOf("en")
        savedThemes = sp.getString("savedThemes", null).orEmpty().lines().mapNotNull { l ->
            l.split('|').takeIf { (it.size == 5 || it.size >= 10) && it[0].isNotBlank() && CustomTheme.valid(it[1], it[2], it[3], it[4]) }
                ?.let { p ->
                    SavedTheme(p[0], p[1], p[2], p[3], p[4],
                        if (p.size == 10) p.subList(5, 9).takeIf { CustomTheme.validLight(it) } ?: emptyList() else emptyList(),
                        if (p.size >= 10 && p[9] in CustomTheme.ANIMS) p[9] else "",
                        CustomTheme.cleanExtra(p.drop(10).mapNotNull { x -> x.split('=', limit = 2).takeIf { kv -> kv.size == 2 }?.let { kv -> kv[0] to kv[1] } }.toMap()))
                }
        }.take(50)
        customTheme = sp.getString("customTheme", null)?.split(',')?.let { CustomTheme.unpack(it) }
        noDummy = sp.getStringSet("noDummy", emptySet())!!.toSet()
        totpSkip = sp.getStringSet("totpSkip", emptySet())!!.toSet()
        sp.getStringSet("menuPins", null)?.let { menuPins = it.toSet() }
        widgetText = sp.getString("widgetText", "") ?: ""
        widgetShape = sp.getString("widgetShape", "pill") ?: "pill"
        speed = sp.getFloat("speed", 1f)
        quality = sp.getInt("quality", 720)
        qualities = sp.getStringSet("qualities", emptySet())!!.mapNotNull { e ->
            val (h, v) = e.split('=', limit = 2).takeIf { it.size == 2 } ?: return@mapNotNull null
            v.toIntOrNull()?.let { h to it }
        }.toMap()
        userAgent = runCatching { UserAgent.valueOf(sp.getString("userAgent", "")!!) }.getOrDefault(UserAgent.DEFAULT)
        lite = sp.getStringSet("lite", emptySet())!!.toSet()
        compat = sp.getStringSet("compat", emptySet())!!.toSet()
        language = runCatching { Language.valueOf(sp.getString("language", "")!!) }.getOrDefault(Language.EN)
        theme = sp.getString("theme", "dark")!!
        claimedThemes = sp.getStringSet("claimedThemes", emptySet())!!.toSet()
        holidayFx = sp.getBoolean("holidayFx", true)
        historySuggest = sp.getBoolean("historySuggest", true)
        autoCorrect = sp.getBoolean("autoCorrect", false)
        startBg = sp.getString("startBg", "none")!!
        startBgValue = sp.getString("startBgValue", "")!!
        startDim = sp.getFloat("startDim", 0.3f)
        startBlur = sp.getFloat("startBlur", 0f)
        gestureSwipeTabs = sp.getBoolean("gestureSwipeTabs", true)
        gestureBarHide = sp.getBoolean("gestureBarHide", true)
        fastRender = sp.getBoolean("fastRender4", true)
        tiltRotate = sp.getBoolean("tiltRotate", false)
        remoteTest = sp.getBoolean("remoteTest", false)
        testUnlocked = sp.getBoolean("testUnlocked", false)
        testCode = sp.getString("testCode", "") ?: ""
        tiltDeadZone = sp.getFloat("tiltDeadZone", 15f)
        tiltZoom = sp.getFloat("tiltZoom", 0.5f)
        gestureActions = sp.getString("gestureActions", "")!!.split(',').mapNotNull { e ->
            e.split('=', limit = 2).takeIf { it.size == 2 && it[0].isNotBlank() }?.let { it[0] to it[1] }
        }.toMap()
    }

    /** Redraws every placed home-screen widget. */
    fun refreshWidgets(c: android.content.Context) {
        be.syntaxya.lodica.ui.SearchWidget.refresh(c)
        be.syntaxya.lodica.ui.ShortcutsWidget.refresh(c)
        be.syntaxya.lodica.ui.SitesWidget.refresh(c)
        be.syntaxya.lodica.ui.PlannerWidget.refresh(c)
    }
    fun claimTheme(id: String): Boolean {
        if (id !in claimedThemes) {
            if (!be.syntaxya.lodica.ui.theme.canClaim(id)) return false
            claimedThemes = claimedThemes + id; sp.edit().putStringSet("claimedThemes", claimedThemes).apply()
        }
        updateTheme(id); return true
    }
    fun updateHolidayFx(v: Boolean) { holidayFx = v; sp.edit().putBoolean("holidayFx", v).apply() }
    fun updateTheme(v: String) {
        if (be.syntaxya.lodica.ui.theme.holiday(v) != null && v !in claimedThemes) return
        theme = v; sp.edit().putString("theme", v).apply(); Helper.push(); appCtx?.let { refreshWidgets(it) } }
    fun updateWidget(text: String, shape: String) {
        widgetText = text.take(40); widgetShape = shape
        sp.edit().putString("widgetText", widgetText).putString("widgetShape", shape).apply()
    }
    fun updateSavedThemes(list: List<SavedTheme>) {
        val clean = list.filter { it.name.isNotBlank() && CustomTheme.valid(it.bg, it.text, it.accent, it.accent2) }
            .distinctBy { it.name.lowercase() }.take(50)
        if (clean == savedThemes) return
        savedThemes = clean
        sp.edit().putString("savedThemes", clean.joinToString("\n") { t ->
            (listOf(t.name, t.bg, t.text, t.accent, t.accent2) + (if (t.light.size == 4 || t.anim.isNotEmpty() || t.extra.isNotEmpty()) (if (t.light.size == 4) t.light else List(4) { "-" }) + t.anim + t.extra.map { (k, v) -> "$k=$v" } else emptyList())).joinToString("|") }).apply()
    }

    /** Adds or replaces a saved theme by name; newest first. */
    fun saveTheme(name: String, bg: String, text: String, accent: String, accent2: String, light: List<String> = emptyList(), anim: String = "", extra: Map<String, String> = emptyMap()) {
        val n = name.replace('|', ' ').replace('\n', ' ').trim().take(40)
        if (n.isEmpty()) return
        updateSavedThemes(listOf(SavedTheme(n, bg, text, accent, accent2, light, anim, CustomTheme.cleanExtra(extra))) + savedThemes.filter { !it.name.equals(n, true) })
    }

    fun updateCustomTheme(c: CustomTheme?) {
        customTheme = c
        sp.edit().apply { if (c == null) remove("customTheme") else putString("customTheme", CustomTheme.pack(c).joinToString(",")) }.apply()
        Helper.push(); appCtx?.let { refreshWidgets(it) }
    }
    fun updateAutoCorrect(v: Boolean) { autoCorrect = v; sp.edit().putBoolean("autoCorrect", v).apply() }
    fun updateHistorySuggest(v: Boolean) { historySuggest = v; sp.edit().putBoolean("historySuggest", v).apply() }
    fun updateStartBg(kind: String, value: String = "") {
        startBg = kind; startBgValue = value
        sp.edit().putString("startBg", kind).putString("startBgValue", value).apply()
    }
    fun updateStartDim(v: Float) { startDim = v; sp.edit().putFloat("startDim", v).apply() }
    fun updateStartBlur(v: Float) { startBlur = v; sp.edit().putFloat("startBlur", v).apply() }
    fun touchStartImage() { startImageRev++ }
    fun updateGestureSwipeTabs(v: Boolean) { gestureSwipeTabs = v; sp.edit().putBoolean("gestureSwipeTabs", v).apply() }
    fun updateGestureAction(slot: String, action: String) {
        gestureActions = gestureActions + (slot to action)
        sp.edit().putString("gestureActions", gestureActions.entries.joinToString(",") { "${it.key}=${it.value}" }).apply()
    }
    fun updateFastRender(v: Boolean) { fastRender = v; sp.edit().putBoolean("fastRender4", v).apply() }
    fun unlockTest() { testUnlocked = true; sp.edit().putBoolean("testUnlocked", true).apply() }
    fun updateTestCode(v: String) { testCode = v; sp.edit().putString("testCode", v).apply() }
    fun updateRemoteTest(v: Boolean) { remoteTest = v; sp.edit().putBoolean("remoteTest", v).apply() }
    fun updateTiltRotate(v: Boolean) { tiltRotate = v; sp.edit().putBoolean("tiltRotate", v).apply() }
    fun updateTiltDeadZone(v: Float) { tiltDeadZone = v; sp.edit().putFloat("tiltDeadZone", v).apply() }
    fun updateTiltZoom(v: Float) { tiltZoom = v; sp.edit().putFloat("tiltZoom", v).apply() }
    fun updateGestureBarHide(v: Boolean) { gestureBarHide = v; sp.edit().putBoolean("gestureBarHide", v).apply() }

    fun updateSearchFallback(v: SearchEngine) { searchFallback = v; sp.edit().putString("searchFallback", v.name).apply(); Helper.push() }
    fun updateSearch(v: SearchEngine) { searchChosen = v; sp.edit().putString("search", v.name).apply(); Helper.push() }
    fun updateMode(v: Mode) { modePicked = v; sp.edit().putString("mode", v.name).apply(); Engine.applyMode(); Helper.push() }

    fun updateDarkMode(v: DarkMode) { darkMode = v; sp.edit().putString("darkMode", v.name).apply(); Engine.applyPrefs(); Helper.push() }
    fun updateHttpsOnly(v: Boolean) { httpsOnly = v; sp.edit().putBoolean("httpsOnly", v).apply(); Engine.applyPrefs() }
    /** User shortcuts as (url, name) pairs. */
    fun quickList(): List<Pair<String, String>> = quickSites.lines().mapNotNull { l ->
        val u = l.substringBefore('\t').trim()
        if (u.isEmpty()) null else u to l.substringAfter('\t', "").trim()
    }
    fun updateQuick(l: List<Pair<String, String>>) {
        quickSites = l.joinToString("\n") { it.first + "\t" + it.second.replace('\n', ' ').replace('\t', ' ') }
        sp.edit().putString("quickSites", quickSites).apply()
        appCtx?.let { refreshWidgets(it) }
    }
    fun hideQuickHost(h: String) { quickHidden = (quickHidden.lines() + h).filter { it.isNotBlank() }.distinct().joinToString("\n"); sp.edit().putString("quickHidden", quickHidden).apply() }
    fun updateShortcutNames(v: Boolean) { shortcutNames = v; sp.edit().putBoolean("shortcutNames", v).apply() }
    fun updateQuickAuto(v: Boolean) { quickAuto = v; sp.edit().putBoolean("quickAuto", v).apply() }
    fun updateStartPlanner(v: Boolean) { startPlanner = v; sp.edit().putBoolean("startPlanner", v).apply(); Helper.push() }
    fun updateStartNotes(v: Boolean) { startNotes = v; sp.edit().putBoolean("startNotes", v).apply(); Helper.push() }
    /** Moves the planner; if the notes held that place they take the one the planner left. */
    fun updatePlannerPos(v: String) {
        if (v !in PLACES) return
        if (notesPos == v) notesPos = plannerPos
        plannerPos = v
        sp.edit().putString("plannerPos", plannerPos).putString("notesPos", notesPos).apply(); Helper.push()
    }
    /** Moves the notes; if the planner held that place it takes the one the notes left. */
    fun updateNotesPos(v: String) {
        if (v !in PLACES) return
        if (plannerPos == v) plannerPos = notesPos
        notesPos = v
        sp.edit().putString("plannerPos", plannerPos).putString("notesPos", notesPos).apply(); Helper.push()
    }
    fun updatePlannerIcs(v: String) { plannerIcs = v.trim().replace(Regex("^webcal://", RegexOption.IGNORE_CASE), "https://"); sp.edit().putString("plannerIcs", plannerIcs).apply(); Helper.push(); appCtx?.let { be.syntaxya.lodica.ui.PlannerWidget.reload(it) } }
    fun updatePlannerWidgetMode(v: String) { plannerWidgetMode = if (v == "tasks") "tasks" else "full"; sp.edit().putString("plannerWidgetMode", plannerWidgetMode).apply(); appCtx?.let { be.syntaxya.lodica.ui.PlannerWidget.refresh(it) } }
    fun updatePlannerWidgetAlpha(v: Float) { plannerWidgetAlpha = v.coerceIn(0f, 1f); sp.edit().putFloat("plannerWidgetAlpha", plannerWidgetAlpha).apply(); appCtx?.let { be.syntaxya.lodica.ui.PlannerWidget.refresh(it) } }
    fun updateNotesBook(v: String) { notesBook = v; sp.edit().putString("notesBook", v).apply() }
    fun updateBubbleStyle(name: String, style: String?) {
        if (style == null) bubbleStyles.remove(name) else bubbleStyles[name] = style
        sp.edit().putStringSet("bubbleStyles", bubbleStyles.map { "${it.key}\t${it.value}" }.toSet()).apply()
    }
    fun updateChatScale(v: Int) { chatScale = v.coerceIn(80, 250); sp.edit().putInt("chatScale", chatScale).apply() }
    /** Planner window on the start page: offset in dp from its default slot, width in dp (0 = full width). Double tap the title to reset. */
    fun updateNotesRect(x: Float, y: Float, w: Float) {
        notesX = x; notesY = y; notesW = w
        sp.edit().putFloat("notesX", x).putFloat("notesY", y).putFloat("notesW", w).apply()
    }
    fun updatePlannerRect(x: Float, y: Float, w: Float) {
        plannerX = x; plannerY = y; plannerW = w
        sp.edit().putFloat("plannerX", x).putFloat("plannerY", y).putFloat("plannerW", w).apply()
    }
    fun updatePlannerRows(v: Int) { plannerRows = v.coerceIn(2, 14); sp.edit().putInt("plannerRows", plannerRows).apply() }
    /** Ticks a planner task or test off (or back on). Only the newest 300 are kept. */
    fun togglePlannerDone(key: String) {
        plannerDone = if (key in plannerDone) plannerDone - key else (plannerDone + key).toList().takeLast(300).toSet()
        sp.edit().putStringSet("plannerDone", plannerDone).apply()
    }
    fun updatePlannerColors(v: Boolean) { plannerColors = v; sp.edit().putBoolean("plannerColors", v).apply(); Helper.push() }
    fun updatePlannerTz(v: String) { plannerTz = v.trim().take(64); sp.edit().putString("plannerTz", plannerTz).apply(); Helper.push() }
    fun updatePlannerSlots(v: String) { plannerSlots = v.take(4000); sp.edit().putString("plannerSlots", plannerSlots).apply(); Helper.push() }
    fun updateAiAlways(v: Boolean) { aiAlways = v; sp.edit().putBoolean("aiAlways", v).apply(); Helper.push() }
    fun updateGoogleOverview(v: Boolean) { googleOverview = v; sp.edit().putBoolean("googleOverview", v).apply() }
    fun updateAiModel(v: String) { if (v !in Ai.MODELS) return; aiModel = v; sp.edit().putString("aiModel", v).apply() }
    fun updateAiAgentMode(v: String) { if (v !in AiAgent.MODES) return; aiAgentMode = v; sp.edit().putString("aiAgentMode", v).apply() }
    fun updateAiAgentMaxSteps(v: Int) { if (v < 1) return; aiAgentMaxSteps = v; sp.edit().putInt("aiAgentMaxSteps", v).apply() }
    fun updateShowRedirectOrigin(v: Boolean) { showRedirectOrigin = v; sp.edit().putBoolean("showRedirectOrigin", v).apply() }
    fun updateSearchWords(v: String) { searchWords = v.trim(); sp.edit().putString("searchWords", searchWords).apply(); Helper.push() }
    fun updateSitePreference(v: Boolean) { sitePreference = v; sp.edit().putBoolean("sitePreference", v).apply() }
    fun updateLodicaKeyword(v: Boolean) { lodicaKeyword = v; sp.edit().putBoolean("lodicaKeyword", v).apply(); Helper.push() }
    fun updateTourDone(v: Boolean) { tourDone = v; sp.edit().putBoolean("tourDone", v).apply() }
    fun searchWordPairs(): List<List<String>> = searchWords.lines().mapNotNull { l ->
        val w = l.trim().substringBefore(' ').lowercase()
        val u = l.trim().substringAfter(' ', "").trim()
        if (w.isEmpty() || u.isEmpty()) null else listOf(w, u)
    }
    fun updateDnsRules(v: String) { dnsRules = v.trim(); sp.edit().putString("dnsRules", dnsRules).apply(); Helper.push() }
    fun updateDnsServer(v: String) {
        val u = v.trim()
        dnsServer = if (u.startsWith("https://")) u else ""
        sp.edit().putString("dnsServer", dnsServer).apply()
        Engine.applyDns()
    }
    /**
     * Parsed own-DNS lines as [name, target] pairs. Forgiving: "name target", "name=target", "name, target",
     * "name -> target", hosts-file order ("192.168.1.10 nas.home"), trailing "# comments" and a scheme on the name.
     */
    fun dnsPairs(): List<List<String>> = dnsRules.lines().mapNotNull { raw ->
        val line = raw.substringBefore(" #").trim()
        if (line.isEmpty() || line.startsWith("#")) return@mapNotNull null
        val t = line.split(Regex("\\s*(->|=>|→|=|,)\\s*|\\s+")).filter { it.isNotEmpty() }
        if (t.size != 2) return@mapNotNull null
        fun isIp(x: String) = Regex("^(\\d{1,3}\\.){3}\\d{1,3}(:\\d+)?$").matches(x) || x.startsWith("[")
        var (a, b) = t
        if (isIp(a) && !isIp(b) && !b.contains("://")) { val x = a; a = b; b = x }
        a = a.substringAfter("://").substringBefore('/').trimEnd('.')
        if (a.isEmpty()) null else listOf(a, b)
    }
    /**
     * Applies the user's own names to a typed URL right here, so a redirect works even before the helper
     * extension has its config. A bare IP target gets http, a host target keeps the URL's scheme, a full URL is used as is.
     */
    /** Target host -> the own name the user typed or followed, so the address bar can show that name. */
    private val ownTyped = java.util.concurrent.ConcurrentHashMap<String, String>()

    /** The own name behind [host] (a custom DNS target), or null. */
    fun ownNameFor(host: String): String? {
        if (host.isEmpty() || dnsRules.isBlank()) return null
        val h = host.lowercase()
        ownTyped[h]?.let { return it }
        return dnsPairs().firstOrNull { (n, t) ->
            !n.startsWith("*") && !n.startsWith(".") &&
                (runCatching { java.net.URI(if (t.contains("://")) t else "http://$t").host }.getOrNull()?.lowercase() == h)
        }?.get(0)
    }

    fun applyOwnDns(url: String): String {
        if (dnsRules.isBlank()) return url
        return runCatching {
            val u = java.net.URI(url)
            val h = u.host?.lowercase() ?: return url
            val t = dnsPairs().firstOrNull { (n, _) ->
                val x = n.lowercase()
                when {
                    x.startsWith("*.") -> h.endsWith(x.substring(1))
                    x.startsWith(".") -> h.endsWith(x) || h == x.substring(1)
                    else -> h == x
                }
            }?.get(1) ?: return url
            val rest = (u.rawPath ?: "") + (u.rawQuery?.let { "?$it" } ?: "") + (u.rawFragment?.let { "#$it" } ?: "")
            runCatching { java.net.URI(if (t.contains("://")) t else "http://$t").host?.lowercase() }.getOrNull()
                ?.let { if (it != h) ownTyped[it] = h }
            if (Regex("^https?://", RegexOption.IGNORE_CASE).containsMatchIn(t)) {
                if (rest.isEmpty() || rest == "/") t else java.net.URI(t).resolve(rest).toString()
            } else {
                val bare = Regex("^[\\d.]+(:\\d+)?$").matches(t) || t.startsWith("[")
                (if (bare) "http" else u.scheme) + "://" + t + rest
            }
        }.getOrDefault(url)
    }

    /** True when the typed host matches one of the user's own names, so it loads instead of being searched. */
    fun isCustomHost(host: String): Boolean {
        val h = host.lowercase()
        return dnsPairs().any { (n, _) ->
            val x = n.lowercase()
            when {
                x.startsWith("*.") -> h.endsWith(x.substring(1))
                x.startsWith(".") -> h.endsWith(x) || h == x.substring(1)
                else -> h == x
            }
        }
    }
    fun updateLiveChat(v: Boolean) { liveChat = v; sp.edit().putBoolean("liveChat", v).apply() }
    fun updatePinPhonePasswords(v: Boolean) { pinPhonePasswords = v; sp.edit().putBoolean("pinPhonePasswords", v).apply() }
    fun updateDummyLogin(v: Boolean) { dummyLogin = v; sp.edit().putBoolean("dummyLogin", v).apply() }
    fun updateAutoArchiveDays(v: Int) { autoArchiveDays = v; sp.edit().putInt("autoArchiveDays", v).apply() }
    fun unlockBeta() { betaUnlocked = true; betaEnabled = true; sp.edit().putBoolean("betaUnlocked", true).putBoolean("betaEnabled", true).apply() }
    fun updateBetaEnabled(v: Boolean) { betaEnabled = v; sp.edit().putBoolean("betaEnabled", v).apply() }
    fun updateDesktopDefault(v: Boolean) { desktopDefault = v; sp.edit().putBoolean("desktopDefault", v).apply() }
    fun updateRouteVps(v: Boolean) { routeVps = v; sp.edit().putBoolean("routeVps", v).apply(); Helper.push() }
    fun updateSpell(v: Boolean) { spell = v; sp.edit().putBoolean("spell", v).apply(); Helper.push() }
    fun updateMobileFit(v: Boolean) { mobileFit = v; sp.edit().putBoolean("mobileFit", v).apply(); Helper.push() }
    fun updateGoogleTheme(v: Boolean) { googleTheme = v; sp.edit().putBoolean("googleTheme", v).apply(); Helper.push() }
    fun updateSpellAuto(v: Boolean) { spellAuto = v; sp.edit().putBoolean("spellAuto", v).apply(); Helper.push() }
    fun toggleSpellLang(l: String) {
        val n = if (l in spellLangs) spellLangs - l else spellLangs + l
        spellLangs = if (n.isEmpty()) setOf(l) else n
        sp.edit().putStringSet("spellLangs", spellLangs).apply(); Helper.push()
    }
    fun updateSmartschoolMs(v: Boolean) { smartschoolMs = v; sp.edit().putBoolean("smartschoolMs", v).apply(); Helper.push() }
    fun updateCookieReject(v: Boolean) { cookieReject = v; sp.edit().putBoolean("cookieReject", v).apply(); Helper.push() }
    fun togglePin(key: String) {
        menuPins = if (key in menuPins) menuPins - key else menuPins + key
        sp.edit().putStringSet("menuPins", menuPins).apply()
    }
    fun toggleNoDummy(host: String) {
        val h = Relay.baseDomain(host)
        if (h.isBlank()) return
        noDummy = if (h in noDummy) noDummy - h else noDummy + h
        sp.edit().putStringSet("noDummy", noDummy).apply()
    }
    fun setTotpSkip(host: String, skip: Boolean) {
        val h = Relay.baseDomain(host)
        if (h.isBlank()) return
        totpSkip = if (skip) totpSkip + h else totpSkip - h
        sp.edit().putStringSet("totpSkip", totpSkip).apply()
    }
    fun totpSkipped(host: String) = Relay.baseDomain(host) in totpSkip
    fun updateSpeed(v: Float) { speed = v; sp.edit().putFloat("speed", v).apply(); Helper.push() }
    fun updateQuality(v: Int) { quality = v; sp.edit().putInt("quality", v).apply(); Helper.push() }
    /** The quality set for [host] or a parent domain, or null when it follows the default. */
    fun qualityFor(host: String): Int? {
        val h = host.removePrefix("www.")
        return qualities.entries.firstOrNull { h == it.key || h.endsWith("." + it.key) }?.value
    }
    /** Pins [host] to a quality; null goes back to the default. */
    fun setQuality(host: String, v: Int?) {
        val h = host.removePrefix("www.").removePrefix("m.")
        if (h.isBlank()) return
        qualities = if (v == null) qualities - h else qualities + (h to v)
        sp.edit().putStringSet("qualities", qualities.map { "${it.key}=${it.value}" }.toSet()).apply()
        Helper.push()
    }
    fun updateUserAgent(v: UserAgent) { userAgent = v; sp.edit().putString("userAgent", v.name).apply(); be.syntaxya.lodica.tabs.TabManager.applyUserAgent() }
    fun toggleLite(host: String) {
        val h = host.removePrefix("www.")
        if (h.isBlank()) return
        lite = if (h in lite) lite - h else lite + h
        sp.edit().putStringSet("lite", lite).apply()
        Helper.push()
    }
    fun updateLanguage(v: Language) { language = v; sp.edit().putString("language", v.name).apply(); Engine.applyPrefs() }
    /**
     * Google refuses sign-in ("browser or app may not be secure") when the user agent is spoofed or the
     * fingerprint is hidden, so its account pages always run in compatibility mode.
     */
    private val ALWAYS_COMPAT = setOf("accounts.google.com", "accounts.youtube.com", "myaccount.google.com", "gds.google.com", "gemini.google.com")
    fun isForcedCompat(host: String): Boolean = host.removePrefix("www.").let { it in ALWAYS_COMPAT || Regex("accounts\\.google\\.[a-z.]+").matches(it) || Regex("(.*\\.)?(godaddy\\.com|secureserver\\.net)").matches(it) }
    /** Sites met in private tabs; kept in memory only. */
    private val privateCompat = HashSet<String>()
    fun isCompat(host: String): Boolean {
        val h = host.removePrefix("www.")
        return h.isNotBlank() && (isForcedCompat(h) || (compat + privateCompat).any { h == it || h.endsWith(".$it") })
    }
    fun setCompat(host: String, on: Boolean, private: Boolean = false) {
        val h = host.removePrefix("www.")
        if (h.isBlank()) return
        if (private && on) { privateCompat += h; return }
        privateCompat.removeAll { h == it || h.endsWith(".$it") }
        val next = if (on) compat + h else compat.filterNot { h == it || h.endsWith(".$it") }.toSet()
        if (next == compat) return
        compat = next
        sp.edit().putStringSet("compat", compat).apply()
    }
    fun addDirect(domains: Collection<String>) {
        val next = direct + domains.filter { it.contains('.') }
        if (next.size == direct.size) return
        direct = next
        sp.edit().putStringSet("direct", next).apply()
        Helper.push()
    }

    /** Drops "?query" and everything after it. A "#fragment" before the "?" stays; one behind it goes with the query. */
    fun cleanUrl(u: String): String = u.substringBefore('?')

    /** True when [input] would go to the search engine rather than load as an address. */
    fun isSearch(input: String): Boolean {
        val t = input.trim()
        if (t.isEmpty()) return false
        val schemes = listOf("http://", "https://", "about:", "file://", "data:", "view-source:", "moz-extension://", "resource://")
        if (schemes.any { t.startsWith(it, ignoreCase = true) }) return false
        if (forcedSearchTerm(t) != null) return true
        if (sitePreference && Regex("^[\\p{L}\\d-]{3,40}$").matches(t) && History.preferredHost(t) != null) return false
        val looksLikeHost = !t.contains(' ') &&
            (Regex("^[\\w-]+(\\.[\\w-]+)+(:\\d+)?(/.*)?$").matches(t) || t.startsWith("localhost") ||
                isCustomHost(t.substringBefore('/').substringBefore(':')))
        return !looksLikeHost
    }

    private val IPV4 = Regex("^(\\d{1,3}\\.){3}\\d{1,3}(:\\d+)?$")

    /** True for a plain IPv4 address (optional port) or bracketed IPv6. */
    fun isBareIp(hostPort: String) = IPV4.matches(hostPort) || hostPort.startsWith("[")

    /** Turns typed text into a URL: keeps URLs, adds https:// to hosts (http:// to bare IPs), otherwise searches. */
    fun resolve(input: String): String {
        val t = input.trim()
        if (t.isEmpty()) return "about:blank"
        val schemes = listOf("http://", "https://", "about:", "file://", "data:", "view-source:", "moz-extension://", "resource://")
        if (schemes.any { t.startsWith(it, ignoreCase = true) }) return applyOwnDns(t)
        // A trailing "/" after a word forces a web search for it: no search word, keyword shortcut, preferred site or address reading.
        forcedSearchTerm(t)?.let { return searchUrl(it) }
        searchWordPairs().firstOrNull { it[0] == t.lowercase() }?.let { w ->
            val u = w[1]
            return applyOwnDns(if (schemes.any { u.startsWith(it, ignoreCase = true) }) u else "https://$u")
        }
        // A word the user added for "lodica" wins; otherwise the built-in shortcut sends you to the project page.
        if (lodicaKeyword && t.equals("lodica", ignoreCase = true)) return "https://github.com/bent-syntax/lodica-browser"
        // Experimental: one word that names a site you already visit goes straight to the one you visit most.
        if (sitePreference && Regex("^[\\p{L}\\d-]{3,40}$").matches(t)) History.preferredHost(t)?.let { return applyOwnDns(it) }
        val looksLikeHost = !t.contains(' ') &&
            (Regex("^[\\w-]+(\\.[\\w-]+)+(:\\d+)?(/.*)?$").matches(t) || t.startsWith("localhost") ||
                isCustomHost(t.substringBefore('/').substringBefore(':')))
        // Bare IPs (and localhost) rarely have a certificate, so they start on http. A server that redirects to https still wins.
        val scheme = if (isBareIp(t.substringBefore('/'))) "http://" else "https://"
        if (looksLikeHost) return withLanguage(applyOwnDns("$scheme$t"))
        return searchUrl(t)
    }

    /** The word to search for when [t] is "word/" (a trailing slash on something that is not an address), else null. */
    private fun forcedSearchTerm(t: String): String? {
        if (t.length < 2 || !t.endsWith("/")) return null
        val body = t.dropLast(1).trim()
        if (body.isEmpty() || body.contains('/') || body.startsWith("localhost", ignoreCase = true)) return null
        if (!body.contains(' ') && (body.contains('.') || body.contains(':'))) return null // "github.com/" is still an address
        return body
    }

    /** The web search for [t] with the chosen engine (Lodica Search when a server is linked, else the fallback engine). */
    private fun searchUrl(t: String): String {
        val base = Helper.searchBase
        if (search == SearchEngine.LODICA && base != null && Relay.available)
            return base + "search.html?q=" + android.net.Uri.encode(t) + "&th=" + Helper.themeParam()
        // Lodica Search is chosen but no server is linked or the helper has not loaded: use the fallback engine.
        // (A server that is merely unreachable is handled by the search page itself, which falls back.)
        val engine = if (search != SearchEngine.LODICA) search else searchFallback
        return withLanguage(engine.query.format(android.net.Uri.encode(t)))
    }

    /** The query of a Lodica Search page, shown in the address bar instead of the moz-extension URL. */
    fun searchQuery(url: String): String? {
        val base = Helper.searchBase ?: return null
        if (!url.startsWith(base + "search.html")) return null
        return android.net.Uri.parse(url).getQueryParameter("q")?.takeIf { it.isNotBlank() }
    }

    /** A web URL for a query that works outside Lodica (the Lodica Search page is a moz-extension URL). */
    fun publicSearchUrl(q: String): String {
        val engine = if (search != SearchEngine.LODICA) search else searchFallback
        return withLanguage(engine.query.format(android.net.Uri.encode(q)))
    }

    private val GOOGLE = Regex("^https?://(www\\.)?google\\.[a-z.]+(/|$)", RegexOption.IGNORE_CASE)

    /** Google picks its UI language from the IP; pin it to the chosen language instead. */
    fun withLanguage(url: String): String {
        if (!GOOGLE.containsMatchIn(url)) return url
        val u = android.net.Uri.parse(url)
        if (u.getQueryParameter("hl") == language.code) return url
        val b = u.buildUpon().clearQuery()
        for (n in u.queryParameterNames) if (n != "hl") for (v in u.getQueryParameters(n)) b.appendQueryParameter(n, v)
        return b.appendQueryParameter("hl", language.code).build().toString()
    }
}
