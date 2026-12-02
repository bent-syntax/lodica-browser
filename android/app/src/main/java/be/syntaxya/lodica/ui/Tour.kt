package be.syntaxya.lodica.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.platform.LocalDensity
import kotlinx.coroutines.flow.first
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import be.syntaxya.lodica.engine.Prefs
import be.syntaxya.lodica.ui.theme.DlgPrimary
import be.syntaxya.lodica.ui.theme.DlgSecondary
import be.syntaxya.lodica.ui.theme.Graphite
import be.syntaxya.lodica.ui.theme.GraphiteRaised
import be.syntaxya.lodica.ui.theme.Line
import be.syntaxya.lodica.ui.theme.LodicaIcons
import be.syntaxya.lodica.ui.theme.Mist
import be.syntaxya.lodica.ui.theme.Muted
import be.syntaxya.lodica.ui.theme.Amber

private enum class TourTarget { Bar, Tabs, Menu, None }

/** [done] is the action the user must perform; steps without one just have a Next button. */
private data class TourStep(val target: TourTarget, val title: String, val body: String, val done: (() -> Boolean)? = null)

private val TOUR_STEPS = listOf(
    TourStep(TourTarget.Bar, "Search or type an address", "This is the address bar. Tap it to try.") { Ui.editing },
    TourStep(TourTarget.Tabs, "Tabs", "The count button opens the tab switcher. Tap it to try.") { Ui.screen == Screen.Tabs },
    TourStep(TourTarget.Menu, "Menu", "Settings, history, downloads and more live here. Tap it to try. The lock in the address bar turns protection off for a site.") { Ui.menuOpen },
    TourStep(TourTarget.None, "Built-in protection", "Ads and trackers are blocked everywhere. Link your own AI in Settings to ask about the page you are on."),
    TourStep(TourTarget.None, "Make it yours", "Themes, dark mode, search words and more live in Settings. You can take this tour again there any time."),
)

/**
 * First-run walkthrough over the real browser. A step with an action dims everything except the thing it explains, which stays
 * tappable; the tour moves on only after the user did it. Settings > About > Take the tour replays it.
 */
@Composable
fun TourHost() {
    if (!Ui.tourOpen) return
    var step by remember { mutableIntStateOf(0) }
    var acted by remember { mutableStateOf(false) }
    val finish: () -> Unit = { Prefs.updateTourDone(true); Ui.tourOpen = false }
    BackHandler(enabled = true) { finish() }
    val s = TOUR_STEPS[step]
    val ai = be.syntaxya.lodica.engine.Ai.connected
    LaunchedEffect(step) {
        acted = false
        val check = s.done ?: return@LaunchedEffect
        snapshotFlow { check() }.first { it }
        acted = true
    }
    // Put the browser back the way the next step expects it.
    val next: () -> Unit = {
        Ui.editing = false; Ui.menuOpen = false
        if (Ui.screen == Screen.Tabs) Ui.screen = Screen.Browser
        if (step == TOUR_STEPS.lastIndex) finish() else step++
    }
    val waiting = s.done != null && !acted
    val dim = androidx.compose.ui.graphics.Color.Black.copy(alpha = 0.72f)
    val eat = Modifier.pointerInput(Unit) { detectTapGestures { } }
    BoxWithConstraints(Modifier.fillMaxSize()) {
        val d = LocalDensity.current
        val navB = with(d) { WindowInsets.navigationBars.getBottom(d).toDp() }
        val barTop = maxHeight - navB - 56.dp
        if (waiting) {
            // Hole over the element, in the bar row: menu 48, tab count 44 + 6, [AI 48], new tab 48, 6 padding.
            val hl: androidx.compose.ui.unit.Dp; val hr: androidx.compose.ui.unit.Dp
            when (s.target) {
                TourTarget.Bar -> { hl = 6.dp; hr = maxWidth - (6 + 48 + 50 + 48 + (if (ai) 48 else 0)).dp }
                TourTarget.Tabs -> { hl = maxWidth - 98.dp; hr = maxWidth - 54.dp }
                else -> { hl = maxWidth - 54.dp; hr = maxWidth - 6.dp }
            }
            val ht = barTop + 5.dp; val hb = barTop + 51.dp
            Box(Modifier.fillMaxWidth().height(ht).background(dim).then(eat))
            Box(Modifier.align(Alignment.TopStart).offset(y = hb).fillMaxWidth().height(maxHeight - hb).background(dim).then(eat))
            Box(Modifier.align(Alignment.TopStart).offset(y = ht).width(hl).height(hb - ht).background(dim).then(eat))
            Box(Modifier.align(Alignment.TopStart).offset(x = hr, y = ht).width(maxWidth - hr).height(hb - ht).background(dim).then(eat))
            Box(Modifier.align(Alignment.TopStart).offset(x = hl, y = ht).width(hr - hl).height(hb - ht).border(2.dp, Amber, RoundedCornerShape(12.dp)))
        } else if (s.done == null) Box(Modifier.fillMaxSize().background(dim).then(eat))
        val info = s.done == null
        Column(
            Modifier.align(if (info) Alignment.Center else if (waiting) Alignment.BottomCenter else Alignment.TopCenter)
                .fillMaxWidth().padding(24.dp).padding(bottom = if (waiting) 72.dp + navB else 0.dp, top = if (!info && !waiting) 24.dp else 0.dp)
                .background(GraphiteRaised, RoundedCornerShape(12.dp))
                .border(1.dp, Line, RoundedCornerShape(12.dp)).padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(if (acted) "Nice, that is it" else s.title, color = Mist, fontSize = 20.sp, textAlign = TextAlign.Center)
            Text(if (acted) "Close it again when you are ready, then tap Next." else s.body, color = Muted, fontSize = 13.sp, textAlign = TextAlign.Center)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                TOUR_STEPS.indices.forEach { n ->
                    Box(Modifier.size(6.dp).background(if (n == step) Amber else Line, RoundedCornerShape(3.dp)))
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                DlgSecondary(onClick = { if ((waiting || info) && step > 0) { step--; Ui.editing = false } else { finish() } }, Modifier.weight(1f)) {
                    Text(if (!waiting && !info) "Skip" else if (step > 0) "Back" else "Skip")
                }
                // Steps with an action only get Next once the user did it.
                if (!waiting) DlgPrimary(onClick = next, Modifier.weight(1f)) {
                    Text(if (step == TOUR_STEPS.lastIndex) "Done" else "Next")
                }
            }
        }
    }
}
