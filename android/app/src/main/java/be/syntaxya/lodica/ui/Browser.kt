package be.syntaxya.lodica.ui

import be.syntaxya.lodica.ui.theme.LodicaIcons
import be.syntaxya.lodica.ui.theme.themedFill
import be.syntaxya.lodica.ui.theme.DlgSecondary
import be.syntaxya.lodica.ui.theme.DlgPrimary
import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import be.syntaxya.lodica.engine.Diag
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import be.syntaxya.lodica.ui.theme.GraphiteHigh
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import kotlinx.coroutines.withTimeoutOrNull
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.composed
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.shadow
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.fragment.app.FragmentActivity
import kotlinx.coroutines.delay
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.mozilla.geckoview.GeckoSession
import org.mozilla.geckoview.GeckoView
import be.syntaxya.lodica.engine.Helper
import be.syntaxya.lodica.engine.History
import be.syntaxya.lodica.engine.Mail
import be.syntaxya.lodica.engine.Prefs
import be.syntaxya.lodica.engine.WebApps
import be.syntaxya.lodica.engine.Relay
import be.syntaxya.lodica.engine.Tilt
import androidx.compose.ui.layout.onSizeChanged
import be.syntaxya.lodica.engine.Visit
import be.syntaxya.lodica.tabs.Tab
import be.syntaxya.lodica.tabs.TabManager
import be.syntaxya.lodica.ui.theme.Amber
import be.syntaxya.lodica.ui.theme.ease
import be.syntaxya.lodica.ui.theme.MOTION_FAST
import be.syntaxya.lodica.ui.theme.MOTION_SLOW
import be.syntaxya.lodica.ui.theme.OnAmber
import be.syntaxya.lodica.ui.theme.Graphite
import be.syntaxya.lodica.ui.theme.GraphiteRaised
import be.syntaxya.lodica.ui.theme.KiteGradient
import be.syntaxya.lodica.ui.theme.Mist
import be.syntaxya.lodica.ui.theme.Muted

/** App root: the browser stays composed underneath so its GeckoView never gets torn down. */
@Composable
fun LodicaRoot() {
    Box(Modifier.fillMaxSize().background(Graphite)) {
        BrowserScreen()
        Overlay(Ui.screen == Screen.Tabs) { TabSwitcher() }
        Overlay(Ui.screen == Screen.Settings || Ui.screen == Screen.History || Ui.screen == Screen.Passwords || Ui.screen == Screen.Inbox) { SettingsScreen() }
        Overlay(Ui.screen == Screen.History) { HistoryScreen() }
    Overlay(Ui.screen == Screen.Downloads) { DownloadsScreen() }
        Overlay(Ui.screen == Screen.Passwords) { PasswordsScreen() }
        Overlay(Ui.screen == Screen.Inbox) { InboxScreen() }
        Overlay(Ui.screen == Screen.Chats) { ChatsScreen() }
        Overlay(Ui.screen == Screen.Room) { RoomScreen() }
        Overlay(Ui.screen == Screen.Notebook) { NotebookScreen() }
        Overlay(Ui.screen == Screen.PcScreen) { PcScreen() }
        if (Ui.qrOpen) QrSheet()
        PromptDialogs()
        if (Ui.menuOpen) MenuSheet()
        if (Ui.siteOpen) SiteSheet()
        TabManager.contextMenu?.let { ContextMenuSheet(it) }
        LiveOverlay()
        Ui.preview?.let { PreviewSheet(it) }
        Ui.reader?.let { ReaderSheet(it.first, it.second) }
        Ui.answer?.let { AnswerSheet(it) }
        AgentPanel()
        DownloadAnim()
        Ui.picker?.let { PickerDialog(it) }
        Ui.totpAsk?.let { TotpAskDialog(it) }
        ModePickDialog()
    }
}

/** Enter transition for a theme motion name, or null to keep the default. */
private fun motionIn(kind: String): androidx.compose.animation.EnterTransition? {
    val t = ease<Float>(MOTION_SLOW)
    val o = ease<androidx.compose.ui.unit.IntOffset>(MOTION_SLOW)
    return when (kind) {
        "fade" -> fadeIn(t)
        "slide" -> androidx.compose.animation.slideInHorizontally(o) { it } + fadeIn(t)
        "rise" -> androidx.compose.animation.slideInVertically(o) { it / 3 } + fadeIn(t)
        "drop" -> androidx.compose.animation.slideInVertically(o) { -it / 2 } + fadeIn(t)
        "zoom", "spin", "flip" -> androidx.compose.animation.scaleIn(ease(MOTION_SLOW), 0.3f) + fadeIn(t)
        "bounce" -> androidx.compose.animation.scaleIn(androidx.compose.animation.core.spring(0.45f, 260f), 0.5f) + fadeIn(t)
        else -> null
    }
}

/** Exit transition for a theme motion name, or null to keep the default. */
private fun motionOut(kind: String): androidx.compose.animation.ExitTransition? {
    val t = ease<Float>()
    val o = ease<androidx.compose.ui.unit.IntOffset>()
    return when (kind) {
        "fade" -> fadeOut(t)
        "slide" -> androidx.compose.animation.slideOutHorizontally(o) { it } + fadeOut(t)
        "rise" -> androidx.compose.animation.slideOutVertically(o) { -it / 3 } + fadeOut(t)
        "drop" -> androidx.compose.animation.slideOutVertically(o) { it / 2 } + fadeOut(t)
        "zoom", "spin", "flip", "bounce" -> androidx.compose.animation.scaleOut(ease(), 0.3f) + fadeOut(t)
        else -> null
    }
}

@Composable
private fun Overlay(visible: Boolean, content: @Composable () -> Unit) {
    val inKind = be.syntaxya.lodica.ui.theme.themeMotion("openAnim")
    val outKind = be.syntaxya.lodica.ui.theme.themeMotion("closeAnim")
    AnimatedVisibility(
        visible,
        enter = motionIn(inKind) ?: (slideInVertically(ease(MOTION_SLOW)) { it / 8 } + fadeIn(ease())),
        exit = motionOut(outKind) ?: (slideOutVertically(ease()) { it / 8 } + fadeOut(ease(MOTION_FAST))),
    ) {
        Surface(Modifier.fillMaxSize(), color = Graphite, contentColor = Mist) {
            Box(Modifier.systemBarsPadding()) { content() }
        }
    }
}

private val FILE_URL = Regex("\\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|rtf|txt|csv|epub)$", RegexOption.IGNORE_CASE)

private fun isFileUrl(url: String): Boolean =
    url.startsWith("file:") || url.startsWith("content:") || FILE_URL.containsMatchIn(url.substringBefore('#').substringBefore('?'))

@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun BrowserScreen() {
    val tab = TabManager.current
    val full = TabManager.fullscreen
    var query by remember { mutableStateOf(TextFieldValue()) }

    // The keyboard closing resizes the page and fires scroll events; they must not slide the bar down.
    var editEnded by remember { mutableLongStateOf(0L) }
    LaunchedEffect(Ui.editing, Ui.finding) { if (!Ui.editing && !Ui.finding) editEnded = System.currentTimeMillis() }
    DisposableEffect(Unit) {
        TabManager.onScroll = { dy, y ->
            val settling = System.currentTimeMillis() - editEnded < 700
            Ui.barOffset = if (Ui.barHidden) Ui.barHeight else if (y <= 0 || Ui.editing || Ui.finding || settling || !Prefs.gestureBarHide) 0f else (Ui.barOffset + dy).coerceIn(0f, Ui.barHeight)
        }
        onDispose { TabManager.onScroll = null }
    }
    // A file (PDF, document, local file) hides the bar by itself; a new page brings it back. Long-press toggles it by hand.
    LaunchedEffect(tab?.url) { Ui.barHidden = tab?.url?.let(::isFileUrl) == true }
    LaunchedEffect(Ui.editing, Ui.finding) { if (Ui.editing || Ui.finding) Ui.barHidden = false }
    // Opening the bar on a blank tab (e.g. from the widget) must not show text left over from an earlier edit.
    LaunchedEffect(Ui.editing) { if (Ui.editing && TabManager.current?.url == TabManager.HOME) query = TextFieldValue() }
    // Switching to another tab while the bar is being edited ends the edit (keyboard and focus follow Ui.editing).
    var editTab by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Ui.editing) { editTab = if (Ui.editing) TabManager.current?.id else null }
    LaunchedEffect(TabManager.current?.id) { if (Ui.editing && editTab != null && editTab != TabManager.current?.id) Ui.editing = false }
    LaunchedEffect(Ui.barHidden, Ui.barHeight) { Ui.barOffset = if (Ui.barHidden) Ui.barHeight else 0f }
    // Bottom toolbar slides with the page: tell Gecko how much of the viewport the bar still covers.
    LaunchedEffect(Unit) {
        snapshotFlow { Triple(Ui.barOffset, Ui.barHeight, TabManager.fullscreen) }.collect { (off, h, fs) ->
            val g = Ui.gecko ?: return@collect
            if (fs) {
                g.setDynamicToolbarMaxHeight(0); g.setVerticalClipping(0)
            } else {
                g.setDynamicToolbarMaxHeight(h.toInt())
                val clip = -off.toInt()
                g.setVerticalClipping(if (kotlin.math.abs(h.toInt() + clip) <= 2) -h.toInt() else clip)
            }
        }
    }
    // After the keyboard (or find bar) goes away Gecko can keep the shrunken or widened viewport: resend the size.
    val imeUp = WindowInsets.isImeVisible
    LaunchedEffect(imeUp, Ui.finding, Ui.editing) {
        if (imeUp || Ui.editing || Ui.finding) return@LaunchedEffect
        for (ms in longArrayOf(120, 400)) {
            kotlinx.coroutines.delay(ms)
            val g = Ui.gecko ?: return@LaunchedEffect
            g.requestLayout()
            g.setDynamicToolbarMaxHeight(if (TabManager.fullscreen) 0 else Ui.barHeight.toInt())
            // GeckoView throws a NullPointerException from panZoomController while it has no session (at launch, or between tabs).
            if (g.session != null) g.panZoomController.scrollBy(
                org.mozilla.geckoview.ScreenLength.zero(), org.mozilla.geckoview.ScreenLength.zero(),
                org.mozilla.geckoview.PanZoomController.SCROLL_BEHAVIOR_AUTO,
            )
        }
    }
    LaunchedEffect(tab) { Ui.showBar() }
    // A page (private, or one reloaded after sitting idle) can stay unpainted or leave a grey strip after a navigation: wake the compositor and re-send the toolbar height.
    LaunchedEffect(tab, tab?.url, tab?.session) {
        if (tab == null || tab.locked || Ui.editing || Ui.finding) return@LaunchedEffect
        for (ms in longArrayOf(150, 600, 1500)) {
            delay(ms)
            tab.session?.setActive(true)
            Ui.gecko?.let { it.requestLayout(); it.setDynamicToolbarMaxHeight(if (TabManager.fullscreen) 0 else Ui.barHeight.toInt()) }
        }
    }
    // Selecting or copying the address must never move the bar: pin it while editing or finding.
    LaunchedEffect(Ui.editing, Ui.finding) { if (Ui.editing || Ui.finding) Ui.showBar() }

    val haptic = androidx.compose.ui.platform.LocalHapticFeedback.current
    Box(
        Modifier.fillMaxSize()
            // The borders of a turned page show this dark gradient (Tilt rotate).
            .then(if (Tilt.active) Modifier.background(androidx.compose.ui.graphics.Brush.verticalGradient(
                listOf(androidx.compose.ui.graphics.Color(0xFF0B0C12), androidx.compose.ui.graphics.Color(0xFF132052)))) else Modifier)
            // Page sits below the status bar (not in fullscreen). The bottom bar pads itself for the nav bar.
            .then(if (full) Modifier else Modifier.statusBarsPadding().imePadding())
            .clipToBounds()
            // Long-press where the hidden bar sat brings it back. Watches only (never consumes), so taps there still reach the page.
            .pointerInput(Ui.barHidden) {
                if (!Ui.barHidden) return@pointerInput
                awaitEachGesture {
                    val pass = androidx.compose.ui.input.pointer.PointerEventPass.Initial
                    val down = awaitFirstDown(requireUnconsumed = false, pass = pass)
                    if (down.position.y < size.height - maxOf(Ui.barHeight, 58.dp.toPx())) return@awaitEachGesture
                    // The timeout fires (null) only if the finger stays down and still.
                    val released = withTimeoutOrNull(viewConfiguration.longPressTimeoutMillis) {
                        while (true) {
                            val c = awaitPointerEvent(pass).changes.firstOrNull { it.id == down.id } ?: return@withTimeoutOrNull true
                            if (!c.pressed || (c.position - down.position).getDistance() > viewConfiguration.touchSlop) return@withTimeoutOrNull true
                        }
                    }
                    if (released == null) {
                        haptic.performHapticFeedback(androidx.compose.ui.hapticfeedback.HapticFeedbackType.LongPress)
                        Ui.barHidden = false
                    }
                }
            }
            // Size of the area the page fills; with the keyboard open (adjustResize) it shrinks and the turn follows.
            .onSizeChanged { Tilt.size(it.width, it.height) }
    ) {
        val locked = tab?.locked == true
        PageGestures(tab?.takeUnless { locked }, Modifier.fillMaxSize()) {
            GeckoHost(tab?.session?.takeUnless { locked }, Modifier.fillMaxSize())
        }

        val home = tab != null && tab.url == TabManager.HOME && !locked && Ui.screen == Screen.Browser
        AnimatedVisibility(home && !Ui.editing, enter = fadeIn(ease()), exit = fadeOut(ease(MOTION_FAST))) {
            StartPage(Modifier.fillMaxSize().tiltLayer())
        }
        if (Diag.overlay) androidx.compose.material3.Text(Diag.stats, color = androidx.compose.ui.graphics.Color.Yellow, fontSize = 12.sp,
            modifier = Modifier.align(Alignment.TopStart).background(androidx.compose.ui.graphics.Color(0xAA000000)).padding(4.dp))
        if (tab?.crashed == true && !locked) CrashedView(tab)
        if (locked) LockedView()

        AnimatedVisibility(Ui.editing, enter = fadeIn(ease(MOTION_FAST)), exit = fadeOut(ease(MOTION_FAST))) {
            // Sit exactly on top of the measured bar (it grows with the keyboard inset), not a guessed height.
            val barDp = with(androidx.compose.ui.platform.LocalDensity.current) { Ui.barHeight.toDp() }.coerceAtLeast(58.dp)
            Suggestions(query.text, Modifier.fillMaxSize().padding(bottom = barDp)) { go(it) }
        }

        if (!full) {
            // Offset is read in the layout phase, so scrolling moves the chips without recomposing the screen.
            Column(
                Modifier.align(Alignment.BottomCenter)
                    .offset { androidx.compose.ui.unit.IntOffset(0, -(Ui.barHeight - Ui.barOffset).coerceAtLeast(0f).toInt()) }
                    .padding(bottom = 8.dp).padding(horizontal = 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Ui.clipLink?.takeIf { !Ui.editing }?.let { ClipChip(it) }
                if (tab != null && !Ui.editing && !locked && tab.emailFocus && tab.emailSignup && Prefs.dummyLogin && (Relay.available || be.syntaxya.lodica.engine.Profile.usable()) && Relay.baseDomain(tab.host) !in Prefs.noDummy) HiddenEmailChip(tab)
                if (tab != null && !Ui.editing && !locked && WebApps.installable(tab) && tab.host !in Ui.installDismissed) InstallChip(tab)
                // Add-on page on addons.mozilla.org: the page's own install button is for Firefox, so offer Lodica's.
                if (tab != null && !Ui.editing && !locked) be.syntaxya.lodica.engine.Extensions.addonSlug(tab.url)?.let { AddonChip(it) }
                be.syntaxya.lodica.engine.Live.invite?.takeIf { !be.syntaxya.lodica.engine.Live.active && !Ui.editing }?.let { LiveInviteChip(it) }
                Relay.incoming?.let { MailBanner(it) }
            }
            BottomBar(query, { query = it }, Modifier.align(Alignment.BottomCenter))
        }
    }
}

/** Offered while an email field on a sign-up form has focus. */
@Composable
private fun HiddenEmailChip(tab: Tab) {
    val ctx = LocalContext.current
    var ask by remember { mutableStateOf(false) }
    // A sign-up page: choose between your saved details and random ones (a hidden email address and made-up name).
    if (ask) androidx.compose.material3.AlertDialog(
        onDismissRequest = { ask = false },
        containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
        title = { Text("Fill in this sign-up") },
        text = { Text("Use the details saved in Settings, or random data with a hidden email address.", fontSize = 13.sp) },
        confirmButton = {
            androidx.compose.foundation.layout.Column(horizontalAlignment = Alignment.End) {
                be.syntaxya.lodica.ui.theme.DlgPrimary(onClick = {
                    ask = false
                    if (!be.syntaxya.lodica.engine.Profile.usable()) { Ui.settingsTab = 12; Ui.settingsTarget = "Saved data"; Ui.screen = Screen.Settings }
                    else if (!Helper.fillSaved(tab)) Toast.makeText(ctx, "No form to fill on this page", Toast.LENGTH_SHORT).show()
                }) { Text(if (be.syntaxya.lodica.engine.Profile.usable()) "Saved data" else "Saved data (set up first)") }
                if (Relay.available) be.syntaxya.lodica.ui.theme.DlgSecondary(onClick = {
                    ask = false
                    if (!Helper.fill(tab)) Toast.makeText(ctx, "No email field on this page", Toast.LENGTH_SHORT).show()
                }) { Text("Random data") }
            }
        },
        dismissButton = { be.syntaxya.lodica.ui.theme.DlgSecondary(onClick = { ask = false }) { Text("Cancel") } },
    )
    Surface(
        shape = RoundedCornerShape(24.dp),
        color = GraphiteRaised,
        contentColor = Mist,
        shadowElevation = 4.dp,
        modifier = Modifier.padding(bottom = 6.dp),
    ) {
        Row(
            Modifier.clickable {
                ask = true
            }.padding(horizontal = 14.dp, vertical = 9.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(LodicaIcons.Email, null, tint = Amber, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(8.dp))
            Text(if (Relay.available) "Hidden email" else "Fill sign-up", fontSize = 15.sp)
        }
    }
}

/** A link the user copied elsewhere, offered when they come back to Lodica. */
/** Offered when the page declares an installable web app manifest. */
@Composable
private fun InstallChip(tab: be.syntaxya.lodica.tabs.Tab) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val name = remember(tab.manifest) { tab.manifest?.let { m -> listOf("short_name", "name").map { if (m.isNull(it)) "" else m.optString(it).trim() }.firstOrNull { it.isNotEmpty() } }.orEmpty() }
    Surface(shape = RoundedCornerShape(20.dp), color = GraphiteRaised, contentColor = Mist, shadowElevation = 4.dp, modifier = Modifier.padding(bottom = 6.dp)) {
        Row(Modifier.padding(start = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Install ${name.ifEmpty { tab.host }} as an app", fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            TextButton(onClick = { Ui.installDismissed += tab.host; WebApps.install(ctx, tab) }) { Text("Install", color = Amber, fontSize = 13.sp) }
            TextButton(onClick = { Ui.installDismissed += tab.host }) { Text("Not now", color = Muted, fontSize = 13.sp) }
        }
    }
}

/** The other person's page: a small rounded window top right (tap for fullscreen), never clickable through. */
@Composable
private fun LiveOverlay() {
    val live = be.syntaxya.lodica.engine.Live
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val frame = live.other
    // A viewer sees nothing while the sharer is away from the site; the sharer sees what the viewer looks at.
    if (!live.active || frame == null || (live.role == "viewer" && live.away)) return
    val shape = RoundedCornerShape(16.dp)
    if (!live.fullscreen) {
        Box(Modifier.fillMaxSize().padding(top = 64.dp, end = 12.dp), contentAlignment = Alignment.TopEnd) {
            androidx.compose.foundation.Image(
                frame.asImageBitmap(), "Shared page",
                Modifier.width(112.dp).aspectRatio(frame.width.toFloat() / frame.height.coerceAtLeast(1)).shadow(8.dp, shape).clip(shape)
                    .border(1.dp, be.syntaxya.lodica.ui.theme.Line, shape).clickable { live.fullscreen = true },
            )
        }
        return
    }
    androidx.activity.compose.BackHandler { live.fullscreen = false }
    Box(Modifier.fillMaxSize().background(androidx.compose.ui.graphics.Color.Black).clickable(enabled = false) {}) {
        androidx.compose.foundation.Image(frame.asImageBitmap(), "Shared page", Modifier.fillMaxSize(), contentScale = androidx.compose.ui.layout.ContentScale.Fit)
        // On the phone my own page becomes the small window while the other page is fullscreen.
        live.mine?.let { m ->
            Box(Modifier.align(Alignment.TopEnd).padding(top = 48.dp, end = 12.dp)) {
                androidx.compose.foundation.Image(m.asImageBitmap(), "My page",
                    Modifier.width(96.dp).aspectRatio(m.width.toFloat() / m.height.coerceAtLeast(1)).shadow(8.dp, shape).clip(shape).border(1.dp, be.syntaxya.lodica.ui.theme.Line, shape))
            }
        }
        Row(Modifier.align(Alignment.BottomCenter).padding(16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            be.syntaxya.lodica.ui.theme.DlgSecondary(onClick = { live.fullscreen = false }) { Text("Back") }
            if (live.role == "viewer" && live.url.isNotEmpty()) be.syntaxya.lodica.ui.theme.DlgPrimary(onClick = {
                live.fullscreen = false; TabManager.open(live.url)
            }) { Text("Open on my device") }
            be.syntaxya.lodica.ui.theme.DlgSecondary(onClick = { live.stop() }) { Text(if (live.role == "owner") "Stop sharing" else "Leave") }
        }
    }
}

/** Someone started sharing a page: offer to watch it. */
@Composable
private fun LiveInviteChip(inv: be.syntaxya.lodica.engine.Live.Invite) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    Surface(shape = RoundedCornerShape(20.dp), color = GraphiteRaised, contentColor = Mist, shadowElevation = 4.dp, modifier = Modifier.padding(bottom = 6.dp)) {
        Row(Modifier.padding(start = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            androidx.compose.foundation.layout.Column(Modifier.weight(1f, fill = false).padding(vertical = 8.dp)) {
                Text("${inv.name} is sharing a page", fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("While you watch, they see the page you are on too.", color = Muted, fontSize = 12.sp)
            }
            TextButton(onClick = { be.syntaxya.lodica.engine.Live.watch(ctx, inv) }) { Text("Watch", color = Amber, fontSize = 13.sp) }
            TextButton(onClick = { be.syntaxya.lodica.engine.Live.invite = null }) { Text("Not now", color = Muted, fontSize = 13.sp) }
        }
    }
}

@Composable
private fun AddonChip(slug: String) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    Surface(shape = RoundedCornerShape(20.dp), color = GraphiteRaised, contentColor = Mist, shadowElevation = 4.dp, modifier = Modifier.padding(bottom = 6.dp)) {
        Row(Modifier.padding(start = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("Add this extension to Lodica", fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            TextButton(onClick = { be.syntaxya.lodica.engine.Extensions.installFromStore(ctx, android.net.Uri.decode(slug)) }) { Text("Install into Lodica", color = Amber, fontSize = 13.sp) }
        }
    }
}

@Composable
private fun ClipChip(link: String) {
    val host = remember(link) { runCatching { android.net.Uri.parse(link).host.orEmpty() }.getOrDefault("").removePrefix("www.") }
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = GraphiteRaised,
        contentColor = Mist,
        shadowElevation = 4.dp,
        modifier = Modifier.padding(bottom = 6.dp).swipeAway { Ui.clipLink = null },
    ) {
        Row(Modifier.padding(start = 14.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(
                Modifier.clickable { Ui.clipLink = null; TabManager.open(link) }.padding(vertical = 9.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(LodicaIcons.Link, null, tint = Amber, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(8.dp))
                Text("Open copied link", fontSize = 15.sp)
                if (host.isNotEmpty()) {
                    Spacer(Modifier.width(6.dp))
                    Text(host, color = Muted, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            TextButton(onClick = { Ui.clipLink = null; Ui.preview = link }) { Text("Preview", color = Amber, fontSize = 13.sp) }
            IconButton(onClick = { Ui.clipLink = null }, modifier = Modifier.size(44.dp)) {
                Icon(LodicaIcons.Close, "Dismiss", tint = Muted, modifier = Modifier.size(16.dp))
            }
        }
    }
}

/** Shown instead of a private tab until the user confirms with biometrics or the screen lock. */
@Composable
private fun LockedView() {
    val act = LocalContext.current as FragmentActivity
    var error by remember { mutableStateOf<String?>(null) }
    fun unlock() {
        val t = TabManager.current ?: return
        if (!Biometric.available(act)) { TabManager.unlockPrivate(t); return }
        Biometric.unlock(act, "Unlock private tab", onOk = { TabManager.unlockPrivate(t) }, onError = { error = it })
    }
    LaunchedEffect(Unit) { unlock() }
    Column(
        Modifier.fillMaxSize().background(Graphite).padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(LodicaIcons.Lock, null, tint = Amber, modifier = Modifier.size(48.dp))
        Spacer(Modifier.height(12.dp))
        Text("Private tabs locked", color = Mist, style = MaterialTheme.typography.titleMedium)
        error?.let { Text(it, color = Muted, fontSize = 13.sp) }
        Spacer(Modifier.height(20.dp))
        Button(
            onClick = { error = null; unlock() },
            colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = OnAmber),
        ) { Text("Unlock") }
    }
}

/** Lets a bottom chip be flicked sideways to dismiss it; a short drag springs back. */
private fun Modifier.swipeAway(onDismiss: () -> Unit): Modifier = composed {
    var dx by remember { mutableFloatStateOf(0f) }
    this
        .graphicsLayer { translationX = dx; alpha = (1f - kotlin.math.abs(dx) / (size.width * 1.2f)).coerceIn(0f, 1f) }
        .pointerInput(Unit) {
            detectHorizontalDragGestures(
                onDragEnd = { if (kotlin.math.abs(dx) > size.width * 0.3f) onDismiss() else dx = 0f },
                onDragCancel = { dx = 0f },
            ) { _, delta -> dx += delta }
        }
}

/** A confirmation mail arrived for an alias we are watching. */
@Composable
private fun MailBanner(m: Mail) {
    val link = remember(m.id) { Relay.confirmLink(m) }
    val site = Relay.siteOf(m.to) ?: m.to.substringBefore('@')
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = GraphiteRaised,
        contentColor = Mist,
        shadowElevation = 4.dp,
        modifier = Modifier.fillMaxWidth().padding(bottom = 6.dp).swipeAway { Relay.incoming = null },
    ) {
        Row(Modifier.padding(start = 14.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(LodicaIcons.Email, null, tint = Amber, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text("Confirmation mail from $site", fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(m.subject.ifBlank { m.from }, color = Muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (link != null) TextButton(onClick = { openLink(link) }) { Text("Open link", color = Amber, fontSize = 13.sp) }
            TextButton(onClick = {
                Relay.incoming = null
                Relay.selected = m.id
                Ui.menuOpen = false
                Ui.screen = Screen.Inbox
            }) { Text("View", color = Mist, fontSize = 13.sp) }
            IconButton(onClick = { Relay.incoming = null }) {
                Icon(LodicaIcons.Close, "Dismiss", tint = Muted, modifier = Modifier.size(18.dp))
            }
        }
    }
}

/** The start page turns with the page (Tilt rotate); the page view itself is turned directly in [Tilt]. */
private fun Modifier.tiltLayer(): Modifier = graphicsLayer {
    if (Tilt.active) { rotationZ = Tilt.angle; scaleX = Tilt.zoomed; scaleY = Tilt.zoomed }
}

/** Hosts the single GeckoView; swapping tabs swaps the session, not the view. */
@Composable
private fun GeckoHost(session: GeckoSession?, modifier: Modifier) {
    val bg = Graphite.toArgb()
    // Under a full-screen overlay the page is invisible, so stop drawing it once the slide-in has finished.
    var covered by remember { mutableStateOf(false) }
    LaunchedEffect(Ui.screen) {
        if (Ui.screen == Screen.Browser) covered = false
        else { kotlinx.coroutines.delay(350); covered = true }
    }
    AndroidView(
        factory = { ctx ->
            GeckoView(ctx).apply {
                // GeckoView draws straight to a SurfaceView by default. Do not call setViewBackend(BACKEND_SURFACE_VIEW):
                // re-creating the surface view leaves the compositor without a surface and every page stays blank.
                // The TextureView option costs an extra GPU copy per frame and made scrolling choppy on 2-core GPUs.
                // Tilt rotate also needs the texture view: a surface view does not follow a rotated parent.
                val texture = !Prefs.fastRender || Prefs.tiltRotate
                Tilt.textureBackend = texture
                if (texture) {
                    setViewBackend(GeckoView.BACKEND_TEXTURE_VIEW)
                    // 120Hz panels give a texture view an 8.3ms budget that mid-range GPUs miss on every frame; 60Hz fits.
                    if (android.os.Build.VERSION.SDK_INT >= 35) requestedFrameRate = 60f
                }
                coverUntilFirstPaint(bg)
                Ui.gecko = this
                Tilt.attach(this)
            }
        },
        update = { v ->
            Ui.gecko = v
            // A hidden SurfaceView loses its surface and can come back blank, so only texture views are hidden.
            val hide = covered && Tilt.textureBackend
            val reveal = !hide && v.visibility != android.view.View.VISIBLE
            v.visibility = if (hide) android.view.View.INVISIBLE else android.view.View.VISIBLE
            // Some GPUs leave the texture view blank after it was hidden; wake the compositor again.
            if (reveal && v.session === session && session != null && TabManager.current?.locked != true) {
                session.setActive(true); session.setFocused(true)
            }
            if (v.session !== session) {
                if (v.session != null) v.releaseSession()
                if (session != null) {
                    // No cover here: a session that already painted never fires "first paint" again,
                    // so the cover would stay on screen as a black view.
                    v.setSession(session)
                    // select() activates the session before the view is attached; repeat it so the
                    // compositor resumes on the new surface.
                    if (TabManager.current?.locked != true) { session.setActive(true); session.setFocused(true) }
                    v.setDynamicToolbarMaxHeight(if (TabManager.fullscreen) 0 else Ui.barHeight.toInt())
                    // At launch the first frame can stay black until a touch makes the compositor draw: once the view has a
                    // size, wake the compositor again, and once more after the first layout settles.
                    for (wait in longArrayOf(0L, 300L, 900L)) v.postDelayed({
                        if (v.session === session && v.isAttachedToWindow && v.width > 0 && TabManager.current?.locked != true && Ui.screen == Screen.Browser) {
                            session.setActive(true); session.setFocused(true)
                            v.requestLayout(); v.invalidate()
                        }
                    }, wait)
                }
            }
        },
        onRelease = { v ->
            v.releaseSession()
            if (Ui.gecko === v) Ui.gecko = null
            Tilt.attach(null)
        },
        modifier = modifier,
    )
}

fun go(input: String) {
    val text = input.trim()
    if (text.isEmpty()) return
    Ui.editing = false
    if (Prefs.historySuggest && TabManager.current?.private != true && Prefs.isSearch(text)) History.search(text)
    TabManager.load(text)
}


private class Shortcut(val url: String, val title: String, val mine: Boolean)

@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
private fun StartPage(modifier: Modifier) {
    val top by produceState(emptyList<Visit>(), TabManager.current) {
        value = withContext(Dispatchers.IO) { runCatching { History.topSites(8) }.getOrDefault(emptyList()) }
    }
    val mine = Prefs.quickList()
    val seen = mine.map { runCatching { android.net.Uri.parse(it.first).host.orEmpty() }.getOrDefault("") }.toSet()
    val priv = TabManager.current?.private == true
    val hidden = Prefs.quickHidden.lines().toSet()
    val auto = if (Prefs.quickAuto && !priv) top.filter { runCatching { android.net.Uri.parse(it.url).host.orEmpty() }.getOrDefault("") !in hidden }.filter { !it.title.contains("Forbidden") && !it.title.startsWith("Problem loading") && !it.title.startsWith("Server not found") }.filter { runCatching { android.net.Uri.parse(it.url).host.orEmpty() }.getOrDefault("") !in seen }.take(maxOf(0, 8 - mine.size)) else emptyList()
    val tiles = mine.map { Shortcut(it.first, it.second, true) } + auto.map { Shortcut(it.url, runCatching { android.net.Uri.parse(it.url).host.orEmpty().removePrefix("www.") }.getOrDefault("").ifBlank { it.title }, false) }
    var adding by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf<Shortcut?>(null) }
    androidx.compose.foundation.layout.BoxWithConstraints(modifier.background(Graphite)) {
    val full = maxHeight
    StartBackdrop(Modifier.fillMaxSize())
    var q by remember { mutableStateOf("") }
    Column(
        Modifier.fillMaxWidth().verticalScroll(androidx.compose.foundation.rememberScrollState()).heightIn(min = full).padding(start = 24.dp, end = 24.dp, bottom = 72.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        if (TabManager.current?.private == true) IncognitoMark(72.dp)
        else Row(verticalAlignment = Alignment.CenterVertically) {
            Kite(72.dp, tail = false)
            Text("odica", color = Mist, fontSize = 34.sp, fontWeight = FontWeight.SemiBold)
        }
        Spacer(Modifier.height(28.dp))
        OutlinedTextField(
            q, { q = it },
            Modifier.fillMaxWidth().themedFill("barBg", "barTex", GraphiteRaised, RoundedCornerShape(50)),
            singleLine = true,
            shape = RoundedCornerShape(50),
            placeholder = { Text("Search the web", color = Muted) },
            leadingIcon = { Icon(LodicaIcons.Search, null, tint = Muted) },
            trailingIcon = {
                Box(Modifier.padding(end = 6.dp).size(44.dp).clip(CircleShape).background(Amber.copy(alpha = 0.18f))
                    .clickable { if (q.isNotBlank()) { askAi(q.trim()); q = "" } else go(q) }, contentAlignment = Alignment.Center) {
                    Icon(LodicaIcons.Ai, "Ask AI", tint = Amber, modifier = Modifier.size(20.dp))
                }
            },
            keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(imeAction = androidx.compose.ui.text.input.ImeAction.Search),
            keyboardActions = androidx.compose.foundation.text.KeyboardActions(onSearch = { go(q); q = "" }),
            colors = OutlinedTextFieldDefaults.colors(
                focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
                focusedBorderColor = Amber, unfocusedBorderColor = androidx.compose.ui.graphics.Color.Transparent,
                focusedContainerColor = androidx.compose.ui.graphics.Color.Transparent, unfocusedContainerColor = androidx.compose.ui.graphics.Color.Transparent,
            ),
        )
        Spacer(Modifier.height(28.dp))
        val cells: List<Shortcut?> = tiles + (if (mine.size < 24) listOf(null) else emptyList())
        cells.chunked(4).forEach { row ->
            Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), horizontalArrangement = Arrangement.SpaceEvenly) {
                row.forEach { s ->
                    if (s != null) SiteTile(s.url, s.title, { TabManager.load(s.url) }, { removing = s })
                    else Column(
                        Modifier.width(72.dp).clip(RoundedCornerShape(12.dp)).clickable { adding = true }.padding(vertical = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                    ) {
                        Box(Modifier.size(56.dp).themedFill("tileBg", "tileTex", GraphiteRaised, CircleShape), contentAlignment = Alignment.Center) {
                            Icon(LodicaIcons.Add, "Add shortcut", tint = Amber, modifier = Modifier.size(24.dp))
                        }
                        if (Prefs.shortcutNames) {
                            Spacer(Modifier.height(8.dp))
                            Text("Add", color = Muted, fontSize = 12.sp, maxLines = 1)
                        }
                    }
                }
                repeat(4 - row.size) { Spacer(Modifier.width(72.dp)) }
            }
        }
        if (!priv && Prefs.startPlanner) {
            Spacer(Modifier.height(20.dp))
            PlannerCard(Modifier.fillMaxWidth())
        }
        if (!priv && Prefs.startNotes) {
            Spacer(Modifier.height(20.dp))
            NotesCard(Modifier.fillMaxWidth())
        }
    }
    }
    if (adding) {
        var url by remember { mutableStateOf("") }
        var name by remember { mutableStateOf("") }
        val colors = OutlinedTextFieldDefaults.colors(
            focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
            focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
        )
        AlertDialog(
            onDismissRequest = { adding = false },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Add shortcut") },
            text = {
                Column {
                    OutlinedTextField(name, { name = it }, singleLine = true, label = { Text("Name", color = Muted) }, colors = colors)
                    OutlinedTextField(url, { url = it }, Modifier.padding(top = 8.dp), singleLine = true, label = { Text("Address", color = Muted) }, placeholder = { Text("example.com", color = Muted) }, colors = colors)
                }
            },
            confirmButton = {
                DlgPrimary(onClick = {
                    val u = url.trim().let { if (it.isEmpty() || Regex("^[a-z][a-z0-9+.-]*:", RegexOption.IGNORE_CASE).containsMatchIn(it)) it else (if (Prefs.isBareIp(it.substringBefore('/'))) "http://" else "https://") + it }
                    if (u.isNotEmpty()) Prefs.updateQuick(Prefs.quickList() + (u to name.trim().ifEmpty { android.net.Uri.parse(u).host.orEmpty().removePrefix("www.") }))
                    adding = false
                }) { Text("Add") }
            },
            dismissButton = { DlgSecondary(onClick = { adding = false }) { Text("Cancel") } },
        )
    }
    removing?.let { r ->
        AlertDialog(
            onDismissRequest = { removing = null },
            containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
            title = { Text("Remove ${r.title.ifBlank { r.url }}?") },
            confirmButton = { DlgPrimary(onClick = { if (r.mine) Prefs.updateQuick(Prefs.quickList().filter { it.first != r.url }) else Prefs.hideQuickHost(runCatching { android.net.Uri.parse(r.url).host.orEmpty() }.getOrDefault("")); removing = null }) { Text("Remove") } },
            dismissButton = { DlgSecondary(onClick = { removing = null }) { Text("Cancel") } },
        )
    }
}

@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
private fun SiteTile(url: String, title: String, onClick: () -> Unit, onLong: (() -> Unit)?) {
    val host = remember(url) { runCatching { android.net.Uri.parse(url).host.orEmpty() }.getOrDefault("").removePrefix("www.") }
    Column(
        Modifier.width(72.dp).clip(RoundedCornerShape(12.dp)).combinedClickable(onClick = onClick, onLongClick = onLong).padding(vertical = 6.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        val icon by produceState(be.syntaxya.lodica.engine.SiteIcons.cached(host), host) {
            // Retry after the 2 minute failure window so a tile that loaded while offline gets its logo later.
            var tries = 0
            while (value == null && host.isNotEmpty() && tries++ < 3) {
                value = withContext(Dispatchers.IO) { be.syntaxya.lodica.engine.SiteIcons.load(host, url.startsWith("http://")) }
                if (value == null) kotlinx.coroutines.delay(125_000)
            }
        }
        Box(Modifier.size(56.dp), contentAlignment = Alignment.Center) {
            val ic = icon
            if (ic != null && be.syntaxya.lodica.engine.SiteIcons.isDark(host)) Box(Modifier.size(56.dp).clip(RoundedCornerShape(12.dp)).background(Mist))
            if (ic != null) androidx.compose.foundation.Image(ic, null, Modifier.size(56.dp).clip(RoundedCornerShape(12.dp)), contentScale = androidx.compose.ui.layout.ContentScale.Fit)
            else if (host.firstOrNull()?.isLetter() == true) Text(host.first().uppercase(), color = Amber, fontWeight = FontWeight.SemiBold, fontSize = 20.sp)
            else Icon(LodicaIcons.Globe, null, tint = Muted, modifier = Modifier.size(24.dp))
        }
        if (Prefs.shortcutNames) {
            Spacer(Modifier.height(8.dp))
            Text(
                title.ifBlank { host }, color = Mist, fontSize = 12.sp,
                maxLines = 1, overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
private fun CrashedView(tab: Tab) {
    Column(
        Modifier.fillMaxSize().background(Graphite).padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Icon(LodicaIcons.Smile, null, tint = Muted, modifier = Modifier.size(48.dp))
        Spacer(Modifier.height(12.dp))
        Text("This tab crashed", color = Mist, style = MaterialTheme.typography.titleMedium)
        Text(tab.host, color = Muted, fontSize = 13.sp)
        Spacer(Modifier.height(20.dp))
        Button(
            onClick = { TabManager.reviveCrashed(tab) },
            colors = ButtonDefaults.buttonColors(containerColor = Amber, contentColor = OnAmber),
        ) { Text("Reload tab") }
    }
}
