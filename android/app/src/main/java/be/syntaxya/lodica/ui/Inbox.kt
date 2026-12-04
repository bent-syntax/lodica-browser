package be.syntaxya.lodica.ui

import be.syntaxya.lodica.ui.theme.LodicaIcons
import android.text.format.DateUtils
import android.widget.Toast
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.KeyboardType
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import be.syntaxya.lodica.engine.Mail
import be.syntaxya.lodica.engine.Relay
import be.syntaxya.lodica.tabs.TabManager
import be.syntaxya.lodica.ui.theme.Amber
import be.syntaxya.lodica.ui.theme.Coral
import be.syntaxya.lodica.ui.theme.Danger
import be.syntaxya.lodica.ui.theme.GraphiteHigh
import be.syntaxya.lodica.ui.theme.GraphiteRaised
import be.syntaxya.lodica.ui.theme.Mist
import be.syntaxya.lodica.ui.theme.Muted

/** Hidden-email aliases and the mail the relay received for them. */
@Composable
fun InboxScreen() {
    LaunchedEffect(Unit) { Relay.refresh() }
    val sel = Relay.selected
    val mail = sel?.let { id -> Relay.mails.firstOrNull { it.id == id } }
    if (sel != null && mail != null) MailDetail(mail) else MailList()
}

@Composable
private fun MailList() {
    var confirm by remember { mutableStateOf<Confirm?>(null) }
    Column(Modifier.fillMaxSize()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) { TopBar("Inbox") { Ui.back() } }
            IconButton(onClick = { Relay.refresh() }, enabled = !Relay.loading) {
                Icon(LodicaIcons.Reload, "Refresh", tint = if (Relay.loading) Muted else Mist)
            }
        }
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(bottom = 32.dp)) {
            item { Section("Mail") }
            Relay.error?.let { e -> item {
                Row(Modifier.padding(horizontal = 20.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(e, color = Coral, fontSize = 13.sp, modifier = Modifier.weight(1f))
                    TextButton(onClick = { Relay.refresh() }, enabled = !Relay.loading) { Text("Retry", color = Amber) }
                }
            } }
            if (Relay.mails.isEmpty()) item {
                Text(
                    if (Relay.loading) "Loading…" else if (Relay.error != null) "Mail unknown. Tap refresh to retry" else "No mail yet",
                    color = Muted, fontSize = 15.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp),
                )
            }
            items(Relay.mails, key = { "m" + it.id }) { m ->
                Column(
                    Modifier.fillMaxWidth().clickable { Relay.selected = m.id }
                        .padding(horizontal = 20.dp, vertical = 8.dp),
                ) {
                    Text(m.subject.ifBlank { "(no subject)" }, color = Mist, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Text(
                        "${when_(m)} · ${m.from.ifBlank { "unknown sender" }}",
                        color = Muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        Relay.siteOf(m.to)?.let { "for $it · ${m.to}" } ?: m.to,
                        color = Muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
            }

            item { Section("Addresses") }
            item {
                var own by remember { mutableStateOf("") }
                val ctx = LocalContext.current
                Column(Modifier.padding(horizontal = 20.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        BasicTextField(
                            own, { own = it }, singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                            textStyle = TextStyle(color = Mist, fontSize = 15.sp),
                            cursorBrush = SolidColor(Amber),
                            decorationBox = { inner ->
                                Box(Modifier.fillMaxWidth().background(GraphiteHigh, CircleShape).padding(horizontal = 16.dp, vertical = 12.dp)) {
                                    if (own.isEmpty()) Text("Your own email", color = Muted, fontSize = 15.sp)
                                    inner()
                                }
                            },
                            modifier = Modifier.weight(1f),
                        )
                        TextButton(onClick = {
                            val a = Relay.addOwn(own)
                            if (a == null) Toast.makeText(ctx, "Enter a valid email address", Toast.LENGTH_SHORT).show()
                            else { own = ""; Toast.makeText(ctx, "Forward login mails from your email to ${a.address}", Toast.LENGTH_LONG).show() }
                        }) { Text("Add", color = Amber) }
                    }
                    Text(
                        "Forward login mails from your own email to the address shown. A code that arrives is filled into the open tab.",
                        color = Muted, fontSize = 12.sp, modifier = Modifier.padding(vertical = 8.dp),
                    )
                    var guide by remember { mutableStateOf(false) }
                    TextButton(onClick = { guide = true }) { Text("How to set up mail forwarding", color = Amber) }
                    if (guide) androidx.compose.material3.AlertDialog(
                        onDismissRequest = { guide = false },
                        containerColor = GraphiteRaised, titleContentColor = Mist, textContentColor = Muted,
                        title = { Text("Mail forwarding") },
                        text = {
                            Column(Modifier.verticalScroll(androidx.compose.foundation.rememberScrollState())) {
                                listOf(
        "1. Add your own email above" to "Type the email address you use for logins and press Add. Lodica shows a forwarding address that starts with login-.",
        "2. Gmail" to "Settings > See all settings > Forwarding and POP/IMAP > Add a forwarding address. Paste the Lodica address. Gmail sends a confirmation mail to it: open it here in the inbox and use the link or code. Then choose Forward a copy of incoming mail, or better make a filter (Filters and blocked addresses) for the sites you log in to and forward only those.",
        "3. Outlook" to "Settings > Mail > Forwarding. Turn on forwarding and enter the Lodica address. Rules (Settings > Mail > Rules) can forward only mails with words like code or verification.",
        "4. iCloud, Yahoo, others" to "Look for Forwarding, Auto-forward or Rules in the mail settings and forward to the Lodica address. If your provider asks to confirm, the confirmation arrives in this inbox.",
        "5. Use it" to "When a site mails you a login code, it arrives here and is filled into the open tab by itself. Forward only login mails, because every forwarded mail passes through your Lodica server.",
                                ).forEach { (t, b) ->
                                    Text(t, color = Mist, fontSize = 14.sp, fontWeight = androidx.compose.ui.text.font.FontWeight.Medium, modifier = Modifier.padding(top = 10.dp))
                                    Text(b, color = Muted, fontSize = 13.sp)
                                }
                            }
                        },
                        confirmButton = { be.syntaxya.lodica.ui.theme.DlgPrimary(onClick = { guide = false }) { Text("Got it") } },
                    )
                }
            }
            if (Relay.aliases.isEmpty()) item {
                Text(
                    "Tap \"Hidden email\" on a sign-up form to make one",
                    color = Muted, fontSize = 15.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp),
                )
            }
            items(Relay.aliases.sortedByDescending { it.created }, key = { "a" + it.address }) { a ->
                val ctx = LocalContext.current
                Row(Modifier.fillMaxWidth().padding(start = 20.dp, top = 4.dp, bottom = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        SelectionContainer { Text(a.address, color = Mist, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis) }
                        Text(
                            "${if (!a.own.isNullOrEmpty()) "Forwarded from ${a.own}" else a.site} · ${DateUtils.getRelativeTimeSpanString(a.created)}",
                            color = Muted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        )
                    }
                    if (a.own.isNullOrEmpty()) IconButton(onClick = {
                        Relay.reroll(a)?.let { Toast.makeText(ctx, "New address ${it.address}", Toast.LENGTH_LONG).show() }
                    }) { Icon(LodicaIcons.Reload, "New address", tint = Muted, modifier = Modifier.size(18.dp)) }
                    IconButton(onClick = {
                        confirm = Confirm("Forget address?", "${a.address} is removed from this list. Mail to it still arrives at the relay.", "Forget") {
                            Relay.forget(a)
                        }
                    }) { Icon(LodicaIcons.Close, "Forget", tint = Muted, modifier = Modifier.size(18.dp)) }
                }
            }
        }
    }
    confirm?.let { c -> ConfirmDialog(c) { confirm = null } }
}

@Composable
private fun MailDetail(m: Mail) {
    val ctx = LocalContext.current
    var confirm by remember { mutableStateOf<Confirm?>(null) }
    Column(Modifier.fillMaxSize()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.weight(1f)) { TopBar("Mail") { Ui.back() } }
            TextButton(onClick = {
                confirm = Confirm("Delete mail?", m.subject.ifBlank { "(no subject)" }, "Delete") {
                    Relay.delete(m) { ok ->
                        if (ok) Relay.selected = null
                        else Toast.makeText(ctx, "Couldn't delete", Toast.LENGTH_SHORT).show()
                    }
                }
            }) { Text("Delete", color = Danger) }
        }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp)) {
            Text(m.subject.ifBlank { "(no subject)" }, color = Mist, fontSize = 20.sp)
            Spacer(Modifier.height(6.dp))
            Text("From ${m.from.ifBlank { "unknown" }}", color = Muted, fontSize = 12.sp)
            Text("To ${m.to}${Relay.siteOf(m.to)?.let { " ($it)" } ?: ""}", color = Muted, fontSize = 12.sp)
            Text(when_(m), color = Muted, fontSize = 12.sp)
            if (m.links.isNotEmpty()) {
                Section("Links")
                m.links.forEach { url ->
                    Text(
                        url, color = Amber, fontSize = 13.sp, maxLines = 2, overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.fillMaxWidth().clickable { openLink(url) }.padding(vertical = 8.dp),
                    )
                }
            }
            HorizontalDivider(Modifier.padding(vertical = 12.dp), color = GraphiteHigh)
            SelectionContainer { Text(m.text.ifBlank { "(no text body)" }, color = Mist, fontSize = 15.sp) }
            Spacer(Modifier.height(32.dp))
        }
    }
    confirm?.let { c -> ConfirmDialog(c) { confirm = null } }
}

private fun when_(m: Mail): String {
    val t = m.receivedMs
    return if (t > 0) DateUtils.getRelativeTimeSpanString(t).toString() else m.date
}

/** Opens a mail link in a new tab and returns to the browser. */
internal fun openLink(url: String) {
    TabManager.open(url)
    Relay.selected = null
    Relay.incoming = null
    Ui.screen = Screen.Browser
}
