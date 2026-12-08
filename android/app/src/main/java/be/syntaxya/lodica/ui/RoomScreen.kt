package be.syntaxya.lodica.ui

import be.syntaxya.lodica.ui.theme.LodicaIcons
import be.syntaxya.lodica.ui.theme.DlgSecondary
import be.syntaxya.lodica.ui.theme.DlgPrimary
import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.ui.text.style.TextAlign
import kotlinx.coroutines.delay
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.shape.CircleShape
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.border
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.zIndex
import androidx.compose.foundation.layout.offset
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items as gridItems
import androidx.compose.foundation.text.InlineTextContent
import be.syntaxya.lodica.engine.Prefs
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withLink
import be.syntaxya.lodica.engine.Emojis
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.foundation.Image
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.asImageBitmap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.heightIn as heightInMax
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import be.syntaxya.lodica.engine.Room
import be.syntaxya.lodica.engine.RoomMsg
import be.syntaxya.lodica.ui.theme.Amber
import be.syntaxya.lodica.ui.theme.Danger
import be.syntaxya.lodica.ui.theme.GraphiteHigh
import be.syntaxya.lodica.ui.theme.GraphiteRaised
import be.syntaxya.lodica.ui.theme.Mist
import be.syntaxya.lodica.ui.theme.Muted

/** Shared chat room of the linked server. Listens only while this screen is open. */
@Composable
fun RoomScreen() {
    val ctx = LocalContext.current
    var name by remember { mutableStateOf(Room.name(ctx)) }
    var text by remember { mutableStateOf("") }
    var replyTo by remember { mutableStateOf<RoomMsg?>(null) }
    var sendError by remember { mutableStateOf<String?>(null) }
    val state = rememberLazyListState()
    val msgs = Room.messages
    var adding by remember { mutableStateOf(false) }
    var addPeople by remember { mutableStateOf(false) }
    if (addPeople) AddPeopleDialog(Room.room) { addPeople = false }
    var emojis by remember { mutableStateOf(false) }
    // Only the foreground, screen-on app counts as present: a locked or backgrounded phone must not mark chats read.
    var active by remember { mutableStateOf(false) }
    DisposableEffect(ctx) {
        val owner = ctx as? androidx.lifecycle.LifecycleOwner
        fun on() = (ctx.getSystemService(Context.POWER_SERVICE) as? android.os.PowerManager)?.isInteractive != false
        active = owner?.lifecycle?.currentState?.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED) != false && on()
        val obs = androidx.lifecycle.LifecycleEventObserver { _, e ->
            if (e == androidx.lifecycle.Lifecycle.Event.ON_RESUME) active = on()
            if (e == androidx.lifecycle.Lifecycle.Event.ON_PAUSE) active = false
        }
        owner?.lifecycle?.addObserver(obs)
        onDispose { owner?.lifecycle?.removeObserver(obs) }
    }
    DisposableEffect(Unit) { Emojis.syncNow(); Room.resumeOutbox(ctx); Room.loadChats(ctx); Room.discover(ctx); onDispose { Room.stop() } }
    LaunchedEffect(active) { if (active) { Room.loadChats(ctx); Room.loadUsers(ctx, open = true); Room.start() } else Room.stop() }
    LaunchedEffect(msgs.size) { if (msgs.isNotEmpty()) runCatching { state.animateScrollToItem(msgs.size - 1) } }
    LaunchedEffect(Room.room, msgs.size, active) { if (active) { Room.markRead(ctx); Room.loadReads() } }
    LaunchedEffect(Room.room, active) { while (active) { delay(3_000); Room.loadUsers(ctx, open = true); Room.loadReads() } }
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
        focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
    )

    val pick = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) { sendError = null; Room.upload(ctx, uri, name) { err -> if (err != null) sendError = err } }
    }

    if (adding) NewChatDialog { adding = false }
    if (emojis) AlertDialog(
        onDismissRequest = { emojis = false },
        confirmButton = { DlgPrimary({ emojis = false }) { Text("Close") } },
        title = { Text("Server emojis") },
        text = {
            if (Emojis.list.isEmpty()) Text("No server emojis yet. Sync them in Settings.", color = Muted)
            else LazyVerticalGrid(GridCells.Adaptive(48.dp), Modifier.heightIn(max = 300.dp)) {
                gridItems(Emojis.list.toList(), key = { it.name }) { e ->
                    val bmp = remember(e.name, e.at) { android.graphics.BitmapFactory.decodeFile(Emojis.file(e.name).path)?.asImageBitmap() }
                    if (bmp != null) Image(bmp, e.name, Modifier.padding(4.dp).size(56.dp).clickable { text += ":" + e.name + ":"; emojis = false })
                }
            }
        },
    )
    Column(Modifier.fillMaxSize().imePadding()) {
        TopBar("Server chat") { Ui.screen = Ui.returnTo }
        LazyRow(Modifier.fillMaxWidth().padding(horizontal = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            items((listOf("") + Room.chats).toList(), key = { it }) { r ->
                val on = Room.room == r
                Row(
                    Modifier.clip(RoundedCornerShape(50)).background(if (on) Amber else GraphiteRaised)
                        .clickable { Room.select(r) }.padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        (if (r.startsWith("grp:")) "# " else "") + Room.label(ctx, r),
                        color = if (on) GraphiteRaised else Mist, fontSize = 13.sp,
                    )
                    if (on && r.isNotEmpty()) {
                        Icon(
                            LodicaIcons.Close, "Remove chat", tint = GraphiteRaised,
                            modifier = Modifier.padding(start = 6.dp).clickable { Room.removeChat(ctx, r) },
                        )
                    }
                }
            }
            item {
                IconButton(onClick = { adding = true }) { Icon(LodicaIcons.Add, "New chat", tint = Amber) }
            }
            if (Room.room.startsWith("grp:")) item {
                TextButton(onClick = { addPeople = true }) { Text("Add people", color = Amber, fontSize = 13.sp) }
            }
        }
        Text(
            Room.error ?: when {
                Room.room.isEmpty() -> "Everyone linked to this server is in this room. Messages are not end-to-end encrypted and are kept 30 days."
                Room.room.startsWith("grp:") -> "Group chat. Anyone who adds a group with this exact name sees these messages. Not encrypted, kept 30 days."
                else -> "Private chat with ${Room.label(ctx, Room.room)}, matched by device name. Not encrypted, kept 30 days."
            },
            color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
        )
        LaunchedEffect(Unit) { while (true) { Room.refreshInvites(ctx); delay(10_000) } }
        Room.invites.forEach { inv -> InviteRow(inv) }
        val myName = Room.name(ctx)
        var costume by remember { mutableStateOf(false) }
        var myFace by remember { mutableStateOf(Room.myFace(ctx)) }
        var myArt by remember { mutableStateOf(Room.myArt(ctx)) }
        LaunchedEffect(Unit) { while (true) { myFace = Room.myFace(ctx); myArt = Room.myArt(ctx); delay(3000) } }
        if (costume) CostumeDialog(ctx, { costume = false }) { myFace = Room.myFace(ctx); myArt = Room.myArt(ctx) }
        val seenAt = HashMap<Long, MutableList<String>>()
        Room.reads.forEach { (n, id) ->
            if (n == myName) return@forEach
            val last = msgs.lastOrNull { it.id <= id } ?: return@forEach
            seenAt.getOrPut(last.id) { mutableListOf() }.add(n)
        }
        LazyColumn(
            Modifier.weight(1f).fillMaxWidth(), state = state,
            contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            val chips = msgs.filter { it.re > 0 }.groupBy { it.re }.mapValues { (_, l) -> l.groupBy { it.text }.map { (e, x) -> e to x.size } }
            items(msgs.filter { it.re == 0L }, key = { it.id }) { m ->
                Bubble(m, mine = Room.isMine(ctx, m.name), reactions = chips[m.id].orEmpty(), quoted = msgs.firstOrNull { it.id == m.rt && m.rt > 0 }, onReply = { replyTo = m })
                seenAt[m.id]?.sorted()?.let { here ->
                    Row(Modifier.fillMaxWidth().padding(end = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp, Alignment.End), verticalAlignment = Alignment.CenterVertically) {
                        here.forEach { n ->
                            val q = Room.peers.firstOrNull { it.name == n }
                            PeerFace(n, q?.face.orEmpty(), q?.art.orEmpty(), 20.dp)
                        }
                        Text("Seen by ${here.joinToString(", ")}", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(start = 4.dp))
                    }
                }
            }
            items(Room.pending.filter { it.room == Room.room }, key = { it.id }) { m -> Bubble(m, mine = true, waiting = true) }
        }
        val others = Room.peers.filter { it.online && it.name != myName }
        var peek by remember { mutableStateOf<Room.Peer?>(null) }
        peek?.let { p ->
            AlertDialog(
                onDismissRequest = { peek = null },
                title = { Text(p.name, color = Mist) },
                text = {
                    Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                        PeerFace(p.name, p.face, p.art, 96.dp)
                        Text((OS_GLYPH[p.os] ?: "💻") + " " + (OS_LABEL[p.os] ?: "Unknown") + " · online", color = Muted, fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp))
                    }
                },
                confirmButton = { TextButton(onClick = { val r = Room.dm(ctx, p.name); Room.addChat(ctx, r); Room.select(r); peek = null }) { Text("Private chat", color = Amber) } },
                dismissButton = { TextButton(onClick = { peek = null }) { Text("Close") } },
                containerColor = GraphiteRaised,
            )
        }
        val grip = if (Room.uploading == null && sendError == null) 12.dp else 0.dp
        Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp).offset(y = grip).zIndex(1f), verticalAlignment = Alignment.Bottom) {
            Row(Modifier.weight(1f).height(48.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                others.take(5).forEach { p ->
                    Box(Modifier.width(48.dp).height(48.dp).clickable { peek = p }) {
                        Box(Modifier.width(48.dp).height(48.dp)) {
                            val pose = if (p.typing) p.bubble.ifEmpty { p.art } else if (p.online) p.hands.ifEmpty { p.art } else p.art
                            if (pose.isNotEmpty()) CostumeArt(pose, 48.dp)
                            else if (p.face.isEmpty()) Avatar(p.name, 48.dp)
                            else Text(p.face, fontSize = 40.sp, modifier = Modifier.fillMaxWidth().align(Alignment.TopCenter), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                        }
                    }
                }
            }
            if (myArt.isNotEmpty()) CostumeArt(myArt, 28.dp, Modifier.clickable { costume = true }.padding(2.dp))
            else Text(myFace.ifEmpty { "🎭" }, fontSize = 15.sp, modifier = Modifier.clickable { costume = true }.padding(4.dp))
        }
        Room.uploading?.let { Text("Uploading $it%", color = Amber, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp)) }
        sendError?.let { Text(it, color = Muted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 20.dp)) }
        replyTo?.let { q ->
            Row(Modifier.fillMaxWidth().padding(horizontal = 20.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Replying to ${q.name}: ${q.text.take(60)}", color = Muted, fontSize = 12.sp, maxLines = 1, modifier = Modifier.weight(1f))
                TextButton(onClick = { replyTo = null }) { Text("Cancel", color = Muted) }
            }
        }
        Row(Modifier.fillMaxWidth().padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column {
                IconButton(enabled = Room.uploading == null, onClick = { pick.launch("*/*") }) { Icon(LodicaIcons.Clip, "Send a file (max 5 GB)", tint = Amber) }
                IconButton(onClick = { emojis = true }) { Icon(LodicaIcons.Smile, "Server emojis", tint = Amber) }
            }
            Column(Modifier.weight(1f)) {
                OutlinedTextField(
                    name, { name = it.take(32) },
                    Modifier.fillMaxWidth().onFocusChanged { f ->
                        if (!f.isFocused && name != Room.name(ctx)) Room.changeName(ctx, name) { now, refused ->
                            name = now
                            if (refused) sendError = "That name is already used by another device"
                        }
                    },
                    singleLine = true,
                    label = { Text("Your name", color = Muted) }, colors = fieldColors,
                )
                OutlinedTextField(
                    text, { text = it; if (it.isNotBlank()) Room.typing(ctx) }, Modifier.fillMaxWidth().padding(top = 6.dp), maxLines = 4,
                    placeholder = { Text(sendError ?: "Message", color = Muted) },
                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Default), colors = fieldColors,
                )
            }
            IconButton(
                enabled = text.isNotBlank(),
                onClick = {
                    val t = text
                    text = ""
                    sendError = null
                    val rt = replyTo?.id ?: 0
                    replyTo = null
                    Room.send(ctx, Room.name(ctx), t, rt = rt) { err -> if (err != null) { sendError = err; text = t } }
                },
            ) { Icon(LodicaIcons.Forward, "Send", tint = if (text.isNotBlank()) Amber else Muted) }
        }
    }
}

/** One pending group invitation: Join (asks for the password when the group has one). */
@Composable
private fun InviteRow(inv: Room.Invite) {
    val ctx = LocalContext.current
    var password by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    val label = inv.room.removePrefix("grp:")
    Column(Modifier.padding(horizontal = 20.dp, vertical = 4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text("${inv.owner} invited you to $label", color = Mist, fontSize = 13.sp, modifier = Modifier.weight(1f))
            if (inv.password) OutlinedTextField(
                value = password, onValueChange = { password = it }, singleLine = true, placeholder = { Text("Password", color = Muted, fontSize = 12.sp) },
                modifier = Modifier.width(120.dp),
                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber, focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh),
            )
            TextButton(onClick = {
                Room.groupJoin(ctx, label, password) { e ->
                    if (e == null) { Room.addChat(ctx, inv.room); Room.select(inv.room); Room.refreshInvites(ctx) } else error = e
                }
            }) { Text("Join", color = Amber) }
        }
        error?.let { Text(it, color = Danger, fontSize = 12.sp) }
    }
}

/** Invite more people to a group you own: type their device names, separated by commas. */
@Composable
private fun AddPeopleDialog(room: String, onDone: () -> Unit) {
    val ctx = LocalContext.current
    var names by remember { mutableStateOf("") }
    var error by remember { mutableStateOf<String?>(null) }
    AlertDialog(
        onDismissRequest = onDone,
        containerColor = GraphiteRaised,
        title = { Text("Add people to ${room.removePrefix("grp:")}", color = Mist) },
        text = {
            Column {
                OutlinedTextField(
                    value = names, onValueChange = { names = it }, placeholder = { Text("Names, separated by commas", color = Muted) },
                    colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber, focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh),
                )
                Text("Only the owner can add people.", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
                error?.let { Text(it, color = Danger, fontSize = 12.sp) }
            }
        },
        confirmButton = {
            DlgPrimary(enabled = names.isNotBlank(), onClick = {
                val list = names.split(",").map { it.trim() }.filter { it.isNotEmpty() }
                Room.groupSet(ctx, room.removePrefix("grp:"), null, null, list) { e -> if (e == null) onDone() else error = e }
            }) { Text("Invite") }
        },
        dismissButton = { DlgSecondary(onDone) { Text("Cancel") } },
    )
}

@Composable
private fun NewChatDialog(onDone: () -> Unit) {
    val ctx = LocalContext.current
    var target by remember { mutableStateOf("") }
    var isGroup by remember { mutableStateOf(false) }
    var password by remember { mutableStateOf("") }
    var inviteOnly by remember { mutableStateOf(false) }
    val invited = remember { mutableStateListOf<String>() }
    var error by remember { mutableStateOf<String?>(null) }
    var working by remember { mutableStateOf(false) }
    val fieldColors = OutlinedTextFieldDefaults.colors(
        focusedTextColor = Mist, unfocusedTextColor = Mist, cursorColor = Amber,
        focusedBorderColor = Amber, unfocusedBorderColor = GraphiteHigh,
    )
    fun open() { val r = if (isGroup) Room.group(target) else Room.dm(ctx, target); Room.addChat(ctx, r); Room.select(r); onDone() }
    AlertDialog(
        onDismissRequest = onDone,
        containerColor = GraphiteRaised,
        title = { Text("New chat", color = Mist) },
        text = {
            Column {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    TextButton({ isGroup = false }) { Text("Private", color = if (!isGroup) Amber else Muted) }
                    TextButton({ isGroup = true }) { Text("Group", color = if (isGroup) Amber else Muted) }
                }
                if (!isGroup && Room.users.isNotEmpty()) {
                    Text("Available users", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
                    LazyColumn(Modifier.heightIn(max = 180.dp)) {
                        items(Room.users.toList(), key = { it }) { u ->
                            Text(
                                u, color = if (u == target) Amber else Mist, fontSize = 15.sp,
                                modifier = Modifier.fillMaxWidth().clickable { target = u }.padding(vertical = 10.dp),
                            )
                        }
                    }
                }
                OutlinedTextField(
                    target, { target = it.take(32); error = null }, singleLine = true, colors = fieldColors,
                    label = { Text(if (isGroup) "Group name" else "Device name", color = Muted) },
                )
                if (isGroup) {
                    OutlinedTextField(
                        password, { password = it.take(100); error = null }, singleLine = true, colors = fieldColors,
                        visualTransformation = androidx.compose.ui.text.input.PasswordVisualTransformation(),
                        label = { Text("Password (optional)", color = Muted) }, modifier = Modifier.padding(top = 6.dp),
                    )
                    Row(Modifier.fillMaxWidth().clickable { inviteOnly = !inviteOnly }.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        androidx.compose.material3.Switch(checked = inviteOnly, onCheckedChange = { inviteOnly = it })
                        Text("Invite only", color = Mist, fontSize = 15.sp, modifier = Modifier.padding(start = 10.dp))
                    }
                    if (Room.users.isNotEmpty()) {
                        Text("Invite people", color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp))
                        LazyColumn(Modifier.heightIn(max = 140.dp)) {
                            items(Room.users.toList(), key = { it }) { u ->
                                val on = u in invited
                                Text(
                                    (if (on) "✓ " else "") + u, color = if (on) Amber else Mist, fontSize = 15.sp,
                                    modifier = Modifier.fillMaxWidth().clickable { if (on) invited.remove(u) else invited.add(u) }.padding(vertical = 8.dp),
                                )
                            }
                        }
                    }
                }
                Text(
                    if (isGroup) "Without a password or invites, anyone who adds a group with this name can join."
                    else "Pick a user above, or type the name that device shows under \"Your name\".",
                    color = Muted, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp),
                )
                error?.let { Text(it, color = Danger, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp)) }
            }
        },
        confirmButton = {
            DlgPrimary(
                enabled = target.isNotBlank() && !working,
                onClick = {
                    if (!isGroup) { open(); return@DlgPrimary }
                    working = true; error = null
                    Room.bind(ctx)
                    // New or open group with options: create it. Locked group you are not in: join it. Otherwise just open it.
                    Room.groupInfo(target) { info, err ->
                        val fail = { e: String? -> working = false; if (e == null) open() else error = e }
                        when {
                            err != null -> { working = false; error = err }
                            info!!.protected && !info.member -> Room.groupJoin(ctx, target, password, fail)
                            (!info.protected && (password.isNotEmpty() || inviteOnly)) || (info.protected && info.member && (password.isNotEmpty() || invited.isNotEmpty())) ->
                                Room.groupSet(ctx, target, password.ifEmpty { null }, inviteOnly, invited.toList(), fail)
                            else -> fail(null)
                        }
                    }
                },
            ) { Text(if (working) "Opening…" else "Open") }
        },
        dismissButton = { DlgSecondary(onDone) { Text("Cancel") } },
    )
}

private val BUBBLE_SHAPES = linkedMapOf(
    "Round" to RoundedCornerShape(12.dp), "Square" to RoundedCornerShape(2.dp),
    "Pill" to RoundedCornerShape(20.dp), "Leaf" to RoundedCornerShape(20.dp, 4.dp, 20.dp, 4.dp),
)
private val BUBBLE_COLORS = listOf("#2B2E33", "#3B2A12", "#12343B", "#1F3B21", "#3B1F2E", "#2E2A4A", "#4A2323", "#F3F3F1")
private val REACTIONS = listOf("👍", "❤️", "😂", "😮", "😢", "🎉")

@Composable
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
private fun Bubble(m: RoomMsg, mine: Boolean, waiting: Boolean = false, reactions: List<Pair<String, Int>> = emptyList(), quoted: RoomMsg? = null, onReply: (() -> Unit)? = null) {
    val clip = androidx.compose.ui.platform.LocalClipboardManager.current
    val ctx = LocalContext.current
    var menu by remember { mutableStateOf(false) }
    var look by remember { mutableStateOf(false) }
    val key = if (mine) "" else m.name
    val parts = Prefs.bubbleStyles[key]?.split("|", limit = 2)
    val tint = parts?.getOrNull(0)?.takeIf { it.isNotEmpty() }?.let { runCatching { Color(android.graphics.Color.parseColor(it)) }.getOrNull() }
    val shape = BUBBLE_SHAPES[parts?.getOrNull(1)] ?: BUBBLE_SHAPES.getValue("Round")
    val light = tint != null && tint.luminance() > 0.6f
    if (menu) AlertDialog(
        onDismissRequest = { menu = false },
        title = { Text("Message", color = Mist) },
        text = {
            Column {
                Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    REACTIONS.forEach { e ->
                        Text(e, fontSize = 24.sp, modifier = Modifier.padding(4.dp).clickable {
                            menu = false
                            Room.send(ctx, Room.name(ctx), e, re = m.id) { }
                        })
                    }
                }
                if (m.fileId == null) TextButton(onClick = {
                    menu = false
                    clip.setText(androidx.compose.ui.text.AnnotatedString(m.text))
                    android.widget.Toast.makeText(ctx, "Message copied", android.widget.Toast.LENGTH_SHORT).show()
                }) { Text("Copy text", color = Mist) }
                if (onReply != null && !waiting) TextButton(onClick = { menu = false; onReply() }) { Text("Reply", color = Mist) }
                TextButton(onClick = { menu = false; look = true }) { Text(if (mine) "Your bubble look" else "Bubble look for ${m.name}", color = Mist) }
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = { menu = false }) { Text("Close") } },
        containerColor = GraphiteRaised,
    )
    if (look) {
        var col by remember { mutableStateOf(parts?.getOrNull(0).orEmpty()) }
        var shp by remember { mutableStateOf(parts?.getOrNull(1) ?: "Round") }
        var idea by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { look = false },
            title = { Text(if (mine) "Your bubble" else "Bubble of ${m.name}", color = Mist) },
            text = {
                Column {
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        BUBBLE_COLORS.forEach { c ->
                            Box(Modifier.size(28.dp).clip(CircleShape).background(Color(android.graphics.Color.parseColor(c)))
                                .border(if (c == col) 2.dp else 1.dp, if (c == col) Amber else Muted, CircleShape).clickable { col = c })
                        }
                    }
                    Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                        BUBBLE_SHAPES.keys.forEach { s ->
                            Text(s, color = if (s == shp) Amber else Mist, fontSize = 13.sp, modifier = Modifier.clickable { shp = s }.padding(4.dp))
                        }
                    }
                    androidx.compose.material3.OutlinedTextField(
                        value = idea, onValueChange = { idea = it }, singleLine = true,
                        label = { Text("Describe a bubble") }, modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                    )
                    TextButton(onClick = {
                        be.syntaxya.lodica.engine.Ai.makeBubble(idea) { result ->
                            result.onSuccess { (c, s) ->
                                col = c; shp = s
                                android.widget.Toast.makeText(ctx, "Bubble made", android.widget.Toast.LENGTH_SHORT).show()
                            }
                            result.onFailure { android.widget.Toast.makeText(ctx, it.message ?: "Could not make a bubble", android.widget.Toast.LENGTH_SHORT).show() }
                        }
                    }) { Text("Make with AI", color = Amber) }
                }
            },
            confirmButton = { TextButton(onClick = { Prefs.updateBubbleStyle(key, "$col|$shp"); look = false }) { Text("Save", color = Amber) } },
            dismissButton = { TextButton(onClick = { Prefs.updateBubbleStyle(key, null); look = false }) { Text("Reset") } },
            containerColor = GraphiteRaised,
        )
    }
    Box(Modifier.fillMaxWidth(), contentAlignment = if (mine) Alignment.CenterEnd else Alignment.CenterStart) {
        Column(
            Modifier.fillMaxWidth(0.88f).clip(shape).background(tint ?: if (mine) GraphiteHigh else GraphiteRaised)
                .combinedClickable(onClick = {}, onLongClick = { menu = true }).padding(12.dp),
        ) {
            val ink = if (light) androidx.compose.ui.graphics.Color(0xFF1B1C1F) else Mist
            if (!mine) {
                val q = Room.peers.firstOrNull { it.name == m.name }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PeerFace(m.name, q?.face.orEmpty(), q?.art.orEmpty(), 24.dp)
                    Text(m.name, color = if (light) androidx.compose.ui.graphics.Color(0xFF9A4B08) else Amber, fontSize = 12.sp)
                }
            }
            quoted?.let { Text("${it.name}: ${it.text.take(80)}", color = Muted, fontSize = 12.sp, maxLines = 2, modifier = Modifier.padding(bottom = 4.dp)) }
            if (m.fileId != null) FileBody(m) else SelectionContainer { EmojiText(m.text, ink) }
            if (reactions.isNotEmpty()) Row(Modifier.padding(top = 4.dp), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                reactions.forEach { (e, n) ->
                    Text(if (n > 1) "$e $n" else e, color = ink, fontSize = 12.sp, modifier = Modifier.border(1.dp, Muted, RoundedCornerShape(10.dp)).padding(horizontal = 6.dp, vertical = 2.dp))
                }
            }
            if (waiting) Text("Waiting for the server…", color = Muted, fontSize = 12.sp)
            Text(
                java.text.DateFormat.getTimeInstance(java.text.DateFormat.SHORT).format(java.util.Date(m.at)),
                color = if (light) androidx.compose.ui.graphics.Color(0xFF5F636A) else Muted, fontSize = 12.sp,
            )
        }
    }
}

/** An attachment: previewed only when it is a verified image, otherwise saved by the user. Never opened or run. */
@Composable
private fun FileBody(m: RoomMsg) {
    val ctx = LocalContext.current
    val id = m.fileId ?: return
    var preview by remember(id) { mutableStateOf<android.graphics.Bitmap?>(null) }
    var status by remember(id) { mutableStateOf<String?>(null) }
    var big by remember(id) { mutableStateOf(false) }
    val save = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) { uri ->
        if (uri != null) Room.scopeIo {
            val ok = runCatching { ctx.contentResolver.openOutputStream(uri)?.use { Room.saveFile(id, it) } == true }.getOrDefault(false)
            if (!ok) runCatching { android.provider.DocumentsContract.deleteDocument(ctx.contentResolver, uri) }
            status = if (ok) "Saved" else "Download failed"
        }
    }
    val size = when {
        m.fileSize < 1024 * 1024 -> "${maxOf(1, m.fileSize / 1024)} KB"
        m.fileSize < 1024L * 1024 * 1024 -> "%.1f MB".format(m.fileSize / 1048576.0)
        else -> "%.2f GB".format(m.fileSize / 1073741824.0)
    }
    Text(m.fileName, color = Mist, fontSize = (14 * Prefs.chatScale / 100f).sp)
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        TextButton({ save.launch(m.fileName.ifBlank { "file" }) }) { Text("Save ($size)", color = Amber) }
    }
    LaunchedEffect(id) {
        if (m.fileType.startsWith("image/") && preview == null && m.fileSize <= 20L * 1024 * 1024) withContext(Dispatchers.IO) {
            val bytes = Room.fetchFile(id)
            preview = bytes?.let { runCatching { android.graphics.BitmapFactory.decodeByteArray(it, 0, it.size) }.getOrNull() }
        }
    }
    // Tap the picture to see it big: a full-screen view you can close with a tap or Back.
    if (big) preview?.let { bmp ->
        androidx.compose.ui.window.Dialog(
            onDismissRequest = { big = false },
            properties = androidx.compose.ui.window.DialogProperties(usePlatformDefaultWidth = false),
        ) {
            Box(Modifier.fillMaxSize().background(androidx.compose.ui.graphics.Color.Black).clickable { big = false }) {
                Image(bmp.asImageBitmap(), m.fileName, Modifier.fillMaxSize(), contentScale = androidx.compose.ui.layout.ContentScale.Fit)
                Box(
                    Modifier.align(Alignment.TopEnd).padding(16.dp).size(40.dp).clip(CircleShape).background(GraphiteRaised.copy(alpha = 0.8f)).clickable { big = false },
                    contentAlignment = Alignment.Center,
                ) { Icon(LodicaIcons.Close, "Close", tint = Mist, modifier = Modifier.size(24.dp)) }
            }
        }
    }
    preview?.let { bmp ->
        Box(Modifier.fillMaxWidth().heightIn(max = (260 * Prefs.chatScale / 100f).dp).aspectRatio(bmp.width.toFloat() / bmp.height, matchHeightConstraintsFirst = true).clip(RoundedCornerShape(12.dp))) {
            Image(bmp.asImageBitmap(), m.fileName, Modifier.fillMaxSize().clickable { big = true }, contentScale = androidx.compose.ui.layout.ContentScale.Fit)
            Box(
                Modifier.align(Alignment.TopEnd).padding(8.dp).size(32.dp).clip(CircleShape).background(GraphiteRaised.copy(alpha = 0.8f)).clickable { save.launch(m.fileName.ifBlank { "file" }) },
                contentAlignment = Alignment.Center,
            ) { Icon(LodicaIcons.Download, "Download ${m.fileName}", tint = Mist, modifier = Modifier.size(24.dp)) }
        }
    }
    status?.let { Text(it, color = Muted, fontSize = 12.sp) }
}

/** Message text where :name: of a known server emoji is drawn as its image. */
@Composable
private fun EmojiText(t: String, ink: Color = Mist) {
    val known = Emojis.list.map { it.name }.toSet()
    val re = Regex(":([a-z0-9_]{1,32}):")
    val used = re.findAll(t).map { it.groupValues[1] }.filter { it in known }.toSet()
    val link = androidx.compose.ui.text.TextLinkStyles(androidx.compose.ui.text.SpanStyle(color = Amber, textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline))
    val urls = Regex("https?://[^\\s<>\"]+")
    val text = buildAnnotatedString {
        fun plain(s: String) {
            var p = 0
            for (u in urls.findAll(s)) {
                append(s.substring(p, u.range.first))
                val url = u.value.trimEnd('.', ',', ')', '!', '?', ';', ':')
                withLink(androidx.compose.ui.text.LinkAnnotation.Url(url, link)) { append(url) }
                p = u.range.first + url.length
            }
            append(s.substring(p))
        }
        var at = 0
        for (m in re.findAll(t)) {
            if (m.groupValues[1] !in used) continue
            plain(t.substring(at, m.range.first)); appendInlineContent(m.groupValues[1], m.value); at = m.range.last + 1
        }
        plain(t.substring(at))
    }
    val inline = used.associateWith { n ->
        InlineTextContent(Placeholder((27 * Emojis.scale / 100f).sp, (27 * Emojis.scale / 100f).sp, PlaceholderVerticalAlign.TextCenter)) {
            val bmp = remember(n) { android.graphics.BitmapFactory.decodeFile(Emojis.file(n).path)?.asImageBitmap() }
            if (bmp != null) Image(bmp, n, Modifier.fillMaxSize())
        }
    }
    Text(text, color = ink, fontSize = (14 * Prefs.chatScale / 100f).sp, inlineContent = inline)
}

private val OS_GLYPH = mapOf("android" to "🤖", "windows" to "🪟", "macos" to "🍎", "ios" to "📱", "linux" to "🐧")

private val OS_LABEL = mapOf("android" to "Android", "windows" to "Windows", "macos" to "macOS", "ios" to "iPhone", "linux" to "Linux")

/** A person's character at [size]: the costume drawing, else the emoji on a disc, else the drawn avatar. */
@Composable
private fun PeerFace(name: String, face: String, art: String, size: androidx.compose.ui.unit.Dp) {
    if (art.isNotEmpty()) CostumeArt(art, size)
    else if (face.isEmpty()) Avatar(name, size)
    else Box(Modifier.size(size).background(GraphiteRaised, androidx.compose.foundation.shape.CircleShape), contentAlignment = Alignment.Center) { Text(face, fontSize = (size.value / 2).sp) }
}

/** Cartoon avatar drawn from the name alone, same recipe as the desktop one, so it changes when the username changes. */
@Composable
private fun Avatar(name: String, size: androidx.compose.ui.unit.Dp) {
    var n = 7L
    for (c in name) n = (n * 31 + c.code) and 0xFFFFFFFFL
    fun pick(k: Long, m: Int) = ((n / k) % m).toInt()
    val bg = androidx.compose.ui.graphics.Color.hsl((n % 360).toFloat(), 0.55f, 0.45f)
    val shirt = androidx.compose.ui.graphics.Color.hsl(((n / 8) % 360).toFloat(), 0.6f, 0.35f)
    val skin = androidx.compose.ui.graphics.Color(listOf(0xFFF5D0B0, 0xFFE8B58C, 0xFFC68B5E, 0xFF8D5A3B, 0xFFFADDC4)[pick(3, 5)])
    val hair = androidx.compose.ui.graphics.Color(listOf(0xFF2B1B12, 0xFF6B3E1E, 0xFFD9A441, 0xFFB33A2B, 0xFF222222, 0xFF8A8A8A)[pick(5, 6)])
    val style = pick(11, 4); val mouth = pick(13, 3); val glasses = pick(17, 4) == 0
    val ink = androidx.compose.ui.graphics.Color(0xFF222222); val lip = androidx.compose.ui.graphics.Color(0xFF5A2A1A)
    androidx.compose.foundation.Canvas(Modifier.size(size).clip(androidx.compose.foundation.shape.CircleShape)) {
        val u = this.size.width / 40f
        fun o(x: Float, y: Float) = androidx.compose.ui.geometry.Offset(x * u, y * u)
        drawRect(bg)
        drawOval(shirt, o(6f, 32f), androidx.compose.ui.geometry.Size(28 * u, 20 * u))
        drawCircle(skin, 10 * u, o(20f, 21f))
        when (style) {
            0 -> drawArc(hair, 180f, 180f, true, o(10f, 8f), androidx.compose.ui.geometry.Size(20 * u, 18 * u))
            1 -> { drawArc(hair, 180f, 180f, true, o(9f, 7f), androidx.compose.ui.geometry.Size(22 * u, 20 * u)); drawRect(hair, o(8f, 18f), androidx.compose.ui.geometry.Size(4 * u, 12 * u)); drawRect(hair, o(28f, 18f), androidx.compose.ui.geometry.Size(4 * u, 12 * u)) }
            2 -> drawArc(hair, 180f, 180f, true, o(10f, 9f), androidx.compose.ui.geometry.Size(20 * u, 12 * u))
            else -> { drawCircle(hair, 5 * u, o(20f, 9f)); drawArc(hair, 180f, 180f, true, o(11f, 9f), androidx.compose.ui.geometry.Size(18 * u, 14 * u)) }
        }
        drawCircle(ink, 1.5f * u, o(15.5f, 20f)); drawCircle(ink, 1.5f * u, o(24.5f, 20f))
        if (glasses) {
            val st = androidx.compose.ui.graphics.drawscope.Stroke(1.4f * u)
            drawCircle(ink, 3.6f * u, o(15.5f, 20f), style = st); drawCircle(ink, 3.6f * u, o(24.5f, 20f), style = st)
        }
        when (mouth) {
            0 -> drawArc(lip, 20f, 140f, false, o(15f, 21f), androidx.compose.ui.geometry.Size(10 * u, 8 * u), style = androidx.compose.ui.graphics.drawscope.Stroke(1.8f * u, cap = androidx.compose.ui.graphics.StrokeCap.Round))
            1 -> drawOval(lip, o(17f, 23.8f), androidx.compose.ui.geometry.Size(6 * u, 4.4f * u))
            else -> drawLine(lip, o(16f, 26f), o(24f, 26f), 1.8f * u, androidx.compose.ui.graphics.StrokeCap.Round)
        }
    }
}

/** Describe a costume; the AI makes the character. Empty text goes back to the automatic one. */
@Composable
private fun CostumeDialog(ctx: Context, onClose: () -> Unit, onDone: () -> Unit) {
    var text by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var noHead by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }
    var alts by remember { mutableStateOf<List<String>>(emptyList()) }
    val strokes = remember { mutableStateListOf<List<androidx.compose.ui.geometry.Offset>>() }
    val sizePx = remember { mutableStateOf(1f) }
    fun sketchPng(): String? {
        if (strokes.isEmpty()) return null
        val n = 240; val k = n / sizePx.value
        val bmp = android.graphics.Bitmap.createBitmap(n, n, android.graphics.Bitmap.Config.ARGB_8888)
        val c = android.graphics.Canvas(bmp); c.drawColor(android.graphics.Color.WHITE)
        val paint = android.graphics.Paint().apply { color = 0xFF111827.toInt(); style = android.graphics.Paint.Style.STROKE; strokeWidth = 5f; strokeCap = android.graphics.Paint.Cap.ROUND; strokeJoin = android.graphics.Paint.Join.ROUND; isAntiAlias = true }
        strokes.forEach { st ->
            val path = android.graphics.Path()
            st.forEachIndexed { i, o -> if (i == 0) path.moveTo(o.x * k, o.y * k) else path.lineTo(o.x * k, o.y * k) }
            if (st.size == 1) path.lineTo(st[0].x * k + 0.1f, st[0].y * k)
            c.drawPath(path, paint)
        }
        val out = java.io.ByteArrayOutputStream(); bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out)
        return android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP)
    }
    fun make(t: String) {
        busy = true; err = null; alts = emptyList()
        Room.setFace(ctx, t, if (t == text) sketchPng() else null, noHead) { e ->
            if (e == null) { busy = false; onDone(); onClose() }
            else { err = e; Room.alternatives(t) { a -> alts = a; busy = false } }
        }
    }
    AlertDialog(
        onDismissRequest = { if (!busy) onClose() },
        title = { Text("Your character") },
        text = {
            Column {
                Text("Describe a character and optionally draw it. Leave both empty for the automatic one. You get three poses: idle, active in the chat and typing.", fontSize = 13.sp)
                OutlinedTextField(text, { text = it.take(300) }, placeholder = { Text("a pirate cat") }, singleLine = true, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
                Text("Sketch (optional)", fontSize = 12.sp, modifier = Modifier.padding(top = 8.dp))
                androidx.compose.foundation.Canvas(
                    Modifier.size(180.dp).align(Alignment.CenterHorizontally).clip(RoundedCornerShape(12.dp)).background(androidx.compose.ui.graphics.Color.White)
                        .onSizeChanged { sizePx.value = it.width.toFloat().coerceAtLeast(1f) }
                        .pointerInput(Unit) {
                            detectDragGestures(
                                onDragStart = { strokes.add(listOf(it)) },
                                onDrag = { ch, _ -> ch.consume(); strokes[strokes.lastIndex] = strokes.last() + ch.position },
                            )
                        },
                ) {
                    strokes.forEach { st ->
                        val path = androidx.compose.ui.graphics.Path()
                        st.forEachIndexed { i, o -> if (i == 0) path.moveTo(o.x, o.y) else path.lineTo(o.x, o.y) }
                        drawPath(path, androidx.compose.ui.graphics.Color(0xFF111827), style = androidx.compose.ui.graphics.drawscope.Stroke(width = 5f * size.width / 240f, cap = androidx.compose.ui.graphics.StrokeCap.Round, join = androidx.compose.ui.graphics.StrokeJoin.Round))
                    }
                }
                Row(Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("No head or face", fontSize = 13.sp, modifier = Modifier.weight(1f))
                    Switch(noHead, { noHead = it }, enabled = !busy)
                }
                if (strokes.isNotEmpty()) TextButton(enabled = !busy, onClick = { strokes.clear() }, modifier = Modifier.align(Alignment.CenterHorizontally)) { Text("Clear sketch", fontSize = 12.sp) }
                if (busy) {
                    Text("Making your character…", fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp))
                    androidx.compose.material3.LinearProgressIndicator(Modifier.fillMaxWidth().padding(top = 4.dp))
                }
                err?.let { Text(it, color = androidx.compose.ui.graphics.Color(0xFFF43F5E), fontSize = 12.sp, modifier = Modifier.padding(top = 4.dp)) }
                if (alts.isNotEmpty()) {
                    Text("Try one of these instead:", fontSize = 13.sp, modifier = Modifier.padding(top = 8.dp))
                    alts.forEach { a -> TextButton(enabled = !busy, onClick = { text = a; make(a) }) { Text(a, fontSize = 13.sp) } }
                }
            }
        },
        confirmButton = {
            TextButton(enabled = !busy, onClick = { make(text) }) { Text(if (busy) "Making…" else "Make it") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = onClose) { Text("Cancel") } },
    )
}

