import {
  type CalendarSystem,
  calendarToJulianDay,
  formatYear,
  getDefaultCalendar,
  MONTH_NAMES,
} from './calendar'

// --------------------------------------------------
// HISTORICAL EVENTS
// --------------------------------------------------
//
// Events live in public/historical-events.json so they are saved in the repo.
// The dev server accepts edits from the events dialog and writes them back to
// that file (see vite.config.ts). A built copy of the site can't write files,
// so the dialog offers a download instead.

export type HistoricalEvent = {
  id: string
  title: string
  // Counting years the usual way: 490 with era BC is 490 BC.
  year: number
  era: 'BC' | 'AD'
  // Leave month or day out when only the year (or month) is known.
  month?: number
  day?: number
  // UTC time of day as HH:MM. Without it the event sits at local noon.
  timeUtc?: string
  // Dates before 15 Oct 1582 default to the Julian calendar, later ones to
  // the Gregorian. Set this for places that switched late, such as Britain
  // (1752) or Russia (1918), when quoting an old-style date.
  calendar?: CalendarSystem
  approximate?: boolean
  latitude: number
  longitude: number
  place: string
  description: string
}

export const HISTORICAL_EVENTS_URL =
  '/historical-events.json'

export const HISTORICAL_EVENTS_SAVE_URL =
  '/api/historical-events'

export function getAstronomicalYear(
  event: Pick<HistoricalEvent, 'year' | 'era'>
): number {
  return event.era === 'BC'
    ? 1 - event.year
    : event.year
}

function parseTimeUtc(
  value: string | undefined
): [number, number] | undefined {
  const match =
    value?.match(/^(\d{1,2}):(\d{2})$/)

  if (!match) {
    return undefined
  }

  return [
    Number(match[1]),
    Number(match[2]),
  ]
}

// Unknown month and day sit mid-way through the year or month, so an event
// known only by its year pings around 1 July.
export function getEventJulianDay(
  event: HistoricalEvent
): number {
  const year =
    getAstronomicalYear(event)

  const month =
    event.month ?? 7

  const day =
    event.day ??
    (event.month ? 15 : 1)

  const calendar =
    event.calendar ??
    getDefaultCalendar(year, month, day)

  const time =
    parseTimeUtc(event.timeUtc)

  const [hour, minute] =
    time ?? [
      // Local mean noon: 12:00 at Greenwich, earlier further east.
      12 - event.longitude / 15,
      0,
    ]

  return calendarToJulianDay(
    year,
    month,
    day,
    hour,
    minute,
    0,
    calendar
  )
}

export function formatEventDate(
  event: HistoricalEvent
): string {
  const year =
    formatYear(
      getAstronomicalYear(event)
    )

  const parts: string[] = []

  if (event.day && event.month) {
    parts.push(`${event.day}`)
  }

  if (event.month) {
    parts.push(MONTH_NAMES[event.month - 1])
  }

  parts.push(year)

  const text =
    parts.join(' ')

  return event.approximate
    ? `c. ${text}`
    : text
}

export function validateHistoricalEvent(
  event: HistoricalEvent
): string | undefined {
  if (!event.title.trim()) {
    return 'Give the event a title.'
  }

  if (
    !Number.isInteger(event.year) ||
    event.year < 1
  ) {
    return 'The year must be a whole number of 1 or more. Use the era for BC.'
  }

  if (
    event.month !== undefined &&
    (
      !Number.isInteger(event.month) ||
      event.month < 1 ||
      event.month > 12
    )
  ) {
    return 'The month must be 1 to 12.'
  }

  if (event.day !== undefined) {
    if (event.month === undefined) {
      return 'A day needs a month.'
    }

    if (
      !Number.isInteger(event.day) ||
      event.day < 1 ||
      event.day > 31
    ) {
      return 'The day must be 1 to 31.'
    }
  }

  if (
    event.timeUtc &&
    !parseTimeUtc(event.timeUtc)
  ) {
    return 'Write the time as HH:MM in UTC.'
  }

  if (
    !Number.isFinite(event.latitude) ||
    Math.abs(event.latitude) > 90
  ) {
    return 'Latitude must be between -90 and 90.'
  }

  if (
    !Number.isFinite(event.longitude) ||
    Math.abs(event.longitude) > 180
  ) {
    return 'Longitude must be between -180 and 180.'
  }

  return undefined
}

export function sortHistoricalEvents(
  events: HistoricalEvent[]
): HistoricalEvent[] {
  return [...events].sort(
    (a, b) =>
      getEventJulianDay(a) -
      getEventJulianDay(b)
  )
}

// Events whose moment lies between two clock readings, in the order the
// clock met them. Works whether time runs forwards or backwards.
export function findCrossedEvents(
  events: HistoricalEvent[],
  previousJulianDay: number,
  currentJulianDay: number
): HistoricalEvent[] {
  if (previousJulianDay === currentJulianDay) {
    return []
  }

  const forwards =
    currentJulianDay > previousJulianDay

  const low =
    Math.min(previousJulianDay, currentJulianDay)

  const high =
    Math.max(previousJulianDay, currentJulianDay)

  const crossed =
    events.filter(event => {
      const day =
        getEventJulianDay(event)

      // Include the end the clock moved to, not the one it left, so an
      // event is met once however the steps fall.
      return forwards
        ? day > low && day <= high
        : day >= low && day < high
    })

  const sorted =
    sortHistoricalEvents(crossed)

  return forwards
    ? sorted
    : sorted.reverse()
}

export function createEventId(
  title: string
): string {
  const slug =
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40)

  return `${slug || 'event'}-${Date.now().toString(36)}`
}

export async function loadHistoricalEvents(): Promise<HistoricalEvent[]> {
  const response =
    await fetch(
      HISTORICAL_EVENTS_URL,
      { cache: 'no-store' }
    )

  if (!response.ok) {
    throw new Error(
      `Couldn't load events (${response.status})`
    )
  }

  const events =
    await response.json() as HistoricalEvent[]

  return sortHistoricalEvents(events)
}

// Returns true when the dev server saved the file. A built site has no save
// endpoint, so the caller falls back to a download.
export async function saveHistoricalEvents(
  events: HistoricalEvent[]
): Promise<boolean> {
  try {
    const response =
      await fetch(
        HISTORICAL_EVENTS_SAVE_URL,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(
            sortHistoricalEvents(events)
          ),
        }
      )

    return response.ok
  } catch {
    return false
  }
}

export function downloadHistoricalEvents(
  events: HistoricalEvent[]
) {
  const blob =
    new Blob(
      [
        JSON.stringify(
          sortHistoricalEvents(events),
          null,
          2
        ) + '\n',
      ],
      { type: 'application/json' }
    )

  const link =
    document.createElement('a')

  link.href =
    URL.createObjectURL(blob)

  link.download =
    'historical-events.json'

  link.click()

  URL.revokeObjectURL(link.href)
}
