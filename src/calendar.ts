import {
  JulianDate,
  TimeStandard,
} from 'cesium'

// --------------------------------------------------
// CALENDAR
// --------------------------------------------------
//
// JavaScript's Date and Cesium's own conversions use the proleptic Gregorian
// calendar and misread years 0-99, which is fine for the present day but wrong
// for history: historians quote dates before 15 October 1582 in the Julian
// calendar. These helpers follow that convention (Meeus, Astronomical
// Algorithms, ch. 7) and use astronomical year numbering, where 1 BC is year 0
// and 2 BC is year -1.

export type CalendarSystem =
  | 'julian'
  | 'gregorian'

export type CalendarDate = {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  second: number
}

// Julian day of 1582-10-15 00:00 UTC, the first Gregorian day.
export const GREGORIAN_REFORM_JULIAN_DAY = 2_299_160.5

export function getDefaultCalendar(
  year: number,
  month: number,
  day: number
): CalendarSystem {
  if (year !== 1582) {
    return year < 1582
      ? 'julian'
      : 'gregorian'
  }

  if (month !== 10) {
    return month < 10
      ? 'julian'
      : 'gregorian'
  }

  return day < 15
    ? 'julian'
    : 'gregorian'
}

// Day count (with fraction) for a calendar date and time of day in UTC.
export function calendarToJulianDay(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  calendar: CalendarSystem =
    getDefaultCalendar(year, month, day)
): number {
  let y = year
  let m = month

  if (m <= 2) {
    y -= 1
    m += 12
  }

  let b = 0

  if (calendar === 'gregorian') {
    const a =
      Math.floor(y / 100)

    b =
      2 -
      a +
      Math.floor(a / 4)
  }

  const dayFraction =
    (
      hour +
      minute / 60 +
      second / 3600
    ) / 24

  return (
    Math.floor(365.25 * (y + 4716)) +
    Math.floor(30.6001 * (m + 1)) +
    day +
    dayFraction +
    b -
    1524.5
  )
}

// Inverse of calendarToJulianDay. Days before the reform come back in the
// Julian calendar, later days in the Gregorian.
export function julianDayToCalendar(
  julianDay: number
): CalendarDate {
  // Round to the nearest second first, so 23:59:59.9996 doesn't print as
  // 23:59:60 and roll the date over by hand.
  const shifted =
    Math.round(
      (julianDay + 0.5) * 86_400
    ) / 86_400

  const z =
    Math.floor(shifted)

  const f =
    shifted - z

  let a = z

  if (z >= 2_299_161) {
    const alpha =
      Math.floor(
        (z - 1_867_216.25) / 36_524.25
      )

    a =
      z +
      1 +
      alpha -
      Math.floor(alpha / 4)
  }

  const b = a + 1524
  const c = Math.floor((b - 122.1) / 365.25)
  const d = Math.floor(365.25 * c)
  const e = Math.floor((b - d) / 30.6001)

  const day =
    b -
    d -
    Math.floor(30.6001 * e)

  const month =
    e < 14
      ? e - 1
      : e - 13

  const year =
    month > 2
      ? c - 4716
      : c - 4715

  const totalSeconds =
    Math.round(f * 86_400)

  return {
    year,
    month,
    day,
    hour: Math.floor(totalSeconds / 3600),
    minute: Math.floor((totalSeconds % 3600) / 60),
    second: totalSeconds % 60,
  }
}

export function julianDateFromJulianDay(
  julianDay: number
): JulianDate {
  return new JulianDate(
    julianDay,
    0,
    TimeStandard.UTC
  )
}

// Cesium keeps time in TAI internally; take the leap seconds back off to get
// the UTC day count the calendar maths expects.
export function julianDayFromJulianDate(
  time: JulianDate
): number {
  return (
    time.dayNumber +
    (
      time.secondsOfDay -
      JulianDate.computeTaiMinusUtc(time)
    ) / 86_400
  )
}

export function calendarDateFromJulianDate(
  time: JulianDate
): CalendarDate {
  return julianDayToCalendar(
    julianDayFromJulianDate(time)
  )
}

// 1 BC is year 0. Years after AD 999 need no era label.
export function formatYear(
  year: number
): string {
  if (year <= 0) {
    return `${1 - year} BC`
  }

  if (year < 1000) {
    return `AD ${year}`
  }

  return `${year}`
}

export const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]
