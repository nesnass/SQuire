<script setup lang="ts">
import { computed } from 'vue'
import { t } from '@/i18n'
import usePlayerStore, { type Room } from '@/store/usePlayerStore'
import { artworkUrl } from '@/lms/format'
import Icon from './Icon.vue'
import { actionSheet, alarmsFor, confirmSheet, showToast, type SheetAction } from './overlays'
import PlayingBars from './PlayingBars.vue'
import RoomVolume from './RoomVolume.vue'

const props = defineProps<{ room: Room }>()
const emit = defineEmits<{ group: [roomId: string] }>()
const { getters, actions } = usePlayerStore()

const isActive = computed(() => props.room.members.some((m) => m.id === getters.activeId.value))
const online = computed(() => props.room.members.some((m) => m.connected))
const art = computed(() => artworkUrl(props.room.track, 160))

function select() {
  if (online.value) actions.selectPlayer(props.room.members.find((m) => m.connected)?.id ?? props.room.id)
}

// Anywhere on the card that isn't a control selects. The art-and-title button stays the target for keyboards
// and screen readers; this only widens it for pointers.
function onCardClick(event: MouseEvent) {
  if (!(event.target as Element).closest('button, input, a, label')) select()
}

const SLEEP_MINUTES = [15, 30, 45, 60, 90]

const sleepMinutes = computed(() => (props.room.sleepIn ? Math.max(1, Math.round(props.room.sleepIn / 60)) : null))

function report(done: Promise<unknown>, success: string) {
  done.then(() => showToast(success)).catch(() => showToast(t('common.noServer')))
}

function setSleep(seconds: number, success: string) {
  report(actions.setSleep(props.room.id, seconds), success)
}

function openSleep() {
  const status = props.room.status
  // A live stream has no end to wait for
  const left = status?.duration ? status.duration - (status.time ?? 0) : 0
  const options: SheetAction[] = SLEEP_MINUTES.map((m) => ({
    label: t('rooms.sleepMinutes', { minutes: m }),
    icon: 'sleep',
    run: () => setSleep(m * 60, t('rooms.roomSleepsIn', { room: props.room.label, minutes: m })),
  }))
  if (left > 0) options.push({ label: t('rooms.sleepEndOfTrack'), icon: 'sleep', run: () => setSleep(left, t('rooms.sleepsAfterTrack', { room: props.room.label })) })
  if (props.room.sleepIn) options.push({ label: t('rooms.sleepOff'), icon: 'close', run: () => setSleep(0, t('rooms.sleepTimerOff')) })
  actionSheet.value = {
    title: t('rooms.sleepTimer'),
    subtitle: sleepMinutes.value ? t('rooms.roomSleepsIn', { room: props.room.label, minutes: sleepMinutes.value }) : props.room.label,
    actions: options,
  }
}

function setPower(on: boolean) {
  report(actions.setPower(props.room.id, on), t(on ? 'rooms.turnedOn' : 'rooms.turnedOff', { room: props.room.label }))
}

function setPlaysOnConnect(id: string, name: string, play: boolean) {
  report(
    actions.setPlaysOnConnect(id, play),
    t(play ? 'rooms.willPlayOnConnect' : 'rooms.willPauseOnConnect', { room: name }),
  )
}

function setPortable(id: string, name: string, portable: boolean) {
  report(
    actions.setPortable(id, portable),
    t(portable ? 'rooms.willLeaveGroup' : 'rooms.willStayInGroup', { room: name }),
  )
}

const moveTargets = computed(() =>
  getters.rooms.value.filter((r) => r.id !== props.room.id && r.members.some((m) => m.connected)),
)

function openMove() {
  const room = props.room.label
  const move = (to: Room) => actions.moveMusic(props.room.id, to.id).then(() => showToast(t('rooms.moved', { room: to.label })))
  actionSheet.value = {
    title: t('rooms.moveTitle', { room }),
    subtitle: t('rooms.moveHint', { room }),
    actions: moveTargets.value.map((to) => ({
      label: to.label,
      icon: 'speaker',
      run: () => {
        if (!to.isPlaying) return void move(to).catch(() => showToast(t('common.noServer')))
        // Someone may be listening there
        confirmSheet.value = {
          title: t('rooms.moveReplaceTitle', { room: to.label }),
          message: t('rooms.moveReplaceMessage', { room: to.label }),
          confirmLabel: t('rooms.moveConfirm'),
          run: () => move(to),
        }
      },
    })),
  }
}

const solo = computed(() => props.room.members.length === 1)
function memberLabel(player: string, action: string): string {
  return solo.value ? action : t('rooms.forPlayer', { player, action })
}

async function openMenu() {
  // Unreadable means the item is left out rather than shown in a state that might be wrong
  const [playsOnConnect, portable] = await Promise.all([
    Promise.all(props.room.members.map((m) => actions.playsOnConnect(m.id).catch(() => null))),
    Promise.all(props.room.members.map((m) => actions.isPortable(m.id).catch(() => null))),
  ])
  const items: SheetAction[] = []
  if (online.value && props.room.power) {
    const label = sleepMinutes.value ? t('rooms.sleepTimerSet', { minutes: sleepMinutes.value }) : t('rooms.sleepTimerMenu')
    items.push({ label, icon: 'sleep', run: openSleep })
  }
  if (props.room.power && props.room.track && moveTargets.value.length) {
    items.push({ label: t('rooms.moveMenu'), icon: 'speaker', run: openMove })
  }
  // Alarms belong to a player and don't follow its group
  for (const m of props.room.members) {
    items.push({ label: memberLabel(m.name, t('rooms.alarms')), icon: 'alarm', run: () => (alarmsFor.value = { id: m.id, name: m.name }) })
  }
  if (online.value && props.room.canPowerOff) {
    items.push({ label: props.room.power ? t('rooms.turnOff') : t('rooms.turnOn'), icon: 'power', run: () => setPower(!props.room.power) })
  }
  props.room.members.forEach((m, i) => {
    const plays = playsOnConnect[i]
    if (plays === null) return
    const label = plays ? t('rooms.pauseOnConnect') : t('rooms.playOnConnect')
    items.push({
      label: memberLabel(m.name, label),
      icon: plays ? 'pause' : 'play',
      run: () => setPlaysOnConnect(m.id, m.name, !plays),
    })
  })
  props.room.members.forEach((m, i) => {
    const isPortable = portable[i]
    if (isPortable === null) return
    const label = isPortable ? t('rooms.stayInGroups') : t('rooms.leaveGroups')
    items.push({
      label: memberLabel(m.name, label),
      icon: 'link',
      run: () => setPortable(m.id, m.name, !isPortable),
    })
  })
  actionSheet.value = {
    title: props.room.label,
    subtitle: t('rooms.menuHint'),
    actions: [
      ...items,
      ...props.room.members.map(
        (m): SheetAction => ({
          label: solo.value ? t('rooms.disable') : t('rooms.disableName', { name: m.name }),
          icon: 'block',
          run: () =>
            void actions
              .setDisabled(m.id, true)
              .then(() => showToast(t('rooms.disabledName', { name: m.name })))
              .catch(() => showToast(t('common.noServer'))),
        }),
      ),
    ],
  }
}
</script>

<template>
  <article
    class="rounded-3xl p-4 transition-colors"
    :class="isActive ? 'bg-neutral-800 ring-2 ring-accent/60' : ['bg-neutral-900', { 'cursor-pointer': online }]"
    :aria-label="props.room.label"
    @click="onCardClick"
  >
    <header class="flex items-start justify-between gap-2">
      <h2 class="min-w-0 pt-2 font-semibold leading-snug">
        <span v-for="m in props.room.members" :key="m.id" class="block truncate">{{ m.name }}</span>
      </h2>
      <span class="flex items-center gap-1">
        <span v-if="isActive" class="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">{{ t('rooms.selected') }}</span>
        <button
          type="button"
          class="grid size-11 place-items-center rounded-full text-neutral-300 active:bg-neutral-700 disabled:opacity-40"
          :aria-label="t('rooms.group', { room: props.room.label })"
          :disabled="!online"
          @click="emit('group', props.room.id)"
        >
          <Icon name="link" class="size-6" />
        </button>
        <button
          type="button"
          class="grid size-11 place-items-center rounded-full text-neutral-300 active:bg-neutral-700"
          :aria-label="t('rooms.moreOptions', { room: props.room.label })"
          @click="void openMenu()"
        >
          <Icon name="more" class="size-6" />
        </button>
      </span>
    </header>

    <div class="mt-2 flex items-center gap-3">
      <button
        type="button"
        class="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left disabled:opacity-50"
        :disabled="!online"
        :aria-pressed="isActive"
        @click="select"
      >
        <img v-if="art" :src="art" alt="" class="size-14 shrink-0 rounded-lg bg-neutral-700 object-cover" />
        <span v-else class="size-14 shrink-0 rounded-lg bg-neutral-700" />
        <span class="min-w-0">
          <span class="flex items-center gap-2">
            <PlayingBars v-if="props.room.isPlaying" />
            <span class="truncate font-medium">{{ !online ? t('common.offline') : !props.room.power ? t('common.off') : (props.room.track?.title ?? t('nowPlaying.nothingQueued')) }}</span>
          </span>
          <span class="block truncate text-sm text-neutral-400">{{ online && props.room.power ? props.room.track?.artist : '' }}</span>
          <span v-if="online && props.room.power && sleepMinutes" class="flex items-center gap-1 text-xs text-accent">
            <Icon name="sleep" class="size-3.5" />{{ t('rooms.sleepsIn', { minutes: sleepMinutes }) }}
          </span>
        </span>
      </button>
      <button
        v-if="online && !props.room.power && props.room.canPowerOff"
        type="button"
        class="flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-neutral-50/10 px-4 text-sm font-medium active:bg-neutral-50/20"
        :aria-label="t('rooms.turnOnRoom', { room: props.room.label })"
        @click="setPower(true)"
      >
        <Icon name="power" class="size-5" /> {{ t('rooms.turnOn') }}
      </button>
      <button
        v-else-if="online && props.room.power && props.room.track"
        type="button"
        class="grid size-11 shrink-0 place-items-center rounded-full bg-neutral-50/10 active:bg-neutral-50/20"
        :aria-label="t(props.room.isPlaying ? 'rooms.pauseRoom' : 'rooms.playRoom', { room: props.room.label })"
        @click="actions.togglePlay(props.room.id)"
      >
        <Icon :name="props.room.isPlaying ? 'pause' : 'play'" class="size-6" />
      </button>
    </div>

    <RoomVolume v-if="online && props.room.power" :room="props.room" class="mt-2" />
  </article>
</template>
