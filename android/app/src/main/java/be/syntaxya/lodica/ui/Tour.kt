package be.syntaxya.lodica.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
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

private data class TourStep(val icon: androidx.compose.ui.graphics.vector.ImageVector, val title: String, val body: String)

private val TOUR_STEPS = listOf(
    TourStep(LodicaIcons.Search, "Search or type an address", "Tap the bar at the bottom, type a search or a web address, then press Go on the keyboard."),
    TourStep(LodicaIcons.Tabs, "Tabs", "Open as many tabs as you like. The count button opens the tab switcher."),
    TourStep(LodicaIcons.Shield, "Built-in protection", "Ads and trackers are blocked everywhere. The shield in the address bar turns that off for the site you are on."),
    TourStep(LodicaIcons.Ai, "Ask AI", "Link your own AI in Settings to ask about the page you are on, right from the toolbar."),
    TourStep(LodicaIcons.Settings, "Make it yours", "Themes, dark mode, search words and more live in Settings. You can take this tour again there any time."),
)

/** First-run walkthrough. Shown once for a brand-new profile; Settings > About > Take the tour replays it. */
@Composable
fun TourHost() {
    if (!Ui.tourOpen) return
    var step by remember { mutableIntStateOf(0) }
    val finish = { Prefs.updateTourDone(true); Ui.tourOpen = false }
    BackHandler(enabled = true) { finish() }
    Box(Modifier.fillMaxSize().background(Graphite), contentAlignment = Alignment.Center) {
        Column(
            Modifier.fillMaxWidth().padding(24.dp).background(GraphiteRaised, RoundedCornerShape(12.dp))
                .border(1.dp, Line, RoundedCornerShape(12.dp)).padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Kite(26.dp, tail = false)
            val s = TOUR_STEPS[step]
            Icon(s.icon, null, tint = Amber, modifier = Modifier.size(56.dp))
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
