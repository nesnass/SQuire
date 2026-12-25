<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { currentLanguage, t } from '@/i18n'
import {
  dayPattern,
  deleteAlarm,
  fetchAlarms,
  fetchAlarmsOn,
  fetchAlarmSounds,
  fetchDefaultVolume,
  fromClock,
  saveAlarm,
  setAlarmsOn,
  toClock,
  type Alarm,
  type AlarmDraft,
  type AlarmSounds,
} from '@/lms/alarms'
import BottomSheet from './BottomSheet.vue'
import Icon from './Icon.vue'
import { showToast } from './overlays'
import SwitchRow from './SwitchRow.vue'
import SwitchTrack from './SwitchTrack.vue'
import VolumeSlider from './VolumeSlider.vue'

const props = defineProps<{ player: { id: string; name: string } }>()
const emit = defineEmits<{ close: [] }>()

const WEEKDAYS = [1, 2, 3, 4, 5]
const DEFAULT_TIME = 7 * 3600

const alarms = ref<Alarm[] | null>(null)
const alarmsOn = ref(true)
const failed = ref(false)
const busy = ref(false)
const sounds = ref<AlarmSounds[]>([])
const defaultVolume = ref(0)
const draft = ref<AlarmDraft | null>(null)
// What the volume was when editing began, so an untouched one keeps following the player's default
let savedVolume = 0

async function load() {
  failed.value = false
  try {
    const [list, on, volume] = await Promise.all([
      fetchAlarms(props.player.id),
      fetchAlarmsOn(props.player.id),
      fetchDefaultVolume(props.player.id),
    ])
    alarms.value = list
    alarmsOn.value = on
    defaultVolume.value = volume
  } catch {
    failed.value = true
  }
}

onMounted(() => {
  void load()
  // Without the list an alarm can still keep the sound it has
  fetchAlarmSounds(props.player.id)
    .then((s) => (sounds.value = s))
    .catch(() => undefined)
})

// Weeks start on Monday in most of the world; the browser knows where they don't
interface WeekLocale extends Intl.Locale {
  getWeekInfo?: () => { firstDay: number }
  weekInfo?: { firstDay: number }
}
const locale = new Intl.Locale(navigator.language) as WeekLocale
const firstDay = ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 1) % 7
const week = Array.from({ length: 7 }, (_, i) => (firstDay + i) % 7)
// 4 January 2026 was a Sunday
const dayName = (day: number, weekday: 'short' | 'long') =>
  new Intl.DateTimeFormat(currentLanguage(), { weekday, timeZone: 'UTC' }).format(Date.UTC(2026, 0, 4 + day))
// 12- or 24-hour as this device writes times, whatever language Squire is in
const clock = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })
const timeLabel = (seconds: number) => clock.format(seconds * 1000)

function daysLabel(alarm: Alarm): string {
  const pattern = dayPattern(alarm.days)
  const days =
    pattern === 'custom'
      ? week.filter((d) => alarm.days.includes(d)).map((d) => dayName(d, 'short')).join(', ')
      : t(`alarms.${pattern}`)
  return alarm.repeat ? days : `${t('alarms.once')} · ${days}`
}

function soundLabel(url: string | null): string {
  if (url === null) return t('alarms.currentQueue')
  return sounds.value.flatMap((g) => g.sounds).find((s) => s.url === url)?.title ?? url
}
const unknownSound = computed(() => {
  const url = draft.value?.url
  return url && !sounds.value.some((g) => g.sounds.some((s) => s.url === url)) ? url : null
})

function add() {
  savedVolume = defaultVolume.value
  draft.value = { enabled: true, time: DEFAULT_TIME, days: [...WEEKDAYS], repeat: true, url: null, volume: defaultVolume.value }
}
function edit(alarm: Alarm) {
  savedVolume = alarm.volume
  draft.value = { ...alarm }
}

// Every change is read back from LMS, which may have adjusted or refused it
async function apply(change: () => Promise<void>, done?: string) {
  busy.value = true
  try {
    await change()
    draft.value = null
    if (done) showToast(done)
  } catch {
    showToast(t('alarms.couldntSave'))
  } finally {
    await load()
    busy.value = false
  }
}

function save() {
  const d = draft.value
  if (d) void apply(() => saveAlarm(props.player.id, d, savedVolume), t('alarms.saved', { time: timeLabel(d.time) }))
}
function toggle(alarm: Alarm) {
  void apply(() => saveAlarm(props.player.id, { ...alarm, enabled: !alarm.enabled }, alarm.volume))
}
function remove(id: string) {
  void apply(() => deleteAlarm(props.player.id, id), t('alarms.deleted'))
}

function toggleDay(day: number) {
  const d = draft.value
  if (d) d.days = d.days.includes(day) ? d.days.filter((x) => x !== day) : [...d.days, day]
}
function onTime(event: Event) {
  const time = fromClock((event.target as HTMLInputElement).value)
  if (time !== null && draft.value) draft.value.time = time
}
function onSound(event: Event) {
  if (draft.value) draft.value.url = (event.target as HTMLSelectElement).value || null
}

const field = 'min-h-11 min-w-0 rounded-xl bg-neutral-800 px-3 text-base outline-none focus:ring-2 focus:ring-accent'
</script>

<template>
  <BottomSheet :label="t('alarms.title')" @close="emit('close')">
    <template #header="{ close }">
      <div class="mx-auto flex w-full max-w-lg items-center gap-2 pt-3 pr-3 pb-2 pl-5">
        <div class="min-w-0 flex-1">
          <h2 class="text-lg font-semibold">
            {{ !draft ? t('alarms.title') : draft.id ? t('alarms.edit') : t('alarms.add') }}
          </h2>
          <p class="truncate text-sm text-neutral-400">{{ props.player.name }}</p>
        </div>
        <template v-if="draft">
          <button
            type="button"
            class="min-h-11 rounded-full px-3 text-sm font-medium text-neutral-300 active:bg-neutral-800"
            @click="draft = null"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="min-h-11 rounded-full px-4 text-sm font-semibold text-accent active:bg-neutral-800 disabled:opacity-40"
            :disabled="busy || !draft.days.length"
            @click="save"
          >
            {{ t('common.save') }}
          </button>
        </template>
        <button
          v-else
          type="button"
          class="min-h-11 rounded-full px-4 text-sm font-semibold text-accent active:bg-neutral-800"
          @click="close()"
        >
          {{ t('common.done') }}
        </button>
      </div>
    </template>

    <form v-if="draft" class="mx-auto flex w-full max-w-lg flex-col gap-4 px-5 pt-2 pb-6" @submit.prevent="save">
      <label class="flex items-center justify-between gap-4">
        <span class="font-medium">{{ t('alarms.time') }}</span>
        <input type="time" required :value="toClock(draft.time)" :class="field" class="tabular-nums" @change="onTime" />
      </label>
      <fieldset>
        <legend class="pb-2 font-medium">{{ t('alarms.days') }}</legend>
        <div class="grid grid-cols-7 gap-1">
          <button
            v-for="d in week"
            :key="d"
            type="button"
            class="min-h-11 rounded-xl text-sm font-medium"
            :class="draft.days.includes(d) ? 'bg-accent text-neutral-950' : 'bg-neutral-800 text-neutral-300'"
            :aria-pressed="draft.days.includes(d)"
            :aria-label="dayName(d, 'long')"
            @click="toggleDay(d)"
          >
            {{ dayName(d, 'short') }}
          </button>
        </div>
      </fieldset>
      <SwitchRow v-model="draft.repeat" :label="t('alarms.repeat')" class="-mx-5 w-auto!" />
      <label class="flex items-center justify-between gap-4">
        <span class="shrink-0 font-medium">{{ t('alarms.sound') }}</span>
        <select :value="draft.url ?? ''" :class="field" @change="onSound">
          <option value="">{{ t('alarms.currentQueue') }}</option>
          <option v-if="unknownSound" :value="unknownSound">{{ unknownSound }}</option>
          <template v-for="g in sounds" :key="g.category">
            <optgroup v-if="g.sounds.some((s) => s.url)" :label="g.category">
              <option v-for="s in g.sounds.filter((x) => x.url)" :key="s.url ?? ''" :value="s.url ?? ''">{{ s.title }}</option>
            </optgroup>
          </template>
        </select>
      </label>
      <div>
        <p class="font-medium" aria-hidden="true">{{ t('alarms.volume') }}</p>
        <VolumeSlider :value="draft.volume" :label="t('alarms.volume')" @set="(v) => draft && (draft.volume = v)" />
      </div>
      <button
        v-if="draft.id"
        type="button"
        class="min-h-12 rounded-xl bg-neutral-800 font-semibold text-red-400 active:bg-neutral-700 disabled:opacity-40"
        :disabled="busy"
        @click="draft.id && remove(draft.id)"
      >
        {{ t('alarms.delete') }}
      </button>
    </form>

    <div v-else class="mx-auto w-full max-w-lg pb-6">
      <p v-if="failed" class="flex items-center justify-center gap-3 p-6 text-sm text-neutral-400">
        {{ t('alarms.couldntLoad') }}
        <button type="button" class="min-h-11 rounded-full bg-neutral-800 px-4 text-neutral-100" @click="load">
          {{ t('common.retry') }}
        </button>
      </p>
      <p v-else-if="!alarms" class="p-6 text-center text-neutral-400">{{ t('common.loading') }}</p>
      <template v-else>
        <SwitchRow
          v-if="alarms.length"
          :model-value="alarmsOn"
          :label="t('alarms.enableAll')"
          :hint="t('alarms.enableAllHint')"
          @update:model-value="(on) => apply(() => setAlarmsOn(props.player.id, on))"
        />
        <ul class="divide-y divide-neutral-800" :class="{ 'opacity-50': !alarmsOn }">
          <li v-for="a in alarms" :key="a.id" class="flex items-center gap-3 pr-5">
            <button
              type="button"
              class="min-w-0 flex-1 py-3 pl-5 text-left active:bg-neutral-800"
              :aria-label="`${t('alarms.editAt', { time: timeLabel(a.time) })}, ${daysLabel(a)}`"
              @click="edit(a)"
            >
              <span class="block text-2xl tabular-nums" :class="a.enabled ? '' : 'text-neutral-400'">{{ timeLabel(a.time) }}</span>
              <span class="block truncate text-sm text-neutral-400">{{ daysLabel(a) }} · {{ soundLabel(a.url) }}</span>
            </button>
            <button
              type="button"
              role="switch"
              :aria-checked="a.enabled"
              :aria-label="t('alarms.enable', { time: timeLabel(a.time) })"
              :disabled="busy"
              class="grid min-h-11 shrink-0 place-items-center"
              @click="toggle(a)"
            >
              <SwitchTrack :on="a.enabled" />
            </button>
          </li>
        </ul>
        <p v-if="!alarms.length" class="px-5 py-6 text-center text-neutral-400">{{ t('alarms.none', { room: props.player.name }) }}</p>
        <div class="px-5 pt-4">
          <button
            type="button"
            class="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-accent font-semibold text-neutral-950 active:opacity-80"
            @click="add"
          >
            <Icon name="alarm" class="size-5" /> {{ t('alarms.add') }}
          </button>
          <p class="pt-3 text-center text-sm text-neutral-400">{{ t('alarms.hint', { room: props.player.name }) }}</p>
        </div>
      </template>
    </div>
  </BottomSheet>
</template>
