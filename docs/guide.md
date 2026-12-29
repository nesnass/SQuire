# Using Squire

What Squire can do, where to find it, and what to set up first. Menus marked ⋯ hold everything that applies to the thing beside them. Features that need an LMS plugin are listed under [Supported plugins](../README.md#supported-plugins) and stay hidden without it.

- [Finding your way](#finding-your-way)
- [Playing music](#playing-music)
- [Now playing](#now-playing)
- [Queue](#queue)
- [Rooms](#rooms)
- [Playlists and favourites](#playlists-and-favourites)
- [Radio and podcasts](#radio-and-podcasts)
- [A library for each person](#a-library-for-each-person)
- [Settings](#settings)
- [Gestures](#gestures)

## Finding your way

| Tab | What's there |
| --- | --- |
| Home | Favourites, new podcast episodes, and albums: recently added, recently played, or a random pick. The gear opens Settings. |
| Library | Music, playlists, podcasts and radio stations. |
| Search | Artists, albums and songs in your collection. |
| Rooms | Every player, what it's playing, and its volume. |

One room is always **selected**, and anything you play goes there. Its name is on the bar at the bottom. To select another, tap its card in Rooms.

Tap a tab again to return to its first screen, and once more to scroll to the top.

## Playing music

**Play an album, artist or playlist.** Open it and tap Play or Shuffle. Tap a song in an album or playlist to start from that song.

**Add without interrupting.** Open the ⋯ menu beside a song, album, artist or playlist, then choose **Play next** or **Add to queue**.

**Sort and filter albums.** In Library › Music, tap the sort name to order by recently added, title, artist, most played or recently played. **Filters** narrows by genre, year or decade, and compilations. With an alphabetical sort, slide a finger along the letters at the right edge to jump.

**Browse by composer.** In Library › Music › Artists, tap **Album artists** to switch to composers or other artists.

**Play everything shown.** Play and Shuffle above the album grid use your current filters. **Shuffle albums** in the ⋯ menu there keeps each album in order.

**Endless mix.** In Library › Music, tap **Endless mix** and pick songs, albums or artists. Random music is added until you tap it again and choose **Stop endless mix**. It follows a genre filter, but not years or compilations.

**Select several songs.** In an album, open ⋯ › **Select songs**. In the queue or a playlist, tap **Edit**. Tap songs to tick them, then use the bar at the bottom:

| In | You can |
| --- | --- |
| An album | Play next, add to queue, add to playlist |
| The queue | Play next, add to playlist, remove |
| A playlist | Add to queue, add to playlist, remove |

## Now playing

Tap the bar at the bottom to open it. On a wide screen it's always at the side.

- **Artist and album:** tap either name to open it in the Library.
- **Lyrics:** on a phone, tap the cover. On a wider screen, use the lyrics button. Lyrics with timings follow the song: scroll by hand to look around, and they catch up after a few seconds. Tap again for the cover.
- **Full-screen cover:** on a tablet or computer, tap the cover. The screen stays awake while music plays. Tap again to return.
- **Star rating:** tap a star. Tap the current rating to clear it.
- **⋯ menu:** add the song to favourites or a playlist, or go to its album or artist.
- **Room name:** choose which rooms play this music, and set their volumes.

## Queue

Open it with the queue button in Now playing.

**Reorder or remove.** Tap **Edit**. Drag a song by its handle, or use the red button to remove it. On a keyboard, focus the handle and press the up and down arrows.

**Save as playlist** and **Clear queue** are in the ⋯ menu.

**When the queue ends…** in the ⋯ menu decides what happens after the last song: stop, or carry on with similar or random music. The choice is kept for that room. The options come from LMS, and plugins can add more.

## Rooms

**Play in several rooms.** Tap the link button on a room's card, tick the rooms, then tap Done. They play in sync. Untick a room to take it out.

**Volume.** A group has one slider for all its rooms. Tap the arrow beside it to set each room separately.

**Play all and Pause all** are at the top of the screen.

The room's ⋯ menu has the rest:

| Choice | What it does |
| --- | --- |
| Sleep timer… | Turns the room off after 15 to 90 minutes, or when the song ends. |
| Move music to… | Sends the queue to another room, which carries on from the same place. This room stops. You're asked first if the other room is playing. |
| Alarms… | See [Alarms](#alarms). |
| Turn off / Turn on | Switches the player's power. |
| Play on connect / Stay paused on connect | Whether the player starts by itself when it connects. |
| Leave groups when idle | For phones. Takes the player out of its group after 20 minutes without playing, so using it away from home doesn't start the speakers. |
| Disable room | Hides the player, so nothing is sent there by mistake. Enable it again at the bottom of Rooms. |

### Alarms

Open a room's ⋯ menu, tap **Alarms…**, then **Add alarm**. Set the time, days, sound and volume. Turn off **Repeat every week** for an alarm that sounds once.

- The sound can be the room's current queue, a favourite, or anything else LMS offers.
- The switch beside an alarm turns off that one. **Alarms on** pauses every alarm in the room.
- The player has to be connected when the alarm is due.
- In a group, each player has its own alarms.

## Playlists and favourites

**Add to a playlist.** Choose **Add to playlist…** in a ⋯ menu, then pick one or make a new one. Songs already in the playlist are skipped.

**Change a playlist.** Open it and tap **Edit** to reorder or remove songs. Its ⋯ menu can rename it, delete it, or remove duplicates. Deleting a playlist doesn't delete the songs.

**Favourites.** Tap the heart on an album, artist or playlist, or use a song's ⋯ menu. They appear on Home.

## Radio and podcasts

**Radio.** In Library › Radio, tap **Find stations**. To keep a station, choose **Add to Library** in its ⋯ menu. While a saved station plays, previous and next step through your saved stations.

**Podcasts.** In Library › Podcasts, tap **Add podcast**. Search by name, or paste an Apple Podcasts link or RSS address. The skip buttons go back 15 seconds and forward 30.

## A library for each person

If albums in your collection belong to different people, each can have their own library. Squire then shows a switch at the top of Home, Library and Search. Each device remembers its own choice.

**Before you start,** each person's albums need to be in a folder of their own, such as `Music/Alex`.

**Set it up in LMS, once per person:**

1. Open `http://<your LMS address>:9000/advanced_search.html`.
2. Set **Path** to *contains* and type the folder name between slashes: `/Alex/`.
3. Search. Check that the songs listed are the right ones.
4. Under the results, type the person's name and choose **As Library View**.
5. Reload Squire.

For everything outside that folder, use *doesn't contain* with the same text.

New albums join the right library after LMS rescans.

**Good to know**

- Type only the folder name. A longer path fails if a folder in it has `&` in its name.
- The switch covers albums, artists, songs, genres, years, search, and playing or shuffling the library. Playlists, favourites, podcasts and radio are shared.
- An album opened from a favourite or Now playing is always shown whole.
- Endless mix uses the library you've chosen. LMS keeps one library for all its mixes, so starting one switches any other mix that's running. Squire tells you when that applies.
- Libraries only sort what you see. They don't keep anything private.

They work for other splits too, such as lossless files or music for children: search for anything LMS can match and save it the same way.

## Settings

Tap the gear on Home. Settings apply to this device only.

**Theme.** Dark, Paper (light), or match this device.

**Language.** Squire follows LMS unless you pick a language here. To add one, see [Translating Squire](../src/i18n/TRANSLATING.md).

**New music.** Shows when LMS last looked through your music folders. After adding, changing or removing files, tap **Scan now**. You can keep using Squire while it runs. This one applies to the server, not just this device.

**Keyboard shortcuts** (computers only)

| Key | Does |
| --- | --- |
| Space | Play or pause |
| Shift ← / Shift → | Previous or next |
| Shift ↓ / Shift ↑ | Volume down or up |
| / | Search |
| Q | Queue |
| F | Full-screen cover |
| ? | Show this list |

**Media keys** (computers only) let the play and skip keys on your keyboard control the room. Browsers give those keys only to a page that's playing sound, so Squire plays silence while the room plays.

## Gestures

Each is a shortcut for something you can also tap.

| Do this | To |
| --- | --- |
| Pull up the bar at the bottom | Open Now playing. Let go early to drop it back |
| Drag the cover left or right | Next or previous. The icon lights up when letting go will skip; drag back to call it off |
| Drag the cover or the room name above it down | Close Now playing |
| Drag or flick the top of a panel down | Close it |
| Swipe in from the left edge, in LyrPlay | Go back |
| Slide along the letters at the right edge | Jump through a list |
| Drag a song's handle while editing | Reorder |
