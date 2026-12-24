# Changelog

See `android/PATCH_NOTES.md` and `desktop/PATCH_NOTES.md` for older releases.

## 1.22.28 (versionCode 328)

- Desktop: Stronger ad blocking: the newest uBlock lists, Dutch and French lists, trackers on sites that hide where a request comes from, and YouTube players inside other sites.
- Desktop: Pop-up ads are blocked, with an Open button if you did want the page.
- Desktop: Ads stay blocked when the server cannot do it: with the VPN on, or before its list has arrived.
- Desktop: The window opens sooner, and the tab bar no longer redraws all the time while a page loads.
- Desktop: Emailed sign-in codes only go to the site they are for, codes from your own mailbox are filled only after you say yes, and a login saved on a secure page is not filled on an insecure one.
- Desktop: Pages load faster: less work per request and while a page changes.
- Desktop: Private tabs leave less behind, and the AI assistant no longer sees your other private tabs.
- Desktop: Saved logins with the same address but another port are kept apart.
- Desktop: Live sharing says that the other side sees your page too.
- Desktop: New browser engine and ad blocker versions.
- Relay: A broken answer from a website or a large email can no longer stop the server.
- Relay: Sign-in limits count the real address, and chat, live and screen sharing have fixed size limits.
- Android: The arrow next to the search bar closes the bar and returns to the page you were on, instead of going back a page.
- Android: The ad blocker now also installs when its version changes; a part of it was missing from the app.
- Android: Stronger ad blocking: cookie notice lists stay on, pop-up ads are closed, and Dutch and French lists are added (existing installs get them within two weeks).
- Android: Switching Protection off for a site now also stops the ad blocker there, except in private tabs.
- Android: Sign-in pages reload less often, and phones with more memory keep more tabs open. A tab that plays sound is not closed in the background.
- Android: Emailed sign-in codes are filled only on the site that sent them.
- Android: A page can open another app only shortly after you tap or open something.
- Android: Pages load faster: less work per request and while a page changes.
- Android: Private tabs leave less behind, and the AI assistant no longer sees your other private tabs.
- Android: Saved logins with the same address but another port are kept apart.
- Android: Live sharing says that the other side sees your page too.
- Android: New browser engine and ad blocker versions.

## 1.22.27 (versionCode 327)

- Desktop: Saved logins always belong to the site that sent them; a page can no longer name another site.
- Desktop: Downloads from a private tab are marked Private in the list.
- Desktop: Chat: nobody can write under a chat name that another device uses.
- Desktop: Retrying a private download stays in the private session.
- Desktop: A damaged settings file no longer breaks searching from the address bar or the Lite and Trust switches.
- Desktop: The AI assistant no longer asks before clicking "Remove filter".
- Relay: Long notes sync from every client, and the sign-in page says when it has to wait.
- Android: Saved logins always belong to the site that sent them; a page can no longer name another site.
- Android: Downloads from a private tab are marked Private in the list.
- Android: Chat: nobody can write under a chat name that another device uses.
- Android: Downloads from a private tab are not saved in the list after the app closes.
- Android: The AI assistant also asks before risky clicks on French, German and Spanish pages, and no longer for "Remove filter".

## 1.22.26 (versionCode 326)

- Desktop: Addresses on your Tailscale connect the VPN first, then load. Animals only earn while Lodica is open.
- Desktop: Animals can roam the whole page or the whole desktop, with muddy footprints, notes and a cursor thief (all switchable in the zoo menu).
- Relay: The live page can be scrolled at full size and links to the shared page.
- Android: Desktop-only changes in this release.

## 1.22.25 (versionCode 325)

- Desktop: Find in a tab works again, and in a PDF it searches the whole file. PDF tabs are named after the file.
- Desktop: A PDF opens on the first try (no more reloading twice).
- Desktop: Edit text and Save in the PDF viewer, and the Word editor bar, now look like the viewer toolbar. The zoo menu keeps each animal on one line.
- Android: Desktop-only changes in this release.

## 1.22.24 (versionCode 324)

- Desktop: Zoo: hide single animals, set how many of each kind and how many in total walk at once (50 by default; the least profitable hide first). Tapping an animal pays 10 seconds of what it earns. The menu keeps your coins at the top and uses the browser colours. No animals in the Spotify window.
- Desktop: Spotify side window: the whole player fits now.
- Desktop: Server chat: double-click a message for reactions, hold it for its look, and the reaction popup is no longer cut off.
- Android: Desktop-only changes in this release; Android keeps its group and live share updates.

## 1.22.23 (versionCode 323)

- Desktop: Spotify opens in a side window next to your page, like the server chat. Right-click its toolbar button for lyrics and search.
- Desktop: Zoo: off by default, animals keep their place when you switch tabs, show how many of each kind you own (growing past 5), and appear without reloading the tab.
- Desktop: Server chat: right-click a message to copy just that message. Editing text in a PDF, or moving page parts, no longer leaves the last item highlighted after you switch it off.
- Desktop: Reports that are PDFs (school portals) fall back to the normal viewer when the built-in one cannot read them.
- Android: Fixes and new features from this round are in the desktop app; Android keeps its group and live share updates.

## 1.22.22 (versionCode 322)

- Desktop: PDFs: the PDF viewer's library was missing from the installed app, so PDFs from your computer stayed blank. It is included now.
- Desktop: Zoo: a menu (three stripes, bottom right of a page) to buy and upgrade animals. There are 60 kinds and upgrades have no top level.
- Android: Server chat groups and live share links are included from the last releases.

## 1.22.21 (versionCode 321)

- Desktop: PDFs: the built-in viewer's files are read straight from disk, which should fix a blank viewer for PDFs opened from your computer. If it still fails, a note at the bottom says which file could not load.
- Desktop: Zoo: small animals walk along the bottom of web pages and earn coins by themselves. Settings > About > Zoo has the shop and a switch.
- Android: Server chat and live share fixes from this round are all in.

## 1.22.20 (versionCode 320)

- Desktop: Windows: Lodica now shows under Settings > Default apps as a browser, and Settings > About has a button to make it your default browser.
- Desktop: Live share: starting one copies a link that opens in any browser and shows the page read-only, also on a phone frame.
- Desktop: Server chat: groups you own get invites and Add people on every device.
- Desktop: A PDF that does not open now says why at the bottom of the viewer.
- Android: Server chat: group invites with a Join button, and Add people for groups you own.
- Android: Live share: starting one copies a link that opens in any browser.

## 1.22.19 (versionCode 319)

- Desktop: Server chat: Copy chat button, a list of group invites with Join, and an Add people button for groups you own. Needs the server update.
- Desktop: PDFs from sites that give no .pdf in the address (school portals) open in the fast built-in viewer.
- Desktop: Local PDFs write what happens to media-debug.log. Spotify signing now runs after code signing.
- Android: Server chat: the server now lists group invites. The app screen for them is coming next.

## 1.22.18 (versionCode 318)

- Desktop: Share page live: starting a live share copies a link to send; opening it in Lodica joins the share. On desktop the live window is half the screen, and a phone's page shows in a centred phone frame beside your tab. Needs the server update.
- Desktop: VPN: a VPN switch in the menu; while connected the system proxy follows the tunnel.
- Desktop: Spotify: Windows and Linux builds are signed so Widevine licenses are granted.
- Android: Share page live: starting a live share copies a link to send; opening it joins the share. The phone sends its platform so the desktop shows it in a phone frame. Needs the server update.

## 1.22.17 (versionCode 317)

- Android: VPN: Settings > Security & blocking > VPN sends all traffic of the phone through your own qvpn server. Android asks for permission once.
- Android: Server chat: groups with a password or invites no longer lock you out after a server update, and the app claims your name again by itself.
- Android: Chat pictures open big when tapped. Sharing a page asks for a live share or just the link.
- Android: Typing a word followed by / searches the web for it, skipping search words and shortcuts.
- Desktop: VPN: Settings > Security & blocking > VPN connects Lodica to your own qvpn server; devices on its network open from Lodica.
- Desktop: Server chat: groups with a password or invites no longer lock you out after a server update. Chat pictures open big when clicked.
- Desktop: Share page asks for a live share or just the link. Settings search keeps all results when you pick one.
- Desktop: Typing a word followed by / searches the web for it, skipping search words and shortcuts. The support page has a cleaner layout.
- Desktop: PDFs from your files that cannot be read now give up after a while and note the reason in media-debug.log.

## 1.22.16 (versionCode 316)

- Android: Address bar: a back arrow left of the address while you edit it goes back a page and keeps what you typed. Scrubbing a long address no longer fights the teardrop handle under the cursor.
- Android: Sign-up: a popup offers your saved data or random data. New Settings > Identity & authenticator > Saved data holds your name, email, phone and address.
- Android: Logins: the GitHub authenticator code page is filled in when it loads, and a guide explains how to forward login mails.
- Android: Share page live: share the page you are on so a second person sees it in a small window, fullscreen on tap. Needs the server update.
- Android: Search: an experimental switch opens the site you visit most when you type one word, like amazon.
- Android: Tabs: closing normal tabs no longer asks to unlock private tabs. Server chat messages can be much longer (server update).
- Desktop: Sign-up: the mail button offers your saved data or random data. New Settings > Identity & authenticator > Saved data.
- Desktop: Toolbar: a Spotify button next to downloads.
- Desktop: Start page: clicking a search suggestion works again, also with a slow click.
- Desktop: Logins: the GitHub authenticator code page is filled in when it loads, and a guide explains how to forward login mails.
- Desktop: Share page live: share the page you are on; the other person sees it in a side panel. Needs the server update.
- Desktop: Search: an experimental switch opens the site you visit most when you type one word, like amazon.
- Desktop: Tabs: closing normal tabs no longer asks to unlock private tabs. Server chat messages can be much longer (server update).

## 1.22.15 (versionCode 315)

- Desktop: PDFs: big local PDFs load faster and PDFs opened from the web are no longer laggy.
- Desktop: Tour: ten steps; each one moves on by itself after you use the highlighted control.
- Desktop: Zoom: a zoom percentage shows in the address bar while a site is zoomed; click it to reset. Ctrl and = zooms in on any keyboard.
- Desktop: Extension stores: the Add to Chrome and Add to Firefox buttons become Install into Lodica again.
- Desktop: Phone screen: Connect works without typing an address, adb is downloaded when the computer has none, and screen sharing says why it cannot start.
- Desktop: Media: playback problems are written to media-debug.log in the app data folder to help trace audio that stops.

## 1.22.14 (versionCode 314)

- Android: Passwords: the Bitwarden file export no longer ends up empty (the file picker used to lock the screen it was started from). A Vaultwarden error now shows the server version.
- Desktop: PDFs opened from your files now load and show (bigger files used to arrive cut off).
- Desktop: Tour: it lights the real toolbar controls and moves on only after you use each one.
- Desktop: Vaultwarden: an error now shows the server version.

## 1.22.13 (versionCode 313)

- Android: Passwords: the Bitwarden file export no longer ends up empty; if it cannot be written the app says why. Vaultwarden errors show the server's full reply.
- Android: Server chat: groups can have a password, be invite only, or both. Locked groups are hidden from everyone else. Needs the relay update.
- Android: Chat groups: older Lodica versions cannot open locked groups.
- Desktop: Vaultwarden: errors show the server's full reply, and you can export a Bitwarden file.
- Desktop: Server chat: groups can have a password, be invite only, or both. Locked groups are hidden from everyone else. Needs the relay update.
- Desktop: Spotify: the web player now runs without the ad blocker, which may have cut its audio after a few seconds.
- Desktop: Lyrics: they follow the player's own clock and no longer wait on a stalled page.

## 1.22.12 (versionCode 312)

- Android: Passwords: Export now saves a Bitwarden .json file (logins and authenticator keys) you can import in Vaultwarden or Bitwarden. It holds plain-text passwords: delete it after importing.
- Android: Vaultwarden: saving a login to the server sends a fuller item, and an error now includes the server's reply.
- Android: Add-ons: on an addons.mozilla.org page an Install into Lodica button installs the add-on.
- Desktop: Passwords: Export now saves a Bitwarden .json file (logins and authenticator keys) you can import in Vaultwarden or Bitwarden. It holds plain-text passwords: delete it after importing.
- Desktop: Vaultwarden: saving a login to the server sends a fuller item, and an error now includes the server's reply.
- Desktop: Chrome Web Store: the Add to Chrome button becomes Install into Lodica and installs the extension here.

## 1.22.11 (versionCode 311)

- Passwords: new Export to Vaultwarden button sends all your logins and authenticator keys to your Vaultwarden (push only; your copy wins).

## 1.22.10 (versionCode 310)

- Passwords: authenticator keys now sync with Vaultwarden too (stored in the login's one-time-code field).
- Passwords: duplicate logins for the same site and username are merged and the most recent is kept, here and on your Vaultwarden.
- Passwords: Lodica asks to save only after a sign-in worked, and never for a password that is already saved.

## 1.22.9 (versionCode 309)

- Android: Passwords: connect your own Vaultwarden (or Bitwarden) server in Passwords and your logins sync both ways. Accounts using Argon2 key derivation are not supported yet.
- Desktop: Passwords: connect your own Vaultwarden (or Bitwarden) server in Passwords and your logins sync both ways. Accounts using Argon2 key derivation are not supported yet.
- Desktop: Host Wi-Fi and Pair by QR in the Phone screen panel (own hotspot for networks that isolate devices).

## 1.22.8 (versionCode 308)

- Opening a PDF from your files (Open with Lodica) now loads and shows it.
- Server chat keeps messages 30 days instead of 24 hours, and renamed devices no longer linger as ghost users.
- The tour dims everything except the part it explains and moves on only after you try it.
- Address bar: no more letter flicker when holding at the edge of a long link.
- Settings search keeps your results when you go back from a result and lists every setting when the empty field is focused.
- Page dark mode is now a single card with previews.

## 1.22.7 (versionCode 307)

- Address bar: the shield button is gone (use the lock for site protection); editing shows just the field and a close button.
- Address bar: sliding a finger along the URL moves the caret at once, and holding near an edge pans through long links. The bar no longer slides down after the keyboard closes.
- The tour now rings the real address bar, tab count and menu.

## 1.22.6 (versionCode 306)

- Desktop: notes and server chat no longer block the page while open (you can keep browsing), and they stay on top when Settings is open.

## 1.22.5 (versionCode 305)

- Android: the address bar's long-press-and-drag is now the plain system text-selection gesture (the real handles, magnifier and Cut/Copy/Paste/Translate menu), the same as Chrome's, instead of a custom edge-only drag. It also works from anywhere in the text, not just the edges.

## 1.22.4 (versionCode 304)

- Desktop: Spotify and other DRM sites play in the browser again (the app now ships with Widevine).
- Desktop: the Spotify lyrics show one line at a time, centred at the top of the page.
- Desktop and Android: a single dark mode choice (light, system default, forced dark), a stable settings page, a first-run tour with replay, and the opt-in Lodica keyword.
- Android: long-press and drag on the address bar edges moves the cursor through long links; tapping the focused bar keeps the keyboard open.
- Hearth remains user-supplied and user-configured, with the same opt-in provider on both platforms.

## 1.22.3 (versionCode 303)

- Android: fixed a crash at launch (a NullPointerException in GeckoView's panZoomController while the page view had no session yet), seen on Android 17.

## 1.22.2 (versionCode 302)

- Android: pages built for desktop now fit the phone. Wide images, tables and fixed-width boxes are clamped to the screen, big columns stack, and buttons and menu links get finger-sized targets. Settings has Fit desktop sites to the phone (on by default) to switch it off, and Desktop site in the tab menu still shows the original.

## 1.22.1 (versionCode 301)

- Settings has Match Google to the theme (desktop and Android), off by default. Google Search only takes the Lodica colours when it is on.
- A locked password vault asks for the PIN when you focus a sign-in field, and asks which login to use when several are saved. Cancel closes the prompt and it stays away for ten minutes.
- The Verify on your phone popup has a Cancel button, so you can close it without entering the PIN.
- Pages start faster: saved drawings load in the background instead of freezing the page, the ad blocker can no longer leave a request hanging, and filter-list scripts only run on the Strict level.
- Android: the cookie banner hider leaves headers and menus alone, and the mobile page width fix no longer shrinks icons.

## 1.22.0 (versionCode 300)

- A .docx opens with its own page layout, and every typed paragraph can be edited. Saving writes the changes into the original file. Paragraphs cannot be split, added or removed, and headers and footers are read only.
- PDFs get an Edit text button: click a word, change it and save an edited copy. The old word is covered, not removed, so do not use it to redact.
- Ctrl+Alt+C opens circle to search: draw a line over text to copy it (read locally), or circle a picture to search the web for it. It replaces the old global copy shortcut.
- Reverse image search: right-click an image and choose Search image. Pick Google, Bing or Yandex in Settings, Search.
- Settings, Chat has a Message time setting for how long short messages such as Saved stay on screen.
- The server keeps its chat user list across a restart or update.
- Gemini gets none of the browser's page scripts.
- The clipboard link prompt and the password manager's clipboard clearing work again.

## 1.21.7 (versionCode 299)

- The QR link box is drawn inside the page above the QR code, stays while the pointer is on the QR, and a second click on the QR opens the link.
- The notebook shows a formula solved for each other letter (for example n=m/M gives m = n*M and M = m/n), like the page bubble.
- Gemini: the Chrome identity spoof now only runs on Google sign-in pages.
- Ctrl+Alt+C copies through the page when Lodica is in front, and reports an error when copying from another app fails.

## 1.21.6 (versionCode 298)

- The QR link box opens right above the QR code in the browser background colour, is no longer see-through, and goes when the pointer leaves the QR.
- Dark mode makes every page see a dark scheme, so sites with their own dark mode use it. Force dark skips sites that already have one.
- Ctrl+Alt+D draws over the desktop on Windows (the layer used to let clicks pass through). Ctrl+Alt+C also works on keyboards where Ctrl+Alt is AltGr.
- Sites on your allow list get no injected filter scripts.

## 1.21.5 (versionCode 297)

- QR codes no longer flicker on hover. Click a QR code to see its link, click it again to open it.
- Ctrl+Alt+C copies the selected text in any app, even when Lodica is not in front.
- Ctrl+Alt+D draws over the whole desktop. Desktop drawings are not saved; drawings on tabs still are.
- The link-server dialog has a Copy command button.
- Windows no longer throttles Lodica pages when it thinks the window is covered.
- The server keeps its chat messages, read marks and costumes across a restart or update. Attached files are not kept.

## 1.21.4 (versionCode 296)

- Linking a server now shows the exact install command for this release, on desktop and Android. The installer accepts `LODICA_REF` to install that release.
- Gemini always connects directly, never through your server.
- Google pages no longer watch every page change on other sites.

## 1.21.3 (versionCode 295)

- You can switch tabs and open a new tab while the address bar is focused.
- A QR code that holds a bare domain such as beermap.be now opens as a web link.
- The desktop shield icon turns protection on or off for the site in one click; the green lock still opens the site info.
- Gemini is no longer blocked by the ad blocker.
- Pages in iframes no longer run the helper script, which speeds up heavy web apps.
- Android installs an update right after downloading it, and asks whether to update the server too.

## 1.21.2 (versionCode 294)

- Side panels (AI, chat, notes, phone screen) now replace each other instead of stacking, on desktop and Android.
- Hovering a QR code shows the decoded link, and clicking it opens the decoded page.
- The character maker can draw objects and shapes, and "no head or face" no longer turns an object into a headless person.

## 1.21.1 (versionCode 293)

- Link taps no longer crash on devices where a background service ran before the app finished starting; the remaining early-start paths are guarded.
- Only one panel is visible at a time: the AI panel hides behind other screens, and opening it returns to the browser.
- Start page planner and notes no longer overlap the search bar on narrow windows.
- Wireless ADB finds a remembered phone again by its network name after the port changes. Networks that block device discovery still need a direct connection.

## 1.21.0 (versionCode 292)

- QR hover tooltips stay put while the pointer moves over the decoded QR, and clicking the QR now opens its decoded link. Non-link payloads still show exact text with Copy.
- Wireless ADB asks for the phone's six-digit pairing code once, remembers the phone and reconnects it automatically. Paired phones stay in the device list and can be selected even while offline.
- Spotify plays from a browser tab with a lyrics toggle that follows the song on every tab; lyrics are fetched locally from LRCLIB.
- Fixed the Android Settings crash when opening a linked PC tab with an invalid address. The message reaction menu now opens to the left and stays inside the window.

## 1.20.9 (versionCode 291)

- Hovering a QR code now shows the decoded payload as a clickable link: web and Lodica URLs open in a new tab, mail and phone links use the OS handler.
- Hovering a normal link no longer generates a QR preview. Local decoding, the exact-text display and one-click Copy are unchanged.

## 1.20.8 (versionCode 290)

- Multiple PCs and phones can be linked at once. Each device has a stable id, name, platform and online state, and remote-control panels let you choose the target device.
- Relay screen, input and share-request channels are routed to the selected `deviceId`, so streams and controls no longer cross between linked devices.
- The desktop phone controller now captures the full Android screen with ADB `screencap` and sends taps, swipes, scrolls, text and navigation keys through ADB `input`. USB and Wireless ADB devices can be connected and paired with a linked phone.
- The Android "PC screen" view now shows the entire OS desktop: Electron captures full screens with `desktopCapturer`, and phone input is injected into the host OS with mouse, keyboard and scroll actions.

## 1.20.7 (versionCode 289)

- The PC-to-phone controller is a dedicated opaque docked panel, separate from the Lodica AI view; the control permission remains in Settings.
- Fixed both screen-stream directions: desktop frames reach the Android "PC screen" canvas (desktop- or phone-initiated), and phone frames render in the desktop controller panel in portrait or landscape.
- Android "PC screen" has a visible Send action and a single-line horizontally scrollable key row.
- QR hover tooltips copy the exact decoded text; the generator makes permanent PNG/SVG codes from any custom text and copies text or image.

## 1.20.6 (versionCode 288)

- Server self-update no longer stays on “Updating to …” after the relay restarts; it polls the running version, expires a stuck request and can be checked again.
- Skipping a release no longer hides newer ones. Update checks always query the latest GitHub release and replace the cached available version.
- Desktop can view and control a linked phone from a docked side panel, including text input and a landscape fullscreen remote view.
- Hovering a QR code on a page or in the QR generator decodes it locally and shows the exact URL in a tooltip.
- Desktop tab right-click menu and Ctrl/Cmd+Shift+D duplicate the tab immediately to its right. Draw moves to Ctrl+Shift+G.

## 1.20.5 (versionCode 287)

- Settings no longer rebuilds while you type. Settings shows the Lodica mark in the tab strip, and Google results follow the app theme on mobile and current desktop layouts.
- Duplicate Tab on both platforms; new tabs from links open beside the opener. Android tab cards support Tinder-style swipe, and long URL selection handles scroll the address bar.
- Local QR generator plus exact-URL hover preview. AI can make chat bubble styles, and AI answers have a one-tap copy button.
- Bidirectional phone/PC remote control: the phone can view and control a linked PC from a desktop side panel, with landscape fullscreen on the phone.

## 1.20.4 (versionCode 286)

- Settings button to update the server relay from the app when a newer version exists. Existing servers need one `install.sh` re-run as root to enable it.

## 1.20.3 (versionCode 285)

- Reply to a specific chat message. Reactions attach to their target message. Desktop bubbles of other people have a default look and colour picker. PDF opener fix attempt.

## 1.20.2 (versionCode 284)

- Chat reactions take no extra space (long-press or right-click to react). The chat only counts as seen while you are looking at it. Saved logins fill in without a repeat save prompt. Desktop offers authenticator setup on code prompts. Character maker shows progress. PDF opener fix attempt.

## 1.20.1 (versionCode 283)

- Fixes the Android build of 1.20.0 (server chat batch). Same features.

## 1.20.0 (versionCode 282)

- Server chat: reactions, clickable links, sender face on messages, your own bubble look and a colour and shape per sender, paste images (desktop), full-screen toggle (desktop), characters without head and face. Fixes: file attach, cut-off characters on mobile, "change character" no longer forces full screen (desktop).

## 1.19.3 (versionCode 281)

- Calculator shows 15 decimals and the fraction. Tapping a tab while editing the address bar switches tab and ends editing. Desktop server chat name field no longer crowds the message box. Desktop PDFs stay visible after a session expiry.

## 1.19.2 (versionCode 280)

- Mobile bug fixes: address and search bars, start page icons, AI panel, Google Shop tab and theme fixes. Desktop parity.

## 1.19.1 (versionCode 279)

- AI model selector, popup control for the AI agent, desktop Performance level, Move mode snapping and text editing, rounded start page shortcuts, Google as default in desktop settings.

## 1.19.0 (versionCode 278)

- Google is the default search engine on desktop and Android.
- Google results take the active Lodica theme, and a Shop link next to the result tabs opens Lodica Shop search.

## 1.18.10 (versionCode 277)

- Desktop: two-finger swipe back and forward uses one decision point with a Firefox-like threshold, and cancels anywhere short of it.
- Desktop: faster pages, because helper scripts no longer run in every iframe.
- Desktop: the System theme on Linux takes its full palette from your desktop theme and refreshes live.
- Desktop: the menu no longer dims the whole window and grows from its button; tabs slide when reordered.
- Toolbar chip shows unread chat messages and keeps them across restarts.
- Light ad blocking mode uses the server's host list.
- Android: Back from a link opened by another app (like Gemini) closes that tab so the calling app resumes.
- Checkout coupon finder on Android and desktop.
- Search: Wikipedia hits no longer count as enough results, with a direct DuckDuckGo and Mojeek fallback and longer SearXNG timeouts.

## 1.18.9 (versionCode 276)

- Android: Back after opening a link from another app (like Gemini) returns to that app instead of closing Lodica.
- Android: when a page opens a new tab, Back or the back swipe on its first page closes it and returns to the page that opened it.
- Android: the Lodica logo on the search widget is bigger, with a full-height tap area, so the start page is easier to open.
- Desktop: popup windows (like Smartschool's) keep their size and scroll with the mouse wheel.
- Search: when a search finds nothing in your language, Lodica asks again in any language instead of showing no results.

## 1.18.8 (versionCode 275)

- Android: change the performance level (Fast, Medium or Features) any time in Settings, Browsing, Performance level. The change applies right away.

## 1.18.7 (versionCode 274)

- Android: the page now starts below the status bar instead of drawing under it, so the toolbar and page no longer overlap the phone's clock and icons (not in fullscreen).
- Desktop: fixed the release build, which failed because the preload generator expected the helper script to start with a line that the 1.18.6 helper no longer has.

## 1.18.6 (versionCode 273)

- Android: new Fast, Medium and Features modes, chosen in a first-run picker that shows until you pick one (Medium is the default in Settings). Fast uses standard tracking protection, turns off fingerprinting protection and uBlock, and loads no helper script in embedded frames. Medium keeps the strict settings and a small probe in embedded frames. Features also loads the full helper in every frame. On the OnePlus, Speedometer 2.0 scored 138 ± 6.3 in Fast and 138 in Medium, so Fast is not faster than Medium there; the remaining gap to 177 (all protections and helper off) is not explained yet.

## 1.18.5 (versionCode 272)

- Android: big pages and benchmarks no longer keep the dark-page recolour running past 8000 elements, which frees the main thread. On the OnePlus the Speedometer 2.0 baseline was 73.8 ± 3.8 before this change; the score after it was 77.7 ± 3.4, which is within noise, so no speedup is claimed. The helper extension now registers its own-name, lite-mode and proxy request listeners only while they have work, which removes an extension round trip per request when they are idle; its effect is not measured yet.
- Android: the helper's page script and NFC script now run in the top frame only. Embedded frames get a small probe instead, and the full helper loads into a frame only when it holds a sign-in field or a cookie dialog. On the OnePlus, Speedometer 2.0 went from 77.7 ± 3.4 to 138 ± 4.7 with uBlock and the shipping privacy settings on.

## 1.18.3 (versionCode 270)

Desktop password, tab, room, relay and mail-alias helpers now run in the Rust core with the JavaScript kept as a fallback, including the proxy auto-config script, the alias site name and the own-address check. No change to what you see. Checked by parity tests in CI, not run on a device.

## 1.18.2 (versionCode 269)

- Lodica search page uses the full width on desktop and its scroll bar follows the theme. Shortcut tiles on desktop and Android fill the whole circle with the site logo, and on Android the tile border is the background colour made darker. The Android start page logo has top margin so it clears the clock, and no page text shows under the bottom toolbar. The notebook and the server chat on desktop dock in a right column like the AI panel, keep the toolbar and hide the private button. New setting "Use PIN and phone for passwords": on desktop, changing how passwords unlock needs the PIN and an approval on the phone; on Android a switch gated by the screen lock or biometric. Speedometer 3.1 (16) and 2.0 (300) targets were not measured or tuned. None of this was compiled or run on a device. Replacing Electron with Rust is a backlog item, not started.

## 1.18.1 (versionCode 268)

Same as 1.18.0, which never published: its release build failed on a lock-file version mismatch. This release fixes that mismatch and changes nothing else.

## 1.18.0 (versionCode 267, not published)

- Search no longer pins an empty answer: the relay, the desktop search and the Android helper retry on the next search, and the results page links to the fallback engine when nothing comes back. The results page background is one colour. Support fills the tab, the support chat copies the AI panel look, a clicked tab keeps its width, the notebook docks like the AI panel, PIN or phone unlock is the default, and Android start page tiles get a thin black circle. The server's search engines are still blocked upstream and the relay in /opt is deployed by hand, so live search may stay empty until then. Rust: core now holds totp, vault, history and site permission rules, but desktop-rs has never been linked or run and Electron is still the shipped desktop app, so this is not full Rust. None of the UI or Android changes were run on a device or compiled locally.

## 1.17.20 (versionCode 266)

- Open Settings drop-downs on desktop no longer close on their own: the page waits until the drop-down loses focus before it redraws. The Lodica search page now uses the start page background colour, and shortcut tiles get a thin black circle with the site logo zoomed in so no blank edge shows. Nothing was compiled or run on a device; the Kotlin changes build only in CI, and the Android start page tiles still have the old border.

## 1.17.18 (versionCode 264)

- The relay now asks each web engine (brave, bing, google, duckduckgo, startpage, mojeek, yahoo, qwant) separately when the All tab has fewer than 3 results, so one blocked or hung engine no longer leaves only Wikipedia. The fix is in commit b71c584 and the relay tests pass. The relay at `/opt/lodica-

## 1.17.17 (versionCode 263)

- The All tab now retries across more search engines when it gets fewer than 3 results, which fixes the Wikipedia-only results, and nothing else in search changed. The relay tests pass (36 of 36), but I haven't tried it against live searches. The relay at `/opt/lodica-browser` still needs a manual pul

## 1.17.16 (versionCode 262)

- The toolbar no longer drops down and snaps back when you leave the Settings tab (commit 3fc6201). I only syntax-checked it and haven't tried it in a live window. `npm test` crashes with `(r.stdout + r.stderr).split is not a function`, so the tests didn't run. `graphify` isn't installed here, so I di

## 1.17.15 (versionCode 261)

- Compat mode and per-site permissions can already be set by hand on both mobile and desktop, and Google sign-in pages are forced into compat mode on both. I changed no code for this item.

## 1.17.14 (versionCode 260)

- Motion redesign. Desktop: one easing curve and three durations (120, 180, 240 ms) for every transition, exit animations for dialogs, menus, suggestions, toasts and sheets, cards lift on hover and buttons press down, all animations off under reduced motion. Android: the same three durations for tab switcher, bottom bar, settings, kite and appearance, so every screen moves the same way.

## 1.17.13 (versionCode 259)

- All 20 items were already implemented in the code (90% tab cap, narrower open tab, themed window controls that dim with the menu, `lodica://settings` as a closeable tab, a 360px docked support chat, full-area pages, forced compat for Google sign-in, a mobile compat toggle, per-site Allow/Block/Ask, 

## 1.17.12 (versionCode 258)

- `lodica://settings` now opens Settings as a closeable tab and the address stays without the trailing slash (fix is in `desktop/main/tabs.js`, not built or run). The full-page layout, docked support chat and kept support draft were already on `main` from earlier commits (`4fc80fb`, `315046d`, `a099e1

## 1.17.11 (versionCode 257)

- Settings opens as a tab from `lodica://settings`, pages fill the whole area with no edge padding, the support chat docks on the right like the AI panel, and unsent support text, images and category now survive switching away and back.

## 1.17.10 (versionCode 256)

- Mobile and desktop already have the manual controls — the mobile site sheet (tap the lock) has a Compatibility mode switch and per-site Allow/Block/Ask permission rows. The earlier rounds covered the rest: 90% tab width, `lodica://settings` opening as a tab without a trailing slash, chat docked like

## 1.17.9 (versionCode 255)

- Tabs in the desktop tab bar now shrink so together they take at most about 80% of the window width, and typing `lodica://settings` in the address bar opens Settings.

## 1.17.8 (versionCode 254)

- Added (desktop): setting to turn off RAM saving tab unloading.

## 1.17.7 (versionCode 253)

- Fixed (desktop): settings, notebook and chat now take over the whole window and hide the tab strip and toolbar. Their close button works. Removed the light-blue ring around the active tab.

## 1.17.6 (versionCode 252)

- Fixed (desktop): the search button on the new tab page was blank; its icon had no contrast. Filled buttons keep readable text on older Chromium.

## 1.17.5 (versionCode 251)

- Fixed (desktop): the close button in settings, notebooks and server chat did nothing because the tab strip drag area covered it; those pages now open below the tab strip.

## 1.17.4 (versionCode 250)

- Fixed (desktop): settings, notebooks and server chat have a close button; chat avatar no longer overlaps; private tabs stay out of the normal tab strip; the planner no longer flashes on a new tab when it is off; draw and move toolbar follows the theme; drawings show as soon as the page loads; shortcut letter icons fall back to the parent domain logo.
- Added (desktop): Grid menu toggle in settings brings back the bottom grid menu.

## 1.17.3 (versionCode 249)

- Fixed (desktop): the draw and move toolbar buttons and the colour picker did nothing.

## 1.17.2 (versionCode 248)

- Fixed (desktop): installer build failed after the translate bubble length change.

## 1.17.1 (versionCode 247)

- Changed (Android): site menu from the lock, start page from the widget logo, Normal and Private tab views with per-tab unlock, scrolling menu, rounder bars and tab cards, reroll for hidden addresses.
- Changed (desktop): AI panel on theme tokens, reroll for hidden addresses, guard around the draw and move keybinds.

## 1.17.0 (versionCode 246)

- Changed (desktop): New look. Frameless window, a quieter tab strip, new menu and site-protection popovers, restyled settings, search page and dialogs. The shield now opens the site-protection popover.
- Changed (Android): New stroked icons, 44 dp address bar, new type sizes and corner radii, and violet private tabs.

## 1.16.2 (versionCode 245)

- Fixed (desktop): Draw and Move are now in Settings → Shortcuts, so you can rebind them.

## 1.16.1 (versionCode 244)

- Fixed (desktop): Ctrl+Shift+D and Ctrl+Shift+M now work whichever part of the window has focus.

## 1.16.0 (versionCode 243)

- New (desktop): draw on a page with Ctrl+Shift+D and move page spots with Ctrl+Shift+M. Both are saved per page and cleared by Erase from tab.

## 1.15.21 (versionCode 242)

- Fixed: Shop no longer shows "No offers match these filters" when saved shop picks from an earlier search match none of the new shops.

## 1.15.20 (versionCode 241)

- Fixed: Shop item images load for lazy, protocol-relative and escaped image URLs.

## 1.15.19 (versionCode 240)

- Fixed: Google sign-in is no longer blocked as an insecure browser.
- Fixed: Search suggestions no longer overflow the box.
- Fixed: Translate searches show the translate widget.
- Changed: Search results are cached for 60 seconds on the relay.
- Fixed: Shop on Android loads item images.
- Fixed: Theme no longer switches to nord by default.
- Changed: Search results are cached for 60 seconds on the relay.

## 1.15.18 (versionCode 239)

- Fixed: Shop shows a Clear shop filters button when saved filters hide every offer.

## 1.15.17 (versionCode 238)

- Fixed: Shop tab loads items on Android.
- Fixed: Shop buttons line up on phones.
- New: Compat mode is in the quick menu on Android.
- Changed: Search ranking and parsing start moving to a Rust core, with a JS fallback.

## 1.15.16 (versionCode 237)

- Fixed: Shop tab loads items again.
- Fixed: Settings no longer keep reloading.
- New: Unlock passwords and authenticator with "PIN or phone". A popup tells you to verify on your phone, with a Use PIN button.
- Changed: Passwords and authenticator lock again 30 seconds after unlocking.

## 1.15.15 (versionCode 236)

- Fixed: Quick results work with Dutch phrasing (timer, dice, random number, leap year, dates).
- New: Typing "translate" or "vertaal" shows a quick translate card.

## 1.15.14 (versionCode 235)

- Fixed: Changing the vault PIN needs the old PIN, and five wrong PIN tries lock the vault for 30 seconds.
- Fixed: Support messages, data meter and AI agent step limit reject bad values.
- Fixed: Safer checks on data sent from pages, the relay and settings.

## 1.15.13 (versionCode 234)

- Fixed: The AI agent keeps your goal in every step, so it no longer says "no task received".
- Fixed: The desktop AI panel follows the browser theme.

## 1.15.12 (versionCode 233)

- Added: Shop has a "Search in" category picker. Your search word is searched inside that category.
- Added: The AI agent step limit is a setting. Set any number of steps.
- Fixed: The desktop Shop fills the window width and the sort and view buttons sit together.

## 1.15.11 (versionCode 232)

- Changed: Shop features sit in a left column as tick lists with counts, and results fill the right with a sort bar and list or grid.
- Changed: On phones the features slide in from the right and close with an X or a tap outside.
- Changed: The desktop AI panel follows the theme fonts and colours.
- Fixed: The phone AI panel fills the screen width, also with the keyboard open.

## 1.15.10 (versionCode 231)

- Changed: Shop shows review and spec links from several sites in place of one, with prices from the Belgian price comparison.
- Added: Shop filters sit on the right on desktop, and results switch between list and grid.
- Added: On phones the Shop filters fold away behind a three-line button that turns into an X.
- Fixed: A tab left idle for a while no longer comes back black.

## 1.15.9 (versionCode 230)

- Added: Shop filters like a price comparison site: show or hide shops, shop rating, and counts next to every option.
- Added: Shop can include second hand and refurbished offers from second hand sellers, marked Second hand.
- Changed: The Shop condition switch picks new only, both, or second hand only.

## 1.15.8 (versionCode 229)

- Fixed: The desktop Notebook opens and creates a first note without needing the phone.
- Fixed: The start page search now redirects like the address bar, including search words and the chosen engine.
- Fixed: The Android address bar keeps the cursor where you tap it.
- Changed: Shop lists Tweakers links and takes Belgian prices from vergelijk.be.
- Changed: The site language is now Nederlands (België), so Belgian sites show in Dutch.

## 1.15.7 (versionCode 228)

- New: Shop offers spec pickers for the product type, such as RAM, CPU and GPU for laptops or size and panel type for TVs.
- Fixed: Shop shows a clear message when the relay does not have Shop yet.
- Changed: The AI panel on Android is shorter and keeps its width.

## 1.15.6 (versionCode 227)

- New: Shop tab in Lodica Search. Pick your country, price range and features to compare prices at trusted shops, cheapest first.
- New: Characters are made from a prompt and an optional sketch, no longer human by default, with separate idle, active and typing poses.
- Fixed: The AI panel header on Android no longer looks broken.
- Fixed: Read aloud uses a speaker icon instead of an emoji.

## 1.15.5 (versionCode 226)

- Fixed: Selected text in PDFs offers Translate and Read aloud, and read aloud works for long selections.

## 1.15.4 (versionCode 225)

- Fixed: The AI panel input stays above the keyboard on mobile.
- Fixed: Tapping the mobile search bar keeps the keyboard open until you press back.
- Fixed: Backspace removes one letter at a time, and Ctrl+Backspace removes a word, in the address bar.
- Fixed: The download animation ends at the bottom of the window and no longer clips through the folder.
- New: Pelckmansportaal signs in by itself with your saved login.
- Fixed: Reader mode works on script-rendered pages such as Pelckmansportaal.
- New: Selecting text offers a read-aloud button that detects the language.

## 1.15.3 (versionCode 224)

## 1.15.2 (versionCode 223)

## 1.15.1 (versionCode 222)

## 1.15.0 (versionCode 221)

## 1.14.60 (versionCode 220)

- Fixed: The in-browser AI now has the permission level choice (Read only, Plan, Edit, Full auto) right inside the AI panel, so you no longer need to open Settings.
- Fixed: Runs with the in-browser AI are now saved to the chat history, and a New chat button starts a fresh session.
- Fixed: Follow-up questions in the same AI session now remember what the AI said and did earlier.

## 1.14.59 (versionCode 219)

- New: Instant answers on Lodica Search. Searching "speedtest" shows a speed test button, "what day is it today" shows the date and week, "when is Christmas" counts the days, and there are cards for timers, stopwatch, calculator, unit conversion, currency, weather, time in another city, moon phase, calendars, dice, coin flip, random number, colour picker, roman numerals and leap years. Currency and weather are skipped in private tabs.
- New: Describe a custom theme to the linked AI and it builds one with your own colours and tab textures (dots, stripes, grid, paper, waves). Tab text and tab edge colours can be set too.
- New: Permission levels for the AI that controls the browser. Read only never clicks or types. Plan shows a short plan you approve first. Edit asks before typing and before risky clicks. Full auto never asks. Password fields, non-web pages and the 20 step limit stay in force at every level. Pick the level in Settings and see it in the AI panel.

## 1.14.57 (versionCode 217)

- Fixed: Costume characters no longer fall back to emojis after the server is updated or restarted. The app asked the server once, got "not found" from an older server, and never sent the costume again until you restarted the app. It now tries again every few minutes.

## 1.14.56 (versionCode 216)

- Fixed: Other people's characters now really hold the top of the typing bar. Their hands sit on the edge of the message field instead of floating above it.

## 1.14.55 (versionCode 215)

- Fixed: The same person now looks the same on every device. The character is shared between your linked devices (Settings > Linked devices > Chat character), so a new phone or PC takes over your character instead of making its own.
- Added: Other people's characters grip the typing bar with their hands while they are in the chat, and a thinking bubble floats above them while they type. The AI you linked draws the hands and the bubble to match the costume.
- Fixed: "Seen by" now sits under the newest message each person has read, whoever sent it. If your PC read up to three messages back, everyone sees it under that message.
- Fixed: Notes are no longer shared through the server. They stay on your device and sync only with your linked devices (Settings > Linked devices > Notes). Old notes on the server are not imported. The server needs the newest update for the character and typing parts.

## 1.14.54 (versionCode 214)

- Added: Characters in the server chat are now costume drawings made by the AI you linked in Settings (API key, Hearth or Claude). Without a linked AI you keep the emoji or drawn avatar. Describe a costume under your character button to change yours. The server needs the newest update to share the drawings with others.

## 1.14.53 (versionCode 213)

- Fixed: The server chat now shows the top half of each online user's character above the typing bar, bigger and without a circle behind it. "Seen by" now shows the character of the person who saw your message, not the old drawn avatar.

## 1.14.52 (versionCode 212)

- Changed: The server chat now shows only the other online users, as half characters peeking over the typing bar. Tap one to see the full character and open a private chat. "Seen by" now shows only under your last sent message.

## 1.14.51 (versionCode 211)

- Fixed: The online characters in the server chat now show above the typing bar on desktop and Android, and the "Seen by" mark is sent again after a server restart.

## 1.14.50 (versionCode 210)

- Fixed: After the server restarts, the chat on desktop and Android now reloads instead of silently missing new messages.

## 1.14.49 (versionCode 209)

- Fixed: "Seen by" now works after the server restarts and when you switch chats (Android remembered one read mark for all chats), so read marks and online characters show up again.

## 1.14.48 (versionCode 208)

- Added: Make your own costume character: click your character in the server chat strip (tap on Android), describe it, and the AI makes it. Everyone sees it; empty text goes back to the automatic one, and without any AI the operating system badge shows.
- Fixed: Your own character now shows in the Android chat strip.

## 1.14.47 (versionCode 207)

- Added: Start page notes on Android: a movable, resizable window showing your Notebook note with a quick-add line.
- Added: Your online character on Android can be picked by the AI and is shared with the server chat.

## 1.14.46 (versionCode 206)
- Added: Start page planner on Android moves and resizes like a window: drag the title, drag the grip, double tap the title to reset.
- Changed: Removed the duplicate theme preview below the theme list in settings.

## 1.14.45 (versionCode 205)
- Added: Server chat shows who has seen each message ("Seen by" names with their characters).
- Added: Online list shows a drawn character per username, an operating system badge and a green dot; you are listed first and offline people are dimmed. Desktop and Android.

## 1.14.44 (versionCode 204)
- Added: The server chat people strip shows the character the linked AI picked for each username.
- Fixed: Start page shortcut logos retry loading after a failed fetch instead of staying a letter.
- Changed: Custom theme tab and start page colours now apply on Android.
- Added: Desktop picks the online list character (relay `face` field; restart the relay).

## 1.14.43 (versionCode 203)
- Fixed: Android downloads can now be paused, resumed and cancelled from the Downloads screen. Cancelling deletes the partial file.

## 1.14.42 (versionCode 202)
- Added: Android can now use a Hearth server for Ask AI and chats. Settings, AI, "Hearth address and key" checks the address and key and stores them encrypted. Hearth is tried before the Anthropic key and Termux. Desktop already had this.
- Changed: No other change. Smartschool sign in with Microsoft and the Ctrl+Shift+L page assistant already shipped earlier.

## 1.14.41 (versionCode 201)
- Added: The emoji picker window (Ctrl+Alt+E) now has an Add button: type a name, pick an image and it uploads to your linked Lodica server, with the same name check and size limit as Settings.

## 1.14.40 (versionCode 200)
- Added: Custom themes now also set a danger colour, a tab colour and a start page background, and sync to other devices. Customize an applied theme still starts from the applied colours.
- Added: Custom themes can now set danger, raised, high and muted colours on Android; they sync with the desktop theme. Tab and start page background colours are kept and synced but not painted on Android yet.
- Fixed: The custom theme did not apply on the start page because of a script error.

## 1.14.39 (versionCode 199)
- Added: On Android you can pick which Notebook note the start page Notes card shows (Settings, Notes, Notes notebook), and type a quick note line into it from the start page.
- Added: A chat text size setting on Android (Settings, Chat text size, 80 to 250 percent), matching the desktop.
- Changed: Chat images on Android now load by themselves at their real aspect ratio, with a download icon in the top right corner.
- Changed: Free dragging and resizing of the planner and notes windows already exists on desktop; the Android start page still uses the fixed positions.

## 1.14.38 (versionCode 198)
- Fixed: The planner on the Android start page now shows straight away after the app starts, using the last downloaded calendar while the new one loads.

## 1.14.37 (versionCode 197)
- Added: Every device that has read a message now shows its own icon under that message, so you can see who has seen what. Changed: The people list in the chat shows the icon of each device's system (Windows, macOS, Linux, Android, iPhone).

## 1.14.36 (versionCode 196)
- Added: Make an extension with the AI on the phone (Settings, Extensions): describe it, the AI writes the files, and you check its permissions before it is added. Changed: AI emojis now pick the most recognisable view and include the iconic parts (a hot dog shows the bun, sausage and mustard). The download animation now starts where you clicked or touched and drops the file into a folder in your theme colours, shaped like the folder of your system (Windows, macOS, Linux or Android).

## 1.14.35 (versionCode 195)
- Fixed: The online list in the server chat only shows people who have the chat open right now, with the right device name. AI-made emojis are drawn cleaner (bold outline, fewer colours, no thin details). The relay must be updated for the online list

## 1.14.34 (versionCode 194)
- Fixed: Saved theme names on the phone are no longer cut off (long names wrap to two lines). The phone now plays a custom theme's animation on the start page

## 1.14.33 (versionCode 193)
- Added: Make an extension with the AI (Settings, Extensions on the PC): describe what it should do, the AI writes the extension files, and after you check its permissions it is installed in the browser

## 1.14.32 (versionCode 192)
- Added: Log in your own email address (Inbox, Addresses) to get a forwarding address. Forward login mails from your email to it and the login code is filled into the open tab. Works on phone and PC. The relay must be updated for this

## 1.14.31 (versionCode 191)
- Added: The AI theme maker can make a theme with a light and a dark version that follows the system theme, and can add an animation (pulse, glow, drift, float or shimmer) on the PC start page and search page. The phone keeps and syncs both, and follows the system light or dark; the animation is played on the phone from 1.14.34

## 1.14.30 (versionCode 190)
- Changed: Saved themes and holiday themes now show as swatches like the other themes (background with two colour dots). Holiday themes moved to the bottom of the theme settings

## 1.14.29 (versionCode 189)
- Added: Saved themes: name and keep your own and AI-made themes, use or delete them later, synced between phone and PC

## 1.14.28 (versionCode 188)
- Changed: Settings tidied: one-item sections merged, search widget moved to Start page, holiday themes use a normal switch row

## 1.14.27 (versionCode 187)
- Fixed: Launcher icon now matches the app theme, also for custom and wallpaper themes

## 1.14.26 (versionCode 186)
- Fixed: Link watcher no longer polls in a loop when the server is older

## 1.14.25 (versionCode 185)
- Fixed: Linking updates within seconds: tabs, authenticator keys, passwords, settings and theme sync as soon as the other device changes them

## 1.14.24 (versionCode 184)
- Added: Server chat shows who is online with their device and name, and a "Seen" line under your last message
- Added: Themes refresh the start page when changed, and the Linux system theme follows the desktop
- Added: The download animation uses the theme colours and starts at the cursor
- Fixed: The mouse back button went back two pages
- Fixed: The toolbar download button shows the download arrow again
- Fixed: On Linux an update replaces the running AppImage instead of adding a new one
- Fixed: Tabs flickering on desktop
- Fixed: Phone shortcuts now show the site logo more often, and a hidden toolbar no longer blocks taps
- Fixed: The phone settings show one theme preview
- Fixed: The fallback search engine is available on Linux
- Changed: The planner on the start page is off by default
- Changed: AI server emojis are simpler and keep their shapes inside the picture

## 1.14.23 (versionCode 183)
- Fixed: The device that shows a link code now always becomes the owner of the link. Before, two devices could both end up reading data nobody wrote, so tabs, authenticator keys and passwords did not show on the other device
- Fixed: Settings > Link refreshes the key status when the other device changes the link

## 1.14.22 (versionCode 182)
- Fixed: Linking no longer makes a new link key on the device that confirms. A device without a key now tells the other one, which keeps or makes its own key
- Fixed: A different link key on the two devices is now always shown, also when nothing protected was sent yet
- Fixed: On the phone, a link key that cannot be read right after start is no longer replaced by a new one

## 1.14.21 (versionCode 181)
- Fixed: Support can now read the screen text during a test session (it failed with a script error)

## 1.14.20 (versionCode 180)
- New: "Always allow support" in Settings > Updates & About, under the test session. It keeps a test session open whenever Lodica runs, so you do not need to read out a new code every 10 minutes. The badge stays on screen and Stop turns it off
- New: Support can read the text of the open screen during a test session. Password and authenticator screens are never read

## 1.14.19 (versionCode 179)
- Fixed: The link key now moves to a new device however it was linked, also with a pasted link, not only with a code
- Fixed: An old request for the link key on the server no longer blocks a new one
- New: "Get key from the other device" in Settings > Linked devices. Every linked device can answer it, not only the one that showed a code
- Fixed: When sending to the linked device fails or there is too much to send, Settings now says so instead of stopping silently

## 1.14.18 (versionCode 178)
- Fixed: Authenticator keys and passwords from the phone now show on the PC. Sharing them was switched off on phones that linked before 1.14.17, so it is switched on once
- Fixed: Adding or removing an authenticator key now sends it to the linked device right away

## 1.14.17 (versionCode 177)
- Added: Choose which device the theme comes from in Settings > Linked devices: the newest change, this device or the other device
- Changed: Passwords and authenticator keys are shared by default and merged both ways, so both devices show the ones from the PC and the phone
- Fixed: When the two devices hold different link keys, Settings now says so instead of asking for a key this device already has
- Added: The link key row shows a four-digit key number. Both devices show the same number when they share the key

## 1.14.16 (versionCode 176)
- Fixed: Starting a support test session on PC no longer says support is not reachable

## 1.14.15 (versionCode 175)
- Added: Start page shortcuts are circles with the site logo and the name below. A setting shows or hides the names
- Added: Site notifications show as system notifications on Android and as desktop notifications on PC
- Added: Per-site permissions list in Settings under History & site data > Site permissions, with notifications, camera, microphone and location
- Added: Download animation: a folder opens, a sheet of paper drops in and the folder closes
- Added: Linked devices share settings and theme
- Changed: Desktop and Android Settings use the same pages and sections in the same order
- Changed: Android tab switcher shows the real site icons
- Fixed: Shortcuts load the real site icon instead of a letter
- Fixed: The Android updater removes old update files, and the desktop updater also removes half-finished downloads
- Fixed: Vertical tab strip and version text no longer get cut off in Settings

## 1.14.14 (versionCode 174)
- Added: Link devices by entering the linking code, then confirm the code on the other device. They swap a secret key that only opens shared passwords and authenticator codes, which stay encrypted on the server
- Added: Search words in Settings: type a word like youtube in the address bar to go to a chosen site
- Added: Typing on the start page goes into the search bar
- Changed: The key file is gone
- Changed: Passwords are under Privacy and history on the PC, and the settings tab is called Link
- Changed: The Android Settings no longer show the raw link text
- Fixed: Start page shortcuts show the site icon
- Fixed: Vertical tabs no longer show a dark square at the bottom
- Fixed: The version number is no longer cut off in Settings
- Fixed: Updates replace the older downloaded installer or AppImage instead of piling up in Downloads
- Fixed: Linking devices shares your settings and theme again
- Fixed: Open tabs on Android show a proper icon for local sites and Lodica Search

## 1.14.13 (versionCode 173)
- Added: Unlock the passwords on the PC with the PIN, the link key, your phone, or the key and phone together
- Added: Open a .lkey file on the phone and confirm to inject the key
- Added: Turn the planner off on the start page
- Fixed: Passwords from the phone show on the PC, and the other way, without switching on the share toggle first
- Fixed: Inserting a key refreshes the link at once
- Fixed: What's new no longer cuts off long lines
- Fixed: Two-finger swipe back and forward on Linux
- Fixed: Black page when the browser opens on Android

## 1.14.12 (versionCode 172)
- Fixed: The Windows installer no longer hangs while removing older Lodica installs

## 1.14.11 (versionCode 171)
- Added: Android has the link settings: what to share, link key, passwords and authenticator
- Changed: "Let support connect for testing" is a hidden setting and needs a code kept on the server
- Changed: Settings use the same pages, groups and order on desktop and Android
- Changed: Tilt fills the whole screen with no border
- Fixed: The test session no longer crashes the phone
- Fixed: Pages no longer flash white when going back or forward with force dark on
- Added: Windows installer removes older Lodica installs and adds a Start menu entry so Windows search finds Lodica
- Fixed: Two-finger swipe no longer overshoots, and a swipe that returns to its start cancels
- Fixed: The tab logo no longer flickers during the first seconds after start

## 1.14.10 (versionCode 170)
- Added: Remote test session. Turn on "Let support connect for testing" in Settings, press Start and read the code to support. Support can then tap, swipe, scroll and flip a few settings inside the app. A bar stays on screen with a Stop button, your settings are saved first and put back after, and it ends by itself after 15 minutes. No vault, passwords or files
- Added: Android emoji size setting
- Added: Attach images to support tickets
- Added: The contact form asks for a reason (bug, idea, question, other)
- Added: The support window is full screen
- Added: Android toolbar AI button opens the agent
- Changed: New download animation
- Changed: When support marks your request fixed, the old support chat clears and closes, and the last message stays visible
- Fixed: Desktop swipe has no dead zone and the charging arrow shows

## 1.14.9 (versionCode 169)
- Added: AI browser agent on Android. The toolbar AI button opens a phone-shaped panel on the right. The AI opens pages, clicks, types and scrolls for you, the page glows while it works, risky clicks ask first, and you can minimize it without stopping, open older chats or go full screen
- Changed: Every holiday theme now has its own look: snowflakes, tumbling confetti, flapping bats, floating hearts, clovers and fluttering Belgian flags

## 1.14.8 (versionCode 168)
- Added: Make your own theme with the linked AI (for example a Minecraft theme) in the custom theme editor
- Added: Holiday themes for St Patrick's Day and Belgian National Day, each with its own effect

## 1.14.7 (versionCode 167)
- Added: AI side panel on the right in phone shape. It shows what the AI says and does, glows around the page while it navigates, can be minimized without stopping, lists older chats, and expands to full screen. The toolbar AI button opens it
- Added: Make your own theme with the linked AI (for example a Minecraft theme) in the custom theme editor
- Added: Holiday themes for St Patrick's Day and Belgian National Day, each with its own effect
- Added: Draw server emojis with AI on desktop
- Changed: Typing an IP address opens it over http unless the address redirects to https
- Changed: The emoji picker keeps emojis at normal size; chat shows them at the size you set
- Removed: The tabs link for linking devices; use the link code
- Fixed: The server chat shortcut now loads server emojis
- Fixed: The AI can read the Smartschool course list (vakmap)

## 1.14.6 (versionCode 166)
- Added: Holiday themes (New Year, Valentine, Halloween, Christmas). Claim one from a week before to a week after the holiday, then keep it for good. Each has its own effect: snow and confetti pile up and can be pushed off, bats and hearts drift past. Toggle in Settings > Appearance
- Added: Selecting two or more functions graphs them together; with two, the points where they meet are marked

## 1.14.5 (versionCode 165)
- Added: Android Tilt rotate
- Changed: Desktop updates install silently with a progress bar and restart by themselves
- Fixed: Desktop swipe waits for the fingers to lift

## 1.14.4 (versionCode 164)
- Added: Desktop Linked devices: choose what to share (10 categories) and a link key for passwords, authenticator keys and Wi-Fi passwords, moved by file plus one-time code or by cable
- Changed: Desktop swipe cancels when pulled back to the start

## 1.14.3 (versionCode 163)
- Fixed: Desktop YouTube ads are blocked (player data, ad slots, skipping)
- Added: Desktop ad blocking strength (light, standard, strict)
- Added: Ad blocking on the server or in the browser; the relay filters ad and tracker domains by host name

## 1.14.2 (versionCode 162)
- Changed: Planner shows today and the next day, then the next two days after the last lesson
- Fixed: Smartschool Microsoft sign-in starts at once
- Changed: Desktop swipe pulls the arrow out of the side and goes on release
- Fixed: Desktop second swipe back/forward without moving the cursor
- Fixed: Desktop selection translation works in frames and shadow DOM
- Added: Desktop emoji size setting for the server chat, whole-window opacity, README rework
- Fixed: Desktop emoji background removal, slider and planner slot box layout
- Changed: Sharper server emojis (256 px) and Apple-style AI emoji drawings

## 1.14.1 (versionCode 161)
- Fixed: Desktop swipe back/forward navigates at the arrow limit, with an arrow in the theme colours
- Fixed: Desktop translation of selected text works, Dutch to French and French to Dutch
- Added: Desktop setting to translate with Claude

## 1.14.0 (versionCode 160)
- Fixed: Desktop two-finger touchpad swipe back/forward works again (the swipe code was lost at build time in 1.13.57 and 1.13.58)
- Added: Setting to translate selected French or Dutch text into English next to the selection, with a Copy button (Settings > Privacy > Translation)

## 1.13.58 (versionCode 159)
- Added: Setting to translate selected French or Dutch text into English next to the selection, with a Copy button (Settings > Privacy > Translation)

## 1.13.57 (versionCode 158)
- Fixed: Two-finger touchpad swipe back/forward now reports from the page straight to the app, so it no longer depends on the tab lookup

## 1.13.56 (versionCode 157)
- Changed: Swipe diagnostics also listen for wheel events directly in the page

## 1.13.55 (versionCode 156)
- Changed: Swipe diagnostics count every sideways and vertical wheel event the page sees

## 1.13.54 (versionCode 155)
- Fixed: Download animation plays in the page: the file starts at the cursor and the folder sits at the bottom
- Added: Progress ring around the toolbar Downloads icon
- Changed: Swipe diagnostics also show sideways wheel movement seen by the page

## 1.13.53 (versionCode 154)
- Fixed: Windows touchpad swipe back/forward listens to the raw browser back/forward command

## 1.13.52 (versionCode 153)
- Changed: Desktop swipe diagnostics overlay shows the largest sideways and vertical movement

## 1.13.51 (versionCode 152)
- Fixed: Desktop two-finger touchpad swipe no longer mixes wheel and gesture events
- Added: Pause, resume and stop for desktop downloads
- Added: Desktop download start animation, a file flies into a folder at the bottom

## 1.13.50 (versionCode 151)
- Fixed: Desktop two-finger touchpad swipe back/forward on Windows now uses Chromium's own gesture

## 1.13.49 (versionCode 150)
- Added: Desktop shows a message when a download starts or fails

## 1.13.48 (versionCode 149)
- Added: Desktop touchpad swipe diagnostics overlay (Ctrl+Alt+Shift+D) to find why swipe back does not fire

## 1.13.47 (versionCode 148)
- Fixed: Desktop tab strip now follows custom themes and theme plugins
- Fixed: Desktop two-finger swipe back/forward works on every page, also with touchpad gesture scrolls

## 1.13.46 (versionCode 147)
- Fixed: Dark mode now works on Android 17 phones (page options sent as their own message)
- Fixed: Desktop hides the tab strip and bar when a page goes fullscreen
- Changed: Desktop two-finger swipe back/forward is more forgiving

## 1.13.45 (versionCode 146)
- Fixed: Dark mode alone now darkens pages that have no dark mode of their own

## 1.13.44 (versionCode 145)
- Fixed: Support window no longer shifts a few pixels when the keyboard opens

## 1.13.43 (versionCode 144)
- Fixed: Support window stays at the top while typing on mobile

## 1.13.42 (versionCode 143)
- Fixed: Dark mode on mobile

## 1.13.41 (versionCode 142)
- Fixed: Support screen no longer jumps up and down while typing
- Fixed: A new message after a fixed request starts a new support thread

## 1.13.40 (versionCode 141)
- Fixed: 2 finger swipe to go back

## 1.13.39 (versionCode 140)
- Fixed: Auto fillin password

## 1.13.38 (versionCode 139)
- Added: Planner items starting with "Afwerkingsopdracht:" now count as tasks (yellow), like Huistaak and Meebrengen

## 1.13.37 (versionCode 138)
- Fixed: The Generate an AI answer button now shows on Lodica Search results; the app config reached the helper too late or not at all

## 1.13.36 (versionCode 137)
- Fixed: The Generate an AI answer button and AI answers now show on Lodica Search results when an AI key is set

## 1.13.35 (versionCode 136)
- Fixed: Phone no longer jumps to the desktop site after you chose mobile (the Minecraft desktop mode was sticking to tabs)
- Fixed: Touchpad two-finger sideways swipe now counts small up/down wobble, so back and forward trigger reliably

## 1.13.34 (versionCode 135)
- Faster: Lodica Search results start loading as soon as you press Enter, and the address bar warms up the connection to your top history match

## 1.13.33 (versionCode 134)
- Fixed: Two fingers sideways on a touchpad goes back or forward again, with an arrow at the edge
- Fixed: Saving an API key on some Samsung phones, so Ask AI shows up

## 1.13.32 (versionCode 133)
- Fixed: Api search

## 1.13.31 (versionCode 132)
- Fixed: Server chat emojis on Android are bigger, and Android syncs server emojis every time the chat opens

## 1.13.30 (versionCode 131)
- Fixed: Ask AI now switches on when you connect a key or Hearth, and for people who were already connected
- Fixed: Server chat emojis are bigger and sync every time the chat opens
- Added: Adding a server emoji removes a plain background around the picture

## 1.13.29 (versionCode 130)
- Added: AI can browse for you: a new button in the AI sheet lets it open pages, click, type and scroll, with a Stop button and a confirmation before risky clicks
- Added: Planner and notes keep clear of the search bar and can be resized from every edge and corner
- Added: The active tab is easier to see and dragging a tab shows where it will land
- Fixed: Emoji add button layout, and Enter now adds the emoji
- Fixed: Start page shortcuts are round
- Fixed: Custom theme now also colours the start page search box
- Fixed: Choosing a theme no longer leaves Custom selected, so it stays after a restart
- Fixed: Notes on the start page show the full text

## 1.13.28 (versionCode 129)
- Added: Theme plugin animations also run on the start page
- Added: Planner is ready instantly on a new tab
- Added: Chat images keep their aspect ratio while loading
- Added: Make an extension starter folder on desktop, install .xpi files on Android
- Fixed: Smartschool clicks Microsoft after More; custom colours no longer override another theme

## 1.13.27 (versionCode 128)
- Added: Start page planner and notes are free windows: drag the title, resize the corner, no overlap, double-click to reset
- Added: Choose which notebook the start page notes use, and type notes from the start page
- Added: Full custom themes, and edit an applied theme as a custom one
- Added: Theme plugins can add animations for tabs and the window
- Added: Install extensions from a .crx, .zip or .xpi file or an unpacked folder, with a permission prompt
- Added: Add server emojis from the desktop
- Added: Server chat opens and closes with Ctrl+Shift+K, bigger chat text and emojis, image previews with a download icon
- Added: The assistant can use your own Hearth address and key (Settings > AI)
- Added: Ask AI about the open page with Ctrl+Shift+L
- Changed: The on-screen keyboard shortcut is now Ctrl+Alt+K
- Fixed: Unpinned extensions stay unpinned, tab icons no longer flash, the planner shows at once on a new tab
- Changed: Round start page shortcuts; dark mode and force dark mode are separate settings

## 1.13.26 (versionCode 127)
- Added: New features request

## 1.13.25 (versionCode 126)
- Changed: The files to host your own support desk are no longer published; support stays with the Lodica team

## 1.13.24 (versionCode 125)
- Fixed: The phone app failed to build because of the control setup file; phone control from the desktop now installs

## 1.13.23 (versionCode 124)
- Added: Control your phone from the desktop while you share its screen: click to tap, drag to swipe, and Back, Home, Recent apps and Notifications buttons (turn on "Allow control from the browser" in the phone's Server settings)
- Added: Surprise: tick off the last task or test of a day in the planner and it throws confetti

## 1.13.22 (versionCode 123)
- Fixed: The time line on the planner sits above the first item of the next lesson, not below it
- Changed: A lesson with tests and tasks is coloured by share: 2 tests and 1 task is 2/3 red and 1/3 yellow

## 1.13.21 (versionCode 122)
- Added: Tasks and tests show inside the lesson they belong to: yellow for a task, red for a test
- Added: Tick off a task or test in the planner; its text hides but the colour stays until you tap the lesson
- Changed: The current time shows on the line in the planner

## 1.13.20 (versionCode 121)
- Added: Planner shows from-to hours per lesson, and tapping a lesson shows more about it
- Added: A line on the planner shows the time: above the next lesson, or inside the current one
- Changed: Adding a server emoji removes a plain background
- Fixed: Extension options window no longer closes when you click away
- Fixed: Claude in the browser shows the real error

## 1.13.19 (versionCode 120)
- Added: Planner on the start page, with a box around every subject and a grip to show more lessons
- Changed: Planner widget shows up to 12 lessons when resized, tasks and tests get a coloured box
- Fixed: Claude in the browser extension timing out
- Fixed: Patch notes and update mails now use plain wording

## 1.13.18 (versionCode 119)
- Added: Smartschool planner widget

## 1.13.17 (versionCode 118)
- Added: Choose where the Smartschool planner sits on the start page

## 1.13.16 (versionCode 117)
- Added: Choose where the Smartschool planner sits

## 1.13.15 (versionCode 116)
- Fixed: The search engine gives outdated websites and an outdated vibe

## 1.13.14 (versionCode 115)
- Fixed: Contact support now needs a linked email for every message, including replies
- Fixed: Update check no longer fails with 403 when GitHub blocks the API

## 1.13.13 (versionCode 114)
- Changed: Contact support now asks you to link your email before you send a new request

## 1.13.12 (versionCode 113)
- Added: Link your email in Contact support to get updates by mail and to send requests by email

## 1.13.11 (versionCode 112)
- Added: View and control a linked phone screen from the desktop browser
- Fixed: Tabs missing from the tabs menu on some phones
- Fixed: Notebook showed "Can't reach the server" while connected

## 1.13.10 (versionCode 111)
- Fixed: Some sites stayed dark after turning dark mode off
- Added: The server emojis should be visible in every app or program as long as your connected to the server 
- Added: Notities in the browser that sync with your linked devices and you can type equations and functions 
- Fixed: Notebook showed "Can't reach the server" while connected

## 1.13.9 (versionCode 110)
- Fixed: Notebook Can't reach the server

## 1.13.8 (versionCode 109)
- Fixed: Notebook showed "Can't reach the server" while connected

## 1.13.7 (versionCode 108)
- Added: There should be a notebook that is synced with your linked devices
- Added: You should be able to have multiple different notes in your notebook
- Added: When you select any thing math related in the notebook is should use the already implemented math so

## 1.13.6 (versionCode 107)
- Fixed: When you go to an ip adress it should always use http unless the ip it self redirects you to https
- Fixed: Every website should have there corresponding site icon on the tab
- Fixed: On the start page of lodica it should say (logo)odica on mobile
- Fixed: When dark mode is of some pages still load with dark mode like chores.vpswb.store that is a page tha
- Fixed: When I want to search something via the widget it should open a new empty tab with no link already i
- Fixed: When it auto fills in a password and I want to use a different one it keeps auto pasting the saved o
- Fixed: When you add a new tab and there is still a new tab open it shouldn't open a new one but just move t
- Fixed: When you click on the logo in the search engine screen you load on a blank page

## 1.13.5 (versionCode 106)
- Fixed: When you long press on a shortcut it should give you to option to remove that shortcut
- Fixed: There should not be an edit shortcut button there should be a plus to add shortcuts
- Fixed: When a password gets auto filled in and you remove it by using backspace it shouldn't reappear
- Fixed: When you click on the lodica text after you search something it shows a different start page but tha
- Fixed: On the search engine the l from lodia needs to be replaced bij the logo
- Fixed: There is no logo on the start page on mobile

## 1.13.4 (versionCode 105)
- Desktop: the toolbar under the tabs shows fully again instead of being pushed down behind the page.

## 1.13.3 (versionCode 104)
- Android: the menu sheet has New tab, Private and Reader tiles on top and outline icon rows below, with More for the rest.
- Android: the address bar is a full pill with a muted path after the host and an amber tracker count on the shield.
- Android: settings, dialogs, pickers, downloads, history, passwords and the Ask AI chat use the new cards, chips and icon tiles.
- Desktop: dialogs, theme cards, the segmented switcher, chat bubbles and search result cards follow the redesign.
- Desktop: settings has hero cards and a version footer. The chat shows memory and usage, and reader, support and toasts are polished.

## 1.13.2 (versionCode 103)
- Android: new tab page has the Lodica tile, a pill search field with Ask AI, and rounded shortcut tiles.
- Android: the menu is a sheet with back, forward, reload and share on top and a grid of icon tiles.
- Android: settings rows, dialogs and filter chips use the shared shapes and type sizes, controls have 12 dp corners.
- Desktop: tabs sit in one row above a single toolbar with back, forward, reload, a pill address bar with lock, shield and reader icons, and an Ask AI tile.
- Desktop: clicking the lock opens a site info popover. A setting can move the toolbar to the bottom.
- Desktop: new outline icon set (24 grid, round caps).
- Desktop: settings sections renamed to General, Privacy, Passwords, Your VPS, Ask AI, Search, Appearance, Downloads and Data use, with a clearer type scale and pill buttons.

## 1.13.1 (versionCode 102)
- Menu is now a popover with a row of back, forward and reload buttons and a three-column grid of icon tiles.
- List rows show their icon in a rounded tile, and settings rows are taller.
- The bottom bar, sheets and toasts have raised surfaces with thin borders.
- New-tab shortcuts are rounded cards.
- Android: version bump only.

## 1.13.0 (versionCode 101)
- Rounder look: the address bar, search fields and chips are full pills, cards have softer corners, and selected chips show amber text on an amber tint.
- The search button on the Lodica Search page is now a round amber button.
- Text on amber and rose buttons is easier to read in every theme, on desktop and Android.
- Muted grey text has more contrast in several themes.
- Android: buttons and icons are at least 44 dp, so they are easier to tap.

Known leftovers:
- About 46 animation durations are still hardcoded in ui.css, search.css and polish.css.
- Settings sidebar icons repeat across sections.
- A few `:root` fallback colours and the `html.mock` gradient are not theme variables.
- Duplicate `.sw-t` rules.
- Solarized-dark text on raised surfaces has contrast 3.7.
- Not yet redrawn from the design PDF: new-tab shortcut tiles, 6-box PIN dialog, Appearance cards, Ask AI and support chat layout, reader toolbar and player.

## 1.12.12 (versionCode 100)
- Desktop: redesign pass. Buttons and chips on amber or coral fills use black or white text for contrast. Dim behind sheets and dialogs has no blur. Toggles are larger. Delete (×) buttons are 28 px with a pointer cursor. Search page has visible focus rings. Motion respects the system reduced-motion setting. Removed the Fill button glow and the search card hover lift.
- Android: floating chips, toasts and the tab switcher share one shadow depth.

## 1.11.11 (versionCode 77)
- Android: Fixes: date and file inputs work, Reader no longer repeats the title and works after upgrades, Inbox retry, archived rows, landscape keyboard, false crash screen, shared searches use a public link, image search viewer has a close button and Open image link, spell-check language label, alias reuse on sign-up forms, and other small fixes.

## 1.11.10 (versionCode 66)
- Android: Custom emoji keyboard: Lodica Keyboard (Settings > AI answers > Emoji keyboard) with better autocorrect and a ★ tab of custom emojis. Import emojis from an image or generate one with your Anthropic key. Emojis sync with your server and send as images where the app accepts them, otherwise as :name:. Settings search finds the Emoji keyboard section.
- Relay: new /api/emojis endpoint (deploy the relay for emoji sync).

## 1.11.9 (versionCode 65)
- Android: Theme names are clearer (Wallpaper instead of a second System). DNS server box rejects addresses not starting with https://. Install-as-app no longer shows "null". Authenticator pre-fills the current site. Reader renders headings, keeps right-to-left text aligned and drops citation markers, tables and infoboxes. History merges duplicate pages.

## 1.11.8 (versionCode 64)
- Android: Settings search finds Smoother scrolling (now under Sites & domains). Dropdown menus open under their value. Settings keeps its scroll position and page when you come back from Server chat. History says "Just now" for fresh entries. Private badge stays on one line. Start page shortcuts show site names, skip error pages and are hidden in private tabs. Spell check says long-press.

## 1.11.6 (versionCode 54)
- Android: beta build with hidden scroll diagnostics. In Settings > Updates & About, tap "Build" 5 times to show GPU, render path and a frame time overlay. No scrolling fix yet.

## 1.11.5 (versionCode 53)
- Android: fixes blank pages in 1.11.4. "Smoother scrolling" is off by default again and the setting was reset, so it starts off for everyone.

## 1.11.4 (versionCode 52)
- Android: "Smoother scrolling" (draw pages directly on screen) is now on by default to fix slow scrolling on weaker phones. Tab previews may turn blank; turn it off in settings and restart if you prefer previews.

## 1.11.3 (versionCode 51)
- Android and desktop: chat files up to 5 GB, streamed to disk on the relay (20 GB total quota, Range support).
- Android: "Smoother scrolling" setting for slow phones (surface view backend).
- Relay deploy: new `chatfiles` dir under the data dir, no request timeout (120 s idle timeout), check any reverse proxy body limit.

## 1.11.2 (versionCode 50)
- Android and desktop: private tabs show the incognito mark on the start page.
- Android: the start page logo is the "l" of "Lodica".

## 1.11.1 (versionCode 49)
- Desktop: fixed the tab strip showing no tabs while the tab menu listed them.

## 1.11.0 (versionCode 48)
- Install as app: a chip offers to install a site that has a web app manifest. Installed web apps set to fullscreen run with no system bars.
- Page fullscreen (video, games) now hides the status and navigation bars. Swipe from the edge to peek.
- Select an equation like 3x - 24 = -6 and the answer shows above it: x = 6. Works for one unknown, linear or quadratic, and for 3(x+1) = 12.
- Address bar auto-hides on local files. Long-press the bar to hide it, long-press where it sat to bring it back. Editing and find always show it.
- Tab previews are saved to disk, so cards are not blank after a restart or after a tab is unloaded. Private tabs are never saved.
- Background tabs idle for 5 minutes are unloaded and at most 3 live sessions are kept, so passive CPU and memory drop.
- Opening an IP address with no scheme now uses the plain web scheme.
- New switch to turn off autocorrect in the search bar. Dropdown and keyboard alignment fixes.
- Double-click on the address path selects only path and query, so Backspace leaves the bare domain.
- Desktop: .docx files open in an editor. Edit text in place and save back as a real .docx.

## 1.10.0

- Beta tester mode (Android and desktop): in Settings, tap the logo in the update section 7 times to unlock a "Beta tester" switch. With it on, the updater also offers GitHub pre-releases (tags like `v1.10.0-beta.1`). Everyone else only sees stable releases. To promote a beta, publish the build as a normal (non-pre-release) release.
- Tabs: new tabs always open as the rightmost tab. Drag a tab to move it (long-press and drag in the Android tab overview; drag in the desktop tab strip and tab overview). The order is saved.
- Version comparison now ranks `1.10.0-beta.2` above `-beta.1` and below `1.10.0`.

## 1.9.2 (versionCode 46)

- Search widget (and the shortcut and sites widgets): corners are now drawn at the widget's real size, so they stay round instead of stretched, and they redraw when you resize the widget.
- Chat: message text can be selected and copied.
- Tab overview: the new-tab button is now a tile at the end of the tab list, new tabs animate in, and private tabs have a distinct tinted style.
- Start page: the round + button now reads "Add shortcut".
- Address bar: the keyboard is shown reliably when it opens, and a tab swipe on the address bar needs a shorter drag.
- Not included yet: WebNFC, Bluetooth key sign-in, readable hex display and the password-field backspace report. These need hardware or more details.

## 1.9.1 (versionCode 45)

- Desktop: fixed the app reporting version 1.8.2 and offering the update again after installing a newer one.

## 1.9.0 (versionCode 44)

- Linux: connecting to the server no longer fails with "no system keyring available". Without a keyring the token is stored encrypted with a key file in the profile folder (permissions 0600).
- Pop-up windows opened by a page (for example the Smartschool mail composer) now open as a real separate window, so the page that opened them no longer hangs waiting for it.
- Chat: after you change your display name, your earlier messages still show as yours and keep the name they were sent under.
- Start page shortcuts: a round + button replaces the text button, cleaner add and remove styling. Android Settings has a new switch, Auto shortcuts, to show only the shortcuts you add. Desktop already had it as Show most visited sites.
- Android search widget opens a new tab on the last visited site.
- Tests: `npm test` in desktop runs every test, and the release build refuses to publish unless they pass.

## 1.8.2 (versionCode 43)

- Updates now come straight from the GitHub releases of bent-syntax/lodica-browser, checked against the SHA-256 of the file. No install without a checksum.
- Spell check and auto-correct in ten languages (en, nl, de, fr, es, it, pt, sv, da, pl). Pick any mix: a word is fine if it is in any chosen dictionary. Auto-correct on: fixes as you type, Backspace undoes. Off: right-click a misspelled word for suggestions. Settings > Blocking/Spelling (Android) and Settings > Security (desktop).
- Selecting a math expression (for example 12*(3+4)) shows the answer above it.
- Server chat: messages sent while the server is down wait in an outbox and go out in order when it is back. Shown as pending in the chat.
- Lighter: dictionaries load only when you focus a text field, idle timers only run when needed.

## 1.8.1 (versionCode 42)

- Desktop: data and settings stay put across updates (fixed user data folder, backup copy of every store restored if one is damaged). Android already keeps data on update.
- Both: a removed autofilled password no longer comes back.
- Desktop: authenticator codes autofill on their own. A PIN prompt shows on the page when the vault is locked.
- Extensions: popups and action screens now open. Desktop: extension buttons in the main menu. Android: Open row under Settings > Extensions.
- Desktop: the taskbar and window icon follow the theme colour (Linux desktops that read the icon from the .desktop file may still show the installed icon).

## 1.8.0.2 (versionCode 41)

- Android: Lodica Search results and its home page now take the app theme (the colours are passed in the address, so they apply even on the first load).
- Android: the new tab page matches the desktop start page: horizontal logo, search box, site icons and an Edit shortcuts link. The black strip at the bottom is gone.
- Android: every Settings page has an icon, and a red Danger zone at the bottom holds Clear history, Clear suggestions and Clear site data.
- Android: fixed the screen sometimes going black when opening a site after leaving one.
- Desktop: a two-finger swipe left or right on the touchpad goes back or forward, like the Back and Forward buttons.
- New "System colours" theme: Android uses the wallpaper colours (Android 12+), desktop uses the OS light/dark setting and accent colour.
- Chat name defaults to the device name. Names are unique per device: a name already used by another device is refused (needs the relay update to enforce).

## 1.8.0.1 (versionCode 40)

- Lodica Search now uses the app theme from the first paint (colours are remembered between visits), including result text and links. This is the 1.8.0 Android build with this fix.
- Desktop: authenticator codes fill in automatically on the site they are tied to, asking once which account to use. The desktop build also ships as a Flatpak.

## 1.8.0 (versionCode 39)
- Android: Lodica Search uses the new logo and follows the app theme. Helper extension version 1.8.
- Android: the first time a site asks for an authenticator code, the app asks which code to use. It fills that code automatically on later visits. Choosing "Don't use" stops the prompt for that site, and you can still set a code for the site later in the Authenticator screen (tap the site line).
- Settings redesigned on desktop and Android: the same 13 pages in the same order (Search, Sites & domains, AI answers, Theme, Start page, Tabs, Privacy & history, Security & blocking, Data/apps/extensions, Keybinds & controls, Server & mail, Identity & passwords, Updates & About). Desktop has a sidebar with find and a "/" shortcut; Android has a grouped home with find and a slide into each page. Site language, User agent, Passwords, Dark pages and Tab layout moved to the pages that fit them. No settings were added or renamed.

## 1.7.9 (versionCode 38)
- Android: the 1.7.8 APK was built from a stale cache and still reported 1.7.7 (versionCode 36), so updating looked like it did nothing. 1.7.9 is built with the correct version. Please install 1.7.9 and skip 1.7.8.
- Android: Lodica Search rebuilt. The app now fetches results itself with its own relay token and passes them to the search page, instead of the page needing a token pushed to it. Helper extension version 1.7. Not tested on a phone.

## 1.7.8 (versionCode 37)
- Desktop: chat notifications now use the relay long-poll, one per room, so a new message notifies within about a second instead of up to a minute. Not tested against a live relay.
- Android: Settings shows "Linked to lodica.<domain>" with a reachable state. Search now asks the app for the current config when the helper has no token, before showing "needs a linked server". The root cause of that error after linking is not confirmed on a device. Helper extension version 1.6.

## 1.7.7 (versionCode 36)
- Removed device-gate enrollment; use the website enrollment page instead. Old stored gate tokens and host lists are deleted on upgrade.
- Desktop: taskbar icon update no longer depends on a worker thread and logs failures. Not verified on a Wayland or packaged Windows taskbar.
- "Lodica Search is not available" now says a server must be linked in Settings. Builds carry no relay token; link one in Settings. Helper extension version 1.5.

## 1.7.6 (versionCode 35)
- Android: search page no longer auto-navigates to the fallback engine; it shows an error with a link instead. Helper extension version 1.4. Root cause of the DuckDuckGo flip is not confirmed on a device.
- Desktop: home page uses the new logo mark as the "L" of "Lodica".
- Not device-tested; Flatpak not built.

## 1.7.5 (versionCode 34)
- Desktop: icon is re-applied on show/focus/restore.
- Desktop: taskbar/window icon follows the theme, including system theme changes, on all windows.
- Includes 1.7.4: chat cursor resync after relay restart.

## 1.7.3 (versionCode 32)
- New logo in the launcher icon, in-app, widget and desktop icons; it follows the theme colours.
- Search fallback no longer lands on DuckDuckGo; chat notifications fixed on Android.
- Desktop sites get an automatic mobile layout on Android; Downloads page lists current and finished downloads.
- Flatpak package added.

## 1.7.2 (versionCode 31)
- Settings reorganised into tabs and sub-tabs on Android and desktop; the find box still works.
- Chat messages raise a notification again.
- Own-domain redirects show the typed domain in the address bar.
- Search on Lodica uses Lodica when it is the default engine.
- Android launcher icon kite follows the theme colours.

## 1.7.1 (versionCode 30)
- Fix crash when opening settings (and anything that opens them, such as chat): the settings find index read the tab list before it was created.

## 1.7.0 (versionCode 29)
- Settings: reorganised so identical settings sit in the same section on Android and desktop, plus a find box.
- Redirect domain display now shows only the originating domain.
- AI answers: a "Generate an AI answer" button appears where the answer would be, unless "Always generate AI answers" is on (off by default).
- Lodica Search is used by default when a server is linked; new fallback search engine setting for when it is unavailable. The relay favours recent results.
- Authenticator (Android): import a Google Authenticator export from a screenshot of its QR code.
- Chat notifications: fixed missing notifications for the shared name, added a test button, chat service starts on resume.
- Tab previews on the tabs page work again (texture view backend).
- Launcher icon follows the light and dark theme.
- Desktop: .docx files open in the PDF viewer (converted to PDF first); .svg, .docx and .pdf can be opened from the OS (file associations).

## 1.6.5 (versionCode 28)
- Server chat: direct messages no longer leak into other chats, file upload, instant notifications (optional foreground service).
- Redirect domain display (Settings, off by default): shows the originating domain with a marker for the real host; lock and security stay on the real site.
- Authenticator: import a Google Authenticator export (`otpauth-migration://` link, pasted or opened from a camera app), preview and confirm.
- App name and identity set for notifications and the taskbar.
- Logo and start page follow the theme; short kite intro on startup (honors reduced motion).
- Android: address bar fix, NDEFReader stub (GeckoView has no Web NFC; pages get NotSupportedError), chat notification permissions (POST_NOTIFICATIONS, battery exemption prompt, "Instant chat messages" toggle).
