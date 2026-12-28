import { ref, computed } from 'vue'
import { createStore } from './dev-store'
import { lmsCommand, lmsQuery } from '@/lms/client'
import { isStalled, isWaiting, playsOnPowerOn, waitingSince, withPlayOnPowerOn, type WaitTimes } from '@/lms/playback'
import { movedIndex, playNextMoves } from '@/lms/queue'
import type { LmsCommand, Player, PlayersResponse, PlayTarget, StatusResponse, SyncGroupsResponse, Track } from '@/lms/types'

const TRACK_TAGS = 'tags:acdelKorsITuxNR'
// Fast while something is playing, being watched or just changed; slow otherwise, to spare a phone's battery
const POLL_FAST_MS = 2000
const POLL_IDLE_MS = 8000
const RECENT_COMMAND_MS = 10_000
const TICK_MS = 1000
// A poll stuck on a connection iOS dropped while suspended is abandoned so the next one can go through
const REFRESH_TIMEOUT_MS = 4000
// After waking, sockets from before suspension are dead and the network (Tailscale) may take a moment, so retry
// briskly with a short timeout instead of waiting out the normal one
const RESUME_WINDOW_MS = 15_000
const RESUME_TIMEOUT_MS = 1500
// LMS answers nothing while it waits on a disk, so a few slow polls in a row mean busy rather than gone
const TIMEOUTS_BEFORE_UNREACHABLE = 3
const QUEUE_PAGE = 200
const PLAYER_KEY = 'squire.playerId'
// Kept on the server as a player pref so a disabled player stays disabled on every device
const DISABLED_PREF = 'plugin.squire:disabled'
const DISABLED_POLL_MS = 30_000
// Read by the Squire LMS plugin, which takes a portable player out of its sync group once it has been idle
const PORTABLE_PREF = 'plugin.squire:portable'

export interface RoomMember {
  id: string
  name: string
  volume: number
  connected: boolean
}

// A room is a single player or an LMS sync group; synced players share one playlist
export interface Room {
  id: string
  members: RoomMember[]
  label: string
  status?: StatusResponse
  track?: Track
  isPlaying: boolean
  // Briefly between play and sound, as at the start of any track
  isWaiting: boolean
  // LMS says play but the player never started; only a jump gets it going again
  isStalled: boolean
  volume: number
  // False when LMS reports the room switched off
  power: boolean
  canPowerOff: boolean
  sleepIn?: number
}

export interface DisabledPlayer {
  id: string
  name: string
  isPlaying: boolean
}

interface Snapshot extends WaitTimes {
  status: StatusResponse
}

function readSavedPlayer(): string | null {
  try {
    return localStorage.getItem(PLAYER_KEY)
  } catch {
    return null
  }
}

function roomLabel(names: string[]): string {
  return names.length > 1 ? `${names[0]} +${names.length - 1}` : (names[0] ?? '')
}

function usePlayerStore() {
  const players = ref<Player[]>([])
  const syncGroups = ref<string[][]>([])
  const snapshots = ref<Record<string, Snapshot>>({})
  const activeId = ref<string | null>(readSavedPlayer())
  const queue = ref<Track[]>([])
  const error = ref<string | null>(null)
  // null until the first poll settles
  const reachable = ref<boolean | null>(null)
  // A host app can limit the skin to one player, by name
  const focusName = ref<string | null>(null)
  // Players hidden from rooms and never targeted, to avoid playing on the wrong device
  const disabledIds = ref<string[]>([])
  const now = ref(performance.now())
  // Commands that change what's playing and haven't been answered; LMS can take seconds to open a file
  const starting = ref(0)

  let queueKey = ''
  const queueLoading = ref(false)
  const queueLoadError = ref<string | null>(null)
  // Queue edits run one at a time, and the queue isn't refetched mid-way so the optimistic list isn't overwritten
  let queueEdits = Promise.resolve()
  let queueEditsPending = 0
  let disabledKey = ''
  let disabledAt = 0
  // Polls that started before the latest command are discarded so they can't undo optimistic updates
  let lastMutation = 0
  let lastRefreshAt = 0
  // Sheets showing live state (now playing, queue, outputs) ask for fast polling while open
  const watching = ref(false)
  // Only the latest refresh may apply its results; starting one cancels the one before
  let inflight: AbortController | null = null
  let commandsInFlight = 0
  let timeouts = 0
  let resumeUntil = 0
  let started = false

  const focusId = computed(() => players.value.find((p) => p.name === focusName.value)?.playerid ?? null)

  // The host app's own player stays usable even if disabled elsewhere
  function isDisabled(id: string): boolean {
    return id !== focusId.value && disabledIds.value.includes(id)
  }

  const rooms = computed<Room[]>(() => {
    const order = players.value.map((p) => p.playerid)
    const grouped = new Set(syncGroups.value.flat())
    const focus = focusId.value
    const sets = [
      ...syncGroups.value,
      ...order.filter((id) => !grouped.has(id)).map((id) => [id]),
    ]
      .filter((ids) => !focus || ids.includes(focus))
      .map((ids) => ids.filter((id) => !isDisabled(id)))
      .filter((ids) => ids.length)
      .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0]))

    return sets.map((ids) => {
      const members = ids.map((id) => {
        const player = players.value.find((p) => p.playerid === id)
        const status = snapshots.value[id]?.status
        return {
          id,
          name: player?.name ?? status?.player_name ?? id,
          volume: Math.max(0, status?.['mixer volume'] ?? 0),
          connected: Boolean(player?.connected),
        }
      })
      const snap = ids.map((id) => snapshots.value[id]).find(Boolean)
      const status = snap?.status
      const stalled = Boolean(snap && isStalled(snap.status, snap))
      return {
        id: ids[0],
        members,
        label: roomLabel(members.map((m) => m.name)),
        status,
        track: status?.playlist_loop?.[0],
        isPlaying: status?.mode === 'play' && !stalled,
        isWaiting: Boolean(status && isWaiting(status)) && !stalled,
        isStalled: stalled,
        volume: Math.max(0, ...members.map((m) => m.volume)),
        power: status?.power !== 0,
        canPowerOff: ids.some((id) => players.value.find((p) => p.playerid === id)?.canpoweroff),
        sleepIn: status?.will_sleep_in,
      }
    })
  })

  const activeRoom = computed(() => rooms.value.find((r) => r.members.some((m) => m.id === activeId.value)))

  const getters = {
    players: computed(() => players.value),
    enabledPlayers: computed(() => players.value.filter((p) => !isDisabled(p.playerid))),
    disabledPlayers: computed<DisabledPlayer[]>(() =>
      players.value
        .filter((p) => isDisabled(p.playerid))
        .map((p) => ({
          id: p.playerid,
          name: p.name,
          isPlaying: snapshots.value[p.playerid]?.status?.mode === 'play',
        })),
    ),
    rooms,
    activeId: computed(() => activeId.value),
    // Plugin menus need a player to answer; any connected one will do before a room is picked
    menuPlayerId: computed(
      () => activeId.value ?? players.value.find((p) => p.connected && !isDisabled(p.playerid))?.playerid ?? null,
    ),
    activeRoom,
    // Active player's name leads, since that's the one the user picked
    activeLabel: computed(() => {
      const room = activeRoom.value
      if (!room) return ''
      const active = room.members.find((m) => m.id === activeId.value)
      return roomLabel([active?.name ?? '', ...room.members.filter((m) => m !== active).map((m) => m.name)])
    }),
    status: computed(() => activeRoom.value?.status),
    queue: computed(() => queue.value),
    // The queue is fetched a page at a time; this is its full length
    queueTotal: computed(() => activeRoom.value?.status?.playlist_tracks ?? queue.value.length),
    queueLoading: computed(() => queueLoading.value),
    queueLoadError: computed(() => queueLoadError.value),
    error: computed(() => error.value),
    reachable: computed(() => reachable.value),
    // Also true when something else started the room, since LMS reports the wait either way
    starting: computed(() => starting.value > 0 || Boolean(activeRoom.value?.isWaiting)),
    anyPlaying: computed(() => rooms.value.some((r) => r.isPlaying)),
    isPlaying: computed(() => activeRoom.value?.isPlaying ?? false),
    currentIndex: computed(() => Number(activeRoom.value?.status?.playlist_cur_index ?? -1)),
    currentTrack: computed(() => activeRoom.value?.track),
    // The Podcasts plugin queues episodes under its own scheme; for those, jumping within the episode beats changing track
    isPodcast: computed(() => Boolean(activeRoom.value?.track?.url?.startsWith('podcast://'))),
    // A live stream: remote with no length. Shows streamed on demand report a duration and keep track controls.
    isRadio: computed(() => {
      const t = activeRoom.value?.track
      return Boolean(t?.remote && !t.url?.startsWith('podcast://') && !activeRoom.value?.status?.duration)
    }),
    duration: computed(() => activeRoom.value?.status?.duration ?? 0),
    position: computed(() => {
      const id = activeRoom.value?.members.find((m) => snapshots.value[m.id])?.id
      const snap = id ? snapshots.value[id] : undefined
      if (!snap) return 0
      const s = snap.status
      const elapsed = s.mode === 'play' && !isWaiting(s) ? (now.value - snap.fetchedAt) / 1000 : 0
      const pos = (s.time ?? 0) + elapsed
      return s.duration ? Math.min(pos, s.duration) : pos
    }),
  }

  function patch(ids: string[], update: Partial<StatusResponse>) {
    lastMutation = performance.now()
    for (const id of ids) {
      const snap = snapshots.value[id]
      if (!snap) continue
      // Rebase the clock to now, so a patched time or mode doesn't shift the position by the time since the poll
      const s = snap.status
      const elapsed = s.mode === 'play' && !isWaiting(s) ? (lastMutation - snap.fetchedAt) / 1000 : 0
      snap.fetchedAt = lastMutation
      snap.status = { ...s, time: (s.time ?? 0) + elapsed, ...update }
      // A new mode starts the wait over, so a stalled room doesn't stay stalled once it's told to play
      if (update.mode) {
        snap.status.waitingToPlay = undefined
        snap.waitingSince = null
      }
    }
  }

  // LMS ignores `play` while it believes it's playing, but a jump restarts the stream from any state
  function playCommand(room: Room): LmsCommand {
    return room.isStalled ? ['playlist', 'index', Number(room.status?.playlist_cur_index ?? 0)] : ['play']
  }

  // LMS's own alarm and effect sounds loop in the player and can't be resumed part-way. LMS can start again if the
  // player reports a new round while paused, so they are stopped instead, which ends an alarm just the same
  function pauseCommand(room: Room): LmsCommand {
    return room.track?.url?.startsWith('loop://') ? ['stop'] : ['pause', 1]
  }

  function memberIds(roomId?: string): string[] {
    const room = roomId ? rooms.value.find((r) => r.id === roomId) : activeRoom.value
    return room?.members.map((m) => m.id) ?? []
  }

  function commandTarget(): string | null {
    return activeId.value
  }

  async function refreshQueue(signal?: AbortSignal) {
    const id = activeId.value
    const status = activeRoom.value?.status
    if (!id || !status || queueEditsPending) return
    const key = `${id}:${status.playlist_timestamp}`
    if (key === queueKey) return
    queueKey = key
    try {
      // As many rows as are shown, so a long queue that was scrolled doesn't collapse back to one page
      const rows = Math.max(QUEUE_PAGE, queue.value.length)
      const res = await lmsQuery<StatusResponse>(id, ['status', 0, rows, TRACK_TAGS], signal)
      if (id === activeId.value) queue.value = res.playlist_loop ?? []
    } catch (e) {
      // Let the next poll retry instead of treating this playlist as loaded
      if (queueKey === key) queueKey = ''
      throw e
    }
  }

  // Player prefs need a query each, so they're read less often than status; null when skipped
  async function fetchDisabled(ids: string[], signal: AbortSignal): Promise<string[] | null> {
    const key = ids.join(',')
    if (key === disabledKey && performance.now() - disabledAt < DISABLED_POLL_MS) return null
    const flags = await Promise.all(
      ids.map((id) =>
        lmsQuery<{ _p2: string | null }>(id, ['playerpref', DISABLED_PREF, '?'], signal)
          .then((r) => r._p2 === '1')
          .catch(() => isDisabled(id)),
      ),
    )
    signal.throwIfAborted()
    disabledKey = key
    disabledAt = performance.now()
    return ids.filter((_, i) => flags[i])
  }

  async function refresh() {
    inflight?.abort()
    const controller = new AbortController()
    inflight = controller
    const { signal } = controller
    const resuming = performance.now() < resumeUntil
    const timeout = resuming ? RESUME_TIMEOUT_MS : REFRESH_TIMEOUT_MS
    const timer = setTimeout(() => controller.abort(new Error('LMS did not respond')), timeout)
    const startedAt = performance.now()
    lastRefreshAt = startedAt
    try {
      const [pl, sg] = await Promise.all([
        lmsQuery<PlayersResponse>('', ['players', 0, 100], signal),
        lmsQuery<SyncGroupsResponse>('', ['syncgroups', '?'], signal),
      ])
      reachable.value = true
      timeouts = 0
      resumeUntil = 0
      const connected = (pl.players_loop ?? []).filter((p) => p.connected)
      const [results, disabled] = await Promise.all([
        Promise.all(
          connected.map((p) =>
            lmsQuery<StatusResponse>(p.playerid, ['status', '-', 1, TRACK_TAGS], signal)
              .then((status) => [p.playerid, status] as const)
              .catch(() => null),
          ),
        ),
        fetchDisabled((pl.players_loop ?? []).map((p) => p.playerid), signal),
      ])
      // Per-player failures are tolerated above, but an abort must not blank every room
      signal.throwIfAborted()
      if (lastMutation > startedAt) return

      players.value = pl.players_loop ?? []
      if (disabled) disabledIds.value = disabled
      syncGroups.value = (sg.syncgroups_loop ?? []).map((g) => g.sync_members.split(','))
      const fetchedAt = performance.now()
      const next: Record<string, Snapshot> = {}
      for (const r of results) {
        if (!r) continue
        const [id, status] = r
        next[id] = { status, fetchedAt, waitingSince: waitingSince(status, snapshots.value[id]?.waitingSince ?? null, fetchedAt) }
      }
      snapshots.value = next
      error.value = null

      const ids = players.value.map((p) => p.playerid)
      const focus = focusId.value
      if (focus && activeId.value !== focus) {
        actions.selectPlayer(focus)
      } else if (!activeId.value || !ids.includes(activeId.value) || isDisabled(activeId.value)) {
        const usable = connected.filter((p) => !isDisabled(p.playerid))
        actions.selectPlayer(usable.find((p) => p.isplaying)?.playerid ?? usable[0]?.playerid ?? null)
      }
      await refreshQueue(signal)
    } catch (e) {
      // A newer refresh superseded this one; its outcome is what counts
      if (inflight !== controller) return
      // Waking up isn't being offline; only a failure after the resume window counts
      if (resuming || (signal.aborted && ++timeouts < TIMEOUTS_BEFORE_UNREACHABLE)) return
      reachable.value = false
      error.value = e instanceof Error ? e.message : String(e)
    } finally {
      clearTimeout(timer)
      if (inflight === controller) inflight = null
    }
  }

  // Background polls wait their turn, and skip while a command is out since LMS would only queue them
  // behind it; refresh() itself always starts over, for resume and after commands
  function poll() {
    if (!inflight && !commandsInFlight) void refresh()
  }

  async function send(playerId: string | null, command: LmsCommand, refreshAfter = true) {
    if (!playerId) return
    lastMutation = performance.now()
    commandsInFlight++
    try {
      await lmsCommand(playerId, command)
    } finally {
      commandsInFlight--
    }
    if (refreshAfter) await refresh()
  }

  function editQueue(change: (items: Track[]) => void, update: Partial<StatusResponse>, commands: LmsCommand[]) {
    const id = activeId.value
    const items = [...queue.value]
    change(items)
    items.forEach((t, i) => (t['playlist index'] = i))
    queue.value = items
    patch(memberIds(), update)
    queueEditsPending++
    const run = queueEdits
      .then(async () => {
        for (const command of commands) await send(id, command, false)
        await refresh()
      })
      .finally(async () => {
        if (--queueEditsPending) return
        queueKey = ''
        await refreshQueue().catch(() => undefined)
      })
    queueEdits = run.catch(() => undefined)
    return run
  }

  // Covers the follow-up refresh too, so the old track isn't shown as current once the command returns
  async function whileStarting<T>(run: () => Promise<T>): Promise<T> {
    starting.value++
    try {
      return await run()
    } finally {
      starting.value--
    }
  }

  type PlayMode = 'load' | 'insert' | 'add'

  // LMS shuffle modes: 0 off, 1 by song, 2 by album
  type Shuffle = boolean | 'albums'
  const shuffleMode = (s: Shuffle) => (s === 'albums' ? 2 : s ? 1 : 0)

  async function playItemsNow(cmd: PlayMode, target: PlayTarget, opts: { playIndex?: number; shuffle?: Shuffle }) {
    const id = commandTarget()
    if (!id) return false
    if (opts.shuffle !== undefined) {
      const mode = shuffleMode(opts.shuffle)
      patch(memberIds(), { 'playlist shuffle': mode })
      await send(id, ['playlist', 'shuffle', mode], false)
    }
    if (cmd === 'load') patch(memberIds(), { mode: 'play' })
    // Plugin menu items can be streams or feeds rather than library tracks, so their plugin plays them
    if ('menu' in target) {
      await send(id, [target.menu, 'playlist', cmd === 'load' ? 'play' : cmd, `item_id:${target.item_id}`])
      return true
    }
    const params = Object.entries(target).map(([k, v]) => `${k}:${v}`)
    if (opts.playIndex !== undefined) params.push(`play_index:${opts.playIndex}`)
    await send(id, ['playlistcontrol', `cmd:${cmd}`, ...params])
    return true
  }

  const actions = {
    refresh,
    setWatching(on: boolean) {
      watching.value = on
    },
    focus(name: string) {
      focusName.value = name
    },
    start() {
      if (started) return
      started = true
      void refresh()
      setInterval(() => {
        if (document.visibilityState !== 'visible') return
        const t = performance.now()
        if (t < resumeUntil) return poll()
        const busy =
          watching.value ||
          t - lastMutation < RECENT_COMMAND_MS ||
          rooms.value.some((r) => r.isPlaying || r.isWaiting || r.isStalled)
        if (t - lastRefreshAt >= (busy ? POLL_FAST_MS : POLL_IDLE_MS)) poll()
      }, TICK_MS)
      setInterval(() => (now.value = performance.now()), 250)
      // A poll frozen mid-flight by iOS would otherwise land late with the track from before suspension
      const resume = () => {
        resumeUntil = performance.now() + RESUME_WINDOW_MS
        void refresh()
      }
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') resume()
      })
      // A page restored from the back-forward cache, which fires no visibilitychange
      window.addEventListener('pageshow', (e) => {
        if (e.persisted) resume()
      })
      window.addEventListener('online', resume)
    },
    selectPlayer(id: string | null) {
      activeId.value = id
      queue.value = []
      queueKey = ''
      try {
        if (id) localStorage.setItem(PLAYER_KEY, id)
      } catch {
        // storage unavailable (private mode); selection just won't persist
      }
      void refreshQueue()
    },
    togglePlay(roomId?: string) {
      const room = roomId ? rooms.value.find((r) => r.id === roomId) : activeRoom.value
      if (!room) return
      const playing = room.isPlaying
      patch(memberIds(room.id), playing ? { mode: pauseCommand(room)[0] === 'stop' ? 'stop' : 'pause' } : room.isStalled ? { mode: 'play', time: 0 } : { mode: 'play' })
      return send(room.members[0].id, playing ? pauseCommand(room) : playCommand(room))
    },
    next: () => whileStarting(() => send(commandTarget(), ['playlist', 'index', '+1'])),
    previous: () => whileStarting(() => send(commandTarget(), ['playlist', 'index', '-1'])),
    playIndex: (index: number) => whileStarting(() => send(commandTarget(), ['playlist', 'index', index])),
    async loadMoreQueue() {
      const id = activeId.value
      const key = queueKey
      if (!id || queueLoading.value) return
      queueLoading.value = true
      queueLoadError.value = null
      try {
        const res = await lmsQuery<StatusResponse>(id, ['status', queue.value.length, QUEUE_PAGE, TRACK_TAGS])
        if (id === activeId.value && key === queueKey) queue.value = [...queue.value, ...(res.playlist_loop ?? [])]
      } catch (e) {
        queueLoadError.value = e instanceof Error ? e.message : String(e)
      } finally {
        queueLoading.value = false
      }
    },
    removeFromQueue(indices: number[]) {
      const cur = getters.currentIndex.value
      const total = getters.queueTotal.value
      // Last first, so each removal leaves the positions still to go unchanged
      const last = [...indices].sort((a, b) => b - a)
      return editQueue(
        (items) => last.forEach((i) => items.splice(i, 1)),
        { playlist_cur_index: cur - last.filter((i) => i < cur).length, playlist_tracks: Math.max(0, total - last.length) },
        last.map((i) => ['playlist', 'delete', i]),
      )
    },
    moveInQueue(from: number, to: number) {
      return editQueue(
        (items) => items.splice(to, 0, ...items.splice(from, 1)),
        { playlist_cur_index: movedIndex(getters.currentIndex.value, from, to) },
        [['playlist', 'move', from, to]],
      )
    },
    playNextInQueue(indices: number[]) {
      const cur = getters.currentIndex.value
      const moves = playNextMoves(cur, indices)
      return editQueue(
        (items) => moves.forEach(([from, to]) => items.splice(to, 0, ...items.splice(from, 1))),
        { playlist_cur_index: moves.reduce((at, [from, to]) => movedIndex(at, from, to), cur) },
        moves.map(([from, to]) => ['playlist', 'move', from, to]),
      )
    },
    clearQueue() {
      return editQueue((items) => items.splice(0), { playlist_tracks: 0, mode: 'stop' }, [['playlist', 'clear']])
    },
    seek(seconds: number) {
      patch(memberIds(), { time: seconds })
      return send(commandTarget(), ['time', Math.round(seconds)])
    },
    skip(by: number) {
      const duration = activeRoom.value?.status?.duration ?? 0
      const target = Math.max(0, getters.position.value + by)
      return actions.seek(duration ? Math.min(target, duration) : target)
    },
    setVolume(playerId: string, volume: number) {
      const v = Math.round(volume)
      patch([playerId], { 'mixer volume': v })
      return send(playerId, ['mixer', 'volume', v], false)
    },
    // Nudges the active player, as hardware volume buttons do
    stepVolume(by: number) {
      const id = activeId.value
      if (!id) return
      const current = Math.max(0, snapshots.value[id]?.status?.['mixer volume'] ?? 0)
      return actions.setVolume(id, Math.min(100, Math.max(0, current + by)))
    },
    toggleShuffle() {
      const next = activeRoom.value?.status?.['playlist shuffle'] ? 0 : 1
      patch(memberIds(), { 'playlist shuffle': next })
      return send(commandTarget(), ['playlist', 'shuffle', next])
    },
    // LMS repeat values: 0 off, 1 track, 2 playlist; cycled off → playlist → track
    cycleRepeat() {
      const current = activeRoom.value?.status?.['playlist repeat'] ?? 0
      const next = current === 0 ? 2 : current === 2 ? 1 : 0
      patch(memberIds(), { 'playlist repeat': next })
      return send(commandTarget(), ['playlist', 'repeat', next])
    },
    async pauseAll() {
      const playing = rooms.value.filter((r) => r.isPlaying)
      // Disabled players aren't in rooms, but something else may have started them
      const hidden = getters.disabledPlayers.value.filter((p) => p.isPlaying).map((p) => p.id)
      for (const r of playing) patch(memberIds(r.id), { mode: 'pause' })
      patch(hidden, { mode: 'pause' })
      await Promise.all([
        ...playing.map((r) => send(r.members[0].id, pauseCommand(r), false)),
        ...hidden.map((id) => send(id, ['pause', 1], false)),
      ])
      await refresh()
    },
    // A disabled player leaves its group and stops, so it can't keep playing out of sight
    async setDisabled(playerId: string, disabled: boolean) {
      const wasPlaying = snapshots.value[playerId]?.status?.mode === 'play'
      const grouped = syncGroups.value.some((g) => g.includes(playerId))
      lastMutation = performance.now()
      disabledIds.value = disabled
        ? [...new Set([...disabledIds.value, playerId])]
        : disabledIds.value.filter((id) => id !== playerId)
      disabledAt = performance.now()
      await lmsCommand(playerId, ['playerpref', DISABLED_PREF, disabled ? 1 : 0])
      if (disabled && grouped) await send(playerId, ['sync', '-'], false)
      if (disabled && wasPlaying) await send(playerId, ['pause', 1], false)
      await refresh()
    },
    // Read on demand: it only matters in the room menu, so it isn't worth a query on every poll
    async playsOnConnect(playerId: string): Promise<boolean> {
      const r = await lmsQuery<{ _p2: string | null }>(playerId, ['playerpref', 'powerOnResume', '?'])
      return playsOnPowerOn(r._p2 ?? '')
    },
    async setPlaysOnConnect(playerId: string, play: boolean) {
      const r = await lmsQuery<{ _p2: string | null }>(playerId, ['playerpref', 'powerOnResume', '?'])
      await lmsCommand(playerId, ['playerpref', 'powerOnResume', withPlayOnPowerOn(r._p2 ?? '', play)])
    },
    async isPortable(playerId: string): Promise<boolean> {
      const r = await lmsQuery<{ _p2: string | null }>(playerId, ['playerpref', PORTABLE_PREF, '?'])
      return r._p2 === '1'
    },
    async setPortable(playerId: string, portable: boolean) {
      await lmsCommand(playerId, ['playerpref', PORTABLE_PREF, portable ? 1 : 0])
    },
    // Sent to every member, so a synced room sleeps or switches off as one whatever LMS's sync prefs say
    setSleep(roomId: string, seconds: number) {
      const ids = memberIds(roomId)
      patch(ids, { will_sleep_in: seconds || undefined })
      return Promise.all(ids.map((id) => send(id, ['sleep', Math.round(seconds)], false))).then(() => refresh())
    },
    setPower(roomId: string, on: boolean) {
      const ids = memberIds(roomId)
      patch(ids, on ? { power: 1 } : { power: 0, mode: 'pause' })
      return Promise.all(ids.map((id) => send(id, ['power', on ? 1 : 0], false))).then(() => refresh())
    },
    // Random Mix plugin: LMS keeps topping up the queue from the library until it's stopped
    // `genres` limits the mix to those genre names; none means every genre. RandomPlay keeps the choice as its
    // own setting, so this replaces whatever genres were picked for it elsewhere
    async randomMix(kind: 'tracks' | 'albums' | 'contributors' | 'disable', genres: string[] = [], library?: string | null): Promise<boolean> {
      const id = commandTarget()
      if (!id) return false
      if (kind === 'disable') {
        patch(memberIds(), { randomplay: 0 })
        await send(id, ['randomplay', 'disable'])
        return true
      }
      patch(memberIds(), { randomplay: 1, mode: 'play' })
      await whileStarting(async () => {
        // One setting for every room's mix, so it's set each time; left alone when there are no library views
        if (library !== undefined) await send(id, ['randomplaychooselibrary', library ?? 0], false)
        await send(id, ['randomplaygenreselectall', genres.length ? 0 : 1], false)
        for (const genre of genres) await send(id, ['randomplaychoosegenre', genre, 1], false)
        await send(id, ['randomplay', kind])
      })
      return true
    },
    // Replaces the queue with every target's tracks, shuffled. Several targets stand in for a filter LMS can't
    // express in one command, such as a decade (one per year). Returns false when no room is selected
    async playAll() {
      const ready = rooms.value.filter((r) => r.members[0].connected && r.power && (r.status?.playlist_tracks ?? 0) > 0)
      for (const r of ready) patch(memberIds(r.id), { mode: 'play' })
      await Promise.all(ready.map((r) => send(r.members[0].id, playCommand(r), false)))
      await refresh()
    },
    // load replaces the queue, insert plays next, add appends. Returns false when no room is selected
    playItems(
      cmd: PlayMode,
      target: PlayTarget,
      opts: { playIndex?: number; shuffle?: Shuffle } = {},
    ): Promise<boolean> {
      // Only load starts something new; queueing returns as soon as LMS has the list
      return cmd === 'load' ? whileStarting(() => playItemsNow(cmd, target, opts)) : playItemsNow(cmd, target, opts)
    },
    // Hands a room's queue and position to another room. The new room joins before the old one leaves, so LMS
    // carries on from the same place; it also adopts this queue even if it was playing something of its own
    async moveMusic(fromId: string, toId: string) {
      const from = rooms.value.find((r) => r.id === fromId)
      const anchor = from?.members.find((m) => m.connected)?.id
      const targets = (rooms.value.find((r) => r.id === toId)?.members ?? []).filter((m) => m.connected).map((m) => m.id)
      if (!from || !anchor || !targets.length) return
      const leaving = from.members.map((m) => m.id)
      for (const id of targets) {
        await send(anchor, ['sync', id], false)
        // LMS stops when the last switched-on player leaves, so these must be on first
        await send(id, ['power', 1], false)
      }
      for (const id of leaving) await send(id, ['sync', '-'], false)
      if (activeId.value && leaving.includes(activeId.value)) actions.selectPlayer(targets[0])
      await refresh()
    },
    // Makes `selected` the set of players in `roomId`'s group. Players are added before others leave,
    // so moving playback to an entirely different set of rooms keeps the playlist
    async applyOutputs(roomId: string, selected: string[]) {
      const current = memberIds(roomId)
      if (!selected.length || !current.length) return
      // `<anchor> sync <id>` makes id adopt the anchor's playlist, so a playing room wins over a silent one
      const playing = rooms.value.filter((r) => r.isPlaying).flatMap((r) => r.members.map((m) => m.id))
      const anchor =
        selected.find((id) => current.includes(id) && playing.includes(id)) ??
        selected.find((id) => playing.includes(id)) ??
        current.find((id) => selected.includes(id)) ??
        current[0]
      const anchorRoom = rooms.value.find((r) => r.members.some((m) => m.id === anchor))
      const anchorGroup = anchorRoom?.members.map((m) => m.id) ?? [anchor]
      // LMS only switches added players on if its sync-power pref says so; a switched-off room stays off
      for (const id of selected.filter((id) => !anchorGroup.includes(id))) {
        await send(anchor, ['sync', id], false)
        if (anchorRoom?.power) await send(id, ['power', 1], false)
      }
      for (const id of new Set([...current, ...anchorGroup].filter((id) => !selected.includes(id)))) {
        await send(id, ['sync', '-'], false)
      }
      if (activeId.value && current.includes(activeId.value) && !selected.includes(activeId.value)) {
        actions.selectPlayer(selected[0])
      }
      await refresh()
    },
  }

  return { getters, actions }
}

export default createStore('player', usePlayerStore)
