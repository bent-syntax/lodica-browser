# Lodica desktop IPC contract (main <-> ui/)

Bridge (`preload/ui.js`, contextIsolation on):
- `window.lodica.invoke(cmd, ...args)` -> `ipcRenderer.invoke("ui", cmd, ...args)` -> Promise of the result.
- `window.lodica.on(event, fn)` -> listens to `ipcRenderer.on("ui-event", (_, event, data))`, calls `fn(data)`.
- Main side: `ui.handle(cmd, fn)` registers a command; one `ipcMain.handle("ui")` dispatches. `ui.push(event, data)` sends.
- Unknown command -> throws `Unknown command <cmd>`.

## Layout
- UI view = transparent WebContentsView. Mode "bar": bottom 58px of window. Mode "overlay": whole window.
- Page view = window minus bottom 58px. Renderer draws its own dim backdrop in overlay mode.
- `layout(mode)` mode "bar" | "overlay". Renderer calls "overlay" before showing any menu/sheet/switcher/prompt/suggestions/context menu, "bar" after closing the last one.
- Main pushes `overlay` {on:true} when it opens a prompt itself; renderer must then switch to overlay rendering.

## Commands (renderer -> main). Return value after `->`.
- `init` -> {prefs, engines, agents, languages, qualities, tab, tabs, version, chromium, ghostery, relay:{available}, ai, locked, pinSet}
- `go(text)`; `back`; `forward`; `reload`; `stop`; `home`; `osk` (open system on-screen keyboard)
- `tab.new({private?, url?, background?})` -> info; `tab.select(id)`; `tab.close(id)`; `tab.undoClose`; `tab.closeAll(private)`
- `tab.list` -> {tabs:[info + current:bool], archived:[info], closed:[{title,url}]} (`current` marks the selected tab; the open-tabs strip uses it); `tab.thumb(id)` -> dataURL|null
- `tab.archive(id)`; `tab.restore(id)`; `tab.deleteArchived(id)`; `tab.clearArchived`; `tab.reopen(index)` (recently closed)
- `find(text, forward)` (empty text clears); `find.stop`
- `suggest(text)` -> [{title,url}] (history + engine suggestions); `topSites` -> [{title,url}]
- `prefs.set(key, value)`
- `shield.toggle` (trust/untrust current host); `lite.toggle`; `compat.toggle`; `desktop.toggle`
- `share(url?, raw?)` (copies URL without `?query`, toast "Link copied"; `raw` keeps it intact); `copyLink(url)` (same stripping); `copy(text)`; `openExternal(url)`
- `email.fill` (helper.fill on current tab; also the top view's "Use dummy mail" button); `reader` -> {title,text}|null
- `screen.frame(after)` -> `{seq, img}` (img is a JPEG data URL) once a frame newer than `after` exists, `{idle: true}` when the phone is not sharing its screen, or null (waits up to 20 s); `screen.stop` -> true when the share was stopped on the relay
- `screen.input(events)` sends tap/swipe/key controls; `screen.text(text)` sends text to the focused field on the linked phone
- `adb.devices` -> `{devices, paired, error}` (paired phones stay listed while offline); `adb.pairWireless(pairingAddress, code, connectionAddress?)` pairs once with Android's six-digit code, discovers the real connection serial (mDNS or the optional address from Wireless debugging) and remembers the phone; `adb.connect(address)` is the recovery path if mDNS is blocked; `adb.select(serial)` reconnects and routes control to a remembered phone; `adb.forget(serial)` removes its address and phone association; remembered wireless phones reconnect automatically when the controller opens
- `adb.qrStart` -> `{ok, payload}` (ADB pairing QR text); `adb.qrWait` -> pairs when the phone scans it (Wireless debugging > Pair with QR code) and returns `{ok, serial, model}` or `{ok:false, error}`; `hotspot.start` -> `{ok, ssid, pass, payload}` hosts the computer's own Wi-Fi (Windows Mobile Hotspot, Linux NetworkManager) and returns the Wi-Fi QR text; `hotspot.stop`; `hotspot.state` -> `{supported, current}`
- `music.play(linkOrSearch)` opens/reuses the Spotify web player in a tab (empty input opens the player); `music.toggle()` -> `{on}` and shows/hides the all-tab lyric HUD (pref `musicLyrics`); `music.state` -> current track, synced lines and active line, also returned in `init`. While the toggle is off no title is read and no lyrics are fetched; private Spotify tabs are never inspected. Lyrics come from LRCLIB identified as Lodica Browser; only a non-private Spotify tab's document title is read.
- `tab.duplicate(id?)` clones a tab beside its original; `tab.new` accepts `after` so links open next to the opener.
- `qr(url)` -> local QR data URL (no upload); `qr.svg(url)` -> permanent SVG markup for the same custom text; `qr.decode(dataUrl)` -> decoded text or null (local jsQR decode of the built-in generator preview, no upload); `bubble.ai(idea, name?)` -> AI chat bubble colour/shape; `pcscreen.start` / `pcscreen.stop` / `pcscreen.state` control a PC screen share for the linked phone (requires `pcRemote`).
- `notebook.list` -> `[{id, title, at}]` or null; `notebook.get(id)` -> `{id, text, rev, at}` or null; `notebook.put(id, text, base)` -> `{id, text, rev, at, conflict?}`, `{gone: true}` when the note was deleted elsewhere, or null (shared notebook, `base` is the revision the edit started from); `notebook.create` -> new note or null; `notebook.remove(id)` -> remaining `[{id, title, at}]` or null
- `room.start` -> state; `room.stop`; `room.send(text)` -> error or null; `room.name(name)` -> name; push `room` (same-server chat)
- `relay.state` -> state; `relay.refresh`; `relay.delete(id)` -> bool; `relay.forget(address)` -> bool
- `remind.set(ts)` (current tab title/url) -> {ok, text}
- `video.speed(v)`; `video.quality(v|null)` (current host; null = default)
- `history.list(query)` -> [{url,title,time}]; `history.delete(url)`; `history.clear`
- `vault.state` -> {pinSet, unlocked}; `vault.setPin(pin)`; `vault.unlock(pin)` -> bool; `vault.list` -> [{origin,user,saved}]
- `vault.delete(origin,user)`; `vault.copy(origin,user)` (password to clipboard, cleared after 30s)
- `vaultwarden.state` -> `{connected, server, email, status, busy}`; `vaultwarden.login(address, email, masterPassword, twoStepCode?)` -> `{ok}` or `{ok:false, error}`; `vaultwarden.sync` -> `{ok, pulled, pushed, message}`; `vaultwarden.export` (same, push only: this computer wins); `vaultwarden.exportFile` asks where to save and writes an unencrypted Bitwarden JSON export; `vaultwarden.logout`. Logins sync both ways with the vault, the newer copy wins; deleting a login also deletes it on the server
- `downloads.list` -> [{id,name,url,state,received,total,path,time}]; `downloads.open(id)`; `downloads.show(id)`
- `update.status` -> current update state (same shape as the `update` event); `update.check`; `update.versions` -> releases to roll back to; `update.pick(tag)` -> offers that release as the next download (state has `older: true` when it is lower than the running version); `update.download`; `update.cancel`; `update.install`. The relay is the only update source; no GitHub credential is held here.
- `downloads.cancel(id)`; `downloads.resume(id)`; `downloads.remove(id)`; `downloads.clear`
- `meter.list` -> [{host,blocked,saved}] + totals; `meter.reset`
- `ai.ask(q, ctx)` -> {text}|{error}; `ai.status` -> {status, connected, hasKey}; `ai.setKey(key)` -> status
- `ai.usage` -> {today:{r,i,o}, month:{r,i,o}, all:{r,i,o}}; `ai.resetUsage`; `ai.memory.get` -> [facts]; `ai.memory.set(text)`
- `ai.chats` -> [{id,title,updated,messages:[{role,text,t}]}]; `ai.chat.send(id|"", text)` -> {id,text}|{error} (empty id starts a chat); `ai.chat.delete(id)` -> remaining chats. `ai.chat.dir` -> custom chat folder or ""; `ai.chat.pickDir(reset)` -> opens a folder picker (or resets to default when `reset`), moves/merges chats there, returns the folder, "" or null if cancelled. Push event `ai.chats` carries the list after any change, including chats merged from the phone link.
- Search page messages (`lodica://search/` only): `suggest` {q} -> [strings]; `top` -> [{host,title}]; `icon` {host} -> data URL.
- `pctabs.link` -> url|null; `pctabs.reset` -> url; `pctabs.pair(text)` -> bool (adopt other device's link); `pctabs.remote` -> {owner,tabs:[{title,url}],updated}. Event `pctabs.remote {tabs,updated}`
- `webapps.install`; `webapps.list` -> [{id,name,url,icon}]; `webapps.open(id)`; `webapps.remove(id)`
- `ext.list` -> [{id,name,version,on}]; `ext.install(urlOrId)` -> {ok,list} or {ok:false,error}; `ext.toggle(id)` and `ext.remove(id)` -> list
- `privacy.clearSiteData`; `privacy.resetPermissions`
- `private.unlock(pin)` -> bool (vault PIN); `private.lock` (private tabs also lock on switching to a normal tab and on app close)
- `preview.open(url, rect{x,y,width,height})` (separate view over the UI view); `preview.close`; `preview.promote` (opens it as a tab)
- `prompt.answer(id, result)` (result: bool, or object for auth {user,pass,remember}, or string)
- `link.open(url, private?)`; `link.download(url)`
- `quit`; `devtools` (current tab)

## Events (main -> renderer, `lodica.on`)
- `tab` info of CURRENT tab: {id,url,display,title,loading,progress,canBack,canForward,private,host,https,blocked,
  trusted,lite,compat,desktop,emailForm,emailFocus,routed,audio,speed,quality,crashed,locked,home}
  - `display` = text for the address pill (search query for Lodica Search pages, else URL; "" on home).
  - `home` true when url is the start page (`lodica://search/search.html` without q, or about:blank).
- `tabs` {count, privateCount}
- `find` {cur, total}
- `toast` {text, action?, id?} (action label; renderer calls `prompt.answer(id,true)` when clicked)
- `prompt` {id, kind:"confirm"|"auth"|"pin"|"color"|"select", title, message, ok, cancel, extra?, options?}
- `context` {x, y, linkURL, srcURL, mediaType, selectionText, editable}
- `clipboard` {url}
- `qrDecoded` {url,x,y,page}: exact decoded QR payload at the cursor position (window coordinates); `url:""` clears the tooltip. Safe URLs render as a clickable link (new Lodica tab for web/Lodica, OS handler for mail/phone); other payloads stay exact text with a Copy button. Page tooltips are click-through so crossing an element edge cannot make them flash; `qrDecodedOpen` opens the last decoded payload when the QR image itself is clicked. Hover decoding is local: the page preload reports a clamped element rect, cursor point, a key for the element and a nonce for that decode; main echoes `qrResult` {key,nonce,url} only for a confirmed link. `qrHold` {bool} keeps the tooltip while its Copy/Open controls are hovered. Navigation drops the cached payload. Main crops the trusted tab and decodes with jsQR; no page can request an arbitrary screenshot. Link hover no longer generates a QR preview.
- `music` {on,track,lines,index,source,position,playing,error}: Spotify lyrics state. A transparent, click-through page-area view renders only the current line, centred at the top; it stays visible on every tab, survives tab switches, and hides under overlays and fullscreen pages.
- `mail` {site, link, alias}
- `prefs` full prefs object; `relay` state; `downloads` list; `ai` status
- `shortcut` name: "address" | "find" | "switcher" | "menu" | "escape"
- `sheet` {name, data} (main asks renderer to open a sheet, e.g. "reader", "inbox")
- `overlay` {on}
- `locked` {on} (private tabs locked/unlocked; pushed again on every tab switch that changes it)
- `update` {state: idle|checking|latest|available|downloading|ready|error, version?, name?, notes?, size?, file?, received?, path?, message?}

## Top view (ui/top.html)
- A second transparent view above the page (tab strip, open-tabs strip, "Use dummy mail" button). It uses the same preload bridge.
- `ui.push` sends every event to both the UI view and the top view. Both views may call any command.

## Notes
- Relay alias registry: aliases are mirrored on the relay server (`GET/POST /api/aliases`, `DELETE /api/aliases/<local>`, tombstones in `removed`), so mail to any alias reaches every browser using the same token. No new IPC command; `relay` events carry the merged state.
- `share` / `copyLink` strip `?` and everything after; `#fragment` is kept unless it sits behind the `?`.
- 1.1.0: `quick` (custom quick sites), `auto` (auto top sites on/off), `email.hide` (hide the dummy mail button per site) and `theme.custom` (save the custom theme) commands. The search page `state` message now carries `custom` and the theme colours.
