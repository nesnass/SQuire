export interface LyricLine {
  // Seconds into the song; null when the lyrics came without timings
  at: number | null
  text: string
}

const STAMP = /\[(\d+):(\d{1,2}(?:[.:]\d+)?)\]/g
// Two lines are the least that can be followed; a lone stamp is more likely a stray
const MIN_TIMED = 2

// Reads LRC, where each line starts with one or more [mm:ss.xx], and plain text as it is
export function parseLyrics(text: string): LyricLine[] {
  const lines = text.replace(/\r\n?/g, '\n').trim().split('\n')
  const timed = lines.flatMap((line) => {
    const words = line.replace(STAMP, '').replace(/<\d+:[\d.:]+>/g, '').trim()
    return [...line.matchAll(STAMP)].map(([, m, s]) => ({ at: Number(m) * 60 + Number(s.replace(':', '.')), text: words }))
  })
  if (timed.length < MIN_TIMED) return lines.map((line) => ({ at: null, text: line.replace(STAMP, '').trim() }))
  return timed.sort((a, b) => a.at - b.at)
}

// The line being sung at `position`, or -1 before the first and for lyrics without timings
export function currentLine(lines: LyricLine[], position: number): number {
  let current = -1
  for (const [i, line] of lines.entries()) {
    if (line.at === null || line.at > position) break
    current = i
  }
  return current
}
