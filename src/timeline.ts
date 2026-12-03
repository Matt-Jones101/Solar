import {
  ClockRange,
  JulianDate,
} from 'cesium'
import {
  viewer,
} from './viewer'
import {
  calendarDateFromJulianDate,
  calendarToJulianDay,
  formatYear,
  julianDateFromJulianDay,
  julianDayFromJulianDate,
  julianDayToCalendar,
} from './calendar'

// --------------------------------------------------
// TIME
// --------------------------------------------------

export const now = JulianDate.now()

viewer.clock.currentTime = JulianDate.clone(now)

// Start paused.
viewer.clock.shouldAnimate = false

// When playing:
// 1 real second = 1 simulated day.
viewer.clock.multiplier = 86_400

viewer.clock.clockRange = ClockRange.UNBOUNDED

window.addEventListener(
  'keydown',
  (event) => {
    if (event.key !== 'Escape') {
      return
    }

    viewer.clock.shouldAnimate =
      false
    event.preventDefault()
  }
)

export const timelineStart = JulianDate.addDays(now, -365, new JulianDate())
export const timelineEnd = JulianDate.addDays(now, 365, new JulianDate())

viewer.clock.startTime = JulianDate.clone(timelineStart)
viewer.clock.stopTime = JulianDate.clone(timelineEnd)


// --------------------------------------------------
// TIMELINE
// --------------------------------------------------

export type TimelineTickUnit =
  | 'year'
  | 'month'
  | 'day'
  | 'hour'
  | 'minute'
  | 'second'

export type TimelineTickLevel = {
  unit: TimelineTickUnit
  step: number
  approxSeconds: number
}

export type TimelineRenderState = {
  startTime: number
  startJulian: JulianDate
  epochJulian: JulianDate
  duration: number
  timeBarWidth: number
  getAlpha: (time: number) => number
  y?: number
}

export type TimelineInternals = {
  _context: CanvasRenderingContext2D
  _endJulian: JulianDate
  _epochJulian?: JulianDate
  _highlightRanges: Array<{
    render: (renderState: TimelineRenderState) => string
  }>
  _lastXPos?: number
  _mainTicSpan: number
  _makeTics: () => void
  _needleEle: HTMLElement
  _rulerEle: HTMLElement
  _scrubElement?: ChildNode | null
  _scrubJulian: JulianDate
  _solarTimelineLevel?: TimelineTickLevel
  _startJulian: JulianDate
  _timeBarEle: HTMLElement
  _timeBarSecondsSpan: number
  _topDiv: HTMLElement
  _trackList: Array<{
    height: number
    render: (
      context: CanvasRenderingContext2D,
      renderState: TimelineRenderState
    ) => void
  }>
  _trackListEle: HTMLCanvasElement
  makeLabel: (time: JulianDate) => string
  smallestTicInPixels: number
  zoomTo: (
    start: JulianDate,
    end: JulianDate
  ) => void
}

// Closest allowed timeline zoom:
// 1 hour.
export const TIMELINE_MIN_SPAN_SECONDS = 60 * 60

// Furthest allowed timeline zoom:
// 12,000 years, enough to see all of recorded history at once.
export const TIMELINE_MAX_SPAN_SECONDS = 12_000 * 365 * 86_400

export const TIMELINE_MONTH_NAMES = [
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

export const SECONDS_PER_MINUTE = 60
export const SECONDS_PER_HOUR = 60 * SECONDS_PER_MINUTE
export const SECONDS_PER_DAY = 24 * SECONDS_PER_HOUR
export const SECONDS_PER_YEAR = 365.2425 * SECONDS_PER_DAY

export const TIMELINE_TICK_LEVELS: TimelineTickLevel[] = [
  { unit: 'second', step: 1, approxSeconds: 1 },
  { unit: 'second', step: 5, approxSeconds: 5 },
  { unit: 'second', step: 15, approxSeconds: 15 },
  { unit: 'second', step: 30, approxSeconds: 30 },
  { unit: 'minute', step: 1, approxSeconds: SECONDS_PER_MINUTE },
  { unit: 'minute', step: 5, approxSeconds: 5 * SECONDS_PER_MINUTE },
  { unit: 'minute', step: 10, approxSeconds: 10 * SECONDS_PER_MINUTE },
  { unit: 'minute', step: 15, approxSeconds: 15 * SECONDS_PER_MINUTE },
  { unit: 'minute', step: 30, approxSeconds: 30 * SECONDS_PER_MINUTE },
  { unit: 'hour', step: 1, approxSeconds: SECONDS_PER_HOUR },
  { unit: 'hour', step: 2, approxSeconds: 2 * SECONDS_PER_HOUR },
  { unit: 'hour', step: 3, approxSeconds: 3 * SECONDS_PER_HOUR },
  { unit: 'hour', step: 6, approxSeconds: 6 * SECONDS_PER_HOUR },
  { unit: 'hour', step: 12, approxSeconds: 12 * SECONDS_PER_HOUR },
  { unit: 'day', step: 1, approxSeconds: SECONDS_PER_DAY },
  { unit: 'day', step: 2, approxSeconds: 2 * SECONDS_PER_DAY },
  { unit: 'day', step: 4, approxSeconds: 4 * SECONDS_PER_DAY },
  { unit: 'day', step: 7, approxSeconds: 7 * SECONDS_PER_DAY },
  { unit: 'day', step: 15, approxSeconds: 15 * SECONDS_PER_DAY },
  { unit: 'month', step: 1, approxSeconds: SECONDS_PER_YEAR / 12 },
  { unit: 'month', step: 2, approxSeconds: SECONDS_PER_YEAR / 6 },
  { unit: 'month', step: 3, approxSeconds: SECONDS_PER_YEAR / 4 },
  { unit: 'month', step: 6, approxSeconds: SECONDS_PER_YEAR / 2 },
  { unit: 'year', step: 1, approxSeconds: SECONDS_PER_YEAR },
  { unit: 'year', step: 2, approxSeconds: 2 * SECONDS_PER_YEAR },
  { unit: 'year', step: 5, approxSeconds: 5 * SECONDS_PER_YEAR },
  { unit: 'year', step: 10, approxSeconds: 10 * SECONDS_PER_YEAR },
  { unit: 'year', step: 25, approxSeconds: 25 * SECONDS_PER_YEAR },
  { unit: 'year', step: 50, approxSeconds: 50 * SECONDS_PER_YEAR },
  { unit: 'year', step: 100, approxSeconds: 100 * SECONDS_PER_YEAR },
  { unit: 'year', step: 500, approxSeconds: 500 * SECONDS_PER_YEAR },
  { unit: 'year', step: 1000, approxSeconds: 1000 * SECONDS_PER_YEAR },
]

export function installTimelineTickLadder(
  timeline: TimelineInternals
) {
  timeline.makeLabel = (
    time: JulianDate
  ): string => {
    return formatTimelineLabel(
      time,
      timeline._solarTimelineLevel ?? TIMELINE_TICK_LEVELS[14]
    )
  }

  timeline._makeTics = function makeDeterministicTimelineTicks() {
    const duration =
      this._timeBarSecondsSpan

    const timeBar =
      this._timeBarEle

    const timeBarWidth =
      Math.max(
        timeBar.clientWidth,
        10
      )

    const scrubSeconds =
      JulianDate.secondsDifference(
        this._scrubJulian,
        this._startJulian
      )

    const scrubX =
      Math.round(
        (
          scrubSeconds *
          this._topDiv.clientWidth
        ) /
        duration
      )

    const mainLevel =
      chooseTimelineLevel(
        this,
        duration,
        timeBarWidth
      )

    const mainLevelIndex =
      TIMELINE_TICK_LEVELS.indexOf(
        mainLevel
      )

    const subLevel =
      chooseSubTickLevel(
        mainLevel,
        mainLevelIndex,
        duration,
        timeBarWidth,
        12
      )

    const tinyLevel =
      subLevel
        ? chooseSubTickLevel(
          subLevel.level,
          subLevel.index,
          duration,
          timeBarWidth,
          this.smallestTicInPixels
        )
        : undefined

    const mainTickPositions =
      collectTimelineTickPositions(
        this,
        mainLevel
      )

    const subTickPositions =
      subLevel
        ? collectTimelineTickPositions(
          this,
          subLevel.level
        )
        : new Set<number>()

    this._solarTimelineLevel =
      mainLevel

    this._mainTicSpan =
      mainLevel.approxSeconds

    this._needleEle.style.left =
      `${scrubX.toString()}px`

    const epochJulian =
      floorTimelineTick(
        this._startJulian,
        mainLevel
      )

    const startTime =
      JulianDate.secondsDifference(
        this._startJulian,
        epochJulian
      )

    const renderState: TimelineRenderState = {
      startTime,
      startJulian: this._startJulian,
      epochJulian,
      duration,
      timeBarWidth,
      getAlpha: (time: number) =>
        (
          time -
          startTime
        ) /
        duration,
    }

    this._epochJulian =
      epochJulian

    let tics = ''

    this._highlightRanges.forEach(
      (
        highlightRange
      ) => {
        tics +=
          highlightRange.render(
            renderState
          )
      }
    )

    if (tinyLevel) {
      tics +=
        renderTimelineUnlabelledTicks(
          this,
          tinyLevel.level,
          'cesium-timeline-ticTiny',
          [
            mainTickPositions,
            subTickPositions,
          ]
        )
    }

    if (subLevel) {
      tics +=
        renderTimelineUnlabelledTicks(
          this,
          subLevel.level,
          'cesium-timeline-ticSub',
          [
            mainTickPositions,
          ]
        )
    }

    tics +=
      renderTimelineMainTicks(
        this,
        mainLevel
      )

    tics +=
      `<span class="cesium-timeline-icon16" style="left:${(scrubX - 8).toString()}px;bottom:0;background-position: 0 0;"></span>`

    timeBar.innerHTML =
      tics

    this._scrubElement =
      timeBar.lastChild

    this._context.clearRect(
      0,
      0,
      this._trackListEle.width,
      this._trackListEle.height
    )

    renderState.y = 0

    this._trackList.forEach(
      (
        track
      ) => {
        track.render(
          this._context,
          renderState
        )

        renderState.y =
          (
            renderState.y ?? 0
          ) +
          track.height
      }
    )
  }
}

export function collectTimelineTickPositions(
  timeline: TimelineInternals,
  level: TimelineTickLevel
): Set<number> {
  const positions =
    new Set<number>()

  const timeBarWidth =
    Math.max(
      timeline._timeBarEle.clientWidth,
      10
    )

  const endLimit =
    JulianDate.addSeconds(
      timeline._endJulian,
      level.approxSeconds * 1.5,
      new JulianDate()
    )

  forEachTimelineTick(
    timeline._startJulian,
    endLimit,
    level,
    (
      tickTime
    ) => {
      const left =
        getTimelineTickLeft(
          timeline,
          tickTime,
          timeBarWidth
        )

      if (
        left >= -1 &&
        left <= timeBarWidth + 1
      ) {
        positions.add(
          left
        )
      }
    }
  )

  return positions
}

export function chooseTimelineLevel(
  timeline: TimelineInternals,
  duration: number,
  timeBarWidth: number
): TimelineTickLevel {
  for (const level of TIMELINE_TICK_LEVELS) {
    timeline._rulerEle.textContent =
      formatTimelineLabel(
        timeline._endJulian,
        level
      )

    const labelWidth =
      Math.max(
        30,
        timeline._rulerEle.offsetWidth + 24
      )

    const spacing =
      timeBarWidth *
      (
        level.approxSeconds /
        duration
      )

    if (spacing >= labelWidth) {
      return level
    }
  }

  return TIMELINE_TICK_LEVELS[
    TIMELINE_TICK_LEVELS.length - 1
  ]
}

export function chooseSubTickLevel(
  parent: TimelineTickLevel,
  parentIndex: number,
  duration: number,
  timeBarWidth: number,
  minimumPixels: number
):
  | {
    level: TimelineTickLevel
    index: number
  }
  | undefined {
  for (
    let index = parentIndex - 1;
    index >= 0;
    index--
  ) {
    const candidate =
      TIMELINE_TICK_LEVELS[index]

    const spacing =
      timeBarWidth *
      (
        candidate.approxSeconds /
        duration
      )

    if (
      spacing >= minimumPixels &&
      canSubdivideTimelineLevel(
        parent,
        candidate
      )
    ) {
      return {
        level: candidate,
        index,
      }
    }
  }

  return undefined
}

export function canSubdivideTimelineLevel(
  parent: TimelineTickLevel,
  child: TimelineTickLevel
): boolean {
  if (parent.unit === 'year') {
    if (child.unit === 'year') {
      return parent.step % child.step === 0
    }

    return (
      child.unit === 'month' &&
      (
        parent.step * 12
      ) %
      child.step === 0
    )
  }

  if (parent.unit === 'month') {
    if (child.unit === 'month') {
      return parent.step % child.step === 0
    }

    return false
  }

  const parentSeconds =
    fixedTimelineSeconds(
      parent
    )

  const childSeconds =
    fixedTimelineSeconds(
      child
    )

  return (
    parentSeconds !== undefined &&
    childSeconds !== undefined &&
    parentSeconds % childSeconds === 0
  )
}

export function fixedTimelineSeconds(
  level: TimelineTickLevel
): number | undefined {
  if (level.unit === 'day') {
    return level.step * SECONDS_PER_DAY
  }

  if (level.unit === 'hour') {
    return level.step * SECONDS_PER_HOUR
  }

  if (level.unit === 'minute') {
    return level.step * SECONDS_PER_MINUTE
  }

  if (level.unit === 'second') {
    return level.step
  }

  return undefined
}

export function renderTimelineUnlabelledTicks(
  timeline: TimelineInternals,
  level: TimelineTickLevel,
  className: string,
  occupiedPositions: Array<Set<number>> = []
): string {
  let tics = ''

  const ownPositions =
    new Set<number>()

  const timeBarWidth =
    Math.max(
      timeline._timeBarEle.clientWidth,
      10
    )

  const endLimit =
    JulianDate.addSeconds(
      timeline._endJulian,
      level.approxSeconds * 1.5,
      new JulianDate()
    )

  forEachTimelineTick(
    timeline._startJulian,
    endLimit,
    level,
    (
      tickTime
    ) => {
      const left =
        getTimelineTickLeft(
          timeline,
          tickTime,
          timeBarWidth
        )

      if (
        left >= -1 &&
        left <= timeBarWidth + 1 &&
        !hasNearbyTimelineTick(
          left,
          [
            ownPositions,
            ...occupiedPositions,
          ]
        )
      ) {
        ownPositions.add(
          left
        )

        tics +=
          `<span class="${className}" style="left: ${left.toString()}px;"></span>`
      }
    }
  )

  return tics
}

export function renderTimelineMainTicks(
  timeline: TimelineInternals,
  level: TimelineTickLevel
): string {
  let tics = ''

  let lastTextLeft =
    -999999

  const shownLabels =
    new Set<string>()

  const timeBarWidth =
    Math.max(
      timeline._timeBarEle.clientWidth,
      10
    )

  const endLimit =
    JulianDate.addSeconds(
      timeline._endJulian,
      level.approxSeconds * 1.5,
      new JulianDate()
    )

  forEachTimelineTick(
    timeline._startJulian,
    endLimit,
    level,
    (
      tickTime
    ) => {
      const left =
        getTimelineTickLeft(
          timeline,
          tickTime,
          timeBarWidth
        )

      if (
        left < -1 ||
        left > timeBarWidth + 1
      ) {
        return
      }

      const label =
        formatTimelineLabel(
          tickTime,
          level
        )

      timeline._rulerEle.textContent =
        label

      const textWidth =
        Math.max(
          10,
          timeline._rulerEle.offsetWidth
        )

      const labelLeft =
        left -
        (
          textWidth / 2 -
          1
        )

      const labelIsVisible =
        labelLeft + textWidth > 0 &&
        labelLeft < timeBarWidth

      if (
        labelIsVisible &&
        labelLeft > lastTextLeft &&
        !shownLabels.has(
          label
        )
      ) {
        lastTextLeft =
          labelLeft +
          textWidth +
          5

        shownLabels.add(
          label
        )

        tics +=
          `<span class="cesium-timeline-ticMain" style="left: ${left.toString()}px;"></span>` +
          `<span class="cesium-timeline-ticLabel" style="left: ${labelLeft.toString()}px;">${label}</span>`
      } else {
        tics +=
          `<span class="cesium-timeline-ticSub" style="left: ${left.toString()}px;"></span>`
      }
    }
  )

  return tics
}

export function getTimelineTickLeft(
  timeline: TimelineInternals,
  tickTime: JulianDate,
  timeBarWidth: number
): number {
  const tickSeconds =
    JulianDate.secondsDifference(
      tickTime,
      timeline._startJulian
    )

  return Math.round(
    timeBarWidth *
    (
      tickSeconds /
      timeline._timeBarSecondsSpan
    )
  )
}

export function hasNearbyTimelineTick(
  left: number,
  positionSets: Array<Set<number>>
): boolean {
  return positionSets.some(
    (
      positions
    ) =>
      positions.has(
        left
      ) ||
      positions.has(
        left - 1
      ) ||
      positions.has(
        left + 1
      )
  )
}

export function forEachTimelineTick(
  start: JulianDate,
  end: JulianDate,
  level: TimelineTickLevel,
  callback: (
    tickTime: JulianDate
  ) => void
) {
  let tickTime =
    floorTimelineTick(
      start,
      level
    )

  let guard = 0

  while (
    JulianDate.lessThanOrEquals(
      tickTime,
      end
    ) &&
    guard < 20000
  ) {
    callback(
      tickTime
    )

    tickTime =
      addTimelineLevel(
        tickTime,
        level
      )

    guard++
  }
}

// Ticks and labels use the historians' calendar (Julian before 15 Oct 1582,
// Gregorian after, with BC years) so they match the events dialog. JavaScript
// Date can't be used: it is Gregorian only and misreads years 0-99.
export function floorTimelineTick(
  time: JulianDate,
  level: TimelineTickLevel
): JulianDate {
  const julianDay =
    julianDayFromJulianDate(
      time
    )

  if (level.unit === 'year') {
    const { year } =
      julianDayToCalendar(
        julianDay
      )

    return julianFromCalendarParts(
      Math.floor(
        year / level.step
      ) *
      level.step
    )
  }

  if (level.unit === 'month') {
    const { year, month } =
      julianDayToCalendar(
        julianDay
      )

    const monthIndex =
      year * 12 +
      month - 1

    const flooredMonthIndex =
      Math.floor(
        monthIndex / level.step
      ) *
      level.step

    const flooredYear =
      Math.floor(
        flooredMonthIndex / 12
      )

    return julianFromCalendarParts(
      flooredYear,
      flooredMonthIndex -
        flooredYear * 12 +
        1
    )
  }

  const intervalDays =
    (
      fixedTimelineSeconds(
        level
      ) ??
      level.approxSeconds
    ) /
    SECONDS_PER_DAY

  // Weeks start on Monday 5 Jan 1970; everything else counts from midnight.
  const baseDay =
    level.unit === 'day' &&
    level.step === 7
      ? 2_440_591.5
      : 0.5

  return julianDateFromJulianDay(
    Math.floor(
      (
        julianDay -
        baseDay
      ) /
      intervalDays
    ) *
    intervalDays +
    baseDay
  )
}

export function addTimelineLevel(
  time: JulianDate,
  level: TimelineTickLevel
): JulianDate {
  if (
    level.unit === 'year' ||
    level.unit === 'month'
  ) {
    const date =
      julianDayToCalendar(
        julianDayFromJulianDate(
          time
        )
      )

    const monthIndex =
      date.year * 12 +
      date.month - 1 +
      (
        level.unit === 'year'
          ? level.step * 12
          : level.step
      )

    const year =
      Math.floor(
        monthIndex / 12
      )

    return julianFromCalendarParts(
      year,
      monthIndex -
        year * 12 +
        1,
      date.day,
      date.hour,
      date.minute,
      date.second
    )
  }

  return JulianDate.addSeconds(
    time,
    fixedTimelineSeconds(
      level
    ) ??
    level.approxSeconds,
    new JulianDate()
  )
}

// Month is 1-12 and the year is astronomical (1 BC is 0).
export function julianFromCalendarParts(
  year: number,
  month = 1,
  day = 1,
  hour = 0,
  minute = 0,
  second = 0
): JulianDate {
  return julianDateFromJulianDay(
    calendarToJulianDay(
      year,
      month,
      day,
      hour,
      minute,
      second
    )
  )
}

export function formatTimelineLabel(
  time: JulianDate,
  level: TimelineTickLevel
): string {
  const date =
    calendarDateFromJulianDate(
      time
    )

  const year =
    formatYear(
      date.year
    )

  const month =
    TIMELINE_MONTH_NAMES[
      date.month - 1
    ]

  const day =
    twoDigit(
      date.day
    )

  const hour =
    twoDigit(
      date.hour
    )

  const minute =
    twoDigit(
      date.minute
    )

  const second =
    twoDigit(
      date.second
    )

  if (level.unit === 'year') {
    return year
  }

  if (level.unit === 'month') {
    return `${month} ${year}`
  }

  if (level.unit === 'day') {
    return `${day} ${month} ${year}`
  }

  if (
    level.unit === 'hour' ||
    level.unit === 'minute'
  ) {
    return `${day} ${month} ${year} ${hour}:${minute} UTC`
  }

  return `${day} ${month} ${year} ${hour}:${minute}:${second} UTC`
}

export function twoDigit(
  value: number
): string {
  return value
    .toString()
    .padStart(
      2,
      '0'
    )
}

if (viewer.timeline) {
  const timeline =
    viewer.timeline as unknown as TimelineInternals

  installTimelineTickLadder(
    timeline
  )

  const originalZoomTo =
    timeline.zoomTo.bind(
      timeline
    )

  timeline.zoomTo = (requestedStart: JulianDate, requestedEnd: JulianDate) => {
    const requestedSpan = JulianDate.secondsDifference(
      requestedEnd,
      requestedStart
    )

    let clampedSpan = requestedSpan

    if (clampedSpan < TIMELINE_MIN_SPAN_SECONDS) {
      clampedSpan = TIMELINE_MIN_SPAN_SECONDS
    }

    if (clampedSpan > TIMELINE_MAX_SPAN_SECONDS) {
      clampedSpan = TIMELINE_MAX_SPAN_SECONDS
    }


    // Requested zoom is already valid.
    if (clampedSpan === requestedSpan) {
      originalZoomTo(requestedStart, requestedEnd)
      return
    }


    // Keep the zoom centred around the same point.
    const centre = JulianDate.addSeconds(
      requestedStart,
      requestedSpan / 2,
      new JulianDate()
    )

    const clampedStart = JulianDate.addSeconds(
      centre,
      -clampedSpan / 2,
      new JulianDate()
    )

    const clampedEnd = JulianDate.addSeconds(
      centre,
      clampedSpan / 2,
      new JulianDate()
    )

    originalZoomTo(clampedStart, clampedEnd)
  }


  // Force Cesium to rebuild its ticks after replacing
  // the tick builder and label formatter.
  timeline.zoomTo(timelineStart, timelineEnd)
}

// The clock readout uses the same calendar as the timeline, so ancient dates
// show as Julian-calendar dates with BC years.
if (viewer.animation) {
  const animationViewModel =
    viewer.animation.viewModel

  animationViewModel.dateFormatter = (
    date: JulianDate
  ) => {
    const calendarDate =
      calendarDateFromJulianDate(
        date
      )

    return `${calendarDate.day} ${TIMELINE_MONTH_NAMES[calendarDate.month - 1]} ${formatYear(calendarDate.year)}`
  }

  animationViewModel.timeFormatter = (
    date: JulianDate
  ) => {
    const calendarDate =
      calendarDateFromJulianDate(
        date
      )

    return `${twoDigit(calendarDate.hour)}:${twoDigit(calendarDate.minute)}:${twoDigit(calendarDate.second)} UTC`
  }
}
