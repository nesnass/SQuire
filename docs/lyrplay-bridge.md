# Running inside LyrPlay

[LyrPlay](https://github.com/mtxmiller/LyrPlay) is an iOS LMS player that shows Material Skin in a WKWebView. Squire takes Material's place by being served at the path LyrPlay loads, and by speaking Material's side of LyrPlay's bridge. The bridge is `src/native/lyrplay.ts`.

Keeping the skin inside LyrPlay keeps the player app in the foreground while it is in use. Controlling a backgrounded LyrPlay from Safari is unreliable, because iOS suspends the app when it isn't playing.

## Opening Squire from `/material/`

LyrPlay hardcodes `/material/`. With the plugin's **Open Squire in LyrPlay** setting on, `Plugin.pm` registers a raw function for `/material/`. LMS runs raw functions before it picks a skin. The function redirects requests whose query has `appSettings=lmsstream:` (only LyrPlay sends it) to `/squire/`, and all others to `/material/index.html`. LyrPlay allows redirects within its server, and its scripts inject into any page.

Turning the setting off deletes the raw function, so `/material/` is Material's again without a restart.

## URL parameters

LyrPlay loads:

```
/material/?hide=mediaControls&nativePlayer=w&nativeConnectionStatus=w[&topPad=N]
  &appSettings=lmsstream://settings
```

With iOS Player Focus on, it adds `player=<LyrPlay's name>&single`.

| Param | Squire |
|---|---|
| `nativePlayer=w` | Installs the bridge below |
| `nativeConnectionStatus=w` | Sends connection messages |
| `appSettings` | Shows a settings button on Rooms that navigates to the URL; LyrPlay intercepts it. Only `lmsstream:` URLs are accepted |
| `appSettingsName` | Labels that button (default "App settings"); Material's param, which LyrPlay doesn't send |
| `player` + `single` | Shows only that player's room and keeps it selected |
| `topPad` | Ignored; LyrPlay also sets `--top-pad`, which Squire uses |
| `hide=mediaControls` | Ignored; Squire has no web player |

The settings button is required. LyrPlay hides its own fallback settings button once its page script injects, which it does on any page.

## Skin → LyrPlay

Plain-text messages to `window.webkit.messageHandlers.mskNative.postMessage`:

```
MATERIAL-PLAYER
ID aa:bb:cc:dd:ee:ff
NAME Kitchen
IP 192.168.1.50:34657
```

Sent on load and on every player switch. Only `ID` is required.

```
MATERIAL-CONNETIONSTATUS
CONNECTED true
```

Sent when the server becomes reachable or unreachable. The misspelling is Material's, and LyrPlay matches it literally.

## LyrPlay → skin

LyrPlay calls these globals with `evaluateJavaScript`. Each call is guarded with `typeof`, so a missing global fails silently.

| Global | When LyrPlay calls it | Squire |
|---|---|---|
| `setCurrentPlayer(mac)` | Material switched away from LyrPlay within 10 s of a reconnect | Selects the player; matches case-insensitively |
| `incrementVolume()`, `decrementVolume()` | Phone volume buttons while another player is selected | Steps the active player's volume by 5 |
| `bus.$emit('adjustVolume', up)` | Fallback for the above | Same |
| `bus.$emit('refreshStatus')` | After recovering from the background | Polls now |
| `lmsIsConnected`, `app.cometd`, `app.connectToCometD()` | After a network handover (`MaterialReconnect.swift`) | `connectToCometD` polls now; `lmsIsConnected` stays undefined until the first poll, so the script leaves the page alone during load |
| `--top-pad` CSS variable | On load, rotation, and resume; re-injected if it changes | Top padding uses `var(--top-pad, env(safe-area-inset-top))` |

LyrPlay also sets `window.lyrplayStreamText` (for example `FLAC, 44.1kHz, 16bit, 850kbps`) and `window.lyrplayPlayerId` while it plays. When that player is the active one, now playing shows the stream text in place of the file details.

Its remaining scripts target Material's DOM and globals (`TB_APP_SETTINGS`, `lmsApp`, `.np-bar-tech`) and do nothing here.

## Checking on a phone

Turn on **Open Squire in LyrPlay** (LMS Settings → Advanced → Squire), and in LyrPlay use the server's normal web port (9000).

1. Rooms shows the settings button, and it opens LyrPlay's settings.
2. Hardware volume buttons: turn on LyrPlay's hardware volume buttons setting (off by default), stop playback on the phone, and select another room. The phone's side buttons then change that room's volume. LyrPlay leaves the buttons alone while the phone itself is playing or buffering, while the app is in the background, in Player Focus mode, and for players with fixed volume output.
3. Toggling airplane mode while LyrPlay plays brings the UI back, with LyrPlay still selected.
4. Player Focus: turn on LyrPlay's iOS Player Focus setting (off by default). Rooms then shows only the phone's own room, and it stays selected.
5. Open an album, then its artist, and swipe in from the left edge. The page follows the finger over the one underneath, with no third page sliding, and goes back one level. Check on 1.8.2, which has its own back swipe, and on 1.8.3, which doesn't.

## Watching LyrPlay releases

`scripts/lyrplay-contract.ts` lists what Squire relies on in LyrPlay's source. The LyrPlay contract workflow runs it daily against LyrPlay's newest release, betas included, and opens an issue when something has gone. Add to the list when Squire starts relying on something new from LyrPlay.
