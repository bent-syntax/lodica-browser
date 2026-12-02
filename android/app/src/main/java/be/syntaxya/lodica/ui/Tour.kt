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

private data class TourStep(val target: TourTarget, val title: String, val body: String)

private val TOUR_STEPS = listOf(
    TourStep(TourTarget.Bar, "Search or type an address", "This is the address bar. Tap it, type a search or a web address, then press Go on the keyboard."),
    TourStep(TourTarget.Tabs, "Tabs", "The count button opens the tab switcher. Open as many tabs as you like."),
    TourStep(TourTarget.Menu, "Menu", "Settings, history, downloads and more are in this menu. Tap the lock in the address bar to turn protection off for a site."),
    TourStep(TourTarget.None, "Built-in protection", "Ads and trackers are blocked everywhere. Link your own AI in Settings to ask about the page you are on."),
    TourStep(TourTarget.None, "Make it yours", "Themes, dark mode, search words and more live in Settings. You can take this tour again there any time."),
)

/** First-run walkthrough over the real browser: a ring marks where each thing is. Settings > About > Take the tour replays it. */
@Composable
fun TourHost() {
    if (!Ui.tourOpen) return
    var step by remember { mutableIntStateOf(0) }
    val finish = { Prefs.updateTourDone(true); Ui.tourOpen = false }
    BackHandler(enabled = true) { finish() }
    val s = TOUR_STEPS[step]
    val ai = be.syntaxya.lodica.engine.Ai.connected
    val ring = Modifier.border(2.dp, Amber, RoundedCornerShape(12.dp))
    Box(Modifier.fillMaxSize().background(androidx.compose.ui.graphics.Color.Black.copy(alpha = 0.72f)).pointerInput(Unit) { detectTapGestures { } }) {
        // The bar row is 56dp tall at the bottom; offsets follow its layout: menu 48, tab count 44 + 6, [AI 48], new tab 48.
        Box(Modifier.align(Alignment.BottomCenter).fillMaxWidth().navigationBarsPadding().height(56.dp)) {
            when (s.target) {
                TourTarget.Bar -> Box(Modifier.align(Alignment.CenterStart).padding(start = 6.dp, end = (6 + 48 + 50 + 48 + (if (ai) 48 else 0)).dp).fillMaxWidth().height(46.dp).then(ring))
                TourTarget.Tabs -> Box(Modifier.align(Alignment.CenterEnd).padding(end = 54.dp).size(44.dp).then(ring))
                TourTarget.Menu -> Box(Modifier.align(Alignment.CenterEnd).padding(end = 6.dp).size(48.dp).then(ring))
                TourTarget.None -> {}
            }
        }
        Column(
            Modifier.align(if (s.target == TourTarget.None) Alignment.Center else Alignment.BottomCenter)
                .fillMaxWidth().padding(24.dp).padding(bottom = if (s.target == TourTarget.None) 0.dp else 72.dp)
                .navigationBarsPadding()
                .background(GraphiteRaised, RoundedCornerShape(12.dp))
                .border(1.dp, Line, RoundedCornerShape(12.dp)).padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(s.title, color = Mist, fontSize = 20.sp, textAlign = TextAlign.Center)
            Text(s.body, color = Muted, fontSize = 13.sp, textAlign = TextAlign.Center)
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                TOUR_STEPS.indices.forEach { n ->
                    Box(Modifier.size(6.dp).background(if (n == step) Amber else Line, RoundedCornerShape(3.dp)))
                }
            }
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                DlgSecondary(onClick = { if (step > 0) step-- else finish() }, Modifier.weight(1f)) {
                    Text(if (step > 0) "Back" else "Skip")
                }
                DlgPrimary(onClick = { if (step == TOUR_STEPS.lastIndex) finish() else step++ }, Modifier.weight(1f)) {
                    Text(if (step == TOUR_STEPS.lastIndex) "Done" else "Next")
                }
            }
        }
    }
}
