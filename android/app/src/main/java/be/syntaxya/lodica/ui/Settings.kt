package be.syntaxya.lodica.ui

import be.syntaxya.lodica.ui.theme.DlgDanger
import be.syntaxya.lodica.ui.theme.LodicaIcons
import be.syntaxya.lodica.ui.theme.DlgSecondary
import be.syntaxya.lodica.ui.theme.DlgPrimary
import be.syntaxya.lodica.ui.theme.IconTile
import android.text.format.DateUtils
import be.syntaxya.lodica.engine.Emojis
import be.syntaxya.lodica.engine.CustomTheme
import android.view.WindowManager
import android.net.Uri
import android.widget.Toast
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.animation.slideInHorizontally
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.ui.viewinterop.AndroidView
import org.mozilla.geckoview.GeckoView
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.fragment.app.FragmentActivity
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.mozilla.geckoview.StorageController
import be.syntaxya.lodica.engine.Notifier
import be.syntaxya.lodica.engine.ChatService
import be.syntaxya.lodica.engine.ScreenShare
import be.syntaxya.lodica.engine.ChromeImport
import be.syntaxya.lodica.engine.Chats
import be.syntaxya.lodica.engine.Engine
import be.syntaxya.lodica.engine.Diag
import be.syntaxya.lodica.engine.UpdateState
import be.syntaxya.lodica.engine.Updater
import be.syntaxya.lodica.engine.History
import be.syntaxya.lodica.engine.Language
import be.syntaxya.lodica.engine.LinkKey
import be.syntaxya.lodica.engine.PcTabs
import be.syntaxya.lodica.engine.Prefs
import be.syntaxya.lodica.engine.Mode
import be.syntaxya.lodica.engine.DarkMode
import be.syntaxya.lodica.engine.TestSession
import be.syntaxya.lodica.engine.Meter
import be.syntaxya.lodica.engine.UserAgent
import be.syntaxya.lodica.engine.Relay
import be.syntaxya.lodica.engine.SavedLogin
import be.syntaxya.lodica.engine.SearchEngine
import be.syntaxya.lodica.engine.Vault
import be.syntaxya.lodica.engine.Visit
import be.syntaxya.lodica.tabs.TabManager
import be.syntaxya.lodica.ui.theme.Amber
import be.syntaxya.lodica.ui.theme.ease
import be.syntaxya.lodica.ui.theme.MOTION_FAST
import be.syntaxya.lodica.ui.theme.OnAmber
import be.syntaxya.lodica.ui.theme.Coral
import be.syntaxya.lodica.ui.theme.Danger
import be.syntaxya.lodica.ui.theme.Graphite
import be.syntaxya.lodica.ui.theme.GraphiteHigh
import be.syntaxya.lodica.ui.theme.GraphiteRaised
import be.syntaxya.lodica.ui.theme.Mist
import be.syntaxya.lodica.ui.theme.Muted
import be.syntaxya.lodica.engine.Ai
import be.syntaxya.lodica.engine.Memory
import be.syntaxya.lodica.engine.SilentInstall
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.border
import androidx.compose.foundation.shape.CircleShape
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.horizontalScroll
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import kotlinx.coroutines.launch
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInParent
import be.syntaxya.lodica.ui.theme.Palettes
import be.syntaxya.lodica.ui.theme.ThemeChoices

/* ---------- Settings ---------- */

@Composable
fun SettingsScreen() {
    val ctx = LocalContext.current
    var confirm by remember { mutableStateOf<Confirm?>(null) }
    var permsVersion by remember { mutableStateOf(0) }
    var codeShown by remember { mutableStateOf<String?>(null) }
    var enterCode by remember { mutableStateOf(false) }
    var codeText by remember { mutableStateOf("") }
    var tab by Ui::settingsTab
    var find by rememberSaveable { mutableStateOf("") }
    // The query of the search a result was opened from: going back returns to those results instead of the plain list.
    var lastFind by rememberSaveable { mutableStateOf("") }
    // An empty but focused search field lists every setting; the grouped home only shows while the field is idle.
    var searchFocused by remember { mutableStateOf(false) }
    val finding = find.isNotBlank() || searchFocused
    val backToResults = { tab = -1; if (lastFind.isNotBlank()) { find = lastFind; lastFind = "" } }
    val scroll = Ui.settingsPageScroll
    val homeScroll = Ui.settingsHomeScroll
    LaunchedEffect(tab) { if (tab >= 0) searchFocused = false; if (tab < 0) Ui.settingsTarget = null; if (Ui.settingsTarget == null) scroll.scrollTo(0) }

    Column(Modifier.fillMaxSize().imePadding()) {
        androidx.activity.compose.BackHandler(enabled = Ui.screen == Screen.Settings && (tab >= 0 || finding)) { if (tab >= 0) backToResults() else { find = ""; searchFocused = false } }
        if (tab >= 0 && !finding) TopBar(SettingsTabs[tab]) { backToResults() }
        else {
            TopBar(if (!finding) "" else "Find") { if (finding) { find = ""; searchFocused = false } else Ui.screen = Screen.Browser }
            if (!finding) Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
                Kite(26.dp, tail = false)
                Spacer(Modifier.width(10.dp))
                Text("Settings", color = Mist, fontSize = 26.sp, fontWeight = FontWeight.SemiBold)
            }
            FilterField(find, "Find a setting", onFocus = { searchFocused = it }) { find = it }
        }
        if (finding) {
            val words = find.trim().lowercase().split(" ").filter { it.isNotEmpty() }
            val hits = SettingsIndex.filter { e -> words.all { w -> e.text.contains(w) } }
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 32.dp)) {
                if (hits.isEmpty()) Text("No setting matches", color = Muted, fontSize = 15.sp, modifier = Modifier.padding(20.dp))
                hits.forEach { e ->
                    Column(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { Ui.settingsTarget = e.title; lastFind = find; searchFocused = false; tab = e.tab; find = "" }.padding(horizontal = 20.dp, vertical = 8.dp), verticalArrangement = Arrangement.Center) {
                        Text(e.title, color = Mist, fontSize = 15.sp, fontWeight = FontWeight.Medium)
                        Text(SettingsTabs[e.tab], color = Muted, fontSize = 13.sp)
                    }
                }
            }
            return@Column
        }
        if (tab < 0) {
            Column(Modifier.fillMaxSize().verticalScroll(homeScroll).padding(bottom = 32.dp)) {
                SettingsGroups.forEach { (group, pages) ->
                    Section(group)
                    Column(Modifier.padding(horizontal = 16.dp).clip(RoundedCornerShape(20.dp)).background(GraphiteRaised).border(1.dp, GraphiteHigh, RoundedCornerShape(20.dp))) {
                        pages.forEachIndexed { n, i ->
                            if (n > 0) Box(Modifier.fillMaxWidth().height(1.dp).background(GraphiteHigh))
                            Row(Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { tab = i }.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                                RowTile(SettingsIcons[i])
                                Spacer(Modifier.width(14.dp))
                                Text(SettingsTabs[i], color = Mist, fontSize = 15.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
                                Icon(LodicaIcons.Chevron, null, tint = Muted)
                            }
                        }
                    }
                }
                Section("Danger zone")
                Column(Modifier.padding(horizontal = 16.dp).clip(RoundedCornerShape(20.dp)).background(GraphiteRaised).border(1.dp, Coral.copy(alpha = 0.5f), RoundedCornerShape(20.dp))) {
                    LinkRow("Clear history", Danger) {
                        confirm = Confirm("Clear history?", "Every visited page is removed from this device.") { History.clear() }
                    }
                    Box(Modifier.fillMaxWidth().height(1.dp).background(GraphiteHigh))
                    LinkRow("Clear suggestions", Danger) {
                        confirm = Confirm("Clear suggestions?", "Past searches and visit counts are removed from this device.") { History.clearSuggestions() }
                    }
                    Box(Modifier.fillMaxWidth().height(1.dp).background(GraphiteHigh))
                    LinkRow("Clear site data", Danger) {
                        confirm = Confirm("Clear site data?", "Cookies, cache and storage for all sites. You will be logged out everywhere.") {
                            Engine.runtime(ctx).storageController.clearData(StorageController.ClearFlags.ALL)
                        }
                    }
                }
            }
            return@Column
        }
        Column(Modifier.fillMaxSize().verticalScroll(scroll).padding(bottom = 32.dp)) {
            AnimatedContent(
                tab,
                transitionSpec = { (slideInHorizontally(ease()) { it / 6 } + fadeIn(ease())) togetherWith fadeOut(ease(MOTION_FAST)) },
                contentAlignment = Alignment.TopStart, label = "settingsTab",
            ) { page ->
            Column(Modifier.fillMaxWidth()) {
            when (page) {
                0 -> {
            if (!Relay.available) LinkRow("Set up your server (hidden email, tab sharing, Lodica Search)") { Ui.screen = Screen.Browser; Relay.reopenSetup() }
            Section("Search")
            EnginePicker("Search engine", Prefs.search, SearchEngine.entries) {
                Prefs.updateSearch(it)
                // Lodica Search needs a server: walk the user through linking one.
                if (it == SearchEngine.LODICA && !Relay.available) { Ui.screen = Screen.Browser; Relay.reopenSetup() }
            }
            if (Relay.available) EnginePicker("Fallback search engine", Prefs.searchFallback, SearchEngine.entries.filter { it != SearchEngine.LODICA }) { Prefs.updateSearchFallback(it) }
            SwitchRow("Lodica keyword", "Typing lodica opens the Lodica project page instead of searching. A word you added yourself for lodica still wins", Prefs.lodicaKeyword) { Prefs.updateLodicaKeyword(it) }
            SwitchRow("Open the site you visit most (experimental)", "Typing one word that names a site you visit, like amazon, opens the one you use most (amazon.de) instead of searching. Needs a few visits first", Prefs.sitePreference) { Prefs.updateSitePreference(it) }
            DnsSection(wordsOnly = true)
            Section("Address bar suggestions")
            SwitchRow("Autocorrect in address bar", "Keyboard corrects and suggests words while you type a search. Off keeps URLs untouched", Prefs.autoCorrect) { Prefs.updateAutoCorrect(it) }
            SwitchRow("Suggest from history", "Address bar offers visited pages and past searches. Stays on this device", Prefs.historySuggest) { Prefs.updateHistorySuggest(it) }
            LinkRow("Clear suggestions", Danger) {
                confirm = Confirm("Clear suggestions?", "Past searches and visit counts are removed from this device.") { History.clearSuggestions() }
            }


                }
                1 -> {
                    Section("Browsing")
            SwitchRow("Show original domain after redirects", "Address bar shows the site you started from, not the one you were sent to. Lock and security always use the real site", Prefs.showRedirectOrigin) { Prefs.updateShowRedirectOrigin(it) }
            LanguagePicker()
            ModePicker()
            QualityPicker()
            SwitchRow("Smoother scrolling", "Faster page drawing. Takes effect after you restart the browser", Prefs.fastRender) { Prefs.updateFastRender(it) }
            TiltRotateSection()
                    Section("Domain redirects")
                    DnsSection()
                }
                2 -> {
            Section("AI")
            AiSection()
            SwitchRow("Google AI overview", "Answer questions with the AI overview on a Google search instead of your own AI. Used automatically when no AI is linked", Prefs.googleOverview) { Prefs.updateGoogleOverview(it) }
            LinkRow("AI chats (${Chats.list.size})") { Ui.go(Screen.Chats) }
            Section("Emoji keyboard")
            EmojiKeyboardSection()
                }
                8 -> {
            Section("Data")
            DataMeter()
            ChromeImportSection()

            Section("Web apps")
            SilentInstallSection()

            Section("Extensions")
            ExtensionsSection()

                }
                3 -> {
                    Section("Theme")
                    ThemePicker()
                    Section("Page colours")
            DarkModeCard()
            Spacer(Modifier.height(8.dp))
            SwitchRow("Fit desktop sites to the phone", "Reflow pages built for desktop so they fit the screen and work like a mobile site. Use Desktop site in the tab menu to see the original", Prefs.mobileFit) { Prefs.updateMobileFit(it) }
            SwitchRow("Match Google to the theme", "Colour Google Search with the Lodica theme", Prefs.googleTheme) { Prefs.updateGoogleTheme(it) }
                }
                4 -> {
                    Section("Search widget")
                    WidgetEditor()
                    Section("Background")
                    StartBackgroundSettings()
                    Section("Shortcuts")
                    SwitchRow("Show most visited sites", "Fill the start page with the sites you open most, next to your own shortcuts", Prefs.quickAuto) { Prefs.updateQuickAuto(it) }
                    SwitchRow("Show shortcut names", "Show the site name under each shortcut circle", Prefs.shortcutNames) { Prefs.updateShortcutNames(it) }
                    Section("Notes")
                    SwitchRow("Show notes", "Show your newest Notebook notes on the start page", Prefs.startNotes) { Prefs.updateStartNotes(it) }
                    PlacePicker("Notes position", Prefs.notesPos) { Prefs.updateNotesPos(it) }
                    NotesBookPicker()
                    Section("Smartschool planner")
                    SwitchRow("Show planner", "Show your Smartschool planner on the start page", Prefs.startPlanner) { Prefs.updateStartPlanner(it) }
                    PlannerSetting()
                    SwitchRow("Colour tasks and tests", "Huistaak, Meebrengen and Afwerkingsopdracht in yellow, Toets in red", Prefs.plannerColors) { Prefs.updatePlannerColors(it) }
                    PlannerTextSetting(
                        "Time zone for the planner. Empty is Brussels, \"local\" is this device.", "Europe/Brussels", true, Prefs.plannerTz,
                    ) { Prefs.updatePlannerTz(it) }
                    PlannerTextSetting(
                        "Subject per time slot, one per line like \"Mon 08:30-09:20 Maths\". Without a day it counts every day. It replaces the lessons in that slot, tasks and tests stay.",
                        "Mon 08:30-09:20 Maths", false, Prefs.plannerSlots,
                    ) { Prefs.updatePlannerSlots(it) }
                    PlacePicker("Planner position", Prefs.plannerPos) { Prefs.updatePlannerPos(it) }
                    PlannerWidgetSetting()
                }
                5 -> {
            Section("Tabs")
            SwitchRow("Desktop sites", "Request desktop pages in new tabs", Prefs.desktopDefault) { Prefs.updateDesktopDefault(it) }
            SwitchRow("Swipe the address bar to change tab", "Swipe left or right on the URL pill", Prefs.gestureSwipeTabs) { Prefs.updateGestureSwipeTabs(it) }
            SwitchRow("Hide bars on scroll", "Scrolling down tucks the toolbar away, scrolling up brings it back", Prefs.gestureBarHide) { Prefs.updateGestureBarHide(it) }
                    Text(
                "Auto-archive tabs unused for", color = Muted, fontSize = 13.sp,
                modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
            )
            Row(Modifier.padding(horizontal = 16.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(0 to "Never", 7 to "7 days", 14 to "14 days", 30 to "30 days").forEach { (d, label) ->
                    Chip(label, Prefs.autoArchiveDays == d) { Prefs.updateAutoArchiveDays(d) }
                }
            }
            Spacer(Modifier.height(8.dp))
                }
                7 -> {
                    Section("VPN")
                    VpnSection()
                    Section("Mode")
            ModeRows(Prefs.mode) { Prefs.updateMode(it) }

                    Section("Blocking")
            SwitchRow("Reject cookie banners", "Click \"Reject all\" or hide consent pop-ups", Prefs.cookieReject) { Prefs.updateCookieReject(it) }
            SwitchRow("Smartschool: sign in with Microsoft", "Click \"Microsoft\" on the Smartschool login page when you are already signed in to Microsoft. No password is stored", Prefs.smartschoolMs) { Prefs.updateSmartschoolMs(it) }

                    Section("Connections")
            SwitchRow("HTTPS-only", "Upgrade every connection, warn on plain HTTP", Prefs.httpsOnly) { Prefs.updateHttpsOnly(it) }
            if (Relay.available) SwitchRow("Route through VPS", "Send browsing through your server's tunnel. Logins and payments stay direct", Prefs.routeVps) {
                Prefs.updateRouteVps(it)
            }

                    Section("Spelling")
            SwitchRow("Spell check", "Long-press a misspelled word to see corrections", Prefs.spell) { Prefs.updateSpell(it) }
            if (Prefs.spell) {
                SwitchRow("Auto-correct", "Fix words as you type. Backspace undoes a fix", Prefs.spellAuto) { Prefs.updateSpellAuto(it) }
                val langs = listOf("en" to "English", "nl" to "Nederlands", "de" to "Deutsch", "fr" to "Français", "es" to "Español", "it" to "Italiano", "pt" to "Português", "sv" to "Svenska", "da" to "Dansk", "pl" to "Polski")
                Text("Languages to check and correct. Tap to turn on or off", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp))
                for (row in langs.chunked(3)) {
                    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        for ((code, name) in row) {
                            val on = code in Prefs.spellLangs
                            Text(
                                name,
                                color = if (on) androidx.compose.material3.MaterialTheme.colorScheme.onPrimary else androidx.compose.material3.MaterialTheme.colorScheme.onSurface,
                                modifier = Modifier
                                    .background(if (on) androidx.compose.material3.MaterialTheme.colorScheme.primary else androidx.compose.material3.MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(16.dp))
                                    .clickable { Prefs.toggleSpellLang(code) }
                                    .padding(horizontal = 12.dp, vertical = 6.dp),
                            )
                        }
                    }
                }
            }

                }
                6 -> {
                    StatusCard(LodicaIcons.Shield, if (Engine.ublock != null) "Protection is on" else "Protection is off",
                        if (Engine.ublock != null) "Trackers and ads are blocked on every site you have not trusted."
                        else if (Prefs.mode == Mode.FAST) "Fast mode: standard tracking protection, no ad blocker." else "The blocker is not loaded.")
                    Section("Passwords")
            LinkRow("Passwords") { Ui.go(Screen.Passwords) }
                    val pinAct = LocalContext.current as FragmentActivity
                    SwitchRow("Use PIN and phone for passwords", "Viewing passwords asks for your screen lock or fingerprint. Changing this asks again", Prefs.pinPhonePasswords) { on ->
                        if (!Biometric.available(pinAct)) return@SwitchRow
                        Biometric.unlock(pinAct, "Change password protection", onOk = { Prefs.updatePinPhonePasswords(on) })
                    }
                    Section("History & site data")
            LinkRow("History") { Ui.go(Screen.History) }
            LinkRow("Clear history", Danger) {
                confirm = Confirm("Clear history?", "Every visited page is removed from this device.") { History.clear() }
            }
            SitePermsSection(permsVersion) { permsVersion++ }
            LinkRow("Reset site permissions") {
                Prompts.clearSitePermissions()
                permsVersion++
                Toast.makeText(ctx, "Site permissions reset", Toast.LENGTH_SHORT).show()
            }
            LinkRow("Clear site data", Danger) {
                confirm = Confirm("Clear site data?", "Cookies, cache and storage for all sites. You will be logged out everywhere.") {
                    Engine.runtime(ctx).storageController.clearData(StorageController.ClearFlags.ALL)
                    Toast.makeText(ctx, "Site data cleared", Toast.LENGTH_SHORT).show()
                }
            }

                }
                9 -> ControlsSection()
                12 -> {
                    Section("Saved data")
                    SavedDataSection()
                    Section("Browser identity")
            AgentPicker()
                    Section("Authenticator")
                    AuthenticatorSection()
                    Section("Backup")
                    be.syntaxya.lodica.ui.VaultBackupSection()

                }
                10 -> {
            if (!Relay.available) LinkRow("No server linked. Set one up") { Ui.screen = Screen.Browser; Relay.reopenSetup() }
            if (Relay.available) {
                Section("Linked devices")
                androidx.compose.runtime.LaunchedEffect(Unit) {
                    be.syntaxya.lodica.engine.LinkedDevices.init(ctx)
                    kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.IO) {
                        be.syntaxya.lodica.engine.LinkedDevices.refresh()
                    }
                }
                @Suppress("UNUSED_VARIABLE") val linkedRevision by be.syntaxya.lodica.engine.LinkedDevices.revision
                Text("Remote control devices", color = Mist, fontSize = 15.sp, modifier = Modifier.padding(start = 20.dp, top = 4.dp))
                Text("This phone: ${be.syntaxya.lodica.engine.LinkedDevices.name()} (${be.syntaxya.lodica.engine.LinkedDevices.id().take(8)})", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp))
                if (be.syntaxya.lodica.engine.LinkedDevices.devices.isEmpty()) {
                    Text("Link a PC with the code below, then it appears here", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp))
                } else be.syntaxya.lodica.engine.LinkedDevices.devices.forEach { dev ->
                    Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("${dev.name} (${dev.platform})${if (dev.online) " • online" else " • offline"}", color = Mist, fontSize = 13.sp, modifier = Modifier.weight(1f))
                    }
                }
                SwitchRow("Tabs on PC", "Open tabs on an encrypted page you can read on a computer", PcTabs.enabled) { PcTabs.toggle(it) }
                val link = PcTabs.link
                if (!PcTabs.enabled) TextButton(onClick = { codeText = ""; enterCode = true }, modifier = Modifier.padding(horizontal = 12.dp)) { Text("Enter link code", color = Amber) }
                if (PcTabs.enabled && link != null) {
                    Row(Modifier.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        TextButton(onClick = {
                            confirm = Confirm("Reset link?", "The current link stops working. A new one is made.", "Reset") { PcTabs.reset() }
                        }) { Text("Reset link", color = Coral) }
                    }
                    Text(
                        "Tabs sync both ways. Use Show link code here and Enter link code on your other device.",
                        color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp),
                    )
                    Row(Modifier.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        TextButton(onClick = { codeText = ""; enterCode = true }) { Text("Enter link code", color = Amber) }
                        TextButton(onClick = { PcTabs.refresh() }) { Text("Refresh", color = Amber) }
                    }
                    Row(Modifier.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        TextButton(onClick = {
                            PcTabs.makeCode { c ->
                                if (c == null) Toast.makeText(ctx, "Could not get a code", Toast.LENGTH_SHORT).show() else codeShown = c
                            }
                        }) { Text("Show link code", color = Amber) }
                    }
                    Text("What to share", color = Mist, fontSize = 15.sp, modifier = Modifier.padding(start = 20.dp, top = 12.dp))
                    Text("Switch on what this device sends to the linked device and takes in from it", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp))
                    listOf(
                        Triple("tabs", "Open tabs", "Shown in Settings on the other device"),
                        Triple("history", "History", "Pages you visit appear on the other device too"),
                        Triple("totp", "Authenticator keys", "Both devices end up with all of them"),
                        Triple("passwords", "Passwords", "Both devices end up with all of them"),
                        Triple("bluetooth", "Bluetooth devices", "The names of paired devices, shown on the other device"),
                        Triple("shortcuts", "Start page shortcuts", "The tiles under the search bar"),
                        Triple("settings", "Settings and themes", "Look, language, search and blocking choices. Not links or keys"),
                        Triple("sites", "Site lists", "Sites you allowed, sites that go direct, sites without the hidden-email button"),
                        Triple("character", "Chat character", "Your server chat character, so it looks the same on both devices"),
                        Triple("notes", "Notes", "Your notebook, kept on your devices and never on the server"),
                    ).forEach { (id, label, note) ->
                        val locked = (id == "totp" || id == "passwords") && !LinkKey.hasKey
                        SwitchRow(label, if (locked) "$note. Link with a code first to get the link key" else if (id == "totp" || id == "passwords") "$note. Protected by the link key" else note, PcTabs.linkShare[id] == true) { PcTabs.updateShare(id, it) }
                    }
                    Text("Theme comes from", color = Mist, fontSize = 15.sp, modifier = Modifier.padding(start = 20.dp, top = 8.dp))
                    Row(Modifier.padding(horizontal = 20.dp, vertical = 4.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        listOf("newest" to "Newest change", "this" to "This device", "other" to "Other device").forEach { (id, label) ->
                            FilterChip(selected = PcTabs.themeFrom == id, onClick = { PcTabs.updateThemeFrom(id) }, label = { Text(label, fontSize = 12.sp) })
                        }
                    }
                    if (PcTabs.remoteBluetooth.isNotEmpty()) {
                        Text("Bluetooth devices on the other device", color = Mist, fontSize = 15.sp, modifier = Modifier.padding(start = 20.dp, top = 8.dp))
                        Text(PcTabs.remoteBluetooth.joinToString(", "), color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp))
                    }
                    if (PcTabs.keyDiffers) {
                        Text("The link key differs from the other device", color = Mist, fontSize = 15.sp, modifier = Modifier.padding(start = 20.dp, top = 8.dp))
                        Text(
                            "This device has a different link key" + (PcTabs.otherKeyId?.let { " (the other device has key $it)" } ?: "") +
                                ". Get the key from the other device to share passwords and keys",
                            color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp),
                        )
                    } else if (PcTabs.keyMissing) {
                        Text("The other device shares passwords or keys", color = Mist, fontSize = 15.sp, modifier = Modifier.padding(start = 20.dp, top = 8.dp))
                        Text("Get the link key from the other device to receive them", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp))
                    }
                    Text("Link key", color = Mist, fontSize = 15.sp, modifier = Modifier.padding(start = 20.dp, top = 8.dp))
                    Text(
                        if (LinkKey.hasKey) "This device has link key ${LinkKey.keyId() ?: ""}. Both devices show the same number when they share it"
                        else "No key on this device yet. Get it from the other device",
                        color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp),
                    )
                    if (!LinkKey.hasKey || PcTabs.keyMissing || PcTabs.keyDiffers) TextButton(onClick = {
                        if (!PcTabs.askKey()) Toast.makeText(ctx, "Link with the other device first", Toast.LENGTH_SHORT).show()
                    }, modifier = Modifier.padding(horizontal = 12.dp)) { Text("Get key from the other device", color = Amber) }
                    if (LinkKey.hasKey) TextButton(onClick = {
                        confirm = Confirm("Forget the link key?", "Passwords, authenticator keys and Wi-Fi passwords stop syncing until you get the key again.", "Forget") { PcTabs.forgetKey() }
                    }, modifier = Modifier.padding(horizontal = 12.dp)) { Text("Forget key", color = Coral) }
                    SwitchRow("Allow control from desktop", "The linked desktop can open, focus, close and reload tabs here", PcTabs.allowControl) { PcTabs.updateAllowControl(it) }
                    PcTabs.status?.let {
                        Text(it, color = Coral, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp))
                    }
                    if (PcTabs.remote.isNotEmpty()) {
                        Text(
                            "Tabs from your other device", color = Muted, fontSize = 13.sp,
                            modifier = Modifier.padding(start = 20.dp, top = 8.dp, bottom = 2.dp),
                        )
                        PcTabs.remote.take(40).forEach { t ->
                            // Linked tab titles and URLs are untrusted relay data: validate before a Gecko session is created.
                            val url = PcTabs.safeUrl(t.url)
                            val openable = url.isNotEmpty()
                            Column(
                                Modifier.fillMaxWidth()
                                    .clickable {
                                        if (!openable) {
                                            Toast.makeText(ctx, "That tab has an invalid address", Toast.LENGTH_SHORT).show()
                                            return@clickable
                                        }
                                        // open() adds the tab before select() creates its session. Roll back that half-open tab.
                                        val before = TabManager.tabs.toList()
                                        val previous = TabManager.current
                                        val failed = runCatching { TabManager.open(url); Ui.screen = Screen.Browser }.isFailure
                                        if (failed) {
                                            val stray = TabManager.tabs.firstOrNull { it !in before }
                                            if (stray != null) TabManager.close(stray)
                                            else if (previous != null && previous in TabManager.tabs) runCatching { TabManager.select(previous) }
                                            Toast.makeText(ctx, "Could not open that tab", Toast.LENGTH_SHORT).show()
                                        }
                                    }
                                    .padding(horizontal = 20.dp, vertical = 6.dp),
                            ) {
                                Text(t.title.ifBlank { t.url }, color = Mist, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(t.url, color = Muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                    }
                }
            }
                }
                11 -> {
                    Section("Server")
                    if (!Relay.available) {
                        StatusCard(LodicaIcons.Globe, "No server linked", "Set one up for hidden email, tab sharing and Lodica Search.")
                    } else {
                        StatusCard(LodicaIcons.Globe, "lodica.${Relay.DOMAIN}", if (Relay.up) "Connected" else "Not reachable right now", ok = Relay.up)
                        androidx.compose.runtime.LaunchedEffect(Unit) { Relay.refreshServerUpdate() }
                        var askServer by remember { mutableStateOf(true) }
                        Relay.serverUpdate?.let { u ->
                            if (askServer && u.newer && !u.pending && !u.failed && !u.expired) AlertDialog(
                                onDismissRequest = { askServer = false },
                                title = { androidx.compose.material3.Text("Update the server too?") },
                                text = { androidx.compose.material3.Text("Your server runs ${u.current}. ${u.latest} is available.") },
                                confirmButton = { androidx.compose.material3.TextButton(onClick = { askServer = false; Relay.refreshServerUpdate(install = true) }) { androidx.compose.material3.Text("Update server") } },
                                dismissButton = { androidx.compose.material3.TextButton(onClick = { askServer = false }) { androidx.compose.material3.Text("Not now") } },
                            )
                            when {
                                u.failed -> LinkRow("Server update check failed — check again", color = Danger) { Relay.refreshServerUpdate() }
                                u.expired -> LinkRow("Server update did not finish (running ${u.current}) — check again", color = Danger) { Relay.refreshServerUpdate() }
                                u.pending && !u.newer -> LinkRow("Server version ${u.current} — check again") { Relay.refreshServerUpdate() }
                                u.pending -> InfoRow("Server update", "Updating ${u.current} to ${u.latest}. The server restarts in a few seconds")
                                u.newer -> LinkRow("Update server (${u.current} to ${u.latest})") { Relay.refreshServerUpdate(install = true) }
                                else -> LinkRow("Server version ${u.current} — check again") { Relay.refreshServerUpdate() }
                            }
                        }
                        LinkRow("Inbox") { Ui.go(Screen.Inbox) }
                        LinkRow("Disconnect server") { Relay.disconnect() }
                        Section("Chat")
                        LinkRow("Server chat") { Ui.go(Screen.Room) }
                SwitchRow("Instant chat messages", "Keeps a quiet connection open so messages arrive right away. Shows a small ongoing notification", Prefs.liveChat) {
                    Prefs.updateLiveChat(it); if (it) ChatService.start(ctx) else ChatService.stop(ctx)
                }
                if (!Notifier.enabled(ctx)) LinkRow("Notifications are off: open system settings") {
                    runCatching { ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(android.provider.Settings.EXTRA_APP_PACKAGE, ctx.packageName).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) }
                } else LinkRow("Send a test notification") { Notifier.test(ctx) }
                if (Prefs.liveChat && !ChatService.ignoringBattery(ctx)) LinkRow("Allow background use (battery)") { runCatching { ctx.startActivity(ChatService.batteryIntent(ctx)) } }
                        var sharing by remember { mutableStateOf(ScreenShare.running) }
                        val consent = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
                            val grant = r.data
                            if (r.resultCode == android.app.Activity.RESULT_OK && grant != null) { ScreenShare.start(ctx, r.resultCode, grant); sharing = true }
                        }
                        val targetPcs = be.syntaxya.lodica.engine.LinkedDevices.devices.filter { it.platform == "desktop" }
                        if (targetPcs.isNotEmpty()) {
                            Text("Show phone screen on", color = Mist, fontSize = 13.sp, modifier = Modifier.padding(start = 20.dp, top = 8.dp))
                            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 4.dp).horizontalScroll(rememberScrollState())) {
                                targetPcs.forEach { pc ->
                                    FilterChip(selected = pc.id == be.syntaxya.lodica.engine.LinkedDevices.target("desktop"), onClick = {
                                        be.syntaxya.lodica.engine.LinkedDevices.setTarget("desktop", pc.id)
                                    }, label = { Text(pc.name + if (pc.online) "" else " (offline)", fontSize = 12.sp, maxLines = 1) }, modifier = Modifier.padding(end = 4.dp))
                                }
                            }
                        }
                        SwitchRow("Share phone screen", "Shows this screen in the browser on your computer, for example to play a phone game there. Needs your OK each time and shows an ongoing notification", sharing) {
                            if (it) runCatching { consent.launch(ScreenShare.consentIntent(ctx)) } else { ScreenShare.stop(ctx); sharing = false }
                        }
                        LinkRow(if (be.syntaxya.lodica.engine.RemoteControl.enabled) "Browser control is on" else "Allow control from the browser") {
                            runCatching { ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)) }
                        }
                        Section("Hidden email")
                        SwitchRow("Hidden email", "Offer a private address on your own domain on sign-up forms", Prefs.dummyLogin) { Prefs.updateDummyLogin(it) }
                    }
                    LinkRow("Run server setup") { Ui.screen = Screen.Browser; Relay.reopenSetup() }
                }
                else -> {
            Section("Version")
            val version = remember {
                runCatching { ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName }.getOrNull() ?: "?"
            }
            var verTaps by remember { mutableIntStateOf(0) }
            Box(Modifier.clickable { if (!Prefs.testUnlocked && ++verTaps >= 7) Prefs.unlockTest() }) { InfoRow("Lodica", version) }
            InfoRow("uBlock Origin", Engine.ublock?.metaData?.version ?: if (Prefs.mode == Mode.FAST) "off in Fast mode" else if (Engine.ublockFailed) "not loaded" else "loading…")
            InfoRow("Engine", "GeckoView")
            var diagTaps by remember { mutableIntStateOf(0) }
            Box(Modifier.clickable { diagTaps++ }) { InfoRow("Build", android.os.Build.MODEL + ", Android " + android.os.Build.VERSION.RELEASE) }
            if (diagTaps >= 5) {
                InfoRow("GPU", remember { Diag.gpu() })
                InfoRow("Render path", if (Prefs.fastRender) "SurfaceView" else "TextureView")
                SwitchRow("Frame time overlay", "Shows fps and slow frames on pages", Diag.overlay) { Diag.enableOverlay(it) }
            }
            var notes by remember { mutableStateOf(false) }
            LinkRow("Take the tour") { Ui.screen = Screen.Browser; Ui.tourOpen = true }
            LinkRow("What's new") { notes = true }
            if (notes) {
                val text = remember {
                    runCatching { ctx.assets.open("PATCH_NOTES.md").bufferedReader().readText() }
                        .getOrDefault("No patch notes found.")
                }
                AlertDialog(
                    onDismissRequest = { notes = false },
                    containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
                    title = { Text("What's new") },
                    text = {
                        Column(Modifier.verticalScroll(rememberScrollState())) {
                            Text(text.replace(Regex("(?m)^#+ "), "").replace("**", ""), fontSize = 13.sp)
                        }
                    },
                    confirmButton = { DlgPrimary(onClick = { notes = false }) { Text("Close") } },
                )
            }
            val upd = Updater.state
            when (upd) {
                is UpdateState.Idle -> LinkRow("Check for updates") { Updater.check(ctx) }
                is UpdateState.Checking -> InfoRow("Updates", "Checking…")
                is UpdateState.Latest -> LinkRow("Up to date (${upd.version}) — check again") { Updater.check(ctx) }
                is UpdateState.Available -> {
                    LinkRow("Download ${upd.info.version} (${upd.info.size / 1_048_576} MB)", color = Amber) { Updater.download(ctx) }
                    LinkRow("Check again for a newer version") { Updater.check(ctx) }
                }
                is UpdateState.Downloading -> LinkRow(
                    "Downloading ${if (upd.info.size > 0) upd.received * 100 / upd.info.size else 0}% — tap to cancel",
                ) { Updater.cancel() }
                is UpdateState.Ready -> LinkRow("Install ${upd.info.version}", color = Amber) { Updater.install(ctx) }
                is UpdateState.Failed -> LinkRow("${upd.message} — retry") { Updater.check(ctx) }
            }
            var older by remember { mutableStateOf(false) }
            var support by remember { mutableStateOf(false) }
            var testCodeAsk by remember { mutableStateOf(false) }
            var testCodeText by remember { mutableStateOf("") }
            var testCodeErr by remember { mutableStateOf("") }
            if (Prefs.testUnlocked) SwitchRow("Let support connect for testing", "Off by default. Support can test this app with a code you read out, only inside Lodica, never the vault, passwords or files. Your settings are saved first and put back after. A red bar shows while it runs and you can stop it any time. Ends by itself after 15 minutes", Prefs.remoteTest) {
                if (it) { testCodeText = ""; testCodeErr = ""; testCodeAsk = true }
                else { Prefs.updateRemoteTest(false); TestSession.stop(ctx) }
            }
            if (testCodeAsk) {
                AlertDialog(
                    onDismissRequest = { testCodeAsk = false },
                    containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
                    title = { Text("Support code") },
                    text = {
                        Column {
                            Text("Ask support for the code. It is checked with your server.", fontSize = 13.sp)
                            OutlinedTextField(
                                testCodeText, { testCodeText = it.take(200) },
                                Modifier.fillMaxWidth().padding(top = 8.dp),
                                singleLine = true,
                                visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
                                    focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
                                ),
                            )
                            if (testCodeErr.isNotBlank()) Text(testCodeErr, color = Coral, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp))
                        }
                    },
                    confirmButton = {
                        DlgPrimary(onClick = {
                            TestSession.unlock(ctx, testCodeText) { e -> if (e == null) testCodeAsk = false else testCodeErr = e }
                        }) { Text("Turn on") }
                    },
                    dismissButton = { DlgSecondary(onClick = { testCodeAsk = false }) { Text("Cancel") } },
                )
            }
            if (Prefs.testUnlocked && Prefs.remoteTest) {
                var err by remember { mutableStateOf("") }
                if (TestSession.state == "off") LinkRow("Start a test session") { TestSession.start(ctx) { err = it ?: "" } }
                else LinkRow("Stop test session", color = Danger) { TestSession.stop(ctx) }
                if (TestSession.state != "off") Text("Code: ${TestSession.code}", color = Amber, fontSize = 20.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
                val msg = err.ifBlank { TestSession.note }
                if (msg.isNotBlank()) Text(msg, color = Muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp))
            }
            LinkRow("Contact support") { support = true }
            if (support) SupportDialog { support = false }
            LinkRow("Go back to an older version") { older = true; Updater.loadVersions() }
            if (older) {
                AlertDialog(
                    onDismissRequest = { older = false },
                    confirmButton = { DlgPrimary(onClick = { older = false }) { Text("Close") } },
                    title = { Text("Older versions") },
                    text = {
                        val list = Updater.versions
                        Column(Modifier.verticalScroll(rememberScrollState())) {
                            Text("Android may refuse an older version while a newer one is installed. If so, uninstall first. Your data stays only if the install succeeds over the top.", fontSize = 12.sp, color = Muted)
                            if (list == null) Text("Loading…", Modifier.padding(top = 8.dp))
                            else if (list.isEmpty()) Text("No versions found. Check your connection.", Modifier.padding(top = 8.dp))
                            else list.forEach { t -> LinkRow(t) { older = false; Updater.pickVersion(ctx, t) } }
                        }
                    },
                )
            }
            Spacer(Modifier.height(24.dp))
            if (Prefs.betaUnlocked) {
                SwitchRow("Beta tester", "Get new features early from pre-releases. They may be unstable", Prefs.betaEnabled) { Prefs.updateBetaEnabled(it); Updater.reset() }
            }
            var taps by remember { mutableStateOf(0) }
            Box(
                Modifier.fillMaxWidth().clickable(interactionSource = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }, indication = null) {
                    if (!Prefs.betaUnlocked && ++taps >= 7) {
                        Prefs.unlockBeta(); Updater.reset()
                        android.widget.Toast.makeText(ctx, "Beta tester mode unlocked", android.widget.Toast.LENGTH_SHORT).show()
                    }
                },
                contentAlignment = Alignment.Center,
            ) { Kite(40.dp) }
                }
            }
            }
            }
        }
    }
    confirm?.let { c -> ConfirmDialog(c) { confirm = null } }
    codeShown?.let { c ->
        AlertDialog(
            onDismissRequest = { codeShown = null },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            icon = { IconTile(LodicaIcons.Phone, 48) },
            title = { Text("Link code") },
            text = {
                Column {
                    Text(c, color = Amber, fontSize = 32.sp, fontFamily = FontFamily.Monospace, letterSpacing = 4.sp)
                    Text("Expires in 10 minutes. Enter this code on your other device. It works once.", fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp))
                }
            },
            confirmButton = { DlgPrimary(onClick = { codeShown = null }) { Text("Done") } },
        )
    }
    if (enterCode) {
        AlertDialog(
            onDismissRequest = { enterCode = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Enter link code") },
            text = {
                Column {
                    Text("Type the 6 character code shown on your other Lodica. This also turns on Tabs on PC.", fontSize = 13.sp)
                    OutlinedTextField(
                        codeText, { codeText = it.take(6).uppercase() },
                        Modifier.fillMaxWidth().padding(top = 8.dp),
                        singleLine = true,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
                            focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
                        ),
                    )
                }
            },
            confirmButton = {
                DlgPrimary(onClick = {
                    enterCode = false
                    PcTabs.redeemCode(codeText) { ok ->
                        Toast.makeText(ctx, if (ok) "Linked" else "Code not valid or expired", Toast.LENGTH_SHORT).show()
                    }
                }) { Text("Link") }
            },
            dismissButton = { DlgSecondary(onClick = { enterCode = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun EmojiKeyboardSection() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var gen by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val bytes = withContext(Dispatchers.IO) { runCatching { ctx.contentResolver.openInputStream(uri)?.use { it.readBytes() } }.getOrNull() }
            val name = uri.lastPathSegment?.substringAfterLast('/')?.substringBeforeLast('.') ?: "emoji"
            val ok = bytes != null && withContext(Dispatchers.IO) { Emojis.addFromBytes(name, bytes) } != null
            if (!ok) Toast.makeText(ctx, "Could not read that image", Toast.LENGTH_SHORT).show()
        }
    }
    val imm = ctx.getSystemService(android.content.Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager
    val enabled = imm.enabledInputMethodList.any { it.packageName == ctx.packageName }
    InfoRow("Lodica Keyboard", if (enabled) "Enabled" else "Off")
    LinkRow(if (enabled) "Switch keyboard" else "Enable Lodica Keyboard", if (enabled) Mist else Amber) {
        if (enabled) imm.showInputMethodPicker()
        else runCatching {
            ctx.startActivity(android.content.Intent(android.provider.Settings.ACTION_INPUT_METHOD_SETTINGS).addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }
    LinkRow("Sync server emojis") {
        if (!Relay.available) Toast.makeText(ctx, "No server linked", Toast.LENGTH_SHORT).show()
        else { Emojis.syncNow(); Toast.makeText(ctx, "Syncing emojis", Toast.LENGTH_SHORT).show() }
    }
    var textSizing by remember { mutableStateOf(false) }
    LinkRow("Chat text size: ${Prefs.chatScale}%") { textSizing = true }
    if (textSizing) {
        var pct by remember { mutableStateOf(Prefs.chatScale.toString()) }
        val n = pct.toIntOrNull()
        AlertDialog(
            onDismissRequest = { textSizing = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Chat text size") },
            text = {
                OutlinedTextField(
                    pct, { pct = it.filter(Char::isDigit).take(3) }, Modifier.fillMaxWidth(), singleLine = true,
                    label = { Text("Percent, 80 to 250", color = Muted) },
                    keyboardOptions = KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number),
                    colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber),
                )
            },
            confirmButton = { DlgPrimary({ if (n != null && n in 80..250) { Prefs.updateChatScale(n); textSizing = false } }) { Text("Save") } },
            dismissButton = { DlgSecondary({ textSizing = false }) { Text("Cancel") } },
        )
    }
    var sizing by remember { mutableStateOf(false) }
    LinkRow("Emoji size in chat: ${Emojis.scale}%") { sizing = true }
    if (sizing) {
        var pct by remember { mutableStateOf(Emojis.scale.toString()) }
        val n = pct.toIntOrNull()
        AlertDialog(
            onDismissRequest = { sizing = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Emoji size") },
            text = {
                OutlinedTextField(
                    pct, { pct = it.filter(Char::isDigit).take(3) }, Modifier.fillMaxWidth(), singleLine = true,
                    label = { Text("Percent, 50 to 400", color = Muted) },
                    keyboardOptions = KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number),
                    colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber),
                )
            },
            confirmButton = { DlgPrimary({ if (n != null && n in 50..400) { Emojis.changeScale(n); sizing = false } }) { Text("Save") } },
            dismissButton = { DlgSecondary({ sizing = false }) { Text("Cancel") } },
        )
    }
    LinkRow("Import emoji from image") { pick.launch("image/*") }
    LinkRow(if (busy) "Generating…" else "Generate emoji with Claude") {
        if (busy) return@LinkRow
        if (!Ai.hasKey) Toast.makeText(ctx, "Set the Anthropic API key first", Toast.LENGTH_SHORT).show() else gen = true
    }
    if (gen) {
        var idea by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { gen = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Generate emoji") },
            text = {
                OutlinedTextField(
                    idea, { idea = it }, Modifier.fillMaxWidth(), singleLine = true,
                    placeholder = { Text("a happy pizza slice", color = Muted) },
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
                        focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
                    ),
                )
            },
            confirmButton = {
                DlgPrimary(onClick = {
                    val q = idea.trim()
                    if (q.isEmpty()) return@DlgPrimary
                    gen = false; busy = true
                    Ai.drawEmoji(q) { r ->
                        scope.launch {
                            busy = false
                            r.onSuccess { svg ->
                                runCatching { withContext(Dispatchers.IO) { Emojis.add(q, Emojis.svgToBitmap(svg)) } }
                                    .onFailure { Toast.makeText(ctx, "Could not draw that emoji", Toast.LENGTH_SHORT).show() }
                            }.onFailure { Toast.makeText(ctx, it.message ?: "Generation failed", Toast.LENGTH_SHORT).show() }
                        }
                    }
                }) { Text("Generate") }
            },
            dismissButton = { DlgSecondary(onClick = { gen = false }) { Text("Cancel") } },
        )
    }
    Emojis.list.toList().forEach { e ->
        val bmp = remember(e.name, e.at) { android.graphics.BitmapFactory.decodeFile(Emojis.file(e.name).path)?.asImageBitmap() }
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            if (bmp != null) androidx.compose.foundation.Image(bmp, e.name, Modifier.size(32.dp))
            Text(if (e.name.all { it.isDigit() }) "Custom emoji" else e.name, color = Mist, modifier = Modifier.weight(1f).padding(start = 12.dp))
            IconButton(onClick = { Emojis.remove(e.name) }) { Icon(LodicaIcons.Delete, "Delete", tint = Danger) }
        }
    }
}

@Composable
private fun AiSection() {
    val ctx = LocalContext.current
    var steps by remember { mutableStateOf(false) }
    var memory by remember { mutableStateOf(false) }
    var reset by remember { mutableStateOf<Confirm?>(null) }
    var keyDialog by remember { mutableStateOf(false) }
    var hearthDialog by remember { mutableStateOf(false) }
    LinkRow(if (Ai.hasHearth) "Hearth: set (${Ai.hearthAddress})" else "Hearth address and key", if (Ai.hasHearth) Mist else Amber) { hearthDialog = true }
    if (hearthDialog) {
        var addr by remember { mutableStateOf(Ai.hearthAddress) }
        var hk by remember { mutableStateOf("") }
        var err by remember { mutableStateOf<String?>(null) }
        var checking by remember { mutableStateOf(false) }
        val colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber, focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh)
        AlertDialog(
            onDismissRequest = { hearthDialog = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Hearth") },
            text = {
                Column {
                    Text("Your own Hearth server. Used first for Ask AI and chats; the key is stored encrypted on this phone and sent only to this address. Empty both fields and save to remove.", fontSize = 13.sp)
                    OutlinedTextField(addr, { addr = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true, placeholder = { Text("https://hearth.example.com", color = Muted) }, colors = colors)
                    OutlinedTextField(hk, { hk = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true, placeholder = { Text(if (Ai.hasHearth) "Key saved. Type to replace" else "hk_…", color = Muted) }, colors = colors)
                    err?.let { Text(it, color = Danger, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp)) }
                }
            },
            confirmButton = { DlgPrimary(onClick = {
                if (checking) return@DlgPrimary
                checking = true
                Ai.setHearth(addr, hk) { e -> checking = false; if (e == null) hearthDialog = false else err = e }
            }) { Text(if (checking) "Checking…" else "Save") } },
            dismissButton = { DlgSecondary(onClick = { hearthDialog = false }) { Text("Cancel") } },
        )
    }
    LinkRow(if (Ai.hasKey) "Anthropic API key: set (Haiku 5.5)" else "Anthropic API key", if (Ai.hasKey) Mist else Amber) { keyDialog = true }
    if (keyDialog) {
        var draft by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { keyDialog = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Anthropic API key") },
            text = {
                Column {
                    Text("Used for Ask AI and AI chats, with the Haiku 5.5 model only. Stored encrypted on this phone and sent only to Anthropic.", fontSize = 13.sp)
                    OutlinedTextField(
                        draft, { draft = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true,
                        placeholder = { Text("sk-ant-…", color = Muted) },
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
                            focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
                        ),
                    )
                }
            },
            confirmButton = { DlgPrimary(onClick = { Ai.setKey(draft); keyDialog = false }) { Text("Save") } },
            dismissButton = { if (Ai.hasKey) DlgSecondary(onClick = { Ai.setKey(""); keyDialog = false }) { Text("Remove") } else DlgSecondary(onClick = { keyDialog = false }) { Text("Cancel") } },
        )
    }
    SwitchRow("Always ask AI", "Off: search shows a button and only asks the AI when you tap it", Prefs.aiAlways) { Prefs.updateAiAlways(it) }
    Text("AI browser control level", color = Mist, fontSize = 15.sp, modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 8.dp))
    Text(
        "How much the AI may do on its own when it uses the browser. Read only never clicks or types. Plan shows a plan to approve first. Edit asks before typing and risky clicks. Full auto never asks, so it can press buy or send buttons.",
        color = Muted, fontSize = 12.sp, lineHeight = 16.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
    )
    Row(Modifier.padding(horizontal = 16.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Ai.MODELS.forEach { (k, label) -> Chip(label, Prefs.aiModel == k) { Prefs.updateAiModel(k) } }
    }
    Row(Modifier.padding(horizontal = 16.dp, vertical = 6.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        listOf("read" to "Read only", "plan" to "Plan", "edit" to "Edit", "auto" to "Full auto").forEach { (k, label) ->
            Chip(label, Prefs.aiAgentMode == k) { Prefs.updateAiAgentMode(k) }
        }
    }
    var stepsText by remember { mutableStateOf(Prefs.aiAgentMaxSteps.toString()) }
    Text("AI max steps", color = Mist, fontSize = 15.sp, modifier = Modifier.padding(start = 20.dp, end = 20.dp, top = 8.dp))
    Text("Most actions the AI may take in one browser task. Any whole number, 1 or more.", color = Muted, fontSize = 12.sp, lineHeight = 16.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp))
    OutlinedTextField(
        stepsText, { t -> stepsText = t.filter { it.isDigit() }.take(6); stepsText.toIntOrNull()?.let { Prefs.updateAiAgentMaxSteps(it) } },
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = androidx.compose.ui.text.input.KeyboardType.Number),
        colors = OutlinedTextFieldDefaults.colors(
            focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
            focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
        ),
    )
    SwitchRow("Ask AI via Termux", "No API key? Use your own Claude Code in Termux instead. Off by default, at your own risk", Ai.enabled) {
        Ai.updateEnabled(it)
    }
    if (Ai.enabled) {
        LinkRow("Status: ${Ai.status}", if (Ai.connected) Mist else Amber) { Ai.connect() }
        LinkRow("Setup steps") { steps = true }
        LinkRow("Termux battery settings") {
            runCatching {
                ctx.startActivity(
                    android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:com.termux"))
                        .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK),
                )
            }.onFailure { Toast.makeText(ctx, "Termux not installed", Toast.LENGTH_SHORT).show() }
        }
    }
    LinkRow("Memory (${Memory.facts.size} facts)") { memory = true }
    Ai.usageVersion // re-read the counters after each request or reset
    InfoRow("Today", usageText(Ai.usage(1)))
    InfoRow("Last 30 days", usageText(Ai.usage(30)))
    InfoRow("All time", usageText(Ai.usage(null)))
    LinkRow("Reset usage", Coral) {
        reset = Confirm("Reset usage?", "Request and token counts go back to zero.", "Reset") { Ai.resetUsage() }
    }
    reset?.let { c -> ConfirmDialog(c) { reset = null } }
    if (steps) {
        AlertDialog(
            onDismissRequest = { steps = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Set up Ask AI") },
            text = {
                Text(
                    "1. Install Termux from F-Droid.\n" +
                        "2. In Termux run: pkg install nodejs\n" +
                        "3. Then: npm i -g @anthropic-ai/claude-code@2.1.112\n" +
                        "4. Run claude and sign in. Lodica never sees your login.\n" +
                        "5. Add allow-external-apps=true to ~/.termux/termux.properties, then restart Termux.\n" +
                        "6. Turn off battery optimisation for Termux.\n" +
                        "7. Tap Status here and allow Lodica to run commands in Termux.",
                )
            },
            confirmButton = { DlgPrimary(onClick = { steps = false }) { Text("OK") } },
        )
    }
    if (memory) {
        var draft by remember { mutableStateOf(Memory.text) }
        AlertDialog(
            onDismissRequest = { memory = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("AI memory") },
            text = {
                Column {
                    Text("One fact per line. Stored encrypted on this phone only.", fontSize = 13.sp)
                    OutlinedTextField(
                        draft, { draft = it },
                        Modifier.fillMaxWidth().heightIn(min = 140.dp, max = 320.dp).padding(top = 8.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
                            focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
                        ),
                    )
                }
            },
            confirmButton = { DlgPrimary(onClick = { Memory.set(draft); memory = false }) { Text("Save") } },
            dismissButton = { DlgDanger(onClick = { Memory.clear(); memory = false }) { Text("Clear all") } },
        )
    }
}

private fun usageText(u: Ai.Usage) = "${u.requests} req · ${tokens(u.input)} in · ${tokens(u.output)} out"

private fun tokens(n: Long) = when {
    n >= 1_000_000 -> "%.1fM".format(n / 1_000_000.0)
    n >= 1_000 -> "%.1fk".format(n / 1_000.0)
    else -> n.toString()
}

@Composable
private fun ExtensionsSection() {
    val ctx = LocalContext.current
    var q by remember { mutableStateOf("") }
    LaunchedEffect(Unit) { be.syntaxya.lodica.engine.Extensions.refresh(ctx) }
    val ex = be.syntaxya.lodica.engine.Extensions
    ex.prompt?.let { p ->
        AlertDialog(
            onDismissRequest = { ex.answer(false) },
            title = { Text("Add ${p.name}?") },
            text = { Text(if (p.permissions.isEmpty()) "It asks for no special permissions." else "It can: " + p.permissions.joinToString(", ")) },
            confirmButton = { DlgPrimary({ ex.answer(true) }) { Text("Add") } },
            dismissButton = { DlgSecondary({ ex.answer(false) }) { Text("Cancel") } },
        )
    }
    ex.popup?.let { s ->
        androidx.compose.ui.window.Dialog(onDismissRequest = { ex.closePopup() }) {
            Column(Modifier.fillMaxWidth().height(480.dp).background(GraphiteRaised)) {
                Text(ex.popupName, color = Mist, fontSize = 15.sp, modifier = Modifier.padding(12.dp))
                AndroidView(factory = { c -> GeckoView(c).apply { setSession(s) } }, modifier = Modifier.fillMaxWidth().weight(1f))
                TextButton({ ex.closePopup() }, Modifier.align(Alignment.End)) { Text("Close", color = Amber) }
            }
        }
    }
    val bring = remember { androidx.compose.foundation.relocation.BringIntoViewRequester() }
    val focusScope = rememberCoroutineScope()
    OutlinedTextField(
        q, { q = it }, singleLine = true,
        placeholder = { Text("Search Firefox add-ons", color = Muted) },
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = androidx.compose.foundation.text.KeyboardActions(onSearch = { ex.search(q) }),
        modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp)
            .bringIntoViewRequester(bring)
            .onFocusChanged { if (it.isFocused) focusScope.launch { kotlinx.coroutines.delay(350); bring.bringIntoView() } },
    )
    if (ex.busy) InfoRow("Working", "…")
    ex.status?.let { InfoRow("Status", it) }
    ex.hits.forEach { h -> LinkRow("Install ${h.name}", Amber) { ex.install(ctx, h) } }
    val pickXpi = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { u -> if (u != null) ex.installFile(ctx, u) }
    LinkRow("Install from file (.xpi)", Amber) { pickXpi.launch(arrayOf("*/*")) }
    var idea by remember { mutableStateOf("") }
    OutlinedTextField(
        idea, { idea = it }, singleLine = true,
        placeholder = { Text("Describe an extension for the AI to make", color = Muted) },
        modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp),
    )
    LinkRow("Make an extension with the AI", Amber) { if (!ex.busy) ex.makeWithAi(ctx, idea) }
    var confirmRemove by remember { mutableStateOf<be.syntaxya.lodica.engine.Extensions.Item?>(null) }
    confirmRemove?.let { i ->
        AlertDialog(
            onDismissRequest = { confirmRemove = null },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Remove ${i.name}?") },
            text = { Text("The extension and its data are deleted.") },
            confirmButton = { DlgPrimary({ ex.remove(ctx, i); confirmRemove = null }) { Text("Remove") } },
            dismissButton = { DlgSecondary({ confirmRemove = null }) { Text("Cancel") } },
        )
    }
    InfoRow("Installed", if (ex.installed.isEmpty()) "No extensions yet" else "${ex.installed.size}")
    ex.installed.forEach { i ->
        SwitchRow(i.name, "v${i.version}", i.enabled) { ex.toggle(ctx, i) }
        if (i.enabled && ex.hasAction(i)) LinkRow("Open ${i.name}", Amber) { ex.openAction(i) }
        LinkRow("Remove ${i.name}", Muted) { confirmRemove = i }
    }
}

@Composable
private fun SilentInstallSection() {
    val ctx = LocalContext.current
    val act = ctx as FragmentActivity
    var steps by remember { mutableStateOf(false) }
    DisposableEffect(act) {
        SilentInstall.init(ctx)
        val obs = LifecycleEventObserver { _, e -> if (e == Lifecycle.Event.ON_RESUME) SilentInstall.refresh() }
        act.lifecycle.addObserver(obs)
        onDispose { act.lifecycle.removeObserver(obs) }
    }
    InfoRow("Silent install", SilentInstall.state.label)
    SilentInstall.nextStep()?.let { next ->
        LinkRow(next, Amber) {
            SilentInstall.runNextStep(ctx)?.let { Toast.makeText(ctx, it, Toast.LENGTH_LONG).show() }
        }
    }
    if (SilentInstall.state == SilentInstall.State.Stopped) {
        LinkRow("Open developer options") { SilentInstall.openDeveloperOptions(ctx) }
    }
    LinkRow("Setup steps") { steps = true }
    if (steps) {
        AlertDialog(
            onDismissRequest = { steps = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Install web apps without prompts") },
            text = {
                Text(
                    "Lodica can install web apps silently through Shizuku. Tap the amber button above for each step.\n\n" +
                        "1. Get Shizuku from the Play Store.\n" +
                        "2. Turn on developer options: tap Build number 7 times.\n" +
                        "3. In developer options, turn on Wireless debugging.\n" +
                        "4. In Shizuku, pair with wireless debugging, then tap Start. Repeat Start after each reboot.\n" +
                        "5. Allow Lodica in Shizuku.\n\n" +
                        "Without Shizuku, Android asks once per app. On Android 12+ updates skip the prompt.\n\n" +
                        "Play Protect may still warn about the new app. Tap More details, then Install anyway. " +
                        "Or turn off Play Store > Play Protect > Scan apps with Play Protect.",
                )
            },
            confirmButton = { DlgPrimary(onClick = { steps = false }) { Text("OK") } },
        )
    }
}

@Composable
private fun ModePicker() {
    var open by remember { mutableStateOf(false) }
    Row(
        Modifier.fillMaxWidth().clickable { open = true }.padding(horizontal = 20.dp, vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f)) {
            Text("Performance level", color = Mist, fontSize = 15.sp)
            Text(Prefs.mode.blurb, color = Muted, fontSize = 13.sp)
        }
        Text(Prefs.mode.label, color = Muted, fontSize = 15.sp, maxLines = 1, softWrap = false, modifier = Modifier.padding(start = 12.dp))
    }
    if (open) AlertDialog(
        onDismissRequest = { open = false },
        containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
        title = { Text("Performance level") },
        text = { ModeRows(Prefs.mode) { Prefs.updateMode(it); open = false } },
        confirmButton = {},
    )
}

@Composable
private fun QualityPicker() {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.fillMaxWidth().clickable { open = true }.padding(horizontal = 20.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text("Video quality", color = Mist, fontSize = 15.sp)
                Text("YouTube default. Change per site from the site menu", color = Muted, fontSize = 13.sp)
            }
            Text("${Prefs.quality}p", color = Muted, fontSize = 15.sp, maxLines = 1, softWrap = false, modifier = Modifier.padding(start = 12.dp))
        }
        Box(Modifier.align(Alignment.TopEnd)) {
            DropdownMenu(open, { open = false }, containerColor = GraphiteHigh) {
                Prefs.QUALITIES.forEach { q ->
                    DropdownMenuItem(
                        text = { Text("${q}p", color = if (q == Prefs.quality) Amber else Mist) },
                        onClick = { Prefs.updateQuality(q); open = false },
                    )
                }
            }
        }
    }
}

private val PLACE_LABELS = listOf("left" to "Left", "right" to "Right", "below" to "Under the search bar")

// Where a start page widget sits. Picking the other widget's place swaps the two, so they never share one.
@Composable
private fun PlacePicker(title: String, current: String, onPick: (String) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.fillMaxWidth().clickable { open = true }.padding(horizontal = 20.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(Modifier.weight(1f)) {
                Text(title, color = Mist, fontSize = 15.sp)
                Text("Side places need a wide screen. On a phone they show under the search bar", color = Muted, fontSize = 13.sp)
            }
            Text(PLACE_LABELS.first { it.first == current }.second, color = Muted, fontSize = 13.sp, maxLines = 1, softWrap = false, modifier = Modifier.padding(start = 12.dp))
        }
        Box(Modifier.align(Alignment.TopEnd)) {
            DropdownMenu(open, { open = false }, containerColor = GraphiteHigh) {
                PLACE_LABELS.forEach { (id, label) ->
                    DropdownMenuItem(
                        text = { Text(label, color = if (id == current) Amber else Mist) },
                        onClick = { onPick(id); open = false },
                    )
                }
            }
        }
    }
}

internal class Confirm(val title: String, val body: String, val action: String = "Clear", val run: () -> Unit)

@Composable
internal fun ConfirmDialog(c: Confirm, dismiss: () -> Unit) {
    AlertDialog(
        onDismissRequest = dismiss,
        containerColor = GraphiteRaised,
        titleContentColor = Mist,
        textContentColor = Muted,
        icon = { IconTile(LodicaIcons.Delete, 48, Danger) },
        title = { Text(c.title) },
        text = { Text(c.body) },
        confirmButton = { DlgDanger(onClick = { c.run(); dismiss() }) { Text(c.action) } },
        dismissButton = { DlgSecondary(onClick = dismiss) { Text("Cancel") } },
    )
}

@Composable
private fun StatusCard(icon: ImageVector, title: String, sub: String, ok: Boolean? = null) {
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp).clip(RoundedCornerShape(20.dp)).background(GraphiteRaised)
            .border(1.dp, GraphiteHigh, RoundedCornerShape(20.dp)).padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconTile(icon, 48, Amber)
        Spacer(Modifier.width(16.dp))
        Column(Modifier.weight(1f)) {
            Text(title, color = Mist, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (ok != null) Box(Modifier.padding(end = 8.dp).size(8.dp).clip(RoundedCornerShape(50))
                    .background(if (ok) androidx.compose.ui.graphics.Color(0xFF22C55E) else Coral))
                Text(sub, color = Muted, fontSize = 13.sp)
            }
        }
    }
}

@Composable
internal fun TopBar(title: String, onBack: () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        IconButton(onClick = onBack) { Icon(LodicaIcons.Back, "Back", tint = Mist) }
        Text(title, color = Mist, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
    }
}

@Composable
internal fun Section(title: String) {
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    Text(
        title, color = Muted, fontSize = 13.sp, fontWeight = FontWeight.SemiBold,
        modifier = Modifier.onGloballyPositioned { c ->
            if (Ui.settingsTarget == title) { Ui.settingsTarget = null; val y = c.positionInParent().y.toInt(); scope.launch { Ui.settingsPageScroll.scrollTo(y) } }
        }.padding(start = 20.dp, top = 24.dp, bottom = 4.dp),
    )
}

@Composable
private fun EnginePicker(title: String, current: SearchEngine, options: List<SearchEngine>, onPick: (SearchEngine) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.fillMaxWidth().clickable { open = true }.padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            RowTile(LodicaIcons.Search)
            Spacer(Modifier.width(14.dp))
            Text(title, color = Mist, fontSize = 15.sp, modifier = Modifier.weight(1f))
            Text(current.label, color = Muted, fontSize = 15.sp)
        }
        Box(Modifier.align(Alignment.TopEnd)) {
            DropdownMenu(open, { open = false }, containerColor = GraphiteHigh) {
                options.forEach { e ->
                    DropdownMenuItem(
                        text = { Text(e.label, color = if (e == current) Amber else Mist) },
                        onClick = { onPick(e); open = false },
                    )
                }
            }
        }
    }
}

@Composable
private fun AgentPicker() {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.fillMaxWidth().clickable { open = true }.padding(horizontal = 20.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Identify as", color = Mist, fontSize = 15.sp, modifier = Modifier.weight(1f))
            Text(Prefs.userAgent.label, color = Muted, fontSize = 15.sp)
        }
        Box(Modifier.align(Alignment.TopEnd)) {
            DropdownMenu(open, { open = false }, containerColor = GraphiteHigh) {
                UserAgent.entries.forEach { e ->
                    DropdownMenuItem(
                        text = { Text(e.label, color = if (e == Prefs.userAgent) Amber else Mist) },
                        onClick = { Prefs.updateUserAgent(e); open = false },
                    )
                }
            }
        }
    }
}

/** Tilt rotate: the page turns against the phone. The switch, then how long nothing moves and how much of the screen the turned page fills. */
@Composable
private fun TiltRotateSection() {
    val ctx = LocalContext.current
    SwitchRow("Tilt rotate", "Turn your phone and the page turns the other way, so it stays upright. The screen stays in portrait. Needs the compatible page renderer: after you switch it on, restart the browser once", Prefs.tiltRotate) {
        Prefs.updateTiltRotate(it)
        be.syntaxya.lodica.engine.Tilt.update()
        if (it && !be.syntaxya.lodica.engine.Tilt.textureBackend) Toast.makeText(ctx, "Restart the browser to switch the page renderer", Toast.LENGTH_LONG).show()
    }
    if (!Prefs.tiltRotate) return
    Text("Dead zone ${Prefs.tiltDeadZone.toInt()}%", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(start = 20.dp, top = 4.dp))
    Slider(
        Prefs.tiltDeadZone, { Prefs.updateTiltDeadZone(it.toInt().toFloat()) }, valueRange = 0f..40f,
        colors = SliderDefaults.colors(thumbColor = Amber, activeTrackColor = Amber, inactiveTrackColor = GraphiteHigh),
        modifier = Modifier.padding(horizontal = 16.dp),
    )
}

@Composable
private fun LanguagePicker() {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.fillMaxWidth().clickable { open = true }.padding(horizontal = 20.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Site language", color = Mist, fontSize = 15.sp, modifier = Modifier.weight(1f))
            Text(Prefs.language.label, color = Muted, fontSize = 15.sp)
        }
        Box(Modifier.align(Alignment.TopEnd)) {
            DropdownMenu(open, { open = false }, containerColor = GraphiteHigh) {
                Language.entries.forEach { e ->
                    DropdownMenuItem(
                        text = { Text(e.label, color = if (e == Prefs.language) Amber else Mist) },
                        onClick = { Prefs.updateLanguage(e); open = false },
                    )
                }
            }
        }
    }
}

@Composable
private fun DataMeter() {
    val v = Meter.version.intValue
    val sites = remember(v) { Meter.sites() }
    if (sites.isEmpty()) {
        Text("Nothing measured yet", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 8.dp))
        return
    }
    val total = sites.sumOf { it.bytes }
    val saved = sites.sumOf { it.saved }
    InfoRow("Total", "${bytes(total)} · $saved blocked")
    sites.take(8).forEach { InfoRow(it.host, "${bytes(it.bytes)}" + if (it.saved > 0) " · ${it.saved} blocked" else "") }
    LinkRow("Reset data counters") { Meter.clear() }
}

private fun bytes(b: Long): String = when {
    b >= 1L shl 30 -> "%.1f GB".format(b / (1L shl 30).toDouble())
    b >= 1L shl 20 -> "%.1f MB".format(b / (1L shl 20).toDouble())
    b >= 1L shl 10 -> "${b shr 10} KB"
    else -> "$b B"
}

/** Settings icon for a row, picked from its title so every row lines up with a tile. */
internal fun rowIcon(title: String): ImageVector {
    val t = title.lowercase()
    fun has(vararg k: String) = k.any { t.contains(it) }
    return when {
        has("notification") -> LodicaIcons.Alarm
        has("battery") -> LodicaIcons.Speed
        has("disconnect") -> LodicaIcons.Link
        has("set up", "setup") -> LodicaIcons.Sliders
        has("instant") -> LodicaIcons.Speed
        has("anthropic", "api key") -> LodicaIcons.Key
        has("memory") -> LodicaIcons.Data
        has("own domain") -> LodicaIcons.Globe
        has("original domain") -> LodicaIcons.Link
        has("shortcut") -> LodicaIcons.Speed
        has("smoother", "scrolling") -> LodicaIcons.Forward
        has("clear", "reset", "forget", "delete", "remove") -> LodicaIcons.Delete
        has("history") -> LodicaIcons.History
        has("password") -> LodicaIcons.Key
        has("authenticator") -> LodicaIcons.Shield
        has("inbox", "mail") -> LodicaIcons.Email
        has("chat") -> LodicaIcons.Chat
        has("search", "suggest") -> LodicaIcons.Search
        has("ai ") -> LodicaIcons.Ai
        has("https", "cookie", "block", "privacy", "permission", "tracking") -> LodicaIcons.Shield
        has("dns") -> LodicaIcons.Data
        has("vps", "server", "tunnel", "route") -> LodicaIcons.Key
        has("desktop") -> LodicaIcons.Desktop
        has("language") -> LodicaIcons.Globe
        has("quality", "speed", "video") -> LodicaIcons.Speed
        has("theme", "colour", "color", "dark", "widget", "background") -> LodicaIcons.Palette
        has("tab") -> LodicaIcons.Tabs
        has("download") -> LodicaIcons.Download
        has("gesture", "swipe", "bars") -> LodicaIcons.Edit
        has("update", "what's new", "up to date") -> LodicaIcons.Reload
        has("extension") -> LodicaIcons.Apps
        has("web app", "install") -> LodicaIcons.Apps
        has("import") -> LodicaIcons.Download
        has("set up", "setup") -> LodicaIcons.Sliders
        else -> LodicaIcons.Sliders
    }
}

@Composable
private fun RowTile(icon: ImageVector, tint: androidx.compose.ui.graphics.Color = Muted) {
    Box(Modifier.size(40.dp).clip(RoundedCornerShape(12.dp)).background(GraphiteHigh), contentAlignment = Alignment.Center) {
        Icon(icon, null, tint = tint, modifier = Modifier.size(20.dp))
    }
}

@Composable
internal fun SwitchRow(title: String, sub: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 56.dp).clickable { onChange(!checked) }.padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RowTile(rowIcon(title))
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, color = Mist, fontSize = 15.sp)
            Text(sub, color = Muted, fontSize = 12.sp, lineHeight = 16.sp)
        }
        Spacer(Modifier.width(12.dp))
        Switch(
            checked, onChange,
            colors = SwitchDefaults.colors(
                checkedThumbColor = OnAmber, checkedTrackColor = Amber,
                uncheckedThumbColor = Muted, uncheckedTrackColor = GraphiteHigh, uncheckedBorderColor = GraphiteHigh,
            ),
        )
    }
}

@Composable
internal fun Chip(label: String, selected: Boolean, onClick: () -> Unit) {
    val shape = RoundedCornerShape(50)
    Text(
        label, color = if (selected) Amber else Mist, fontSize = 13.sp,
        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
        modifier = Modifier.heightIn(min = 44.dp).wrapContentHeight(Alignment.CenterVertically).clip(shape)
            .background(if (selected) Amber.copy(alpha = 0.16f) else GraphiteRaised)
            .border(1.dp, if (selected) Amber.copy(alpha = 0.5f) else GraphiteHigh, shape)
            .clickable(onClick = onClick).padding(horizontal = 14.dp),
    )
}

/** Full-device VPN through your own qvpn server: every app on the phone, not just Lodica. Android asks for consent once. */
@Composable
private fun VpnSection() {
    val ctx = LocalContext.current
    val vpn = be.syntaxya.lodica.engine.Vpn
    var link by remember { mutableStateOf("") }
    var linkError by remember { mutableStateOf<String?>(null) }
    val consent = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { r ->
        if (r.resultCode == android.app.Activity.RESULT_OK) vpn.start(ctx) else { vpn.state = "off"; vpn.error = "VPN permission was not given" }
    }
    val colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber, focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh)
    Text(
        "Sends all traffic of this phone through your own qvpn server, not just Lodica. Devices on the server's network, such as its Tailscale, become reachable. Android asks for permission once.",
        color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
    )
    val text = when (vpn.state) {
        "on" -> "Connected. All traffic goes through your VPN."
        "connecting" -> "Connecting…" + if (vpn.error.isNotEmpty()) " (${vpn.error})" else ""
        "error" -> vpn.error.ifEmpty { "Could not connect" }
        else -> if (vpn.hasLink) "Link saved. Not connected." else "Paste the link your server gave you."
    }
    Text(text, color = if (vpn.state == "error") Danger else Mist, fontSize = 14.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp))
    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (!vpn.hasLink) {
            OutlinedTextField(link, { link = it; linkError = null }, Modifier.fillMaxWidth(), singleLine = true, colors = colors,
                visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(),
                label = { Text("qvpn:// link", color = Muted) }, isError = linkError != null,
                supportingText = linkError?.let { { Text(it, color = Danger) } })
            DlgPrimary(onClick = { if (vpn.saveLink(link)) link = "" else linkError = "That is not a qvpn link" }, modifier = Modifier.fillMaxWidth(), enabled = link.isNotBlank()) { Text("Save link") }
        } else {
            if (vpn.state == "on" || vpn.state == "connecting") DlgPrimary(onClick = { vpn.stop(ctx) }, modifier = Modifier.fillMaxWidth()) { Text("Disconnect") }
            else DlgPrimary(onClick = {
                val i = vpn.consent(ctx)
                if (i != null) consent.launch(i) else vpn.start(ctx)
            }, modifier = Modifier.fillMaxWidth()) { Text("Connect") }
            DlgSecondary(onClick = { vpn.forget(ctx) }, modifier = Modifier.fillMaxWidth()) { Text("Forget link") }
        }
    }
}

/** Details for sign-up forms. Stay on this phone, encrypted; used only when you choose "Saved data" on a sign-up page. */
@Composable
private fun SavedDataSection() {
    val draft = remember { androidx.compose.runtime.mutableStateMapOf<String, String>().apply { putAll(be.syntaxya.lodica.engine.Profile.values) } }
    val ctx = LocalContext.current
    Text("Email, phone number, address, name and so on. Sign-up pages offer to fill them in. Stored encrypted on this phone only.", color = Muted, fontSize = 12.sp,
        modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp))
    val colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber, focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh)
    Column(Modifier.padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        be.syntaxya.lodica.engine.Profile.FIELDS.forEach { (k, label) ->
            OutlinedTextField(draft[k].orEmpty(), { draft[k] = it.take(120) }, Modifier.fillMaxWidth(), singleLine = true, label = { Text(label, color = Muted) }, colors = colors)
        }
        DlgPrimary(onClick = { be.syntaxya.lodica.engine.Profile.save(draft.toMap()); Toast.makeText(ctx, "Saved", Toast.LENGTH_SHORT).show() }, modifier = Modifier.fillMaxWidth()) { Text("Save") }
    }
}

/** Page dark mode as one card: three equal segments, each with a tiny preview of what the pages will look like. */
@Composable
private fun DarkModeCard() {
    val card = RoundedCornerShape(12.dp)
    Column(
        Modifier.padding(horizontal = 16.dp, vertical = 6.dp).fillMaxWidth().clip(card).background(GraphiteRaised).border(1.dp, GraphiteHigh, card).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text("Dark mode", color = Mist, fontSize = 15.sp, fontWeight = FontWeight.Medium)
            Text("Sites with their own dark mode switch to it. Forced also darkens sites that have none.", color = Muted, fontSize = 12.sp)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            DarkMode.entries.forEach { m ->
                val on = Prefs.darkMode == m
                val seg = RoundedCornerShape(8.dp)
                Column(
                    Modifier.weight(1f).clip(seg)
                        .background(if (on) Amber.copy(alpha = 0.12f) else Graphite)
                        .border(if (on) 1.5.dp else 1.dp, if (on) Amber else GraphiteHigh, seg)
                        .clickable { Prefs.updateDarkMode(m) }.padding(vertical = 12.dp, horizontal = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    val light = Color(0xFFECECEA); val dark = Color(0xFF17181B)
                    Row(Modifier.size(width = 36.dp, height = 24.dp).clip(RoundedCornerShape(6.dp)).border(1.dp, GraphiteHigh, RoundedCornerShape(6.dp))) {
                        when (m) {
                            DarkMode.LIGHT -> Box(Modifier.weight(1f).fillMaxHeight().background(light))
                            DarkMode.FORCED -> Box(Modifier.weight(1f).fillMaxHeight().background(dark))
                            else -> { Box(Modifier.weight(1f).fillMaxHeight().background(light)); Box(Modifier.weight(1f).fillMaxHeight().background(dark)) }
                        }
                    }
                    Text(m.label, color = if (on) Amber else Mist, fontSize = 12.sp, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                }
            }
        }
    }
}

@Composable
internal fun LinkRow(title: String, color: androidx.compose.ui.graphics.Color = Mist, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 16.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        RowTile(rowIcon(title), if (color == Mist) Muted else color)
        Spacer(Modifier.width(14.dp))
        Text(title, color = color, fontSize = 15.sp, modifier = Modifier.weight(1f))
        Icon(LodicaIcons.Chevron, null, tint = Muted)
    }
}

/** Each remembered site answer can be allowed, blocked, or forgotten so the site asks again. Same as desktop. */
@Composable
private fun SitePermsSection(version: Int, changed: () -> Unit) {
    val perms = remember(version) { Prompts.sitePermissions() }
    Section("Site permissions")
    Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp)) {
        Text("Site notifications", color = Mist, fontSize = 15.sp)
        Text("Shown as system notifications while the site is open in a tab. Push messages from closed sites are not supported.", color = Muted, fontSize = 13.sp)
    }
    if (perms.isEmpty()) InfoRow("No site has asked yet", "")
    perms.forEach { p ->
        var open by remember(p) { mutableStateOf(false) }
        Box {
            Row(
                Modifier.fillMaxWidth().clickable { open = true }.padding(horizontal = 20.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(Modifier.weight(1f)) {
                    Text(p.host, color = Mist, fontSize = 15.sp)
                    Text(Prompts.permName(p.kind), color = Muted, fontSize = 13.sp)
                }
                Text(if (p.allow) "Allow" else "Block", color = if (p.allow) Amber else Muted, fontSize = 13.sp)
            }
            Box(Modifier.align(Alignment.TopEnd)) {
                DropdownMenu(open, { open = false }, containerColor = GraphiteHigh) {
                    listOf<Pair<String, Boolean?>>("Allow" to true, "Block" to false, "Ask again" to null).forEach { (label, v) ->
                        DropdownMenuItem(
                            text = { Text(label, color = if (v == p.allow) Amber else Mist) },
                            onClick = { open = false; Prompts.setSitePermission(p.host, p.kind, v); changed() },
                        )
                    }
                }
            }
        }
    }
}

@Composable
internal fun InfoRow(title: String, value: String) {
    Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 10.dp)) {
        Text(title, color = Mist, fontSize = 15.sp, modifier = Modifier.weight(1f))
        Text(value, color = Muted, fontSize = 15.sp)
    }
}

@Composable
private fun FilterField(value: String, hint: String, onFocus: (Boolean) -> Unit = {}, onChange: (String) -> Unit) {
    OutlinedTextField(
        value, onChange,
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp).onFocusChanged { onFocus(it.isFocused) },
        placeholder = { Text(hint, color = Muted) },
        leadingIcon = { Icon(LodicaIcons.Search, null, tint = Muted) },
        trailingIcon = {
            if (value.isNotEmpty()) IconButton(onClick = { onChange("") }) { Icon(LodicaIcons.Close, "Clear", tint = Muted) }
        },
        singleLine = true,
        shape = RoundedCornerShape(10.dp),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        colors = OutlinedTextFieldDefaults.colors(
            focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
            focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
            focusedContainerColor = GraphiteRaised, unfocusedContainerColor = GraphiteRaised,
        ),
    )
}

/* ---------- History ---------- */

@Composable
fun HistoryScreen() {
    var filter by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf<Confirm?>(null) }
    val items = remember { mutableStateListOf<Visit>() }
    LaunchedEffect(Unit) {
        val list = withContext(Dispatchers.IO) { runCatching { History.recent(200) }.getOrDefault(emptyList()) }
        items.clear(); items.addAll(list)
    }
    val shown = items.filter {
        filter.isBlank() || it.url.contains(filter, true) || it.title.contains(filter, true)
    }

    Column(Modifier.fillMaxSize()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) { TopBar("History") { Ui.back() } }
            if (items.isNotEmpty()) TextButton(onClick = {
                confirm = Confirm("Clear history?", "Every visited page is removed from this device.") {
                    History.clear(); items.clear()
                }
            }) { Text("Clear all", color = Danger) }
        }
        FilterField(filter, "Search history") { filter = it }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(vertical = 8.dp)) {
            if (shown.isEmpty()) item {
                Text(
                    if (items.isEmpty()) "No history yet" else "No matches",
                    color = Muted, fontSize = 15.sp, modifier = Modifier.padding(32.dp),
                )
            }
            items(shown, key = { it.url }) { v ->
                Row(
                    Modifier.fillMaxWidth().animateItem()
                        .clickable { TabManager.load(v.url); Ui.screen = Screen.Browser }
                        .padding(start = 16.dp, top = 6.dp, bottom = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    IconTile(LodicaIcons.Globe, 40)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(v.title.ifBlank { v.url }, color = Mist, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(
                            "${if (System.currentTimeMillis() - v.last < 60_000) "Just now" else DateUtils.getRelativeTimeSpanString(v.last)}${if (v.title.isBlank() || v.title == v.url) "" else " · ${v.url}"}",
                            color = Muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                    }
                    IconButton(onClick = { History.remove(v.url); items.remove(v) }) {
                        Icon(LodicaIcons.Close, "Remove", tint = Muted, modifier = Modifier.size(18.dp))
                    }
                }
            }
        }
    }
    confirm?.let { c -> ConfirmDialog(c) { confirm = null } }
}

/* ---------- Passwords ---------- */

@Composable
fun PasswordsScreen() {
    val ctx = LocalContext.current
    val act = ctx as FragmentActivity
    var unlocked by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var filter by remember { mutableStateOf("") }
    var pendingDelete by remember { mutableStateOf<SavedLogin?>(null) }
    val logins = remember { mutableStateListOf<SavedLogin>() }
    // Export: an unencrypted Bitwarden JSON file that imports in any Vaultwarden or Bitwarden web vault. The picker sends the app
    // to the background, which relocks this screen and removes the row, so the launcher lives here where it stays registered.
    val export = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri != null) Thread {
            // Everything runs here, off the main thread: a failure anywhere is shown instead of leaving an empty file behind.
            val msg = runCatching {
                val logins = Vault.all().poll(15000).orEmpty()
                val totps = Vault.totpAll().poll(15000).orEmpty()
                val json = be.syntaxya.lodica.engine.Vaultwarden.exportJson(logins, totps)
                ctx.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(json.toByteArray()) }
                "Saved ${logins.size} logins and ${totps.size} authenticator keys. The file holds plain-text passwords: import it, then delete it."
            }.getOrElse { "Could not save the file: ${it.javaClass.simpleName} ${it.message.orEmpty().take(120)}" }
            android.os.Handler(android.os.Looper.getMainLooper()).post { Toast.makeText(ctx, msg, Toast.LENGTH_LONG).show() }
        }.start()
    }

    // Keep secrets out of screenshots, the recents thumbnail and screen recordings.
    DisposableEffect(Unit) {
        act.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        onDispose { act.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE) }
    }
    // Leaving the app locks the vault view again.
    DisposableEffect(act) {
        val obs = LifecycleEventObserver { _, e ->
            if (e == Lifecycle.Event.ON_STOP) { unlocked = false; logins.clear() }
        }
        act.lifecycle.addObserver(obs)
        onDispose { act.lifecycle.removeObserver(obs) }
    }

    fun unlock() {
        error = null
        if (!Prefs.pinPhonePasswords) { unlocked = true; return }
        if (!Biometric.available(act)) {
            error = "Set a screen lock to view passwords."
            return
        }
        Biometric.unlock(act, "Unlock passwords", onOk = { unlocked = true }, onError = { error = it })
    }

    LaunchedEffect(unlocked) {
        if (!unlocked) { unlock(); return@LaunchedEffect }
        Vault.all().accept({ list -> logins.clear(); logins.addAll(list.orEmpty()) }, { e -> error = e?.message ?: "Vault error" })
    }

    Column(Modifier.fillMaxSize()) {
        TopBar("Passwords") { Ui.back() }
        if (!unlocked) {
            Column(
                Modifier.fillMaxSize().padding(32.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                IconTile(LodicaIcons.Lock, 80, Amber)
                Spacer(Modifier.height(16.dp))
                Text("Passwords are locked", color = Mist, fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                error?.let { Text(it, color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp)) }
                Spacer(Modifier.height(20.dp))
                DlgPrimary(onClick = { unlock() }, modifier = Modifier.fillMaxWidth()) { Text("Unlock") }
            }
            return@Column
        }

        VaultwardenRow(onExport = { export.launch("lodica-bitwarden-export.json") }) { Vault.all().accept({ list -> logins.clear(); logins.addAll(list.orEmpty()) }, { _ -> }) }
        FilterField(filter, "Search logins") { filter = it }
        val shown = logins.filter {
            filter.isBlank() || it.origin.contains(filter, true) || it.username.contains(filter, true)
        }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp)) {
            if (shown.isEmpty()) item {
                Text(
                    if (logins.isEmpty()) "No saved logins" else "No matches",
                    color = Muted, fontSize = 15.sp, modifier = Modifier.padding(20.dp),
                )
            }
            items(shown, key = { it.guid }) { l ->
                LoginCard(l, Modifier.animateItem()) { pendingDelete = l }
            }
        }
    }

    pendingDelete?.let { l ->
        ConfirmDialog(Confirm("Delete login?", "${l.username} on ${l.origin.removePrefix("https://")}") {
            be.syntaxya.lodica.engine.Vaultwarden.forget(l.origin, l.username)
            Vault.delete(l.guid).accept({ _ -> logins.removeAll { it.guid == l.guid } }, { _ -> })
        }) { pendingDelete = null }
    }
}

/** Vaultwarden login and sync, shown above the saved logins. [reload] re-reads the local list after a sync. */
@Composable
private fun VaultwardenRow(onExport: () -> Unit, reload: () -> Unit) {
    val vw = be.syntaxya.lodica.engine.Vaultwarden
    val ctx = LocalContext.current
    var dialog by remember { mutableStateOf(false) }
    LinkRow(if (vw.connected) "Vaultwarden: ${vw.email}" else "Connect Vaultwarden", if (vw.connected) Mist else Amber) { dialog = true }
    LinkRow("Export as Bitwarden file (.json)") { onExport() }
    if (vw.status.isNotBlank() && vw.connected) Text(vw.status, color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp))
    if (!dialog) return
    val colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber, focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh)
    if (vw.connected) {
        AlertDialog(
            onDismissRequest = { dialog = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Vaultwarden") },
            text = { Text("Logged in as ${vw.email} on ${vw.server}. Saved logins sync both ways; the master password is never stored on this phone.", fontSize = 13.sp) },
            confirmButton = { DlgPrimary(onClick = { vw.syncNow { reload() }; dialog = false }) { Text(if (vw.busy) "Syncing…" else "Sync now") } },
            dismissButton = {
                Column(horizontalAlignment = Alignment.End) {
                    DlgSecondary(onClick = { vw.logout(); dialog = false }) { Text("Log out") }
                }
            },
        )
        return
    }
    var addr by remember { mutableStateOf(vw.server) }
    var mail by remember { mutableStateOf(vw.email) }
    var pw by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var err by remember { mutableStateOf<String?>(null) }
    var working by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = { dialog = false },
        containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
        title = { Text("Connect Vaultwarden") },
        text = {
            Column {
                Text("Your own Vaultwarden or Bitwarden server. Your logins stay in Lodica's encrypted vault and sync with the server.", fontSize = 13.sp)
                OutlinedTextField(addr, { addr = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true, placeholder = { Text("https://vault.example.com", color = Muted) }, colors = colors)
                OutlinedTextField(mail, { mail = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true, placeholder = { Text("Email", color = Muted) }, colors = colors)
                OutlinedTextField(pw, { pw = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true, placeholder = { Text("Master password", color = Muted) },
                    visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(), colors = colors)
                OutlinedTextField(code, { code = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true, placeholder = { Text("Two-step code (if you use one)", color = Muted) }, colors = colors)
                err?.let { Text(it, color = Danger, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp)) }
            }
        },
        confirmButton = { DlgPrimary(onClick = {
            if (working) return@DlgPrimary
            working = true; err = null
            vw.login(addr, mail, pw, code) { e -> working = false; if (e == null) { dialog = false; reload() } else err = e }
        }) { Text(if (working) "Logging in…" else "Log in") } },
        dismissButton = { DlgSecondary(onClick = { dialog = false }) { Text("Cancel") } },
    )
}

@Composable
private fun LoginCard(l: SavedLogin, modifier: Modifier, onDelete: () -> Unit) {
    val ctx = LocalContext.current
    var reveal by remember { mutableStateOf(false) }
    Column(
        modifier.fillMaxWidth().padding(vertical = 5.dp).clip(RoundedCornerShape(14.dp))
            .background(GraphiteRaised).animateContentSize().padding(start = 16.dp, top = 12.dp, bottom = 6.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(
                l.origin.removePrefix("https://").removePrefix("www."), color = Mist, fontSize = 15.sp,
                fontWeight = FontWeight.Medium, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
            )
            IconButton(onClick = onDelete) { Icon(LodicaIcons.Delete, "Delete", tint = Muted, modifier = Modifier.size(20.dp)) }
        }
        HorizontalDivider(Modifier.padding(end = 16.dp, bottom = 4.dp), color = GraphiteHigh)
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(LodicaIcons.Smile, null, tint = Muted, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(10.dp))
            Text(l.username.ifEmpty { "(no username)" }, color = Mist, fontSize = 15.sp, maxLines = 1,
                overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
            IconButton(onClick = { copy(ctx, l.username) }) {
                Icon(LodicaIcons.Copy, "Copy username", tint = Muted, modifier = Modifier.size(18.dp))
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(LodicaIcons.Lock, null, tint = Muted, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(10.dp))
            Text(
                if (reveal) l.password else "•".repeat(l.password.length.coerceIn(6, 14)),
                color = Mist, fontSize = 15.sp, fontFamily = FontFamily.Monospace, maxLines = 1,
                overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
            )
            IconButton(onClick = { reveal = !reveal }) {
                Icon(
                    if (reveal) LodicaIcons.Private else LodicaIcons.Preview,
                    if (reveal) "Hide" else "Show", tint = Muted, modifier = Modifier.size(18.dp),
                )
            }
            IconButton(onClick = {
                copy(ctx, l.password, sensitive = true)
                Toast.makeText(ctx, "Password copied", Toast.LENGTH_SHORT).show()
            }) {
                Icon(LodicaIcons.Copy, "Copy password", tint = Amber, modifier = Modifier.size(18.dp))
            }
        }
    }
}

private class SettingsEntry(val title: String, val tab: Int, keywords: String = "") {
    val text = (title + " " + keywords + " " + SettingsTabs[tab]).lowercase()
}

/** What the settings search looks through: a title, the page it lives on and extra words people may type. */
// Must be declared before SettingsIndex: the index reads it during file-level initialisation.
// Same 14 pages, same order and same groups as the desktop settings.
private val SettingsTabs = listOf(
    "Search", "Sites & domains", "Ask AI", "Theme", "Start page", "Tabs", "Privacy & history",
    "Security & blocking", "Data, apps & extensions", "Keybinds & controls", "Link", "Server & mail", "Identity & authenticator", "Updates & About",
)

private val SettingsIcons = listOf(
    LodicaIcons.Search, LodicaIcons.Globe, LodicaIcons.Ai, LodicaIcons.Palette, LodicaIcons.Home, LodicaIcons.Tabs, LodicaIcons.History,
    LodicaIcons.Shield, LodicaIcons.Apps, LodicaIcons.Edit, LodicaIcons.Link, LodicaIcons.Email, LodicaIcons.Key, LodicaIcons.Reload,
)

/** Landing list: group title to the pages inside it. */
private val SettingsGroups = listOf(
    "Browsing" to listOf(0, 1, 2),
    "Look & tabs" to listOf(3, 4, 5),
    "Privacy & security" to listOf(6, 7),
    "Data & controls" to listOf(8, 9),
    "Account" to listOf(10, 11, 12),
    "About" to listOf(13),
)

private val SettingsIndex = listOf(
    SettingsEntry("Search engine", 0, "default duckduckgo lodica fallback"),
    SettingsEntry("Suggest from history", 0, "address bar suggestions"),
    SettingsEntry("Clear suggestions", 0, "past searches"),
    SettingsEntry("Autocorrect in address bar", 0, "typo spelling"),
    SettingsEntry("Show most visited sites", 4, "auto shortcuts start page"),
    SettingsEntry("Show shortcut names", 4, "shortcut circles labels start page"),
    SettingsEntry("Fallback search engine", 0, "lodica search server unavailable"),
    SettingsEntry("Desktop sites", 1, "request desktop"),
    SettingsEntry("Search words", 0, "typed word opens site shortcut youtube"),
    SettingsEntry("Lodica keyword", 0, "typed word opens project page github shortcut"),
    SettingsEntry("Show original domain after redirects", 1, "redirect origin address bar"),
    SettingsEntry("User agent", 12, "browser identity"),
    SettingsEntry("Language", 1, "accept language"),
    SettingsEntry("Video quality", 1, "data saver"),
    SettingsEntry("Performance level", 1, "performance mode fast medium features speed lightweight"),
    SettingsEntry("Smoother scrolling", 1, "scroll smooth fast render surface lag jank restart"),
    SettingsEntry("Data use", 8, "meter bandwidth"),
    SettingsEntry("Ask AI", 2, "ai generate always allow summary assistant google overview gemini"),
    SettingsEntry("AI chats", 2, "history assistant"),
    SettingsEntry("Emoji keyboard", 2, "custom emoji lodica keyboard import generate sticker"),
    SettingsEntry("Web apps", 8, "install shortcut silent"),
    SettingsEntry("Extensions", 8, "addons add-ons"),
    SettingsEntry("Theme", 3, "colours dark light logo icon"),
    SettingsEntry("Search widget", 3, "home screen"),
    SettingsEntry("Dark mode", 3, "force dark websites light system"),
    SettingsEntry("Background", 4, "wallpaper image"),
    SettingsEntry("Show notes on start page", 4, "notebook notes widget"),
    SettingsEntry("Smartschool planner", 4,"ics calendar agenda schedule"),
    SettingsEntry("Notes position", 4, "notebook widget left right under search bar"),
    SettingsEntry("Colour tasks and tests", 4, "planner huistaak meebrengen toets yellow red"),
    SettingsEntry("Planner time zone", 4, "brussels local clock now marker"),
    SettingsEntry("Subject per time slot", 4, "planner lesson hour subject schedule"),
    SettingsEntry("Planner widget", 4, "smartschool home screen lock screen transparent transparency full tasks tests"),
    SettingsEntry("Show planner", 4, "smartschool start page hide planner"),
    SettingsEntry("Planner position", 4, "smartschool widget left right under search bar"),
    SettingsEntry("Auto-archive tabs", 5, "unused days"),
    SettingsEntry("Tabs on PC", 10, "sync computer link"),
    SettingsEntry("What to share", 10, "sync share history passwords authenticator bluetooth shortcuts settings sites"),
    SettingsEntry("Link key", 10, "sync key link code passwords authenticator forget"),
    SettingsEntry("HTTPS-only", 7, "secure connections"),
    SettingsEntry("Reject cookie banners", 7, "consent popups"),
    SettingsEntry("Spell check", 7, "autocorrect languages dictionary"),
    SettingsEntry("Route through VPS", 7, "tunnel server proxy"),
    SettingsEntry("Domain redirects", 1, "custom dns over https resolver own domain names"),
    SettingsEntry("Import from Chrome", 8, "bookmarks passwords"),
    SettingsEntry("History", 6, "visited pages"),
    SettingsEntry("Clear history", 6, "delete"),
    SettingsEntry("Reset site permissions", 6, "camera microphone location"),
    SettingsEntry("Site permissions", 6, "allow block ask camera microphone location site notifications push alerts"),
    SettingsEntry("Clear site data", 6, "cookies cache storage"),
    SettingsEntry("Controls and gestures", 9, "toggles buttons swipe"),
    SettingsEntry("Hidden email", 11, "alias sign-up dummy"),
    SettingsEntry("VPN", 7, "qvpn tunnel tailscale full device server"),
    SettingsEntry("Saved data", 12, "profile name email phone address sign-up autofill"),
    SettingsEntry("Passwords", 6, "logins vault"),
    SettingsEntry("Authenticator", 12, "totp 2fa codes google migration qr"),
    SettingsEntry("Server chat", 11, "room messages"),
    SettingsEntry("Instant chat messages", 11, "notifications live battery"),
    SettingsEntry("Share phone screen", 11, "cast mirror screen computer game record remote control accessibility tap"),
    SettingsEntry("Notifications", 11, "test permission alerts"),
    SettingsEntry("Inbox", 11, "mail"),
    SettingsEntry("Server setup", 11, "disconnect link"),
    SettingsEntry("Version and what's new", 13, "about updates patch notes"),
    SettingsEntry("Take the tour", 13, "onboarding tutorial walkthrough basics replay"),
)


@Composable
private fun ThemePicker() {
    Text(
        "Colours the browser, start page and settings. Websites keep their own.", color = Muted, fontSize = 13.sp,
        modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
    )
    ThemeSwatches()
    SavedThemeSwatches()
    CustomThemeEditor()
    HolidayThemes()
}

/** Four hex colours and save. Saved themes sync to the relay and to other devices. */
@Composable
private fun WidgetEditor() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var text by remember { mutableStateOf(Prefs.widgetText) }
    Column(Modifier.padding(horizontal = 20.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        OutlinedTextField(
            value = text, onValueChange = { text = it.take(40) }, singleLine = true,
            label = { Text("Hint text") }, placeholder = { Text("Search or type a URL") },
            modifier = Modifier.fillMaxWidth(),
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("pill" to "Pill", "rounded" to "Rounded", "square" to "Square").forEach { (k, l) ->
                val on = Prefs.widgetShape == k
                TextButton(onClick = { Prefs.updateWidget(text, k); Prefs.refreshWidgets(ctx) }) { Text(if (on) "• $l" else l) }
            }
        }
        Button(onClick = { Prefs.updateWidget(text, Prefs.widgetShape); Prefs.refreshWidgets(ctx) }) { Text("Update widget") }
        Text("The widget uses your theme colours. Add it from the home screen widget list.", color = Muted)
    }
}

@Composable
private fun CustomThemeEditor() {
    val saved = Prefs.customTheme
    var bg by remember { mutableStateOf(saved?.bg ?: "#17181B") }
    var text by remember { mutableStateOf(saved?.text ?: "#ECEDEE") }
    var accent by remember { mutableStateOf(saved?.accent ?: "#F59E0B") }
    var accent2 by remember { mutableStateOf(saved?.accent2 ?: "#F87185") }
    var lastThemeAt by remember { mutableStateOf(saved?.at ?: 0L) }
    // Only a theme from another device replaces the fields; a silent redraw or a local edit must not.
    androidx.compose.runtime.LaunchedEffect(saved) {
        val s = saved ?: return@LaunchedEffect
        if (s.at == lastThemeAt) return@LaunchedEffect
        lastThemeAt = s.at
        bg = s.bg; text = s.text; accent = s.accent; accent2 = s.accent2
    }
    val ok = CustomTheme.valid(bg, text, accent, accent2)
    Column(Modifier.padding(horizontal = 20.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("Your own theme", color = Mist, fontSize = 15.sp, fontWeight = FontWeight.Medium)
        Text(
            if (Relay.available) "Syncs to your other devices." else "Connect a relay to sync it to your other devices.",
            color = Muted, fontSize = 13.sp,
        )
        var idea by remember { mutableStateOf("") }
        var busy by remember { mutableStateOf(false) }
        val ctx = LocalContext.current
        OutlinedTextField(
            value = idea, onValueChange = { idea = it.take(1000) }, label = { Text("Describe a theme: colours, textures, tabs, animations. Write as much as you like.") },
            minLines = 4, maxLines = 12, modifier = Modifier.fillMaxWidth(),
        )
        Button(
            enabled = idea.isNotBlank() && !busy,
            onClick = {
                busy = true
                Ai.makeTheme(idea.trim()) { r ->
                    busy = false
                    r.onSuccess {
                        bg = it.bg; text = it.text; accent = it.accent; accent2 = it.accent2
                        Prefs.saveTheme(idea.trim(), it.bg, it.text, it.accent, it.accent2, it.light, it.anim, it.extra)
                        if (it.light.isNotEmpty() || it.anim.isNotEmpty() || it.extra.isNotEmpty()) Prefs.updateCustomTheme(it)
                        Relay.syncThemeNow()
                    }.onFailure { Toast.makeText(ctx, it.message ?: "Could not make a theme", Toast.LENGTH_SHORT).show() }
                }
            },
        ) { Text(if (busy) "Making theme..." else "Make with AI") }
        listOf(
            Triple("Background", bg) { v: String -> bg = v },
            Triple("Text", text) { v: String -> text = v },
            Triple("Accent", accent) { v: String -> accent = v },
            Triple("Second accent", accent2) { v: String -> accent2 = v },
        ).forEach { (label, value, set) ->
            OutlinedTextField(
                value = value, onValueChange = { set(it.trim()) }, label = { Text(label) }, singleLine = true,
                isError = !CustomTheme.valid(value), modifier = Modifier.fillMaxWidth(),
            )
        }
        Button(
            enabled = ok,
            onClick = {
                val same = saved?.takeIf { it.bg == bg && it.text == text && it.accent == accent && it.accent2 == accent2 }
                Prefs.updateCustomTheme(CustomTheme(bg, text, accent, accent2, System.currentTimeMillis(), same?.light.orEmpty(), saved?.anim.orEmpty(), Prefs.customTheme?.extra.orEmpty()))
                Prefs.updateTheme("custom")
                Relay.syncThemeNow()
            },
        ) { Text("Save and use") }
        var name by remember { mutableStateOf("") }
        OutlinedTextField(
            value = name, onValueChange = { name = it.take(40) }, label = { Text("Name to save this theme") },
            singleLine = true, modifier = Modifier.fillMaxWidth(),
        )
        Button(
            enabled = ok && name.isNotBlank(),
            onClick = { Prefs.saveTheme(name, bg, text, accent, accent2); name = ""; Relay.syncThemeNow() },
        ) { Text("Save theme") }
    }
}

@Composable
private fun StartBackgroundSettings() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            if (StartBg.importImage(ctx, uri)) {
                Prefs.touchStartImage()
                Prefs.updateStartBg("image")
            } else Toast.makeText(ctx, "Could not read that image", Toast.LENGTH_SHORT).show()
        }
    }
    Text(
        "Background of the start page, the page you see in a new tab. Pick a type below; the preview shows the result.",
        color = Muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
    )
    BackgroundTypes(
        onNone = { Prefs.updateStartBg("none") },
        onGradient = { if (Prefs.startBg != "gradient") Prefs.updateStartBg("gradient", StartBg.Gradients[0].key) },
        onColour = { if (Prefs.startBg != "color") Prefs.updateStartBg("color", StartBg.Colors[0]) },
        onImage = { if (StartBg.imageFile(ctx).exists()) Prefs.updateStartBg("image") else pick.launch("image/*") },
    )
    StartPreview()
    when (Prefs.startBg) {
        "gradient" -> Row(
            Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            StartBg.Gradients.forEach { g ->
                RoundChoice(g.label, Prefs.startBgValue == g.key, onClick = { Prefs.updateStartBg("gradient", g.key) }) {
                    Box(Modifier.fillMaxSize().background(StartBg.brush(g)))
                }
            }
        }
        "color" -> Row(
            Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            StartBg.Colors.forEach { hex ->
                RoundChoice("", Prefs.startBgValue.equals(hex, true), onClick = { Prefs.updateStartBg("color", hex) }) {
                    Box(Modifier.fillMaxSize().background(StartBg.parseColor(hex)))
                }
            }
        }
        "image" -> Row(Modifier.padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            TextButton(onClick = { pick.launch("image/*") }) { Text("Choose another image", color = Amber) }
            TextButton(onClick = { StartBg.removeImage(ctx); Prefs.touchStartImage(); Prefs.updateStartBg("none") }) {
                Text("Remove", color = Danger)
            }
        }
        else -> {}
    }
    if (Prefs.startBg == "none") {
        Text("Plain start page with no background. Choose Gradient, Colour or Image above to change it.", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 6.dp))
    } else {
        Text("Dim", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(start = 20.dp, top = 8.dp))
        Slider(
            Prefs.startDim, { Prefs.updateStartDim(it) }, valueRange = 0f..0.9f,
            colors = SliderDefaults.colors(thumbColor = Amber, activeTrackColor = Amber, inactiveTrackColor = GraphiteHigh),
            modifier = Modifier.padding(horizontal = 16.dp),
        )
        Text("Blur", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(start = 20.dp))
        Slider(
            Prefs.startBlur, { Prefs.updateStartBlur(it) }, valueRange = 0f..24f,
            colors = SliderDefaults.colors(thumbColor = Amber, activeTrackColor = Amber, inactiveTrackColor = GraphiteHigh),
            modifier = Modifier.padding(horizontal = 16.dp),
        )
    }
}

@Composable
private fun ControlsSection() {
    Text(
        "Choose what each gesture does.", color = Muted, fontSize = 13.sp,
        modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
    )
    Section("Toggles")
    SwitchRow("Swipe the address bar to change tab", "Swipe left or right on the URL pill", Prefs.gestureSwipeTabs) { Prefs.updateGestureSwipeTabs(it) }
    SwitchRow("Hide bars on scroll", "Scrolling down tucks the toolbar away, scrolling up brings it back", Prefs.gestureBarHide) { Prefs.updateGestureBarHide(it) }
    Section("Gestures")
    GestureSlot.values().forEach { slot -> GestureRow(slot) }
    LinkRow("Reset gestures to default") { GestureSlot.values().forEach { Prefs.updateGestureAction(it.name, it.def.name) } }
    Section("Fixed")
    listOf(
        "Scroll the page" to "Hide or show the bars",
        "Tap the address bar" to "Search or type a URL",
        "Long-press a link or image" to "Open the context menu",
    ).forEach { (g, a) ->
        Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(g, color = Mist, fontSize = 15.sp, modifier = Modifier.weight(1f))
            Text(a, color = Muted, fontSize = 13.sp)
        }
    }
}

@Composable
private fun GestureRow(slot: GestureSlot) {
    var open by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.fillMaxWidth().clickable { open = true }.padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            RowTile(LodicaIcons.Edit)
            Spacer(Modifier.width(14.dp))
            Text(slot.label, color = Mist, fontSize = 15.sp, modifier = Modifier.weight(1f))
            Text(slot.action.label, color = Amber, fontSize = 13.sp)
            Icon(LodicaIcons.Down, null, tint = Muted)
        }
        Box(Modifier.align(Alignment.TopEnd)) {
            DropdownMenu(open, { open = false }, containerColor = GraphiteHigh) {
                GestureAction.values().forEach { a ->
                    DropdownMenuItem(
                        text = { Text(a.label, color = if (a == slot.action) Amber else Mist) },
                        onClick = { Prefs.updateGestureAction(slot.name, a.name); open = false },
                    )
                }
            }
        }
    }
}

@Composable
private fun ChromeImportSection() {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    fun picker(run: (Uri) -> ChromeImport.Result, what: String) = { uri: Uri? ->
        if (uri != null) scope.launch {
            val msg = runCatching { withContext(Dispatchers.IO) { run(uri) } }
                .map { "Imported ${it.count} $what" + if (it.skipped > 0) " (${it.skipped} skipped)" else "" }
                .getOrElse { "Could not read that file" }
            Toast.makeText(ctx, msg, Toast.LENGTH_LONG).show()
        }
    }
    val pass = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument(), picker({ ChromeImport.passwords(ctx, it) }, "logins"))
    val hist = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument(), picker({ ChromeImport.history(ctx, it) }, "history entries"))
    Text(
        "Chrome shares nothing with other apps, so export first. Passwords: Chrome > Password Manager > Settings > Export (CSV). " +
            "History: Google Takeout > Chrome, then pick History.json. Delete the CSV afterwards: it holds plain-text passwords.",
        color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
    )
    LinkRow("Import passwords (CSV)") { pass.launch(arrayOf("text/*", "application/csv", "application/vnd.ms-excel", "application/octet-stream")) }
    LinkRow("Import history (History.json)") { hist.launch(arrayOf("application/json", "text/*", "application/octet-stream")) }
}

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
private fun DnsSection(wordsOnly: Boolean = false) {
    var rules by remember { mutableStateOf(false) }
    var server by remember { mutableStateOf(false) }
    var words by remember { mutableStateOf(false) }
    val n = Prefs.dnsPairs().size
    if (wordsOnly) LinkRow(Prefs.searchWordPairs().size.let { if (it == 0) "Search words" else "Search words ($it)" }) { words = true }
    else {
        LinkRow(if (n == 0) "Own domain names" else "Own domain names ($n)") { rules = true }
        LinkRow(if (Prefs.dnsServer.isBlank()) "DNS server: default" else "DNS server: custom") { server = true }
    }
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
        focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
    )
    if (rules) {
        val sheet = androidx.compose.material3.rememberModalBottomSheetState(skipPartiallyExpanded = true)
        var pairs by remember { mutableStateOf(Prefs.dnsPairs()) }
        var from by remember { mutableStateOf("") }
        var to by remember { mutableStateOf("") }
        fun save(l: List<List<String>>) { pairs = l; Prefs.updateDnsRules(l.joinToString("\n") { it[0] + " " + it[1] }) }
        androidx.compose.material3.ModalBottomSheet(
            onDismissRequest = { rules = false }, sheetState = sheet, containerColor = GraphiteRaised,
        ) {
            Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 24.dp)) {
                Text("Own domain names", color = Mist, fontSize = 20.sp)
                Text("Opening the domain loads the redirect target instead. Works in this browser only, without the VPS. A domain can be go.ogle, .home or *.lab.me.", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                OutlinedTextField(
                    from, { from = it }, Modifier.fillMaxWidth().padding(top = 12.dp), singleLine = true,
                    label = { Text("Domain to set", color = Muted) }, placeholder = { Text("go.ogle", color = Muted) }, colors = fieldColors,
                )
                OutlinedTextField(
                    to, { to = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true,
                    label = { Text("Domain to redirect to", color = Muted) }, placeholder = { Text("google.com", color = Muted) }, colors = fieldColors,
                )
                val f = from.trim().substringAfter("://").substringBefore('/').trimEnd('.').lowercase()
                val t = to.trim().let { if (it.contains("://")) it else it.substringBefore(' ') }.let { if (it.contains("://")) it else it.lowercase() }
                Button(
                    onClick = { save(pairs.filter { it[0] != f } + listOf(listOf(f, t))); from = ""; to = "" },
                    enabled = f.isNotEmpty() && !f.contains(' ') && t.isNotEmpty() && !t.contains(' '),
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = OnAmber),
                ) { Text("Add") }
                LazyColumn(Modifier.padding(top = 8.dp).heightIn(max = 280.dp)) {
                    items(pairs) { p ->
                        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(p[0], color = Mist, fontSize = 15.sp)
                                Text("→ " + p[1], color = Muted, fontSize = 13.sp)
                            }
                            IconButton(onClick = { save(pairs.filter { it !== p }) }) { Icon(LodicaIcons.Delete, "Remove", tint = Muted) }
                        }
                    }
                }
            }
        }
    }
    if (words) {
        val sheet = androidx.compose.material3.rememberModalBottomSheetState(skipPartiallyExpanded = true)
        var pairs by remember { mutableStateOf(Prefs.searchWordPairs()) }
        var word by remember { mutableStateOf("") }
        var site by remember { mutableStateOf("") }
        fun save(l: List<List<String>>) { pairs = l; Prefs.updateSearchWords(l.joinToString("\n") { it[0] + " " + it[1] }) }
        androidx.compose.material3.ModalBottomSheet(
            onDismissRequest = { words = false }, sheetState = sheet, containerColor = GraphiteRaised,
        ) {
            Column(Modifier.padding(horizontal = 20.dp).padding(bottom = 24.dp)) {
                Text("Search words", color = Mist, fontSize = 20.sp)
                Text("Typing only this word in the address bar opens the site, e.g. youtube opens youtube.com.", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 4.dp))
                OutlinedTextField(
                    word, { word = it }, Modifier.fillMaxWidth().padding(top = 12.dp), singleLine = true,
                    label = { Text("Word", color = Muted) }, placeholder = { Text("youtube", color = Muted) }, colors = fieldColors,
                )
                OutlinedTextField(
                    site, { site = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true,
                    label = { Text("Site", color = Muted) }, placeholder = { Text("youtube.com", color = Muted) }, colors = fieldColors,
                )
                val w = word.trim().lowercase()
                val u = site.trim()
                Button(
                    onClick = { save(pairs.filter { it[0] != w } + listOf(listOf(w, u))); word = ""; site = "" },
                    enabled = w.isNotEmpty() && !w.contains(' ') && u.isNotEmpty() && !u.contains(' '),
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = OnAmber),
                ) { Text("Add") }
                LazyColumn(Modifier.padding(top = 8.dp).heightIn(max = 280.dp)) {
                    items(pairs) { p ->
                        Row(Modifier.fillMaxWidth().padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(p[0], color = Mist, fontSize = 15.sp)
                                Text("→ " + p[1], color = Muted, fontSize = 13.sp)
                            }
                            IconButton(onClick = { save(pairs.filter { it !== p }) }) { Icon(LodicaIcons.Delete, "Remove", tint = Muted) }
                        }
                    }
                }
            }
        }
    }
    if (server) {
        var draft by remember { mutableStateOf(Prefs.dnsServer) }
        AlertDialog(
            onDismissRequest = { server = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("DNS server") },
            text = {
                Column {
                    Text("Your own DNS over HTTPS address. Leave blank for the default.", fontSize = 13.sp)
                    val bad = draft.isNotBlank() && !draft.trim().startsWith("https://")
                    OutlinedTextField(
                        draft, { draft = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true,
                        placeholder = { Text("https://dns.example.com/dns-query", color = Muted) }, colors = fieldColors,
                        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(
                            keyboardType = androidx.compose.ui.text.input.KeyboardType.Uri, autoCorrectEnabled = false,
                        ),
                        isError = bad,
                        supportingText = if (bad) ({ Text("Address must start with https://", color = Color(0xFFEF5350)) }) else null,
                    )
                }
            },
            confirmButton = {
                DlgPrimary(
                    onClick = { Prefs.updateDnsServer(draft); server = false },
                    enabled = draft.isBlank() || draft.trim().startsWith("https://"),
                ) { Text("Save") }
            },
            dismissButton = { DlgSecondary(onClick = { server = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun PlannerSetting() {
    var draft by remember { mutableStateOf(Prefs.plannerIcs) }
    Column(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
        Text("Paste the ICS export link of your Smartschool planner. It shows on the start page. Leave empty to remove it.", color = Muted, fontSize = 13.sp)
        OutlinedTextField(
            draft, { draft = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = true,
            placeholder = { Text("https://…/planner.ics", color = Muted) },
            colors = OutlinedTextFieldDefaults.colors(
                focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
                focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
            ),
        )
        TextButton(onClick = { Prefs.updatePlannerIcs(draft) }) { Text("Save", color = Amber) }
    }
}

/** Home and lock screen planner widget: what it lists and how see-through its backdrop is. */
@Composable
private fun PlannerWidgetSetting() {
    Column(Modifier.padding(horizontal = 20.dp, vertical = 8.dp)) {
        Text("Planner widget for the home screen and lock screen. Add it from the widget list.", color = Muted, fontSize = 13.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("full" to "Full planner", "tasks" to "Tasks and tests only").forEach { (k, l) ->
                val on = Prefs.plannerWidgetMode == k
                TextButton(onClick = { Prefs.updatePlannerWidgetMode(k) }) { Text(if (on) "• $l" else l, color = if (on) Amber else Muted) }
            }
        }
        Text("Widget transparency", color = Muted, fontSize = 13.sp)
        Slider(
            1f - Prefs.plannerWidgetAlpha, { Prefs.updatePlannerWidgetAlpha(1f - it) }, valueRange = 0f..1f,
            colors = SliderDefaults.colors(thumbColor = Amber, activeTrackColor = Amber, inactiveTrackColor = GraphiteHigh),
        )
    }
}

@Composable
private fun PlannerTextSetting(hint: String, example: String, single: Boolean, value: String, save: (String) -> Unit) {
    var draft by remember { mutableStateOf(value) }
    Column(Modifier.padding(horizontal = 16.dp, vertical = 6.dp)) {
        Text(hint, color = Muted, fontSize = 13.sp)
        OutlinedTextField(
            draft, { draft = it }, Modifier.fillMaxWidth().padding(top = 8.dp), singleLine = single, minLines = if (single) 1 else 3,
            placeholder = { Text(example, color = Muted) },
            colors = OutlinedTextFieldDefaults.colors(
                focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
                focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
            ),
        )
        TextButton(onClick = { save(draft) }) { Text("Save", color = Amber) }
    }
}

/** Picks which Notebook note the start page Notes card shows and adds quick notes to; empty means the newest notes. */
@Composable
private fun NotesBookPicker() {
    var open by remember { mutableStateOf(false) }
    var books by remember { mutableStateOf<List<be.syntaxya.lodica.engine.NoteInfo>?>(null) }
    val name = books?.firstOrNull { it.id == Prefs.notesBook }?.title?.ifBlank { "New note" }
    LinkRow("Notes notebook: " + (if (Prefs.notesBook.isEmpty()) "newest notes" else name ?: "chosen note")) { open = true }
    if (open) {
        LaunchedEffect(Unit) { books = withContext(Dispatchers.IO) { be.syntaxya.lodica.engine.Notebook.list() } }
        AlertDialog(
            onDismissRequest = { open = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Notes notebook") },
            text = {
                Column {
                    LinkRow("Newest notes") { Prefs.updateNotesBook(""); open = false }
                    if (books == null) Text("Loading notes", color = Muted)
                    books?.forEach { b -> LinkRow(b.title.ifBlank { "New note" }) { Prefs.updateNotesBook(b.id); open = false } }
                }
            },
            confirmButton = {},
            dismissButton = { DlgSecondary({ open = false }) { Text("Cancel") } },
        )
    }
}
