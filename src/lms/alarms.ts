import { lmsCommand, lmsQuery } from './client'
import type { LmsCommand } from './types'

export interface Alarm {
  id: string
  enabled: boolean
  // Seconds after midnight, in the server's time zone
  time: number
  // 0 is Sunday
  days: number[]
  // Off means it sounds once, on the next of its days, and then switches itself off
  repeat: boolean
  // Null plays the room's current queue
  url: string | null
  volume: number
}

export type AlarmDraft = Omit<Alarm, 'id'> & { id?: string }

export interface AlarmSound {
  title: string
  url: string | null
}

export interface AlarmSounds {
  category: string
  sounds: AlarmSound[]
}

export interface AlarmRow {
  id: string
  dow: string | number
  enabled: string | number
  repeat: string | number
  time: string | number
  volume: string | number
  url: string
}

const CURRENT = 'CURRENT_PLAYLIST'
const DEFAULT_VOLUME = 50

export function parseAlarm(row: AlarmRow): Alarm {
  return {
    id: row.id,
    enabled: Number(row.enabled) === 1,
    time: Number(row.time),
    days: String(row.dow).split(',').filter(Boolean).map(Number),
    repeat: Number(row.repeat) === 1,
    url: row.url === CURRENT ? null : row.url,
    volume: Number(row.volume),
  }
}

// An alarm that hasn't had its own volume set follows the player's default, so the volume is sent only when changed
export function alarmCommand(draft: AlarmDraft, savedVolume: number): LmsCommand {
  return [
    'alarm',
    ...(draft.id ? ['update', `id:${draft.id}`] : ['add']),
    `enabled:${draft.enabled ? 1 : 0}`,
    `time:${draft.time}`,
    `dow:${[...draft.days].sort().join(',')}`,
    `repeat:${draft.repeat ? 1 : 0}`,
    `url:${draft.url ?? 0}`,
    ...(draft.volume === savedVolume ? [] : [`volume:${draft.volume}`]),
  ]
}

export async function fetchAlarms(playerId: string): Promise<Alarm[]> {
  const res = await lmsQuery<{ alarms_loop?: AlarmRow[] }>(playerId, ['alarms', 0, 100, 'filter:all'])
  return (res.alarms_loop ?? []).map(parseAlarm).sort((a, b) => a.time - b.time)
}

// LMS answers a rejected alarm with an empty result, not an error
export async function saveAlarm(playerId: string, draft: AlarmDraft, savedVolume: number): Promise<void> {
  const res = await lmsQuery<{ id?: string }>(playerId, alarmCommand(draft, savedVolume))
  if (!res.id) throw new Error('LMS rejected the alarm')
}

export function deleteAlarm(playerId: string, id: string): Promise<void> {
  return lmsCommand(playerId, ['alarm', 'delete', `id:${id}`])
}

// The player's master switch: off keeps every alarm but none sounds
export async function fetchAlarmsOn(playerId: string): Promise<boolean> {
  const res = await lmsQuery<{ _p2: string | number | null }>(playerId, ['playerpref', 'alarmsEnabled', '?'])
  return Number(res._p2) === 1
}

export function setAlarmsOn(playerId: string, on: boolean): Promise<void> {
  return lmsCommand(playerId, ['alarm', on ? 'enableall' : 'disableall'])
}

export async function fetchDefaultVolume(playerId: string): Promise<number> {
  const res = await lmsQuery<{ _p2: string | number | null }>(playerId, ['playerpref', 'alarmDefaultVolume', '?'])
  return Number(res._p2 ?? DEFAULT_VOLUME)
}

export function groupSounds(rows: { title: string; url: string | null; category: string }[]): AlarmSounds[] {
  const groups = new Map<string, AlarmSound[]>()
  for (const { title, url, category } of rows) groups.set(category, [...(groups.get(category) ?? []), { title, url }])
  return [...groups].map(([category, sounds]) => ({ category, sounds }))
}

export async function fetchAlarmSounds(playerId: string): Promise<AlarmSounds[]> {
  const res = await lmsQuery<{ item_loop?: { title: string; url: string | null; category: string }[] }>(playerId, [
    'alarm',
    'playlists',
    0,
    1000,
  ])
  return groupSounds(res.item_loop ?? [])
}

export type DayPattern = 'everyDay' | 'weekdays' | 'weekends' | 'custom'

export function dayPattern(days: number[]): DayPattern {
  const key = [...days].sort().join('')
  if (key === '0123456') return 'everyDay'
  if (key === '12345') return 'weekdays'
  return key === '06' ? 'weekends' : 'custom'
}

export function toClock(seconds: number): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor((seconds % 3600) / 60))}`
}

export function fromClock(clock: string): number | null {
  const match = /^(\d{2}):(\d{2})/.exec(clock)
  return match ? Number(match[1]) * 3600 + Number(match[2]) * 60 : null
}
