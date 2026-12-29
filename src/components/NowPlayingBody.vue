<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { t } from '@/i18n'
import usePlayerStore from '@/store/usePlayerStore'
import useRatingsStore from '@/store/useRatingsStore'
import { artworkUrl, formatTime, qualityLabel } from '@/lms/format'
import { fetchLyrics } from '@/lms/info'
import type { LyricLine } from '@/lms/lyrics'
import Icon from './Icon.vue'
import LyricsView from './LyricsView.vue'
import RoomVolume from './RoomVolume.vue'
import SkipIcon from './SkipIcon.vue'
import StarRating from './StarRating.vue'
import Spinner from './Spinner.vue'
import type { Route } from './browse/nav'
import { addToPlaylistAction, usePlayActions } from './browse/playActions'
import { hostStreamText } from '@/native/lyrplay'
import { shortcutsOn } from '@/settings'
import { reducedMotion, settle, startDrag, type Drag } from './drag'
import type { SheetPull } from './sheetStack'
import { shortcutFor, takesKey } from './shortcuts'
import { useTransport } from './useTransport'
import { actionSheet, type SheetAction } from './overlays'

// Shared by the now playing sheet (phone) and the wide-screen side column, which has no close button. `awayBy` is set
// while a copy of the cover travels to or from the mini player: 0 is in place here, 1 all the way there
const props = defineProps<{ closable?: boolean; pull?: SheetPull; awayBy?: number }>()
const emit = defineEmits<{ close: []; queue: []; outputs: [roomId: string]; go: [route: Route] }>()
const { getters, actions } = usePlayerStore()

const SWIPE_PX = 60
// The travelling cover passes over the title row, which is gone by a quarter of the way
const TITLE_FADE = 4

const track = getters.currentTrack
const art = computed(() => artworkUrl(track.value, 800))

// When this phone (LyrPlay) is the player, its decoder's description beats the server's file details
const STREAM_TEXT_POLL_MS = 2000
const hostStream = ref<string | null>(null)
function readHostStream() {
  hostStream.value = hostStreamText(getters.activeId.value)
}
readHostStream()
const streamTimer = setInterval(readHostStream, STREAM_TEXT_POLL_MS)
const quality = computed(() => hostStream.value ?? qualityLabel(track.value))

// Cover view (tablet and desktop): the cover fills the screen; any tap, Esc or F returns to the controls
const COVER_MEDIA = '(min-width: 768px)'
const BAR_HIDE_MS = 3000
const coverView = ref(false)
const coverBar = ref(false)
const bigArt = computed(() => artworkUrl(track.value, 1600))
const coverLayer = ref<HTMLElement | null>(null)
let coverOpener: HTMLElement | null = null
let barTimer: ReturnType<typeof setTimeout> | undefined
let wakeLock: WakeLockSentinel | null = null

function canCoverView() {
  return window.matchMedia(COVER_MEDIA).matches && Boolean(art.value)
}

async function enterCoverView() {
  if (!canCoverView()) return
  coverOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  coverView.value = true
  await nextTick()
  coverLayer.value?.focus()
}

function exitCoverView() {
  coverView.value = false
  coverBar.value = false
  coverOpener?.focus()
}

// A thin bar for play/pause without leaving; it shows on movement and hides when idle
function showBar() {
  coverBar.value = true
  clearTimeout(barTimer)
  barTimer = setTimeout(() => (coverBar.value = false), BAR_HIDE_MS)
}

// Captured ahead of the sheet's own Escape handler, which would close now playing instead
function onCoverKey(event: KeyboardEvent) {
  const pressed = shortcutsOn.value && shortcutFor(event) === 'cover' && !takesKey(event.target, 'cover')
  if (coverView.value && (event.key === 'Escape' || pressed)) {
    event.stopImmediatePropagation()
    exitCoverView()
  } else if (pressed) enterCoverView()
}
document.addEventListener('keydown', onCoverKey, { capture: true })

// Keeps an iPad on a stand from sleeping while the cover shows and music plays
async function updateWakeLock() {
  const want = coverView.value && getters.isPlaying.value && document.visibilityState === 'visible'
  try {
    if (want && !wakeLock) {
      wakeLock = (await navigator.wakeLock?.request('screen')) ?? null
      wakeLock?.addEventListener('release', () => (wakeLock = null))
    } else if (!want && wakeLock) {
      await wakeLock.release()
      wakeLock = null
    }
  } catch {
    // Not offered (older Safari, low battery); the screen just follows its usual timeout
  }
}
watch([coverView, getters.isPlaying], updateWakeLock)
document.addEventListener('visibilitychange', updateWakeLock)

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onCoverKey, { capture: true })
  document.removeEventListener('visibilitychange', updateWakeLock)
  clearTimeout(barTimer)
  clearInterval(streamTimer)
  void wakeLock?.release()
  slide++
  stopCover()
})
const shuffle = computed(() => Boolean(getters.status.value?.['playlist shuffle']))
const repeat = computed(() => getters.status.value?.['playlist repeat'] ?? 0)
const { mode, station, previousStation, nextStation, previous, next } = useTransport()
const ratings = useRatingsStore()
// Ratings Light rates library tracks only (positive ids), and needs a player to run its command
const ratingTarget = computed(() => {
  const id = track.value?.id
  const playerId = getters.activeId.value
  if (!ratings.getters.available.value || !id || id < 0 || !playerId || mode.value === 'radio') return null
  return { playerId, trackId: id, percent: track.value?.rating }
})
const canSeek = computed(() => Boolean(getters.status.value?.can_seek))
const repeatLabel = computed(() => [t('nowPlaying.repeatOff'), t('nowPlaying.repeatTrack'), t('nowPlaying.repeatQueue')][repeat.value])

// Lyrics take the cover's place: a tap on the cover on a phone, where the controls need their room, or the
// Lyrics button on wider screens, where a tap on the cover opens cover view. Undefined while looking them up
const lyrics = ref<LyricLine[] | null | undefined>(null)
const showLyrics = ref(false)
watch(
  () => track.value?.id,
  async (id) => {
    lyrics.value = null
    // Library tracks only; streams carry negative ids
    if (!id || id < 0 || mode.value === 'radio') return void (showLyrics.value = false)
    lyrics.value = undefined
    const found = await fetchLyrics(id).catch(() => null)
    if (track.value?.id === id) lyrics.value = found
  },
  { immediate: true },
)
const lyricsNote = computed(() => (lyrics.value === undefined ? t('nowPlaying.findingLyrics') : t('nowPlaying.noLyrics')))

const { favoriteAction } = usePlayActions()

// Only library tracks carry ids; streams show plain text
const albumRoute = computed<Route | null>(() => {
  const t = track.value
  const id = Number(t?.album_id)
  // AlbumView fetches the rest (cover, artist, year) for a route that carries only id and title
  return t?.album && id ? { kind: 'album', album: { id, album: t.album } } : null
})
const artistRoute = computed<Route | null>(() => {
  const t = track.value
  const id = Number(t?.artist_id?.split(',')[0])
  return t?.artist && id ? { kind: 'artist', id, name: t.artist } : null
})

function openMore() {
  const song = track.value
  if (!song?.url) return
  const url = song.url
  const art = artworkUrl(song, 96)
  if (mode.value === 'radio') {
    // The queue holds the resolved stream; a saved station is kept under its original link, so act on that
    const saved = station.value
    const name = saved?.name ?? song.remote_title ?? song.title
    const fav = saved?.url ? { url: saved.url, title: saved.name, icon: saved.image } : { url, title: name, icon: song.artwork_url }
    actionSheet.value = { title: name, subtitle: song.title, art, actions: [favoriteAction(fav)] }
    return
  }
  const actions: SheetAction[] = [
    favoriteAction({ url, title: song.title, icon: song.coverid ? `music/${song.coverid}/cover.png` : undefined }),
    addToPlaylistAction({ title: song.title, subtitle: song.artist, art, urls: async () => [url] }),
  ]
  const album = albumRoute.value
  const artist = artistRoute.value
  if (album) actions.push({ label: t('album.goToAlbum'), icon: 'album', run: () => emit('go', album) })
  if (artist) actions.push({ label: t('album.goToArtist'), icon: 'person', run: () => emit('go', artist) })
  actionSheet.value = { title: song.title, subtitle: song.artist, art, actions }
}

// Holds the dragged position so the ticking clock doesn't pull the thumb back mid-drag
const dragPosition = ref<number | null>(null)
const position = computed(() => dragPosition.value ?? getters.position.value)

function onSeekInput(event: Event) {
  dragPosition.value = Number((event.target as HTMLInputElement).value)
}

function onSeek(event: Event) {
  void actions.seek(Number((event.target as HTMLInputElement).value))
  dragPosition.value = null
}

// Dragging the artwork sideways skips, and pulling it down closes the sheet; the buttons remain the primary
// controls. The cover follows the finger and uncovers what letting go will do, so a skip can be called off:
// it changes the music for everyone in the room
const coverX = ref(0)
const willSkip = computed(() => Math.abs(coverX.value) > SWIPE_PX)
const coverBox = ref<HTMLElement | null>(null)
// Set while the old cover is on its way out and the new one in
const coverSliding = ref(false)
let slide = 0
let stopCover = () => {}
let pullOnly = false
let coverDrag: Drag | null = null
let axis: 'x' | 'y' | null = null

// A radio station that isn't saved, or the only one saved, has nowhere to skip to
function canSkip(forward: boolean) {
  return mode.value !== 'radio' || Boolean(forward ? nextStation.value : previousStation.value)
}

// The title row pulls the sheet down too: the header's handle alone is a thin target
function onTitleTouchStart(event: TouchEvent) {
  onTouchStart(event, true)
}

function onTouchStart(event: TouchEvent, titleRow = false) {
  if (event.touches.length > 1) return cancelTouch()
  pullOnly = titleRow
  if (coverSliding.value) endSlide()
  coverDrag = startDrag(event.touches[0].clientX, event.touches[0].clientY, event.timeStamp)
  axis = null
}

function onTouchMove(event: TouchEvent) {
  if (!coverDrag) return
  coverDrag.move(event.touches[0].clientX, event.touches[0].clientY, event.timeStamp)
  const { dx, dy } = coverDrag
  if (!axis) {
    if (Math.abs(dx) > Math.abs(dy) && !pullOnly) axis = 'x'
    else if (dy > 0 && canPull(event)) axis = 'y'
    // Anything else is scrolling, which belongs to the browser
    else return void (coverDrag = null)
  }
  event.preventDefault()
  if (axis === 'y') return props.pull?.by(dy)
  stopCover()
  coverX.value = canSkip(dx < 0) ? dx : 0
}

function canPull(event: TouchEvent): boolean {
  if (!props.pull || (showLyrics.value && !pullOnly)) return false
  // On a short screen the controls scroll, and the pull only takes over at the top
  return !(event.currentTarget as HTMLElement).closest('[data-scroller]')?.scrollTop
}

function onTouchEnd(event: TouchEvent) {
  if (coverDrag && axis === 'y') props.pull?.end(coverDrag.speed(event.timeStamp).y)
  if (axis === 'x' && willSkip.value) {
    const forward = coverX.value < 0
    const from = trackKey()
    const speed = coverDrag?.speed(event.timeStamp).x ?? 0
    if (forward) next()
    else previous()
    // An episode only jumps ahead or back, so its cover springs back
    if (mode.value !== 'podcast' && !reducedMotion()) {
      coverDrag = null
      axis = null
      return void slideOver(forward, from, speed)
    }
  }
  axis = null
  cancelTouch()
}

const NEW_TRACK_WAIT_MS = 1500
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function trackKey() {
  return `${track.value?.id}:${track.value?.url}`
}

// Resolves once another track shows with its cover loaded
function newCover(from: string): Promise<void> {
  return new Promise((resolve) => {
    const stop = watch(
      trackKey,
      (key) => {
        if (key === from) return
        queueMicrotask(() => stop())
        const image = new Image()
        image.src = art.value ?? ''
        image.decode().then(resolve, () => resolve())
      },
      { immediate: true },
    )
    setTimeout(stop, NEW_TRACK_WAIT_MS)
  })
}

function moveCover(to: number, speed = 0): Promise<void> {
  stopCover()
  return new Promise((resolve) => {
    stopCover = settle(coverX.value, to, speed, (x) => (coverX.value = x), resolve)
  })
}

// The old cover carries on out the way it was dragged, and the new one follows it in from the other side
async function slideOver(forward: boolean, from: string, speed: number) {
  const run = ++slide
  const width = coverBox.value?.clientWidth ?? 0
  coverSliding.value = true
  await Promise.all([moveCover(forward ? -width : width, speed), Promise.race([newCover(from), wait(NEW_TRACK_WAIT_MS)])])
  if (run !== slide) return
  coverX.value = forward ? width : -width
  await moveCover(0)
  if (run === slide) endSlide()
}

function endSlide() {
  slide++
  stopCover()
  coverSliding.value = false
  coverX.value = 0
}

function cancelTouch() {
  if (axis === 'y') props.pull?.cancel()
  coverDrag = null
  axis = null
  if (coverX.value && !coverSliding.value) void moveCover(0)
}

defineExpose({ coverBox, showLyrics })
</script>

<template>
  <div class="flex h-full flex-col">
    <div
      class="flex items-center px-3 pb-1 select-none"
      :style="props.awayBy ? { opacity: Math.max(0, 1 - props.awayBy * TITLE_FADE) } : undefined"
      @touchstart.passive="onTitleTouchStart"
      @touchmove="onTouchMove"
      @touchend="onTouchEnd"
      @touchcancel="cancelTouch"
    >
      <button
        v-if="props.closable"
        type="button"
        class="grid size-11 place-items-center rounded-full active:bg-neutral-800"
        :aria-label="t('nowPlaying.close')"
        @click="emit('close')"
      >
        <Icon name="expandMore" class="size-8" />
      </button>
      <span v-else class="size-11" aria-hidden="true" />
      <p class="flex-1 truncate text-center text-xs font-medium tracking-wide text-neutral-400 uppercase">
        {{ t('nowPlaying.playingOn', { room: getters.activeLabel.value }) }}
      </p>
      <button
        type="button"
        class="grid size-11 place-items-center rounded-full active:bg-neutral-800 disabled:invisible"
        :aria-label="mode === 'radio' ? t('nowPlaying.moreStation') : t('nowPlaying.moreSong')"
        :disabled="!track?.url"
        @click="openMore"
      >
        <Icon name="more" class="size-6" />
      </button>
    </div>

    <!-- Disabled while the server is unreachable: every control in here would fail -->
    <fieldset
      :disabled="getters.reachable.value === false"
      class="@container mx-auto flex min-h-0 w-full max-w-md min-w-0 flex-1 flex-col justify-evenly gap-[clamp(0.5rem,1.9dvh,1rem)] border-0 px-6 pt-0 pb-[max(env(safe-area-inset-bottom),1rem)]"
      :class="{ 'opacity-60': getters.reachable.value === false }"
    >
      <!-- As large as fits: it gives up height to the rows below, and stays square doing so -->
      <div class="flex min-h-40 shrink basis-[min(100cqw,42dvh)] justify-center">
        <div
          ref="coverBox"
          class="relative aspect-square h-full overflow-hidden rounded-2xl bg-neutral-800 shadow-2xl"
          :class="{ 'opacity-0': props.awayBy !== undefined }"
          @touchstart.passive="onTouchStart"
          @touchmove="onTouchMove"
          @touchend="onTouchEnd"
          @touchcancel="cancelTouch"
        >
          <span
            v-if="coverX && !coverSliding"
            class="absolute inset-y-0 grid w-15 place-items-center"
            :class="[coverX < 0 ? 'right-0' : 'left-0', willSkip ? 'text-accent' : 'text-neutral-500']"
            aria-hidden="true"
          >
            <SkipIcon v-if="mode === 'podcast'" :seconds="coverX < 0 ? 30 : 15" :forward="coverX < 0" class="size-8" />
            <Icon v-else :name="coverX < 0 ? 'next' : 'previous'" class="size-8" />
          </span>
          <div
            class="relative size-full"
            :style="coverX && !reducedMotion() ? { transform: `translateX(${coverX}px)` } : undefined"
          >
            <template v-if="showLyrics">
              <img v-if="art" :src="art" alt="" class="absolute inset-0 size-full scale-110 object-cover opacity-30 blur-2xl" draggable="false" />
              <!-- A tap anywhere returns to the cover; the hidden button is the same for keyboards and screen readers -->
              <div
                role="region"
                :aria-label="t('nowPlaying.lyrics')"
                class="relative size-full"
                @click="showLyrics = false"
              >
                <LyricsView v-if="lyrics" :lines="lyrics" :position="position" />
                <p v-else class="grid size-full place-items-center p-6 text-center font-semibold text-neutral-300">{{ lyricsNote }}</p>
              </div>
              <button type="button" class="sr-only" @click="showLyrics = false">{{ t('nowPlaying.showCover') }}</button>
            </template>
            <template v-else>
              <!-- On wide screens the cover opens cover view; on a phone a tap shows the lyrics, when there are some -->
              <button
                v-if="art"
                type="button"
                class="hidden size-full md:block md:cursor-zoom-in"
                :aria-label="t('nowPlaying.showCoverFull')"
                @click="enterCoverView"
              >
                <img :src="art" alt="" class="size-full object-cover" draggable="false" />
              </button>
              <button v-if="lyrics" type="button" class="size-full md:hidden" :aria-label="t('nowPlaying.showLyrics')" @click="showLyrics = true">
                <img v-if="art" :src="art" alt="" class="size-full object-cover" draggable="false" />
              </button>
              <img v-else-if="art" :src="art" alt="" class="size-full object-cover md:hidden" draggable="false" />
              <span
                v-if="lyrics"
                class="pointer-events-none absolute right-3 bottom-3 grid size-8 place-items-center rounded-full bg-black/60 text-white md:hidden"
                aria-hidden="true"
              >
                <Icon name="lyrics" class="size-4" />
              </span>
            </template>
          </div>
        </div>
      </div>

      <div class="min-w-0">
        <h2 class="truncate text-2xl font-bold">{{ track?.title ?? t('nowPlaying.nothingQueued') }}</h2>
        <button
          v-if="artistRoute"
          type="button"
          class="block max-w-full truncate text-left text-neutral-300 hover:underline active:text-neutral-50"
          :aria-label="t('nowPlaying.goToArtist', { artist: track?.artist ?? '' })"
          @click="emit('go', artistRoute)"
        >
          {{ track?.artist }}
        </button>
        <p v-else class="truncate text-neutral-300">{{ track?.artist }}</p>
        <button
          v-if="albumRoute"
          type="button"
          class="block max-w-full truncate py-0.5 text-left text-sm text-neutral-400 hover:underline active:text-neutral-50"
          :aria-label="t('nowPlaying.goToAlbum', { album: track?.album ?? '' })"
          @click="emit('go', albumRoute)"
        >
          {{ track?.album }}
        </button>
        <p v-else class="truncate text-sm text-neutral-400">{{ track?.album ?? track?.remote_title }}</p>
        <StarRating
          v-if="ratingTarget"
          :player-id="ratingTarget.playerId"
          :track-id="ratingTarget.trackId"
          :percent="ratingTarget.percent"
        />
      </div>

      <div v-if="mode === 'radio'" class="flex items-center justify-between gap-2 text-xs text-neutral-400">
        <span class="flex items-center gap-1.5 font-semibold tracking-wide text-accent">
          <span class="size-2 rounded-full bg-accent" aria-hidden="true" />{{ t('nowPlaying.live') }}
        </span>
        <span class="truncate text-neutral-400">{{ quality }}</span>
      </div>
      <div v-else>
        <input
          type="range"
          class="h-6 w-full accent-accent"
          min="0"
          :max="getters.duration.value || 0"
          step="1"
          :value="position"
          :disabled="!canSeek"
          :aria-label="t('nowPlaying.seek')"
          :aria-valuetext="t('time.position', { position: formatTime(position), duration: formatTime(getters.duration.value) })"
          @input="onSeekInput"
          @change="onSeek"
        />
        <div class="flex items-center justify-between gap-2 text-xs tabular-nums text-neutral-400">
          <span>{{ formatTime(position) }}</span>
          <span class="truncate text-neutral-400">{{ quality }}</span>
          <span>-{{ formatTime(getters.duration.value - position) }}</span>
        </div>
      </div>

      <!-- Controls that do nothing for the current item stay in the layout, invisible, so play/pause doesn't shift -->
      <div class="flex items-center justify-between">
        <button
          type="button"
          class="grid size-11 place-items-center rounded-full active:bg-neutral-800"
          :class="[shuffle ? 'text-accent' : 'text-neutral-400', { invisible: mode === 'radio' }]"
          :aria-label="t('play.shuffle')"
          :aria-pressed="shuffle"
          @click="actions.toggleShuffle"
        >
          <Icon name="shuffle" class="size-6" />
        </button>
        <button
          v-if="mode === 'podcast'"
          type="button"
          class="grid size-14 place-items-center rounded-full active:bg-neutral-800 disabled:opacity-40"
          :aria-label="t('nowPlaying.back', { seconds: 15 })"
          :disabled="!canSeek"
          @click="previous"
        >
          <SkipIcon :seconds="15" class="size-10" />
        </button>
        <button
          v-else
          type="button"
          class="grid size-14 place-items-center rounded-full active:bg-neutral-800"
          :class="{ invisible: mode === 'radio' && !previousStation }"
          :aria-label="mode === 'radio' ? t('nowPlaying.previousStation', { name: previousStation?.name ?? '' }) : t('nowPlaying.previousTrack')"
          @click="previous"
        >
          <Icon name="previous" class="size-9" />
        </button>
        <button
          type="button"
          class="grid size-18 place-items-center rounded-full bg-neutral-50 text-neutral-950 active:scale-95"
          :aria-label="getters.isPlaying.value ? t('play.pause') : t('play.play')"
          @click="actions.togglePlay()"
        >
          <Spinner v-if="getters.starting.value" class="size-10" />
        <Icon v-else :name="getters.isPlaying.value ? 'pause' : 'play'" class="size-10" />
        </button>
        <button
          v-if="mode === 'podcast'"
          type="button"
          class="grid size-14 place-items-center rounded-full active:bg-neutral-800 disabled:opacity-40"
          :aria-label="t('nowPlaying.forward', { seconds: 30 })"
          :disabled="!canSeek"
          @click="next"
        >
          <SkipIcon :seconds="30" forward class="size-10" />
        </button>
        <button
          v-else
          type="button"
          class="grid size-14 place-items-center rounded-full active:bg-neutral-800"
          :class="{ invisible: mode === 'radio' && !nextStation }"
          :aria-label="mode === 'radio' ? t('nowPlaying.nextStation', { name: nextStation?.name ?? '' }) : t('nowPlaying.nextTrack')"
          @click="next"
        >
          <Icon name="next" class="size-9" />
        </button>
        <button
          type="button"
          class="grid size-11 place-items-center rounded-full active:bg-neutral-800"
          :class="[repeat ? 'text-accent' : 'text-neutral-400', { invisible: mode === 'radio' }]"
          :aria-label="repeatLabel"
          @click="actions.cycleRepeat"
        >
          <Icon :name="repeat === 1 ? 'repeatOne' : 'repeat'" class="size-6" />
        </button>
      </div>

      <div class="flex flex-col gap-2">
        <RoomVolume v-if="getters.activeRoom.value" :room="getters.activeRoom.value" />
        <div class="flex items-center justify-between">
          <button
            type="button"
            class="flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-neutral-800 px-4 text-sm font-medium active:bg-neutral-700"
            @click="getters.activeRoom.value && emit('outputs', getters.activeRoom.value.id)"
          >
            <Icon name="speaker" class="size-5 shrink-0 text-accent" />
            <span class="sr-only">{{ t('nowPlaying.chooseRoom', { room: getters.activeLabel.value }) }}</span>
            <span class="truncate" aria-hidden="true">{{ getters.activeLabel.value }}</span>
          </button>
          <div class="flex items-center gap-1">
            <button
              type="button"
              class="hidden size-11 place-items-center rounded-full active:bg-neutral-800 disabled:opacity-40 md:grid"
              :class="showLyrics ? 'text-accent' : 'text-neutral-300'"
              :aria-label="t('nowPlaying.lyrics')"
              :aria-pressed="showLyrics"
              :disabled="!lyrics && !showLyrics"
              @click="showLyrics = !showLyrics"
            >
              <Icon name="lyrics" class="size-6" />
            </button>
            <button
              type="button"
              class="grid size-11 place-items-center rounded-full text-neutral-300 active:bg-neutral-800"
              :aria-label="t('queue.title')"
              @click="emit('queue')"
            >
              <Icon name="queue" class="size-6" />
            </button>
          </div>
        </div>
      </div>
    </fieldset>

    <Transition
      enter-from-class="opacity-0"
      leave-to-class="opacity-0"
      enter-active-class="transition-opacity duration-200 motion-reduce:transition-none"
      leave-active-class="transition-opacity duration-200 motion-reduce:transition-none"
    >
      <div
        v-if="coverView && art"
        ref="coverLayer"
        class="dark-surface fixed inset-0 z-50 grid cursor-zoom-out place-items-center overflow-hidden bg-black"
        role="button"
        tabindex="0"
        :aria-label="t('nowPlaying.showControls')"
        @click="exitCoverView"
        @keydown.enter.prevent="exitCoverView"
        @keydown.space.prevent="exitCoverView"
        @pointermove="showBar"
        @touchstart.passive.stop="showBar"
      >
        <img :src="art" alt="" class="absolute inset-0 size-full scale-110 object-cover opacity-50 blur-3xl" aria-hidden="true" />
        <!-- Crossfades when the track changes -->
        <Transition
          mode="out-in"
          enter-from-class="opacity-0"
          leave-to-class="opacity-0"
          enter-active-class="transition-opacity duration-300 motion-reduce:transition-none"
          leave-active-class="transition-opacity duration-300 motion-reduce:transition-none"
        >
          <img
            :key="bigArt"
            :src="bigArt"
            :alt="track?.album ? t('nowPlaying.coverOf', { album: track.album }) : ''"
            class="relative aspect-square w-[min(92vw,92dvh)] rounded-lg object-cover shadow-2xl"
            draggable="false"
          />
        </Transition>
        <Transition
          enter-from-class="translate-y-full"
          leave-to-class="translate-y-full"
          enter-active-class="transition-transform duration-200 motion-reduce:transition-none"
          leave-active-class="transition-transform duration-200 motion-reduce:transition-none"
        >
          <div
            v-if="coverBar"
            class="absolute inset-x-0 bottom-0 flex cursor-default items-center gap-3 bg-black/70 px-6 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)] backdrop-blur"
            @click.stop
          >
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold">{{ track?.title }}</p>
              <p class="truncate text-sm text-neutral-300">{{ track?.artist }}</p>
            </div>
            <button
              type="button"
              class="grid size-12 place-items-center rounded-full bg-white text-neutral-950 active:scale-95"
              :aria-label="getters.isPlaying.value ? t('play.pause') : t('play.play')"
              :disabled="getters.reachable.value === false"
              @click="actions.togglePlay()"
            >
              <Icon :name="getters.isPlaying.value ? 'pause' : 'play'" class="size-7" />
            </button>
            <button
              type="button"
              class="min-h-11 rounded-full px-4 text-sm font-medium text-neutral-200 active:bg-white/10"
              @click="exitCoverView"
            >
              {{ t('nowPlaying.controls') }}
            </button>
          </div>
        </Transition>
      </div>
    </Transition>
  </div>
</template>
