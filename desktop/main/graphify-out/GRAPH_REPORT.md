# Graph Report - main  (2026-11-15)

## Corpus Check
- 48 files · ~59,356 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1057 nodes · 2122 edges · 33 communities (32 shown, 1 thin omitted)
- Extraction: 79% EXTRACTED · 21% INFERRED · 0% AMBIGUOUS · INFERRED: 436 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `288be022`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- tabs.js
- room.js
- commands.js
- pctabs.js
- relay.js
- helper.js
- store.js
- main.js
- search.js
- updater.js
- ai.js
- prefs.js
- support.js
- extensions.js
- ui.js
- linkdata.js
- downloads.js
- net.js
- perms.js
- totp.js
- aiagent.js
- linkkey.js
- vault.js
- history.js
- testsession.js
- logo.js
- webapps.js
- errorpage.js
- systheme.js
- serial.js
- emojipicker.js
- docx.js

## God Nodes (most connected - your core abstractions)
1. `init()` - 32 edges
2. `cur()` - 21 edges
3. `select()` - 18 edges
4. `create()` - 16 edges
5. `enabled()` - 15 edges
6. `onMessage()` - 13 edges
7. `sides()` - 13 edges
8. `show()` - 13 edges
9. `start()` - 12 edges
10. `upload()` - 12 edges

## Surprising Connections (you probably didn't know these)
- `setKey()` --indirect_call--> `key()`  [INFERRED]
  ai.js → history.js
- `sdk()` --indirect_call--> `key()`  [INFERRED]
  ai.js → history.js
- `closeAll()` --indirect_call--> `cur()`  [INFERRED]
  tabs.js → commands.js
- `endSplit()` --indirect_call--> `cur()`  [INFERRED]
  tabs.js → commands.js
- `focusPane()` --indirect_call--> `cur()`  [INFERRED]
  tabs.js → commands.js

## Import Cycles
- None detected.

## Communities (33 total, 1 thin omitted)

### Community 0 - "tabs.js"
Cohesion: 0.08
Nodes (63): alive(), archive(), autoArchive(), back(), capture(), clearArchived(), close(), closeAll() (+55 more)

### Community 1 - "room.js"
Cohesion: 0.06
Nodes (57): cleanArt(), NEEDS, num, SHAPES, STYLE, addChat(), adoptCharacter(), alternatives() (+49 more)

### Community 2 - "commands.js"
Cohesion: 0.07
Nodes (51): ANIMS, clean(), lum(), OPTIONAL, parse(), ratio(), REQUIRED, TEX_KEYS (+43 more)

### Community 3 - "pctabs.js"
Cohesion: 0.11
Nodes (56): applyData(), askKey(), askPhone(), auth(), chanId(), checkJoin(), cmdId(), cmds (+48 more)

### Community 4 - "relay.js"
Cohesion: 0.06
Nodes (41): addOwn(), API(), arrived(), changed(), cleanDomain(), codeOf(), config, configure() (+33 more)

### Community 5 - "helper.js"
Cohesion: 0.07
Nodes (45): ADDRESS, autoLogin(), BIRTHDAY, cap(), code(), crypto, DICT_LANGS, dictCache (+37 more)

### Community 6 - "store.js"
Cohesion: 0.06
Nodes (40): { ipcMain }, add(), block(), ensure(), get(), set(), trim(), add() (+32 more)

### Community 7 - "main.js"
Cohesion: 0.07
Nodes (36): ACTIONS, bind(), combo(), effective(), fromEvent(), fromInput(), list(), map() (+28 more)

### Community 8 - "search.js"
Cohesion: 0.07
Nodes (39): create(), crypto, get(), info(), list(), listeners, live(), merge() (+31 more)

### Community 9 - "updater.js"
Cohesion: 0.07
Nodes (34): downloadTo(), uploadFile(), ANIM_PROPS, ANIM_TARGETS, animationCss(), { app }, fs, get() (+26 more)

### Community 10 - "ai.js"
Cohesion: 0.12
Nodes (37): ask(), chatAppend(), chatDelete(), chatDir(), chatList(), chatMerge(), chatSend(), chatsGet() (+29 more)

### Community 11 - "prefs.js"
Cohesion: 0.08
Nodes (31): agentFor(), AGENTS, ALWAYS_COMPAT, bare(), BUILTIN_OVERRIDES, DEFAULTS, ENGINES, { EventEmitter } (+23 more)

### Community 12 - "support.js"
Cohesion: 0.10
Nodes (27): fs, os, path, apply(), get(), linkCall(), linkStart(), linkVerify() (+19 more)

### Community 13 - "extensions.js"
Cohesion: 0.13
Nodes (28): { app, net, session, BrowserWindow, shell }, crxToZip(), crxToZipRaw(), crypto, download(), fs, init(), install() (+20 more)

### Community 14 - "ui.js"
Cohesion: 0.12
Nodes (25): p, answer(), barTop(), fit(), handle(), handlers, init(), { ipcMain } (+17 more)

### Community 15 - "linkdata.js"
Cohesion: 0.09
Nodes (18): betterCharacter(), bluetoothCollect(), CATS, cleanCharacter(), DEFAULT_SHARE, { execFile }, fs, LISTS (+10 more)

### Community 16 - "downloads.js"
Cohesion: 0.14
Nodes (23): { app, shell, session }, clear(), find(), fs, gone(), init(), items, list() (+15 more)

### Community 17 - "net.js"
Cohesion: 0.15
Nodes (23): { app, ipcMain }, applyProxy(), checkServer(), { ElectronBlocker }, fs, hostOf(), init(), isLocal() (+15 more)

### Community 18 - "perms.js"
Cohesion: 0.15
Nodes (23): ALLOW, { app, session, ipcMain, Notification, nativeImage, BrowserWindow }, ask(), byTag, check(), describe(), dropPage(), emit() (+15 more)

### Community 19 - "totp.js"
Cohesion: 0.14
Nodes (20): base32(), otp(), parse(), reader(), add(), addImage(), base(), code() (+12 more)

### Community 20 - "aiagent.js"
Cohesion: 0.14
Nodes (17): CLICK(), decide(), glowOff(), glowOn(), LABELS, LEVEL_TEXT, MODES, note() (+9 more)

### Community 21 - "linkkey.js"
Cohesion: 0.21
Nodes (19): adoptWrapped(), b64(), create(), crypto, forget(), hasKey(), keyBuf(), keyId() (+11 more)

### Community 22 - "vault.js"
Cohesion: 0.13
Nodes (15): check(), { clipboard }, copy(), crypto, importMany(), list(), persist(), pin (+7 more)

### Community 23 - "history.js"
Cohesion: 0.16
Nodes (17): add(), addSearch(), clear(), clearSearches(), entries, isSearch(), key(), merge() (+9 more)

### Community 24 - "testsession.js"
Cohesion: 0.22
Nodes (19): clone(), end(), exec(), info(), init(), json(), keep(), num() (+11 more)

### Community 25 - "logo.js"
Cohesion: 0.13
Nodes (15): arc, barA, barB, barC, cache, drop, hex(), inPoly() (+7 more)

### Community 26 - "webapps.js"
Cohesion: 0.17
Nodes (14): { app, shell, nativeImage, net }, apps, crypto, fetchIcon(), fs, icoFromPng(), install(), path (+6 more)

### Community 27 - "errorpage.js"
Cohesion: 0.16
Nodes (8): { app }, esc(), fs, HINTS, html(), link(), path, serve()

### Community 28 - "systheme.js"
Cohesion: 0.27
Nodes (14): byName(), cfg(), env(), { execFile }, follow(), fs, gnome(), gtk() (+6 more)

### Community 29 - "serial.js"
Cohesion: 0.24
Nodes (13): choose(), grant(), has(), init(), keyOf(), label(), memory, originOf() (+5 more)

### Community 30 - "emojipicker.js"
Cohesion: 0.24
Nodes (10): adder(), { app, BrowserWindow, globalShortcut, ipcMain, clipboard, nativeImage, screen }, apply(), cache, fetchList(), hide(), init(), path (+2 more)

### Community 31 - "docx.js"
Cohesion: 0.24
Nodes (8): { BrowserWindow, net }, esc(), fromBlocks(), load(), run(), STYLES, toHtml(), toPdf()

## Knowledge Gaps
- **1 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `init()` connect `commands.js` to `updater.js`, `support.js`, `helper.js`, `linkdata.js`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._
- **Are the 7 inferred relationships involving `init()` (e.g. with `commands.js` and `clearSiteData()`) actually correct?**
  _`init()` has 7 INFERRED edges - model-reasoned connections that need verification._
- **Should `tabs.js` be split into smaller, more focused modules?**
  _Cohesion score 0.0803312629399586 - nodes in this community are weakly interconnected._
- **Why does `addImage()` connect `totp.js` to `commands.js`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **Are the 10 inferred relationships involving `cur()` (e.g. with `closeAll()` and `cycle()`) actually correct?**
  _`cur()` has 10 INFERRED edges - model-reasoned connections that need verification._
- **Should `room.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06448412698412699 - nodes in this community are weakly interconnected._
- **Should `commands.js` be split into smaller, more focused modules?**
  _Cohesion score 0.06838106370543542 - nodes in this community are weakly interconnected._