import { describe, expect, it } from 'vitest'
import { alarmCommand, dayPattern, fromClock, groupSounds, parseAlarm, toClock } from './alarms'

const row = { id: 'a1', dow: '1,2', enabled: '1', repeat: 0, time: '27000', volume: '40', url: 'CURRENT_PLAYLIST' }

describe('parseAlarm', () => {
  it('reads the mix of strings and numbers LMS sends', () => {
    expect(parseAlarm(row)).toEqual({ id: 'a1', days: [1, 2], enabled: true, repeat: false, time: 27000, volume: 40, url: null })
  })
  it('reads a single day sent as a number', () => {
    expect(parseAlarm({ ...row, dow: 0 }).days).toEqual([0])
  })
})

describe('alarmCommand', () => {
  const alarm = parseAlarm(row)
  it('leaves out an unchanged volume, so the alarm keeps following the default', () => {
    expect(alarmCommand(alarm, 40)).toEqual(['alarm', 'update', 'id:a1', 'enabled:1', 'time:27000', 'dow:1,2', 'repeat:0', 'url:0'])
  })
  it('adds one with its own volume and sound', () => {
    const { id: _, ...draft } = alarm
    expect(alarmCommand({ ...draft, days: [6, 0], url: 'randomplay://track', volume: 25 }, 40)).toEqual([
      'alarm', 'add', 'enabled:1', 'time:27000', 'dow:0,6', 'repeat:0', 'url:randomplay://track', 'volume:25',
    ])
  })
})

describe('dayPattern', () => {
  it('names the common sets whatever order they were picked in', () => {
    expect(dayPattern([5, 1, 3, 2, 4])).toBe('weekdays')
    expect(dayPattern([6, 0])).toBe('weekends')
    expect(dayPattern([0, 1, 2, 3, 4, 5, 6])).toBe('everyDay')
    expect(dayPattern([1])).toBe('custom')
  })
})

describe('clock', () => {
  it('converts both ways', () => {
    expect(toClock(7 * 3600 + 5 * 60)).toBe('07:05')
    expect(fromClock('07:05')).toBe(25500)
    expect(fromClock('')).toBeNull()
  })
})

describe('groupSounds', () => {
  it('keeps the order LMS lists them in', () => {
    const s = (title: string, category: string) => ({ title, category, url: title })
    expect(groupSounds([s('a', 'X'), s('b', 'Y'), s('c', 'X')]).map((g) => [g.category, g.sounds.length])).toEqual([['X', 2], ['Y', 1]])
  })
})
