# Squire review and plan

Reviewed 2026-11-13 at `2adeb5c`: all of `src/`, the plugin, the LyrPlay bridge, and the running skin at
`farmys-mac-mini.taild5775a.ts.net:9002/squire/`.

The live check was a read-only walk in headless Chromium at 390×844 and 1440×900: every tab, an album, the
action sheet, now playing, queue and output selector. No transport, volume or grouping control was used, so
anything about drag behaviour below comes from the code and is marked **verify on device**. Nothing was tested
in iOS Safari or inside LyrPlay.

## Verdict

The foundation is right and the direction is holding: Squire does look and feel better than Material on a
phone, and the Rooms model is the clearest part of it. The work ahead is mostly three things:

1. A handful of interaction defects in the parts already built (seek, queue, contrast, back navigation).
2. Gaps in the local collection: no genres, years or random mix.
3. Home and Rooms need a second pass now that real content is in them.

Nothing here calls for a rewrite or a new dependency.

## Tech choices

| Choice | Verdict | Notes |
|---|---|---|
| Vue 3 + TS strict + Tailwind 4 + Vite | Keep | 6k lines, typecheck clean, 42 tests pass, 190 KB JS / 29 KB CSS. |
| No router, no Pinia, no UI kit | Keep | `StackView` + `createStore` cover it. See P1.4 for the one thing a router would have given. |
| Greenfield, not a Material fork | Keep | The result justifies it; Material's structure would not have allowed the Rooms model. |
| JSON-RPC polling, not CometD | Keep, tune | See below. |
| Pure logic in `src/lms/` with tests | Keep | `playback.ts`, `sections.ts`, `format.ts` are the right things to have tested. |
| Server-side pref for disabled players | Keep | Correct call: per-device storage would let another phone play to a "disabled" room. |
| LyrPlay bridge as one seam (`src/native/lyrplay.ts`) | Keep | Small, documented, tested. |
| Empty `Plugin.pm` | Change | It should serve `index.html` uncached (P2.5). |
| No lint | Change, lightly | P3.3. CI runs typecheck and tests. |

### Polling

Measured idle: 4 requests every 2 s with two players (`players`, `syncgroups`, one `status` per player), so
`2 + N` per tick. It stops when the page is hidden, aborts stale polls, and survives iOS suspension. That
last part is hard-won and is the reason not to move to CometD now: a long-lived subscription is exactly what
iOS kills, and LyrPlay's reconnect path already assumes a poll.

Tune it instead:

- Drop `syncgroups` if each `status` response carries `sync_master` and `sync_slaves` (unconfirmed).
- Poll at 2 s only while a room is playing, a sheet is open, or for ~10 s after a command; otherwise 5–10 s.
- `fetchDisabled` sends one `playerpref` query per player every 30 s. Fine at this size; leave it.

Revisit CometD only if changes made on another controller feel slow to show up.

### Delivery

- LMS serves the bundle uncompressed (190 KB; it would be 62 KB gzipped) with a 7-day cache. Only the first
  load over Tailscale pays, so this is not worth solving on its own.
- `index.html` is the real problem: LMS caches it for up to an hour, which is why `build:dev` exists. P2.5.
- `@vue/devtools-api` is in `dependencies` but only `dev-store.ts` uses it, and none of it reaches the
  production bundle. Move it to `devDependencies`.

## Features

What's built is a coherent set and the scoping calls were sound: Library holds what the user chose, "find
more" lives next to each collection, Search is library-only, stations are favourites presented as Library.
Podcast transport (15/30 s skip) and radio transport (step through saved stations) are details Material
doesn't have, and they are the kind of thing that makes the direction credible.

Missing, in order of how likely each is to send someone back to Material:

| Gap | Cost | Plan |
|---|---|---|
| Queue editing: remove, reorder, clear | Low — `EditableTrackList` already does this for playlists | P1.2 |
| Genres, years, random mix | Low–medium | P2.1 |
| Go to album / artist from now playing | Low | P1.3 |
| Sleep timer, power, per-player settings | Low for sleep/power; settings are large | P2.2 (sleep and power only) |

Not planned: folders, plugin apps, a link to Material, server settings, player settings beyond sleep/power,
library rescans. Squire covers what this household uses; add any of these when it's
missed.

## UX and UI

### Works well

- **Rooms.** Cards with art, track, play and volume read at a glance. Selected ring plus pill is unambiguous.
  Proportional group volume with per-room expansion is the right model.
- **Mini player leads with the room name.** This is the best single decision in the UI for a multi-room
  system; it answers "where will this play?" on every screen.
- **Now playing.** Good hierarchy, stable layout across track/podcast/radio modes, quality line is unobtrusive.
- **Output selector.** Checkboxes plus one Done suits LMS, where each sync change is slow.
- **Toasts name the room** ("Playing on WiiM Amp Lounge"), which closes the loop the mini player opens.
- **Sheets.** Focus is moved in and restored, Escape closes only the top sheet, reduced motion is respected.
- **Touch targets** are 44 px or more nearly everywhere.

### Defects

1. **Seek slider fights the clock** (`NowPlayingSheet.vue`, **verify on device**). `:value` is bound to a
   position that ticks every 250 ms and the handler is `@change` only, so a slow drag is likely to have the
   thumb pulled back under the finger, and the time labels don't follow the drag. `VolumeSlider` already
   solves this with a local value held during the drag.
2. **Queue count is wrong past 200 tracks** (`QueueSheet.vue`). The header shows `queue.length`, which is
   capped by `QUEUE_PAGE`; the rest of the queue can't be reached. `playlist_tracks` has the real total.
3. **Contrast fails WCAG AA.** `text-neutral-500` is used 30 times for real content: inactive tab labels,
   album line and quality line in now playing, queue durations, empty states. It is 4.2:1 on `neutral-950`
   and 3.8:1 on `neutral-900`; AA needs 4.5:1. `neutral-400` passes everywhere.
4. **Back does nothing.** No history integration, so the browser back button, Android back and the iOS edge
   swipe in a home-screen app either do nothing or leave Squire. A reload always lands on Rooms at the top.
5. **Selecting a room is a hidden target** (`RoomCard.vue`). Only the art-and-title strip selects; the card
   has four other targets around it. Tapping anywhere that isn't a control should select.
6. **"Pods"** in the Library switcher. Five segments is the limit of that control and the abbreviation
   shows it; adding Genres or Years would break it outright.

### Design changes

- **Home is a long list of lists.** Favourites are unbounded full-width rows, and every playlist (up to 500)
  is repeated from Library at the bottom. Make favourites a compact two-column grid capped at six or eight
  with "Show all", and drop the playlists section or cap it the same way. Home should fit in about two
  screens.
- **Rooms as the landing tab** suits a multi-room home but is a page with one card under LyrPlay's Player
  Focus or with a single player. Remember the last tab; default to Home when only one room is visible.
- **Stack navigation has no motion and no swipe back.** Levels swap instantly. A short slide and working
  back gestures would do more for "feels native" than any other single change. Comes with P1.4.
- **Unreachable state.** The red banner appears but everything under it stays live with stale data. Dim the
  content and offer Retry; over Tailscale on mobile data this state is routine, not exceptional.
- **Desktop is the phone layout stretched.** At 1440 px the tab bar spans the window and the mini player is
  a full-width strip. Fine for mobile-first, but a `lg:` layout with a side rail and a persistent
  now-playing/queue column is cheap because the views are already independent. P3.1.

## Plan

### P1 — fix what's built

| # | Change | Files |
|---|---|---|
| 1.1 | Seek: hold a local value while dragging, update the time labels from it, send on release | `NowPlayingSheet.vue` |
| 1.2 | Queue: real total, load more past 200, remove / reorder / clear by reusing `EditableTrackList` | `QueueSheet.vue`, `usePlayerStore.ts` |
| 1.3 | Now playing: tap artist or album to go there (closes the sheet, pushes onto the Library stack) | `NowPlayingSheet.vue`, `App.vue`, `nav.ts` |
| 1.4 | History: stack levels and sheets become history entries, so back closes the top one. Slide transition in `StackView` | new `history.ts`, `StackView.vue`, `BottomSheet.vue`, `App.vue` |
| 1.5 | Contrast: replace `text-neutral-500` on content with `text-neutral-400`; keep 500/600 for decorative icons only | 30 sites |
| 1.6 | Room card: whole card selects | `RoomCard.vue` |

### P2 — close the gaps

| # | Change | Files |
|---|---|---|
| 2.1 | Library regrouped: Music · Playlists · Podcasts · Radio; Music gains genre and year filters and random mix | `BrowseView.vue`, new `MusicView.vue`, `library.ts` |
| 2.2 | Room menu: sleep timer and power, next to Disable | `RoomCard.vue`, `usePlayerStore.ts` |
| 2.3 | Home: favourites grid with cap, drop or cap playlists | `HomeView.vue` |
| 2.4 | Landing tab: remember last; Home under Player Focus | `App.vue` |
| 2.5 | Serve `index.html` with `Cache-Control: no-cache` from the plugin, then remove `build:dev` and the README caveat. Needs a spike: confirm a plugin page handler can override the skin's cached template | `Plugin.pm`, `package.json`, `README.md` |
| 2.6 | Polling: drop `syncgroups`, adaptive interval | `usePlayerStore.ts` |
| 2.7 | Unreachable: dim content, Retry button | `App.vue` |

### P3 — later

| # | Change |
|---|---|
| 3.1 | `lg:` layout: side rail, persistent now-playing and queue column |
| 3.2 | Volume sliders inside the output selector, as WiiM Home and Sonos do |
| 3.3 | `oxlint` plus a GitHub Action running `typecheck` and `test`; move `@vue/devtools-api` to `devDependencies` |
| 3.4 | Show `window.lyrplayStreamText` in now playing when LyrPlay is the active player |
| 3.5 | If Squire is to be shared: plugin icon, `repo.xml`, a release build |
| 3.6 | Cover view in now playing on tablet and desktop (spec below) |

### P4 — ahead of Material, from LyrPlay's issue tracker

| # | Change | Cost |
|---|---|---|
| 4.1 | Gestures: cover and sheet feedback, edge-swipe back, long-press menus, skip on the mini player, swipe to remove ([LyrPlay #160](https://github.com/mtxmiller/LyrPlay/issues/160)) | 3–4 days, in parts |
| 4.2 | Localisation ([LyrPlay #9](https://github.com/mtxmiller/LyrPlay/issues/9)) | 1–2 days, then translators |

Not planned: Wake-on-LAN ([LyrPlay #38](https://github.com/mtxmiller/LyrPlay/issues/38)). A sleeping server
can't serve the skin, and a page can't send the UDP magic packet. It belongs in LyrPlay.

### Suggested order

1.1, 1.5 and 1.6 first: each is under an hour and all three are visible daily. Then 1.2 and 1.4, which are
the two that most change how the app feels. Then 2.1.

## Specs

Items 1.1, 1.5 and 1.6 need no more than their row above. Commands marked ✓ were run read-only against the
server (LMS 9.1.1) on 2026-11-13; commands marked ✗ change state and were not run.

### 1.2 Queue editing

Store (`usePlayerStore.ts`):

- `queueTotal` getter = `status.playlist_tracks`. The header shows this, not `queue.length`.
- `loadMoreQueue()`: `status <queue.length> 200 <TRACK_TAGS>` ✓ (paging by start index works), appended.
- `refreshQueue` refetches `max(200, queue.length)` rows when `playlist_timestamp` changes, so a long queue
  that was scrolled doesn't collapse back to 200.
- `removeFromQueue(index)` → `playlist delete <index>` ✗
- `moveInQueue(from, to)` → `playlist move <from> <to>` ✗
- `clearQueue()` → `playlist clear` ✗
- Each edit updates `queue` at once (splice, then renumber `playlist index`), sets `lastMutation`, and clears
  `queueKey` so the next poll reconciles. Edits are chained one at a time, as `PlaylistView.edit` does. On
  failure: toast "Couldn't update the queue", refetch.

`EditableTrackList.vue` is tied to `LibraryTrack` and keys rows by `t.id`. A queue holds `Track`s, and the
same song can be in it twice. Change its prop to `rows: { key: string; title: string; subtitle?: string;
art?: string }[]`. `PlaylistView` maps its tracks to rows; the queue builds `key` from the track id plus its
occurrence number, so keys survive a reorder.

`QueueSheet.vue`:

- Header: "Queue · N tracks" from `queueTotal`, and an Edit/Done toggle styled as in `PlaylistView`.
  "Save as playlist" and a new "Clear" move into a ⋯ action sheet to make room.
- Edit mode swaps the list for `EditableTrackList`. The sheet's scroller needs `data-scroller` for
  edge-scrolling during a drag.
- Clear asks through `ConfirmSheet` ("Clear the queue on {room}?" / "Clear queue"); LMS has no undo.
- `LoadMore` at the bottom while `queue.length < queueTotal`.

Done when: a 250-track queue shows "250 tracks" and its last track can be reached; remove, drag, arrow-key
reorder and clear each show at once and still hold after the next poll; removing the playing track moves
playback on without the sheet losing its place.

### 1.3 Go to album or artist from now playing

- Add `s` and `e` to `TRACK_TAGS` in the store; add `artist_id?: string | number` and
  `album_id?: string | number` to `Track`. `artist_id` can be a comma-separated list; use the first.
- `StackView` exposes `push(route)` next to `reselect`.
- `NowPlayingSheet` emits `go: [route: Route]`. The artist and album lines become buttons only when their id
  is present (remote streams have none). The ⋯ sheet gains "Go to album" and "Go to artist" under the same
  condition.
- `App.vue` on `go`: close now playing, set `tab = 'browse'`, wait a tick for the stack to mount, then
  `stacks.browse.push(route)`. `AlbumView` already fills in an album given only id and title.

Done when: tapping the album line of a library track lands on that album in Library with Back returning to
wherever Library was; radio and podcast items show plain text.

### 1.4 History

Rule: **back closes the topmost thing the user can see** — the top sheet, else the top level of the current
tab's stack. At a tab's root, back leaves Squire as it does today. Tabs are not history entries.

`src/components/history.ts` keeps a list of open layers (sheets and stack levels) and holds **one** history
entry of its own above the page while any layer the user can see is open:

- `openLayer({ close, active })` registers a layer and returns its release. A stack level is `active` only
  while its tab shows.
- `popstate` closes the topmost active layer; the entry is pushed again if more remain.
- Closing from the UI (Back button, drag, Escape, backdrop) releases the layer; when nothing active is left,
  the entry is removed with `history.back()` and the resulting `popstate` is ignored.
- Syncing runs in a microtask, so a layer closing and another opening in the same tick (action sheet to
  confirm sheet) keep the entry. A tab switch resyncs.

One entry per layer was rejected: `history.back()` completes later, so keeping several entries in step
races with a layer opened in the same tick. Tests in `history.test.ts` cover this with a history whose
`back()` lands asynchronously.

Transition: levels in `StackView` slide in from the right over 200 ms and out the same way, with
`motion-reduce:duration-0`, using the same `Transition` classes approach as `BottomSheet`.

In a Safari tab the edge swipe is the browser's and maps to history back. A home-screen app and LyrPlay from
1.8.3 have no edge swipe of their own; 4.1 adds one there.

Check on a phone before merging:

- In LyrPlay, sheets and stack levels still open and close; Back in the header works; the settings button
  still opens LyrPlay's settings; airplane-mode recovery still returns to the same place.
- Whether LyrPlay's web view gives an edge swipe. If not, that is a LyrPlay setting to raise upstream.
- Reloading mid-stack lands on the tab root with back leaving the app (stale entries must not close nothing
  repeatedly: on load, `history.replaceState({ squire: 0 }, '')`).

Done when: browser back, Android back and the iOS edge swipe each close exactly one sheet or level; back
never changes tab; the four LyrPlay checks in `docs/lyrplay-bridge.md` still pass.

### 2.1 Library regrouped

Group by what relates. Albums, artists, genres, years and random mix are all views of the local collection;
podcasts and radio are separate worlds (nothing in them can go on a playlist); playlists are used often
enough to stay top-level.

Switcher: **Music · Playlists · Podcasts · Radio**. Four whole labels fit at 390 px. On wide screens (P3.1)
the tabs, not these, move to the side rail.

Music:

- A second, smaller control, **Albums · Artists**, with **Random mix** at the end of the same row.
- Below it a row of chips: **Sort** (albums only), **Genre**, **Year** (albums only). Genre and Year are
  filters on the list: picking Jazz shows Jazz albums (or artists); a set chip shows its value and an ×.
- Genre opens a sheet of all genres with a filter field; Year opens a sheet of years by decade, newest
  first. `genres 0 N` ✓, `years 0 N` ✓.
- Albums filter with `genre_id:` ✓ and `year:` ✓, together too ✓; artists with `genre_id:` ✓.
- With a filter set, a Play/Shuffle bar plays what's listed: `playlistcontrol cmd:load genre_id:… year:…` ✗.
- Random mix opens an action sheet: Random songs, albums, artists, and Stop while `status.randomplay` ✓ is
  set. `randomplay tracks|albums|contributors|disable` ✗. Hidden when `can randomplay ?` is 0 ✓.

Artists:

- **Role** chip: Album artists (default), Composers, Other artists. Genre applies to album artists only.
- Album artists are `role_id:ALBUMARTIST` ✓ (555). `ALBUMARTIST,ARTIST` (1324) is wrong in a tagged library:
  track artists on compilations carry ARTIST too, and 779 of those 1324 have no album of their own. A
  library with no ALBUMARTIST tags at all falls back to `ALBUMARTIST,ARTIST`.
- Composers (609) are `role_id:COMPOSER` minus album artists; Other artists (858) are
  `role_id:ARTIST,TRACKARTIST` minus album artists: guests and compilation-only artists. LMS can't exclude a
  role in one query, so both lists are fetched whole once per session and differenced in the client. 62
  people are in both; 7 (conductors, bands) are in neither and are reachable through Search.
- A composer or other artist opens their tracks grouped by album (`titles artist_id:<id> sort:albumtrack` ✓),
  not an album grid: their albums are other people's. Play plays exactly those tracks
  (`playlistcontrol track_id:<a>,<b>,…` ✗).
- Composer names come from the tags as written. With LMS splitting on `;` (`splitList` ✓), credits
  written as `Brian Holland/Eddie Holland/Lamont Dozier` arrive as one name; fixing that is a tagging job.
- An artist page splits into **Albums** (`albums artist_id:<id> role_id:ALBUMARTIST,ARTIST compilation:0` ✓)
  and **Appears on**: every album with any credit for them minus those. David Bowie: 6 albums; appears on
  five *Sounds of the Eighties* compilations and, as composer, Nirvana's *MTV Unplugged in New York*.

Done when: the switcher shows whole labels at 390 px; Jazz lists the right albums and artists and its Play
button plays them; a year works the same way; clearing the last filter returns to the full list where it
was; random mix starts, shows as active and stops.

### 2.2 Sleep and power

In the room ⋯ sheet, above Disable:

- **Sleep timer…** opens a second action sheet: 15, 30, 45, 60, 90 minutes, End of track, Off. Sends
  `sleep <seconds>` ✗ to every member (`sleep ?` ✓ reads it); End of track is `duration − position`, hidden
  for radio. While set, `status.will_sleep_in` drives a "Sleeps in 23 min" line on the card and the row
  reads "Sleep timer · 23 min".
- **Turn off / Turn on** sends `power 0|1` ✗ to every member. Shown only when the player reports
  `canpoweroff` ✓ (already in the `players` response; add it to `Player`).
- A room with `status.power === 0` shows "Off" in place of the track line, hides play and volume, and offers
  a Turn on button. `playAll` skips it.

Done when: a 15-minute timer shows its countdown on the card and survives a reload; Off clears it; a
powered-off room is visibly off and comes back with one tap.

### 2.3 Home

- Favourites: two-column grid of compact tiles (48 px art, name on up to two lines, ⋯ button kept; tap plays or opens a
  folder). First 8 only; a "Show all" link appears past 8 and pushes the
  full list. `FavoritesFolderView` gains an optional `id` so it can list the top level.
- Remove the Playlists section; Library has it.
- Order stays Favourites, Podcasts, Albums.

Done when: with 2 favourites and with 20, Home is at most about two screens at 390×844, and nothing that was
reachable from Home needs more than one extra tap.

### 2.4 Landing tab

`tab` starts as the value saved under `squire.tab`, else `'home'` when `host.focusPlayer` is set, else
`'rooms'`. Save on every change. No change after the first poll, so the tab never moves under the user.

Done when: a reload returns to the same tab; a first open under Player Focus lands on Home.

### 2.5 Uncached `index.html` (spike, half a day)

Measured: `/squire/index.html` is sent with no `Cache-Control`, `Expires`, `ETag` or `Last-Modified`;
hashed assets get `max-age=604800`.

1. Find which cache is stale after a build: `pnpm build`, then `curl` the page at once and compare the
   asset names with the new build. If `curl` is fresh, the browser is caching on heuristics and a header
   fixes it; if `curl` is stale, LMS is holding the template in memory.
2. Try a raw handler in `Plugin.pm` (`Slim::Web::Pages->addRawFunction`) for `squire/` and
   `squire/index.html` that reads the file from disk and sends `Cache-Control: no-cache`.
3. Confirm the proxied `/material/` path gets the same treatment.

Exit: either a build is live on the next reload with no LMS restart — then delete `build:dev` and the README
paragraph — or a note in the README saying why not, and `build:dev` stays.

### 2.6 Polling

- Replace the fixed `setInterval(…, POLL_MS)` with a 1 s ticker that polls when the time since the last
  refresh started is at least the current interval.
- Interval is 2 s when any room is playing or waiting, when now playing, the queue or the output selector is
  open, or within 10 s of `lastMutation`; otherwise 8 s. Hidden pages still don't poll, and becoming visible
  still refreshes at once.
- `syncgroups` is still requested every poll. To drop it, first group two players and check that `status`
  returns `sync_master` and `sync_slaves` (no group existed on 2026-11-13).

Done when: idle with nothing playing sends one poll (`2 + N` requests) per 8 s; a play started from another
controller shows within 8 s, and within 2 s once anything is playing; the stall and iOS-resume behaviour in
`playback.test.ts` and the bridge checks are unchanged.

### 2.7 Unreachable state

When `reachable === false`: the banner reads "Can't reach the server" with a Retry button that calls
`actions.refresh()`; transport, volume and grouping controls are disabled; `main` drops to 60 % opacity but
stays scrollable so loaded lists can still be read. All of it lifts on the next successful poll.

Done when: with the server stopped, the state shows within 12 s (three timeouts), no control appears to
work, and Retry or the next poll restores everything without a reload.

### 3.6 Cover view

On wide screens (`md:` and up) now playing gets a second state where the cover fills the screen.

- Enter: tap the cover, or press `F`. The cover scales to the largest square that fits, over a blurred,
  darkened copy of itself filling the rest; everything else fades out over 200 ms (`motion-reduce` instant).
- Return: tap or click anywhere, or press `Esc` or `F`. Moving the mouse or touching the screen shows a
  thin bar along the bottom (title, play/pause, a button back to the controls) that hides again after
  3 s idle; no other control appears on the cover itself.
- Art: request `cover_1600x1600_f` in this state only (the sheet uses 800 today), so full screen on an iPad
  or a 1440 px window isn't blurry.
- Track changes crossfade the cover. Radio and podcasts work the same with their artwork.
- The state is kept while now playing stays open, not across sessions. Under 1.4 it is not a separate
  history entry: back closes now playing as before.
- Screen wake lock (`navigator.wakeLock`) while in cover view and playing, released on exit, so an iPad on
  a stand doesn't sleep.

Done when: on an iPad in both orientations and at 1440×900, one tap shows the cover full screen and one tap
returns to the controls; play/pause works from the bottom bar without leaving the cover.

### 4.1 Gestures

#160 asks to drive the app by swiping rather than tapping controls, with back as the example. Material's
only phone gesture is swiping between Browse, Now playing and Queue. LyrPlay's author pointed #160 at Material
and is turning off WebKit's back/forward swipe in 1.8.3 because it brings stale page snapshots into view.

Already built: swipe up on the mini player opens now playing, drag down closes a sheet, swipe on the artwork
skips, drag reorders, the letter rail scrubs.

Rules for every gesture:

- It is a shortcut for a visible control, never the only way (WCAG 2.5.1).
- One horizontal gesture per surface. No swiping between tabs: it would fight Home's shelves, the edge swipe
  and the artwork skip.
- Mostly vertical moves are scrolling and never trigger a horizontal gesture, as on the artwork today.
- `motion-reduce`: nothing follows the finger; a completed gesture acts at once.

In order, each shippable on its own:

**a. Finish the gestures there are (about half a day).**

- The cover follows the finger, so a skip can be seen coming and called off. Nothing moves today until release.
- Pulling the cover down closes now playing on a phone; today only the header does.
- A quick flick closes a sheet. `BottomSheet` counts distance only (100 px), so a short fast flick springs back.

**b. Edge-swipe back (about a day).** What #160 asks for.

- A drag starting within 20 px of the left edge moves the top `StackView` level with the finger; the level
  under it is already mounted and shows behind. Release past a third of the width, or with enough speed,
  finishes the slide and closes the level through `history.ts`; otherwise it springs back.
- On only where nothing else owns the edge. LyrPlay's own swipe goes through `history.ts` today and closes the
  right level, but over a stale snapshot; its author is turning it off in 1.8.3, which leaves none. Two at once
  would go back twice, so this needs a way to tell the versions apart. Browsers and Android have their own.
  Check on an iPhone whether a home-screen app does too before turning it on there.
- Sheets keep their drag-down; the edge swipe doesn't close sheets.

**c. Long-press for the ⋯ menu (half a day).** Holding a row or tile for 500 ms opens the same action sheet
as its ⋯ button. Movement past 10 px cancels. `-webkit-touch-callout: none` and `user-select: none` on those
elements so iOS's own menu doesn't appear.

**d. Skip on the mini player (about an hour, after a).** The text follows the finger, with the cover's distance
and angle limits. A stray swipe changes the music for everyone in the room, so without that feedback it isn't
worth having.

**e. Swipe a queue row to remove it (about a day).** Swiping left uncovers a Remove button to tap. A full swipe
doesn't remove by itself: LMS has no undo and no insert-at-index. Off in edit mode, where the row is a tick box.

Left out:

- Swipe right on library rows for Play next: hidden, starts where the back swipe does, and ⋯ is one tap.
- Swipe the room name to change room: easy to do unnoticed, and the next tap then plays in the wrong room.
- Swiping between tabs, for the reasons above.

Done when: a skip can be called off mid-swipe; in LyrPlay an edge swipe goes up exactly one level with the level
visible underneath and a short swipe springs back; a long press opens the row's menu without iOS's callout;
vertical scrolling still works on every surface that has a gesture; each action is still reachable by tapping.

### 4.2 Localisation

Squire has English and a draft Norwegian bokmål. Material has 15 languages besides English.

- Own `t(key, vars)` with a plural form, one JSON file per language in `src/i18n/`; no `vue-i18n`.
- Language from `serverstatus` with `prefs:language`, or the one chosen in Settings for this browser.
- LMS already localises what it returns (genres, plugin menus).
- Labels must survive longer text: check the tab bar, Library switcher and room card in German.
- Translations come as pull requests adding one file (`src/i18n/TRANSLATING.md`), checked by `languages.test.ts`.
  LyrPlay's #9 thread has volunteers.

Done when: switching LMS to another language switches Squire on reload, with no English left except data.

## Status

Built: 1.1–1.6, 2.1–2.4, 2.6, 2.7, 3.1, 3.2, 3.4, 3.6, CI from 3.3, and from 3.5 the release script and
v0.1.0 on GitHub Releases. Also built outside the plan: lyrics and track info, a decade selector, a letter
rail, slide transitions, and remove-duplicates for playlists. Wide layout (3.1) starts at 1280 px; content
grids use container queries so they size to the main column. Localisation (4.2), alarms, moving music to another
room, what plays when the queue ends, selecting several songs, keyboard shortcuts and media keys,
library views, and the Paper light theme are built too. [guide.md](guide.md) describes each for users.

Not done:

- 2.5: needs a Perl handler tested against the live LMS.
- 3.3: moving `@vue/devtools-api` to `devDependencies` and adding `oxlint`.
- 3.5: plugin icon.
- The rest of P4.

## Open questions

- Will LyrPlay make the skin path configurable? Until it does, LyrPlay users need the proxy in
  `docs/lyrplay-bridge.md`.
