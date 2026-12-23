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
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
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
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChange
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
        // Protection toggle lives in the site sheet (lock icon), so the bar stays Chrome-clean.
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
                tab!!.spawned && tab.awaiting -> "Opening page" // the opener can still write in it, so no address yet
                else -> Prefs.searchQuery(tab!!.url)
                    ?: Prefs.ownNameFor(tab.host)
                    ?: (if (Prefs.showRedirectOrigin && tab.origin.isNotEmpty()) tab.origin else null)
                    ?: tab.host.ifBlank { tab.url }
            }
            // The end of a long host is the part that says whose site it is, so that end always stays visible.
            val long = !home && !locked && label == tab?.host && label.length > 16
            val path = if (home || locked || long || tab == null || tab.host.isBlank() || label != tab.host) ""
                else tab.url.substringAfter("://").substringAfter(tab.host, "").substringBefore('?').substringBefore('#').trimEnd('/')
            Text(
                androidx.compose.ui.text.buildAnnotatedString {
                    append(label)
                    if (path.length > 1) withStyle(androidx.compose.ui.text.SpanStyle(color = Muted)) { append(path) }
                },
                color = if (home || locked) Muted else Mist,
                fontSize = 15.sp, maxLines = 1, overflow = if (long || label == tab?.host && path.length <= 1) TextOverflow.StartEllipsis else TextOverflow.Ellipsis,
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
    var focused by remember { mutableStateOf(false) }
    // Scrubbing: sliding a finger along the URL moves the caret at once; holding near an edge keeps panning that way.
    var layout by remember { mutableStateOf<androidx.compose.ui.text.TextLayoutResult?>(null) }
    var edge by remember { mutableIntStateOf(0) }
    val cur by rememberUpdatedState(query)
    val curOnQuery by rememberUpdatedState(onQuery)
    LaunchedEffect(edge) {
        while (edge != 0) {
            val q = cur
            val at = (q.selection.end + edge).coerceIn(0, q.text.length)
            if (at != q.selection.end || !q.selection.collapsed) curOnQuery(q.copy(selection = TextRange(at)))
            kotlinx.coroutines.delay(32)
        }
    }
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
        // Closes the search and returns to the page that was open, unchanged. It never goes back in the page's history.
        IconButton(onClick = { Ui.editing = false }) { Icon(LodicaIcons.Back, "Back to page", tint = Mist) }
        Box(
            Modifier.weight(1f).height(44.dp).clip(RoundedCornerShape(16.dp)).background(Graphite)
                // Initial pass: a horizontal slide is claimed before the field's own long-press selection sees it; taps pass through.
                .pointerInput(Unit) {
                    val edgePx = 36.dp.toPx()
                    awaitEachGesture {
                        val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                        var moved = 0f
                        var scrubbing = false
                        var acc = 0f
                        var base = 0
                        while (true) {
                            val ev = awaitPointerEvent(PointerEventPass.Initial)
                            val ch = ev.changes.firstOrNull { it.id == down.id } ?: break
                            if (!ch.pressed) break
                            val dx = ch.positionChange().x
                            if (!scrubbing) {
                                moved += dx
                                if (kotlin.math.abs(moved) > viewConfiguration.touchSlop) {
                                    scrubbing = true; acc = moved; base = cur.selection.end
                                }
                            } else acc += dx
                            if (scrubbing) {
                                ch.consume()
                                val inEdge = when {
                                    ch.position.x < edgePx -> -1
                                    ch.position.x > size.width - edgePx -> 1
                                    else -> 0
                                }
                                // In an edge zone only the pan loop moves the caret; the finger must not pull it back (that was the letter flicker).
                                // Whenever the zone changes the finger offset is rebased onto the caret, so leaving it causes no jump either.
                                if (inEdge != edge) { edge = inEdge; base = cur.selection.end; acc = 0f }
                                if (inEdge == 0) {
                                    val len = cur.text.length
                                    val charW = ((layout?.size?.width ?: 0).toFloat() / len.coerceAtLeast(1)).coerceAtLeast(6f)
                                    val at = (base + (acc / charW).toInt()).coerceIn(0, len)
                                    if (at != cur.selection.end || !cur.selection.collapsed) curOnQuery(cur.copy(selection = TextRange(at)))
                                } else { base = cur.selection.end; acc = 0f }
                            }
                        }
                        edge = 0
                    }
                }
                .padding(horizontal = 14.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            // Android's own caret handle (the teardrop under the cursor) is hidden: it moved the caret but never panned the text at the edges.
            // Sliding a finger on the field scrubs instead, with edge panning (below). Handles for a real selection stay visible.
            val handleColors = androidx.compose.foundation.text.selection.TextSelectionColors(
                handleColor = if (query.selection.collapsed) androidx.compose.ui.graphics.Color.Transparent else Amber,
                backgroundColor = Amber.copy(alpha = 0.3f),
            )
            androidx.compose.runtime.CompositionLocalProvider(androidx.compose.foundation.text.selection.LocalTextSelectionColors provides handleColors) {
            BasicTextField(
                value = query,
                onValueChange = { onQuery(selectPathOnWordPick(query, it)) },
                singleLine = true,
                onTextLayout = { layout = it },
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
                // Long-press-and-drag to move the caret or extend a selection (with the system's handles, magnifier and Cut/Copy/Paste/Translate
                // menu) and auto-scroll past the edge are BasicTextField's own built-in behaviour; Chrome's bar uses exactly the same thing.
                decorationBox = { inner ->
                    Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.CenterStart) {
                        if (query.text.isEmpty()) Text("Search with ${Prefs.search.label} or type URL", color = Muted, fontSize = 15.sp, maxLines = 1)
                        inner()
                    }
                },
            )
            }
        }
        // Like Chrome: just the field and one close button. It clears the text first, then closes the bar.
        IconButton(onClick = { if (query.text.isNotEmpty()) onQuery(TextFieldValue()) else Ui.editing = false }) {
            Icon(LodicaIcons.Close, "Close", tint = Mist)
        }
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
