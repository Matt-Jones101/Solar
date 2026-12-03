import eventsFile from '../public/historical-events.json'
import { describe, expect, it } from 'vitest'
import { calendarToJulianDay } from '../src/calendar'
import {
  findCrossedEvents,
  formatEventDate,
  getEventJulianDay,
  type HistoricalEvent,
  validateHistoricalEvent,
} from '../src/historicalEvents'

const events = eventsFile as HistoricalEvent[]

const base: HistoricalEvent = {
  id: 'x',
  title: 'X',
  year: 1066,
  era: 'AD',
  month: 10,
  day: 14,
  latitude: 50.9,
  longitude: 0,
  place: '',
  description: '',
}

describe('historical events file', () => {
  it('has 100 valid events with unique ids', () => {
    expect(events).toHaveLength(100)
    expect(new Set(events.map(event => event.id)).size).toBe(events.length)
    for (const event of events) {
      expect(validateHistoricalEvent(event), event.title).toBeUndefined()
      expect(Number.isFinite(getEventJulianDay(event))).toBe(true)
    }
  })
})

describe('event dates', () => {
  it('puts an event without a time at local noon', () => {
    expect(getEventJulianDay(base)).toBeCloseTo(calendarToJulianDay(1066, 10, 14, 12), 6)
    // 90 deg east: noon comes six hours before Greenwich noon.
    expect(getEventJulianDay({ ...base, longitude: 90 }))
      .toBeCloseTo(calendarToJulianDay(1066, 10, 14, 6), 6)
  })

  it('uses the time given in UTC', () => {
    expect(getEventJulianDay({ ...base, timeUtc: '09:30' }))
      .toBeCloseTo(calendarToJulianDay(1066, 10, 14, 9, 30), 6)
  })

  it('counts BC years with no year zero', () => {
    const bc = { ...base, year: 1, era: 'BC' as const, month: 12, day: 31 }
    const ad = { ...base, year: 1, era: 'AD' as const, month: 1, day: 1 }
    expect(getEventJulianDay(ad) - getEventJulianDay(bc)).toBeCloseTo(1, 6)
    expect(formatEventDate({ ...base, year: 490, era: 'BC', month: undefined, day: undefined, approximate: true }))
      .toBe('c. 490 BC')
  })

  it('honours an old-style date', () => {
    const fire = { ...base, year: 1666, month: 9, day: 2 }
    expect(getEventJulianDay({ ...fire, calendar: 'julian' }) - getEventJulianDay(fire)).toBeCloseTo(10, 6)
  })
})

describe('findCrossedEvents', () => {
  const a = { ...base, id: 'a', day: 10 }
  const b = { ...base, id: 'b', day: 20 }
  const dayA = getEventJulianDay(a)
  const dayB = getEventJulianDay(b)

  it('finds events passed going forwards, in order', () => {
    expect(findCrossedEvents([b, a], dayA - 1, dayB + 1).map(e => e.id)).toEqual(['a', 'b'])
  })

  it('finds events passed going backwards, in order', () => {
    expect(findCrossedEvents([a, b], dayB + 1, dayA - 1).map(e => e.id)).toEqual(['b', 'a'])
  })

  it('pings an event once when a step lands exactly on it', () => {
    expect(findCrossedEvents([a], dayA - 1, dayA)).toHaveLength(1)
    expect(findCrossedEvents([a], dayA, dayA + 1)).toHaveLength(0)
  })
})
