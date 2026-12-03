import { describe, expect, it } from 'vitest'
import { JulianDate } from 'cesium'
import {
  calendarToJulianDay,
  formatYear,
  julianDateFromJulianDay,
  julianDayFromJulianDate,
  julianDayToCalendar,
} from '../src/calendar'

describe('calendar', () => {
  // Reference values from Meeus, Astronomical Algorithms, ch. 7.
  it.each([
    [2000, 1, 1.5, 2_451_545.0],
    [1987, 1, 27.0, 2_446_822.5],
    [1957, 10, 4.81, 2_436_116.31],
    [333, 1, 27.5, 1_842_713.0],
    [-1000, 7, 12.5, 1_356_001.0],
    [-4712, 1, 1.5, 0.0],
  ])('%i-%i-%f is JD %f', (year, month, day, jd) => {
    expect(calendarToJulianDay(year, month, day)).toBeCloseTo(jd, 6)
  })

  it('skips ten days at the Gregorian reform', () => {
    expect(calendarToJulianDay(1582, 10, 15) - calendarToJulianDay(1582, 10, 4)).toBe(1)
  })

  it.each([
    [-490, 9, 12, 6, 0, 0],
    [1066, 10, 14, 9, 30, 0],
    [1582, 10, 4, 23, 59, 59],
    [1582, 10, 15, 0, 0, 0],
    [1969, 7, 20, 20, 17, 40],
    [0, 2, 29, 12, 0, 0],
  ])('round-trips %i-%i-%i %i:%i:%i', (year, month, day, hour, minute, second) => {
    const jd = calendarToJulianDay(year, month, day, hour, minute, second)
    expect(julianDayToCalendar(jd)).toEqual({ year, month, day, hour, minute, second })
  })

  it('round-trips through Cesium JulianDate in UTC', () => {
    for (const jd of [1_000_000.25, 2_299_160.5, 2_451_545.0, 2_460_000.75]) {
      expect(julianDayFromJulianDate(julianDateFromJulianDay(jd))).toBeCloseTo(jd, 8)
    }
    const apollo = JulianDate.fromIso8601('1969-07-20T20:17:40Z')
    expect(julianDayToCalendar(julianDayFromJulianDate(apollo)))
      .toEqual({ year: 1969, month: 7, day: 20, hour: 20, minute: 17, second: 40 })
  })

  it('labels eras', () => {
    expect(formatYear(0)).toBe('1 BC')
    expect(formatYear(-489)).toBe('490 BC')
    expect(formatYear(79)).toBe('AD 79')
    expect(formatYear(1066)).toBe('1066')
  })
})
