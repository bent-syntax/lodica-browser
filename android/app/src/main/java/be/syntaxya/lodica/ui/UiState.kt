package be.syntaxya.lodica.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import org.mozilla.geckoview.GeckoView

enum class Screen { Browser, Tabs, Settings, Passwords, History, Inbox, Chats, Room, Notebook, Downloads, PcScreen }

enum class Picker { Speed, Quality, Remind, RemindAt, Closed }

/** UI-only state shared by the screens. Process-wide so it survives activity recreation. */
object Ui {
    var screen by mutableStateOf(Screen.Browser)
    /** Screen a sub-page returns to on back: the browser for menu links, Settings for Settings links. */
    var returnTo = Screen.Browser
    fun go(s: Screen) {
        returnTo = if (screen == Screen.Settings) Screen.Settings else Screen.Browser
        // Side panels replace each other: opening a page puts the AI panel away.
        if (s != Screen.Browser && be.syntaxya.lodica.engine.AiAgent.open) be.syntaxya.lodica.engine.AiAgent.minimized = true
        screen = s
    }
    /** Settings page open (-1 = home) and the home scroll, kept while Settings is off screen. */
    var settingsTab by androidx.compose.runtime.mutableIntStateOf(-1)
    val settingsHomeScroll = androidx.compose.foundation.ScrollState(0)
    /** Scroll of the open Settings page, and a section title a search hit wants scrolled to. */
    val settingsPageScroll = androidx.compose.foundation.ScrollState(0)
    var settingsTarget by mutableStateOf<String?>(null)
    var menuOpen by mutableStateOf(false)
    /** Site / security sheet opened from the lock in the address bar. */
    var siteOpen by mutableStateOf(false)
    var qrOpen by mutableStateOf(false)
    var editing by mutableStateOf(false)
    /** First-run browser tour; also opened from Settings to replay it. */
    var tourOpen by mutableStateOf(false)
    /** otpauth-migration:// link waiting for the import dialog in Settings. */
    var pendingMigration by mutableStateOf<String?>(null)
    var pendingUnlock by mutableStateOf<String?>(null)
    var finding by mutableStateOf(false)
    var findQuery by mutableStateOf("")
    var findCount by mutableStateOf("")
    /** Download start animation: run number and file size in bytes (0 = unknown), or null when idle. */
    /** Last finger position in window pixels; the download animation starts there. */
    @Volatile var lastTouchX = 0f
    @Volatile var lastTouchY = 0f
    var dlAnim by mutableStateOf<Pair<Int, Long>?>(null)

    /** A link copied in another app, offered once when Lodica regains focus. */
    var clipLink by mutableStateOf<String?>(null)

    /** Last clipboard text already offered or copied by Lodica itself, so it is not offered again. */
    var clipSeen: String? = null

    /** URL shown in the throwaway preview window, or null. */
    var preview by mutableStateOf<String?>(null)

    /** Reader view of the current page: title to plain text. */
    var reader by mutableStateOf<Pair<String, String>?>(null)
    /** Ask AI answer being shown; text stays empty while loading. */
    var answer by mutableStateOf<Answer?>(null)

    /** Small choice dialog opened from the menu. */
    var picker by mutableStateOf<Picker?>(null)

    /** First-time "which authenticator code for this site?" prompt. */
    class TotpAsk(val host: String, val entries: List<be.syntaxya.lodica.engine.TotpEntry>, val onPick: (be.syntaxya.lodica.engine.TotpEntry?) -> Unit)
    var totpAsk by mutableStateOf<TotpAsk?>(null)

    /** How far the bottom bar has slid out of view, in px (0 = fully shown). */
    var barOffset by mutableFloatStateOf(0f)
    var barHeight by mutableFloatStateOf(0f)

    /** Hosts whose "install as app" offer was answered this session. */
    val installDismissed = mutableStateListOf<String>()

    /** Address bar tucked away on purpose (long-press) or because a file is open. Cleared on a new page or when typing. */
    var barHidden by mutableStateOf(false)

    /** The single GeckoView, set while the browser screen is composed. */
    var gecko: GeckoView? = null

    fun showBar() { barOffset = 0f }

    /** Drops every overlay, sheet and dialog so the browser is what shows. */
    fun closeAll() {
        screen = Screen.Browser
        menuOpen = false
        siteOpen = false
        finding = false
        reader = null
        answer = null
        if (be.syntaxya.lodica.engine.AiAgent.open) be.syntaxya.lodica.engine.AiAgent.minimized = true
        picker = null
        totpAsk = null
        preview = null
        editing = false
        showBar()
    }

    /** Back press inside the UI. Returns false when nothing was consumed. */
    fun back(): Boolean = when {
        Prompts.visible != null -> { Prompts.visible?.cancel(); true }
        reader != null -> { reader = null; true }
        answer != null -> { answer = null; true }
        be.syntaxya.lodica.engine.AiAgent.let { it.open && !it.minimized } -> { be.syntaxya.lodica.engine.AiAgent.minimized = true; true }
        picker != null -> { picker = null; true }
        totpAsk != null -> { totpAsk?.onPick?.invoke(null); totpAsk = null; true }
        preview != null -> { preview = null; true }
        menuOpen -> { menuOpen = false; true }
        siteOpen -> { siteOpen = false; true }
        qrOpen -> { qrOpen = false; true }
        finding -> { stopFind(); true }
        editing -> { editing = false; true }
        screen == Screen.Inbox && be.syntaxya.lodica.engine.Relay.selected != null -> { be.syntaxya.lodica.engine.Relay.selected = null; true }
        screen == Screen.Downloads -> { screen = Screen.Browser; true }
        screen == Screen.PcScreen -> { be.syntaxya.lodica.engine.PcRemote.stop(); screen = returnTo; true }
        screen == Screen.Passwords || screen == Screen.History || screen == Screen.Inbox || screen == Screen.Chats || screen == Screen.Room || screen == Screen.Notebook -> { screen = returnTo; true }
        screen != Screen.Browser -> { screen = Screen.Browser; true }
        else -> false
    }

    fun stopFind() {
        finding = false
        findQuery = ""
        findCount = ""
        be.syntaxya.lodica.tabs.TabManager.current?.session?.finder?.clear()
    }
}

data class Answer(val question: String, val text: String = "", val error: String? = null, val loading: Boolean = true)
