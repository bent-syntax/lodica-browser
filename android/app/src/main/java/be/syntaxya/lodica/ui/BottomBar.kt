package be.syntaxya.lodica.ui

import android.graphics.Bitmap
import android.widget.Toast
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.gestures.detectHorizontalDragGesturesAfterLongPress
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.combinedClickable
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.type
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.mozilla.geckoview.GeckoSession
import be.syntaxya.lodica.engine.Engine
import be.syntaxya.lodica.engine.History
import be.syntaxya.lodica.engine.Prefs
import be.syntaxya.lodica.engine.Relay
import be.syntaxya.lodica.engine.Visit
import be.syntaxya.lodica.tabs.Tab
import be.syntaxya.lodica.tabs.TabManager
import be.syntaxya.lodica.ui.theme.themedFill
import be.syntaxya.lodica.ui.theme.LodicaIcons
import be.syntaxya.lodica.ui.theme.Amber
import be.syntaxya.lodica.ui.theme.ease
import be.syntaxya.lodica.ui.theme.MOTION_FAST
import be.syntaxya.lodica.ui.theme.OnAmber
import be.syntaxya.lodica.ui.theme.Coral
import be.syntaxya.lodica.ui.theme.Private
import be.syntaxya.lodica.ui.theme.Graphite
import be.syntaxya.lodica.ui.theme.GraphiteHigh
import be.syntaxya.lodica.ui.theme.GraphiteRaised
import be.syntaxya.lodica.ui.theme.KiteGradient
import be.syntaxya.lodica.ui.theme.Mist
import be.syntaxya.lodica.ui.theme.Muted
import be.syntaxya.lodica.engine.Ai

private enum class BarMode { Main, Edit, Find }

/** Bottom toolbar: address pill, find bar or URL editor, with a gradient load line on top. */
@Composable
fun BottomBar(query: TextFieldValue, onQuery: (TextFieldValue) -> Unit, modifier: Modifier) {
    val tab = TabManager.current
    val mode = when {
        Ui.finding -> BarMode.Find
        Ui.editing -> BarMode.Edit
        else -> BarMode.Main
    }
    Column(
        modifier.fillMaxWidth()
            .graphicsLayer { translationY = if (mode == BarMode.Main) Ui.barOffset else 0f }
            .onSizeChanged { Ui.barHeight = it.height.toFloat() }
            .background(GraphiteRaised)
            // Padding last: the bar colour and measured height include the nav-bar inset, so no page text shows under it.
            .navigationBarsPadding()
    ) {
        LoadLine(tab)
        AnimatedContent(
            mode,
            transitionSpec = { fadeIn(ease(MOTION_FAST)) togetherWith fadeOut(ease(MOTION_FAST)) },
            label = "bar",
        ) { m ->
            when (m) {
                BarMode.Main -> MainBar(tab) {
                    if (tab?.locked == true) return@MainBar
                    val url = tab?.url?.takeIf { it != TabManager.HOME }?.let { Prefs.searchQuery(it) ?: it }.orEmpty()
                    onQuery(TextFieldValue(url, TextRange(0, url.length)))
                    // Editing first: scroll events from the keyboard resize must not slide the bar while it is pinned.
                    Ui.editing = true
                    Ui.showBar()
                }
                BarMode.Edit -> EditBar(query, onQuery)
                BarMode.Find -> FindBar()
            }
        }
    }
}

@Composable
private fun LoadLine(tab: Tab?) {
    val loading = tab != null && tab.loading && tab.progress < 100
    val fill = remember { Animatable(1f) }
    LaunchedEffect(tab, loading) { if (loading) fill.snapTo(0.04f) }
    LaunchedEffect(tab?.progress, loading) {
        fill.animateTo(if (loading) (tab?.progress ?: 100).coerceAtLeast(4) / 100f else 1f, ease())
    }
    val alpha by animateFloatAsState(if (loading) 1f else 0f, ease(if (loading) MOTION_FAST else 420), label = "load")
    Box(Modifier.fillMaxWidth().height(2.dp).graphicsLayer { this.alpha = alpha }) {
        Box(Modifier.fillMaxWidth(fill.value).fillMaxHeight().background(Amber))
    }
}

@Composable
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
private fun MainBar(tab: Tab?, onEdit: () -> Unit) {
    val scope = rememberCoroutineScope()
    val haptic = LocalHapticFeedback.current
    val threshold = with(LocalDensity.current) { 56.dp.toPx() }
    var drag by remember { mutableFloatStateOf(0f) }

    Row(
        Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Shield(tab)
        Row(
            Modifier.weight(1f).height(44.dp)
                .graphicsLayer { translationX = drag; alpha = 1f - (kotlin.math.abs(drag) / (threshold * 3)).coerceAtMost(0.5f) }
                .themedFill("barBg", "barTex", Graphite, RoundedCornerShape(16.dp))
                .pointerInput(tab, Prefs.gestureSwipeTabs) {
                    if (!Prefs.gestureSwipeTabs) return@pointerInput
                    detectHorizontalDragGestures(
                        onDragEnd = {
                            val slot = when {
                                drag <= -threshold -> GestureSlot.ADDR_LEFT
                                drag >= threshold -> GestureSlot.ADDR_RIGHT
                                else -> null
                            }
                            if (slot != null && slot.action != GestureAction.NONE) {
                                haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                runGesture(slot.action, tab)
                            }
                            scope.launch { animate(drag, 0f, animationSpec = ease()) { v, _ -> drag = v } }
                        },
                        onDragCancel = { scope.launch { animate(drag, 0f, animationSpec = ease()) { v, _ -> drag = v } } },
                    ) { change, dx ->
                        change.consume()
                        drag += dx
                    }
                }
                .combinedClickable(onClick = onEdit, onLongClick = {
                    haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                    Ui.barHidden = true
                })
                .padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val home = tab == null || tab.url == TabManager.HOME
            val locked = tab?.locked == true
            val (icon, tint) = when {
                locked -> LodicaIcons.Lock to Private
                home -> LodicaIcons.Search to Muted
                tab!!.url.startsWith("https://") && tab.secure -> LodicaIcons.Lock to Muted
                tab.url.startsWith("http://") -> LodicaIcons.Warning to Coral
                else -> LodicaIcons.Globe to Muted
            }
            Box(
                Modifier.size(32.dp).clip(RoundedCornerShape(8.dp)).clickable(enabled = !home && !locked) { Ui.siteOpen = true },
                contentAlignment = Alignment.Center,
            ) { Icon(icon, if (home || locked) null else "Site security", tint = tint, modifier = Modifier.size(16.dp)) }
            Spacer(Modifier.width(4.dp))
            val label = when {
                locked -> "Private tab locked"
                home -> "Search or type URL"
                else -> Prefs.searchQuery(tab!!.url)
                    ?: Prefs.ownNameFor(tab.host)
                    ?: (if (Prefs.showRedirectOrigin && tab.origin.isNotEmpty()) tab.origin else null)
                    ?: tab.host.ifBlank { tab.url }
            }
            val path = if (home || locked || tab == null || tab.host.isBlank() || label != tab.host) ""
                else tab.url.substringAfter("://").substringAfter(tab.host, "").substringBefore('?').substringBefore('#').trimEnd('/')
            Text(
                androidx.compose.ui.text.buildAnnotatedString {
                    append(label)
                    if (path.length > 1) withStyle(androidx.compose.ui.text.SpanStyle(color = Muted)) { append(path) }
                },
                color = if (home || locked) Muted else Mist,
                fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f, fill = false),
            )
            val routed = !home && !locked && Relay.routed(tab!!.url)
            if (tab?.private == true || routed) Spacer(Modifier.weight(1f))
            if (routed) {
                Icon(LodicaIcons.Vpn, "Routed through VPS", tint = Amber, modifier = Modifier.size(16.dp))
            }
            if (tab?.private == true) {
                if (routed) Spacer(Modifier.width(6.dp))
                Text("Private", color = Private, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false)
            }
        }
        IconButton(onClick = { TabManager.open(TabManager.HOME, private = tab?.private == true); Ui.editing = false }) {
            Icon(LodicaIcons.Add, "New tab", tint = Mist)
        }
        if (be.syntaxya.lodica.engine.Ai.connected) {
            IconButton(onClick = {
                Ui.screen = Screen.Browser; be.syntaxya.lodica.engine.AiAgent.open = true; be.syntaxya.lodica.engine.AiAgent.minimized = false
            }) {
                Icon(LodicaIcons.Ai, "AI assistant", tint = Amber)
            }
        }
        TabCount(tab)
        IconButton(onClick = { Ui.menuOpen = true }) { Icon(LodicaIcons.MoreVertical, "Menu", tint = Mist) }
    }
}

@Composable
private fun Shield(tab: Tab?) {
    val ctx = LocalContext.current
    val trusted = tab?.trusted == true
    val on = Engine.ublock != null && !trusted
    Box(
        Modifier.size(44.dp).clip(RoundedCornerShape(8.dp)).clickable(enabled = tab != null) {
            val t = tab ?: return@clickable
            val msg = when {
                !TabManager.toggleTrust(t) -> "Wait for the page to load"
                t.trusted -> "Protection off for ${t.host}"
                else -> "Protection back on for ${t.host}"
            }
            Toast.makeText(ctx, msg, Toast.LENGTH_SHORT).show()
        },
        contentAlignment = Alignment.Center,
    ) {
        Icon(
            if (trusted) LodicaIcons.ShieldOff else LodicaIcons.Shield,
            if (trusted) "Protection off for this site" else "Protection on. Tap to trust this site",
            tint = if (on) Amber else Muted, modifier = Modifier.size(22.dp),
        )
        val n = tab?.blocked ?: 0
        if (n > 0 && !trusted) {
            Text(
                if (n > 99) "99+" else "$n",
                color = OnAmber, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, softWrap = false,
                modifier = Modifier.align(Alignment.TopEnd).padding(top = 4.dp, end = 2.dp)
                    .background(Amber, RoundedCornerShape(50)).padding(horizontal = 4.dp),
            )
        }
    }
}

@Composable
private fun TabCount(tab: Tab?) {
    val private = tab?.private == true
    val n = TabManager.tabs.count { it.private == private }
    Box(
        Modifier.padding(start = 6.dp).size(44.dp).clip(RoundedCornerShape(8.dp)).clickable { openTabs() },
        contentAlignment = Alignment.Center,
    ) {
        Box(
            Modifier.size(24.dp).border(1.75.dp, if (private) Private else Mist, RoundedCornerShape(6.dp)),
            contentAlignment = Alignment.Center,
        ) {
            Text(if (n > 99) ":D" else "$n", color = Mist, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

private val PATH_START = Regex("^(?:[a-zA-Z][a-zA-Z0-9+.-]*://[^/?#\\s]+|[^/?#\\s:]+(?::\\d+)?)(?=[/?#])")

/** Start of the path (the "/" after the host, scheme ignored) in typed URL text, or -1. */
internal fun pathStart(t: String): Int = if (t.any { it.isWhitespace() }) -1 else PATH_START.find(t)?.value?.length ?: -1

/** Clamp a text offset and scroll the field when a selection handle is dragged past its visible edge. */
internal fun edgeScrollOffset(text: String, offset: Int, handleX: Float, width: Float, edge: Float): Int {
    val px = when {
        width <= 0f || edge <= 0f -> 0f
        handleX < edge -> -((edge - handleX) / edge).coerceAtMost(1f)
        handleX > width - edge -> ((handleX - (width - edge)) / edge).coerceAtMost(1f)
        else -> 0f
    }
    val charsPerPx = text.length.coerceAtLeast(1) / width.coerceAtLeast(1f)
    return (offset + px * 3f * charsPerPx).roundToInt().coerceIn(0, text.length)
}

/** A double-tap that picks a word inside the path widens to the whole path and query, so Backspace leaves the bare domain. */
internal fun selectPathOnWordPick(old: TextFieldValue, new: TextFieldValue): TextFieldValue {
    if (new.text != old.text || !old.selection.collapsed || new.selection.collapsed) return new
    val ps = pathStart(new.text)
    if (ps < 0 || new.selection.min < ps || new.text.substring(ps) == "/") return new
    return new.copy(selection = TextRange(ps, new.text.length))
}

@Composable
private fun EditBar(query: TextFieldValue, onQuery: (TextFieldValue) -> Unit) {
    val focus = remember { FocusRequester() }
    val keyboard = LocalSoftwareKeyboardController.current
    val haptic = LocalHapticFeedback.current
    var focused by remember { mutableStateOf(false) }
    val currentQuery by rememberUpdatedState(query)
    val density = LocalDensity.current
    var fieldWidth by remember { mutableFloatStateOf(0f) }
    // While an edge long-press is walking the caret, the selection-handle gesture below must not adjust it too.
    var edgeCursor by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        focus.requestFocus()
        // Show the keyboard explicitly: the focus request alone can leave it hidden when the bar is opened from a widget or shortcut.
        kotlinx.coroutines.delay(60)
        keyboard?.show()
    }
    DisposableEffect(Unit) { onDispose { keyboard?.hide() } }

    Row(
        Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = { Ui.editing = false }) { Icon(LodicaIcons.Back, "Cancel", tint = Mist) }
        Box(
            Modifier.weight(1f).height(44.dp).clip(RoundedCornerShape(16.dp)).background(Graphite).padding(horizontal = 14.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            BasicTextField(
                value = query,
                onValueChange = { onQuery(selectPathOnWordPick(query, it)) },
                singleLine = true,
                textStyle = TextStyle(color = Mist, fontSize = 15.sp),
                cursorBrush = SolidColor(Amber),
                keyboardOptions = KeyboardOptions(
                    // Uri keyboards never autocorrect, so use the text keyboard when the user turns it on.
                    keyboardType = if (Prefs.autoCorrect) KeyboardType.Text else KeyboardType.Uri,
                    imeAction = ImeAction.Go,
                    autoCorrectEnabled = Prefs.autoCorrect,
                ),
                keyboardActions = KeyboardActions(onGo = { go(query.text) }),
                modifier = Modifier.fillMaxWidth().focusRequester(focus)
                    // Tapping the field keeps the keyboard up; only the back arrow closes it.
                    .onFocusChanged { focused = it.isFocused; if (it.isFocused) keyboard?.show() }
                    .onPreviewKeyEvent { ev ->
                        // Ctrl+Backspace on a hardware keyboard removes the word before the cursor.
                        if (ev.type == KeyEventType.KeyDown && ev.key == Key.Backspace && ev.isCtrlPressed && query.selection.collapsed && query.selection.start > 0) {
                            val end = query.selection.start
                            val start = query.text.substring(0, end).replace(Regex("(\\s*[^\\s/.\\-_?&=]+|\\s*[/.\\-_?&=]+|\\s+)$"), "").length
                            onQuery(TextFieldValue(query.text.substring(0, start) + query.text.substring(end), TextRange(start)))
                            true
                        } else false
                    }
                    // Only bring the keyboard back when it is gone: asking again while it is open restarts the input and throws the cursor back.
                    .pointerInput(Unit) { awaitEachGesture { awaitFirstDown(requireUnconsumed = false); if (!focused) keyboard?.show() } },
                // Wrap in a Box: the field scrolls its text to keep the cursor visible, which breaks when the placeholder shares the slot unwrapped.
                decorationBox = { inner ->
                    Box(
                        Modifier.fillMaxWidth().onSizeChanged { fieldWidth = it.width.toFloat() }
                            // Chrome-style cursor nudge: hold the left or right edge, then drag to walk the caret through a long URL.
                            // The field scrolls the caret into view, so the rest of the link becomes visible without selecting it.
                            .pointerInput(fieldWidth) {
                                val edge = with(density) { 24.dp.toPx() }
                                var startX = 0f
                                var dragged = 0f
                                detectHorizontalDragGesturesAfterLongPress(
                                    onDragStart = {
                                        startX = it.x; dragged = 0f
                                        edgeCursor = startX < edge || startX > fieldWidth - edge
                                        if (edgeCursor) haptic.performHapticFeedback(HapticFeedbackType.LongPress)
                                    },
                                    onHorizontalDrag = { change, amount ->
                                        if (edgeCursor) {
                                            change.consume()
                                            dragged += amount
                                            val q = currentQuery
                                            val caret = q.selection.start.coerceAtMost(q.selection.end)
                                            val next = edgeScrollOffset(q.text, caret, (startX + dragged).coerceIn(0f, fieldWidth), fieldWidth, edge)
                                            onQuery(q.copy(selection = TextRange(next)))
                                        }
                                    },
                                    onDragEnd = { edgeCursor = false },
                                    onDragCancel = { edgeCursor = false },
                                )
                            }
                            // Dragging a selection handle to the edge extends it; the field then scrolls the caret into view.
                            .pointerInput(fieldWidth) {
                                val edge = with(density) { 24.dp.toPx() }
                                awaitEachGesture {
                                    awaitFirstDown(requireUnconsumed = false)
                                    if (fieldWidth <= 0f) return@awaitEachGesture
                                    while (true) {
                                        val event = awaitPointerEvent()
                                        if (event.changes.none { it.pressed }) break
                                        if (edgeCursor) continue
                                        val x = event.changes.last().position.x
                                        val dx = when {
                                            x < edge -> -(edge - x)
                                            x > fieldWidth - edge -> x - (fieldWidth - edge)
                                            else -> 0f
                                        }
                                        if (dx != 0f) {
                                            val q = currentQuery
                                            val extendEnd = x >= fieldWidth / 2f
                                            val anchor = if (extendEnd) q.selection.end else q.selection.start
                                            val fixed = edgeScrollOffset(q.text, anchor, x, fieldWidth, edge)
                                            onQuery(q.copy(selection = if (extendEnd)
                                                TextRange(q.selection.start, fixed.coerceAtLeast(q.selection.start))
                                            else TextRange(fixed.coerceAtMost(q.selection.end), q.selection.end)))
                                        }
                                    }
                                }
                            },
                        contentAlignment = Alignment.CenterStart,
                    ) {
                        if (query.text.isEmpty()) Text("Search with ${Prefs.search.label} or type URL", color = Muted, fontSize = 15.sp, maxLines = 1)
                        inner()
                    }
                },
            )
        }
        if (Ai.connected) {
            IconButton(onClick = {
                Ui.screen = Screen.Browser; be.syntaxya.lodica.engine.AiAgent.open = true; be.syntaxya.lodica.engine.AiAgent.minimized = false; Ui.editing = false
            }) {
                Icon(LodicaIcons.Ai, "AI assistant", tint = Amber)
            }
        }
        if (query.text.isNotEmpty()) {
            if (query.text.length > 28) {
                // Long links need no manual scrolling: jump the text marker to the end.
                IconButton(onClick = { onQuery(query.copy(selection = TextRange(query.text.length))); focus.requestFocus() }) {
                    Icon(LodicaIcons.Forward, "Cursor to end", tint = Muted)
                }
            }
            IconButton(onClick = { onQuery(TextFieldValue()) }) { Icon(LodicaIcons.Close, "Clear", tint = Muted) }
        }
        // Tab switching stays reachable while typing.
        TabCount(TabManager.current)
    }
}

@Composable
private fun FindBar() {
    val focus = remember { FocusRequester() }
    LaunchedEffect(Unit) { focus.requestFocus() }
    LaunchedEffect(Ui.findQuery) {
        delay(140)
        find(Ui.findQuery, GeckoSession.FINDER_FIND_FORWARD)
    }

    Row(
        Modifier.fillMaxWidth().height(56.dp).padding(horizontal = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            Modifier.weight(1f).height(44.dp).clip(RoundedCornerShape(16.dp)).background(Graphite).padding(horizontal = 14.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            BasicTextField(
                value = Ui.findQuery,
                onValueChange = { Ui.findQuery = it },
                singleLine = true,
                textStyle = TextStyle(color = Mist, fontSize = 15.sp),
                cursorBrush = SolidColor(Amber),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { find(null, GeckoSession.FINDER_FIND_FORWARD) }),
                modifier = Modifier.fillMaxWidth().focusRequester(focus),
                decorationBox = { inner ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.weight(1f)) {
                            if (Ui.findQuery.isEmpty()) Text("Find in page", color = Muted, fontSize = 15.sp)
                            inner()
                        }
                        if (Ui.findCount.isNotEmpty()) Text(Ui.findCount, color = Muted, fontSize = 12.sp)
                    }
                },
            )
        }
        IconButton(onClick = { find(null, GeckoSession.FINDER_FIND_BACKWARDS) }) { Icon(LodicaIcons.Up, "Previous", tint = Mist) }
        IconButton(onClick = { find(null, GeckoSession.FINDER_FIND_FORWARD) }) { Icon(LodicaIcons.Down, "Next", tint = Mist) }
        IconButton(onClick = { Ui.stopFind() }) { Icon(LodicaIcons.Close, "Close", tint = Mist) }
    }
}

/** null text = step to the next/previous match of the last search. */
private fun find(text: String?, flags: Int) {
    val f = TabManager.current?.session?.finder ?: return
    if (text != null && text.isEmpty()) {
        f.clear(); Ui.findCount = ""; return
    }
    if (text == null && Ui.findQuery.isEmpty()) return
    f.find(text, flags).accept(
        { r -> Ui.findCount = if (r != null && r.found) "${r.current}/${r.total}" else "0/0" },
        { _ -> Ui.findCount = "0/0" },
    )
}

/** Snapshot the current page for its card, then show the tab switcher. */
fun openTabs() {
    Ui.editing = false
    if (Ui.finding) Ui.stopFind()
    Ui.menuOpen = false
    val tab = TabManager.current
    val g = Ui.gecko
    if (tab == null || g == null || g.session == null || tab.url == TabManager.HOME || tab.crashed || tab.locked) {
        Ui.screen = Screen.Tabs
        TabManager.lockPrivate()
        return
    }
    // Capture while the page is still on screen, then show the switcher. A capture that never answers
    // (compositor paused) must not leave the switcher stuck, so a short timeout opens it anyway.
    var shown = false
    fun show() { if (!shown) { shown = true; Ui.screen = Screen.Tabs; TabManager.lockPrivate() } }
    android.os.Handler(android.os.Looper.getMainLooper()).postDelayed({ show() }, 250)
    captureThumbnail(tab) { show() }
}

/** Grab the live page into the tab's card. Only works for the tab currently attached to the view. */
fun captureThumbnail(tab: be.syntaxya.lodica.tabs.Tab, done: () -> Unit = {}) {
    val g = Ui.gecko
    if (g == null || g.session == null || TabManager.current !== tab || tab.url == TabManager.HOME || tab.crashed || tab.locked) {
        done(); return
    }
    g.capturePixels().accept(
        { b ->
            // A blank frame keeps the previous thumbnail instead of replacing it with an empty card.
            if (b != null) { if (isBlank(b)) b.recycle() else { val s = shrink(b); tab.thumbnail = s; be.syntaxya.lodica.tabs.Thumbs.save(tab, s) } }
            done()
        },
        { _ -> done() },
    )
}

/** True when a coarse grid of pixels is one flat colour (or fully transparent): nothing was rendered. */
private fun isBlank(b: Bitmap): Boolean {
    if (b.width < 2 || b.height < 2) return true
    val first = b.getPixel(b.width / 2, b.height / 2)
    for (i in 1..7) for (j in 1..7) {
        val p = b.getPixel(b.width * i / 8, b.height * j / 8)
        if (p != first) return false
    }
    return (first ushr 24) == 0 || first == 0xFF000000.toInt()
}

private fun shrink(b: Bitmap): Bitmap {
    val w = 360
    if (b.width <= w) return b
    val s = Bitmap.createScaledBitmap(b, w, (b.height * w.toFloat() / b.width).toInt().coerceAtLeast(1), true)
    if (s !== b) b.recycle()
    return s
}

/** Search row, past searches, then history matches, ranked by recency and frequency. All local. */
@Composable
fun Suggestions(text: String, modifier: Modifier, onPick: (String) -> Unit) {
    val on = Prefs.historySuggest
    val visits by produceState(emptyList<Visit>(), text, on) {
        if (!on) { value = emptyList(); return@produceState }
        delay(60)
        value = withContext(Dispatchers.IO) {
            runCatching { if (text.isBlank()) History.topSites(8) else History.suggest(text, 8) }.getOrDefault(emptyList())
        }
    }
    val past by produceState(emptyList<String>(), text, on) {
        if (!on) { value = emptyList(); return@produceState }
        delay(60)
        value = withContext(Dispatchers.IO) { runCatching { History.suggestSearches(text, 3) }.getOrDefault(emptyList()) }
    }
    LazyColumn(modifier.background(Graphite), reverseLayout = true) {
        if (text.isNotBlank()) {
            item(key = "search") {
                SuggestionRow(LodicaIcons.Search, text.trim(), "Search ${Prefs.search.label}", Amber) { onPick(text) }
            }
        }
        items(past, key = { "q:$it" }) { q ->
            SuggestionRow(LodicaIcons.History, q, "Past search", Muted) { onPick(q) }
        }
        items(visits, key = { "u:" + it.url }) { v ->
            SuggestionRow(LodicaIcons.History, v.title.ifBlank { v.url }, v.url, Muted) { onPick(v.url) }
        }
    }
}

@Composable
private fun SuggestionRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String,
    tint: androidx.compose.ui.graphics.Color,
    onClick: () -> Unit,
) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(horizontal = 18.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(32.dp).clip(RoundedCornerShape(8.dp)).background(GraphiteHigh), contentAlignment = Alignment.Center) {
            Icon(icon, null, tint = tint, modifier = Modifier.size(18.dp))
        }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, color = Mist, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(subtitle, color = Muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}
