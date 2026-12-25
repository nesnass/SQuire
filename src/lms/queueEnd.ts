import { lmsCommand, lmsQuery } from './client'

// What LMS's Don't Stop The Music plugin plays once a queue runs out. Installed plugins add their own choices,
// and LMS names them in its own language
const PREF = 'plugin.dontstopthemusic:provider'

export interface QueueEndChoice {
  label: string
  // 0 stops at the end
  value: string | number
  selected: boolean
}

interface SettingItem {
  text: string
  radio?: number
  actions?: { do?: { cmd?: (string | number)[] } }
}

export function parseChoices(items: SettingItem[]): QueueEndChoice[] {
  return items.flatMap((item) => {
    const cmd = item.actions?.do?.cmd
    return cmd?.[1] === PREF && cmd[2] !== undefined ? [{ label: item.text, value: cmd[2], selected: item.radio === 1 }] : []
  })
}

let available: Promise<boolean> | null = null
export function canContinueQueue(): Promise<boolean> {
  available ??= lmsQuery<{ _can?: number }>('', ['can', 'dontstopthemusicsetting', '?'])
    .then((res) => res._can === 1)
    .catch(() => {
      available = null
      return false
    })
  return available
}

export async function fetchQueueEndChoices(playerId: string): Promise<QueueEndChoice[]> {
  const res = await lmsQuery<{ item_loop?: SettingItem[] }>(playerId, ['dontstopthemusicsetting', 0, 100])
  return parseChoices(res.item_loop ?? [])
}

// LMS reads this from whichever player leads the sync group, so every member gets it
export async function setQueueEnd(playerIds: string[], value: string | number): Promise<void> {
  await Promise.all(playerIds.map((id) => lmsCommand(id, ['playerpref', PREF, value])))
}
