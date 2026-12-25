// Where the current track ends up after a move, so the highlight follows it before LMS confirms
export function movedIndex(current: number, from: number, to: number): number {
  if (current === from) return to
  if (from < current && to >= current) return current - 1
  if (from > current && to <= current) return current + 1
  return current
}

// Stable keys for lists that can hold the same item twice: the id plus which occurrence of it this is
export function occurrenceKeys(ids: (string | number)[]): string[] {
  const seen = new Map<string | number, number>()
  return ids.map((id) => {
    const n = seen.get(id) ?? 0
    seen.set(id, n + 1)
    return `${id}:${n}`
  })
}

// Positions of every repeat of an earlier id, last first so deleting them in turn leaves the rest in place
export function duplicateIndices(ids: (string | number)[]): number[] {
  const seen = new Set<string | number>()
  const repeats: number[] = []
  ids.forEach((id, i) => (seen.has(id) ? repeats.unshift(i) : seen.add(id)))
  return repeats
}

// Single moves, in order, that put the chosen rows straight after the playing one, keeping their order.
// The playing row itself stays where it is
export function playNextMoves(current: number, indices: number[]): [from: number, to: number][] {
  const moves: [number, number][] = []
  let playing = current
  let rows = indices.filter((i) => i !== current).sort((a, b) => a - b)
  rows.forEach((_, k) => {
    const from = rows[k]
    // Taking a row from before the playing one shifts that one up
    const to = playing + k + (from > playing ? 1 : 0)
    if (from === to) return
    moves.push([from, to])
    playing = movedIndex(playing, from, to)
    rows = rows.map((i) => movedIndex(i, from, to))
  })
  return moves
}
