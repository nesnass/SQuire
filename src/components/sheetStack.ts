// Tracks open sheets so Escape only closes the topmost one
const stack: symbol[] = []

// Drags a sheet down from its content; `end` closes it when pulled far or fast enough
export interface SheetPull {
  by(y: number): void
  end(speed: number): void
  cancel(): void
}

export function pushSheet(): symbol {
  const id = Symbol('sheet')
  stack.push(id)
  return id
}

export function popSheet(id: symbol): void {
  const i = stack.indexOf(id)
  if (i >= 0) stack.splice(i, 1)
}

export function anySheetOpen(): boolean {
  return stack.length > 0
}

export function isTopSheet(id: symbol): boolean {
  return stack[stack.length - 1] === id
}
