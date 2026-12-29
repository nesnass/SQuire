import { ref } from 'vue'
import { lmsCommand, lmsQuery } from './client'

interface ScanResponse {
  rescan?: string | number
  // In the server's language
  progressname?: string
  progressdone?: string | number
  progresstotal?: string | number
  lastscan?: string | number
}

export interface Scan {
  running: boolean
  step?: string
  // 0 to 1, when LMS knows how much there is to do
  part?: number
  // Null when LMS has never scanned, or is scanning now
  last: Date | null
}

export function parseScan(res: ScanResponse): Scan {
  const total = Number(res.progresstotal ?? 0)
  return {
    running: Number(res.rescan ?? 0) === 1,
    step: res.progressname || undefined,
    part: total > 0 ? Math.min(1, Number(res.progressdone ?? 0) / total) : undefined,
    last: Number(res.lastscan ?? 0) > 0 ? new Date(Number(res.lastscan) * 1000) : null,
  }
}

const POLL_MS = 2000
// LMS hands the work to a separate program, which takes a moment to show up as running
const START_MS = 15000

export const scan = ref<Scan | null>(null)
// Goes up when a scan that was watched here ends, for lists that may now be out of date
export const scansFinished = ref(0)
let following = false

export async function refreshScan(): Promise<void> {
  scan.value = parseScan(await lmsQuery<ScanResponse>('', ['serverstatus', 0, 0]))
  if (scan.value.running) void follow()
}

// Looks for new, changed and removed files, as opposed to clearing the library and starting over
export async function startScan(): Promise<void> {
  const before = scan.value?.last?.getTime()
  await lmsCommand('', ['rescan'])
  scan.value = { running: true, last: scan.value?.last ?? null }
  void follow(before, Date.now() + START_MS)
}

// Goes on after Settings is closed, until the scan is over
async function follow(before?: number, startBy = 0) {
  if (following) return
  following = true
  let seen = startBy === 0
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
    let now: Scan
    try {
      now = parseScan(await lmsQuery<ScanResponse>('', ['serverstatus', 0, 0]))
    } catch {
      // Out of reach for now; the scan carries on without us
      continue
    }
    seen ||= now.running || now.last?.getTime() !== before
    if (!now.running && !seen && Date.now() < startBy) continue
    scan.value = now
    if (now.running) continue
    following = false
    if (seen) scansFinished.value++
    return
  }
}
