import {
  BillboardCollection,
  BoundingSphere,
  Cartesian2,
  Cartesian3,
  Color,
  HorizontalOrigin,
  IntersectionTests,
  LabelCollection,
  LabelStyle,
  Matrix3,
  NearFarScalar,
  VerticalOrigin,
  type Billboard,
  type Label,
} from 'cesium'
import {
  findCrossedEvents,
  formatEventDate,
  type HistoricalEvent,
} from './historicalEvents'
import {
  viewer,
} from './viewer'

// --------------------------------------------------
// HISTORICAL EVENT MARKERS
// --------------------------------------------------
//
// When the clock passes an event, a marker pings at its place on Earth for a
// few seconds. The countdown only runs while time is playing, so a ping that
// is showing when the clock is paused stays up until playback resumes.

export const EVENT_PING_SECONDS = 5

// Scrubbing the timeline across centuries could cross dozens of events at
// once; only the ones nearest the new time ping.
export const MAX_PINGS_PER_STEP = 8

// Markers sit just above the surface so the sphere doesn't clip them.
const SURFACE_LIFT = 1.002

const PING_COLOUR =
  Color.fromCssColorString('#ffb84d')

const EDIT_COLOUR =
  Color.fromCssColorString('#4dd2ff')

const PULSE_PERIOD_SECONDS = 1.2

const DRAG_HIT_PIXELS = 16

type Ping = {
  event: HistoricalEvent
  remainingSeconds: number
  // Held pings don't count down: the clock was paused while they were up,
  // or the person jumped straight to the event.
  held: boolean
  ageSeconds: number
  position: Cartesian3
  dot: Billboard
  ring: Billboard
  label: Label
}

type EarthFrame = {
  position: Cartesian3
  rotation: Matrix3
  radius: number
}

function createCircleImage(
  filled: boolean
): HTMLCanvasElement {
  const size = 64
  const canvas =
    document.createElement('canvas')

  canvas.width = size
  canvas.height = size

  const context =
    canvas.getContext('2d')

  if (context) {
    context.beginPath()
    context.arc(
      size / 2,
      size / 2,
      filled ? size / 2 - 6 : size / 2 - 4,
      0,
      Math.PI * 2
    )

    if (filled) {
      context.fillStyle = '#ffffff'
      context.fill()
      context.lineWidth = 6
      context.strokeStyle = 'rgba(0, 0, 0, 0.55)'
      context.stroke()
    } else {
      context.lineWidth = 6
      context.strokeStyle = '#ffffff'
      context.stroke()
    }
  }

  return canvas
}

const dotImage =
  createCircleImage(true)

const ringImage =
  createCircleImage(false)

// Longitude 0 (Greenwich) sits on the body's local -X axis, matching the
// Earth texture; east is a positive turn about +Z.
export function latLonToLocal(
  latitudeDegrees: number,
  longitudeDegrees: number,
  result = new Cartesian3()
): Cartesian3 {
  const latitude =
    latitudeDegrees * Math.PI / 180

  const longitude =
    longitudeDegrees * Math.PI / 180

  result.x = -Math.cos(latitude) * Math.cos(longitude)
  result.y = -Math.cos(latitude) * Math.sin(longitude)
  result.z = Math.sin(latitude)

  return result
}

export function localToLatLon(
  local: Cartesian3
): { latitude: number, longitude: number } {
  const unit =
    Cartesian3.normalize(
      local,
      new Cartesian3()
    )

  return {
    latitude:
      Math.asin(
        Math.max(-1, Math.min(1, unit.z))
      ) * 180 / Math.PI,
    longitude:
      Math.atan2(-unit.y, -unit.x) * 180 / Math.PI,
  }
}

const billboards =
  viewer.scene.primitives.add(
    new BillboardCollection()
  ) as BillboardCollection

const labels =
  viewer.scene.primitives.add(
    new LabelCollection()
  ) as LabelCollection

let events: HistoricalEvent[] = []

let markersEnabled = true

let lastJulianDay: number | undefined

const pings =
  new Map<string, Ping>()

let earthFrame: EarthFrame | undefined

const localScratch =
  new Cartesian3()

const worldScratch =
  new Cartesian3()

const toCameraScratch =
  new Cartesian3()

function getSurfacePosition(
  frame: EarthFrame,
  latitude: number,
  longitude: number,
  result = new Cartesian3()
): Cartesian3 {
  latLonToLocal(
    latitude,
    longitude,
    localScratch
  )

  Matrix3.multiplyByVector(
    frame.rotation,
    localScratch,
    worldScratch
  )

  return Cartesian3.add(
    frame.position,
    Cartesian3.multiplyByScalar(
      worldScratch,
      frame.radius * SURFACE_LIFT,
      result
    ),
    result
  )
}

// True when the point is on the hemisphere facing the camera.
function isFacingCamera(
  frame: EarthFrame,
  surfacePosition: Cartesian3
): boolean {
  const normal =
    Cartesian3.subtract(
      surfacePosition,
      frame.position,
      worldScratch
    )

  const toCamera =
    Cartesian3.subtract(
      viewer.camera.positionWC,
      surfacePosition,
      toCameraScratch
    )

  return Cartesian3.dot(normal, toCamera) > 0
}

export function setHistoricalEvents(
  nextEvents: HistoricalEvent[]
) {
  events = nextEvents

  // Drop pings for events that were deleted; refresh the rest's text.
  for (const [id, ping] of pings) {
    const event =
      events.find(candidate => candidate.id === id)

    if (!event) {
      removePing(id)
      continue
    }

    ping.event = event
    ping.label.text = getPingText(event)
  }
}

export function getHistoricalEvents() {
  return events
}

export function setEventMarkersEnabled(
  enabled: boolean
) {
  markersEnabled = enabled

  if (!enabled) {
    for (const id of [...pings.keys()]) {
      removePing(id)
    }
  }
}

export function areEventMarkersEnabled() {
  return markersEnabled
}

// After a jump (such as "Go to"), start watching from the new time instead
// of pinging everything between the old and new times.
export function resetEventClock(
  julianDay: number
) {
  lastJulianDay = julianDay
}

function getPingText(
  event: HistoricalEvent
) {
  return `${event.title}\n${formatEventDate(event)} · ${event.place}`
}

export function pingEvent(
  event: HistoricalEvent,
  held = false
) {
  const existing =
    pings.get(event.id)

  if (existing) {
    existing.remainingSeconds = EVENT_PING_SECONDS
    existing.held = held
    existing.ageSeconds = 0
    return
  }

  const position =
    new Cartesian3()

  const dot =
    billboards.add({
      position,
      image: dotImage,
      width: 12,
      height: 12,
      color: PING_COLOUR,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    })

  const ring =
    billboards.add({
      position,
      image: ringImage,
      width: 40,
      height: 40,
      color: PING_COLOUR,
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
    })

  const label =
    labels.add({
      position,
      text: getPingText(event),
      font: '600 14px sans-serif',
      fillColor: Color.WHITE,
      outlineColor: Color.BLACK,
      outlineWidth: 3,
      style: LabelStyle.FILL_AND_OUTLINE,
      horizontalOrigin: HorizontalOrigin.LEFT,
      verticalOrigin: VerticalOrigin.CENTER,
      pixelOffset: new Cartesian2(14, 0),
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      translucencyByDistance:
        new NearFarScalar(1e7, 1, 1e10, 0.85),
    })

  pings.set(event.id, {
    event,
    remainingSeconds: EVENT_PING_SECONDS,
    held,
    ageSeconds: 0,
    position: new Cartesian3(),
    dot,
    ring,
    label,
  })
}

function removePing(
  id: string
) {
  const ping =
    pings.get(id)

  if (!ping) {
    return
  }

  billboards.remove(ping.dot)
  billboards.remove(ping.ring)
  labels.remove(ping.label)
  pings.delete(id)
}

export function getActivePings(): HistoricalEvent[] {
  return [...pings.values()].map(ping => ping.event)
}

// Pings on the far side of Earth, or when the camera is far away, are easy
// to miss, so active ones are also listed down the left edge. Scrubbing can
// cross dozens at once, so only the latest few are listed.
const MAX_TOASTS = 8
const toastList =
  document.createElement('ol')

toastList.className =
  'solar-event-toasts'

document.body.append(toastList)

let toastKey = ''

function updateToasts() {
  const active =
    [...pings.values()].slice(-MAX_TOASTS)

  const key =
    active.map(ping => ping.event.id).join('|')

  if (key !== toastKey) {
    toastKey = key

    toastList.replaceChildren(
      ...active.map(ping => {
        const item =
          document.createElement('li')

        const title =
          document.createElement('strong')

        title.textContent =
          ping.event.title

        const detail =
          document.createElement('span')

        detail.textContent =
          `${formatEventDate(ping.event)} · ${ping.event.place}`

        item.dataset.eventId =
          ping.event.id

        item.append(title, detail)

        return item
      })
    )
  }

  for (const item of toastList.children) {
    const ping =
      pings.get(
        (item as HTMLElement).dataset.eventId ?? ''
      )

    if (ping) {
      (item as HTMLElement).style.opacity =
        String(
          Math.min(1, ping.remainingSeconds)
        )
    }
  }
}

// --------------------------------------------------
// EDIT MARKER
// --------------------------------------------------
//
// While an event is being added or edited, a second marker shows where it
// will go. Dragging it moves the event; the camera ignores that drag.

type EditMarker = {
  latitude: number
  longitude: number
  position: Cartesian3
  dot: Billboard
  ring: Billboard
  onMove: (latitude: number, longitude: number) => void
}

let editMarker: EditMarker | undefined

let draggingPointerId: number | undefined

export function showEditMarker(
  latitude: number,
  longitude: number,
  onMove: (latitude: number, longitude: number) => void
) {
  if (!editMarker) {
    const position =
      new Cartesian3()

    editMarker = {
      latitude,
      longitude,
      onMove,
      position: new Cartesian3(),
      dot:
        billboards.add({
          position,
          image: dotImage,
          width: 16,
          height: 16,
          color: EDIT_COLOUR,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        }),
      ring:
        billboards.add({
          position,
          image: ringImage,
          width: 34,
          height: 34,
          color: EDIT_COLOUR.withAlpha(0.8),
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        }),
    }
  }

  editMarker.latitude = latitude
  editMarker.longitude = longitude
  editMarker.onMove = onMove
}

export function hideEditMarker() {
  if (!editMarker) {
    return
  }

  billboards.remove(editMarker.dot)
  billboards.remove(editMarker.ring)
  editMarker = undefined
  draggingPointerId = undefined
  viewer.scene.canvas.style.cursor = ''
}

function getCanvasPosition(
  event: PointerEvent
) {
  const bounds =
    viewer.scene.canvas.getBoundingClientRect()

  return new Cartesian2(
    event.clientX - bounds.left,
    event.clientY - bounds.top
  )
}

function isOverEditMarker(
  canvasPosition: Cartesian2
): boolean {
  if (
    !editMarker ||
    !editMarker.dot.show
  ) {
    return false
  }

  const screen =
    viewer.scene.cartesianToCanvasCoordinates(
      editMarker.dot.position
    )

  return (
    screen !== undefined &&
    Cartesian2.distance(screen, canvasPosition) <= DRAG_HIT_PIXELS
  )
}

function pickEarthSurface(
  canvasPosition: Cartesian2
) {
  if (!earthFrame) {
    return undefined
  }

  const ray =
    viewer.camera.getPickRay(canvasPosition)

  if (!ray) {
    return undefined
  }

  const hit =
    IntersectionTests.raySphere(
      ray,
      new BoundingSphere(
        earthFrame.position,
        earthFrame.radius
      )
    )

  if (!hit) {
    return undefined
  }

  const point =
    Cartesian3.add(
      ray.origin,
      Cartesian3.multiplyByScalar(
        ray.direction,
        Math.max(0, hit.start),
        new Cartesian3()
      ),
      new Cartesian3()
    )

  const local =
    Matrix3.multiplyByVector(
      Matrix3.transpose(
        earthFrame.rotation,
        new Matrix3()
      ),
      Cartesian3.subtract(
        point,
        earthFrame.position,
        point
      ),
      new Cartesian3()
    )

  return localToLatLon(local)
}

// The spot on Earth under the middle of the view, if Earth is there.
export function pickEarthAtViewCentre() {
  const canvas =
    viewer.scene.canvas

  return pickEarthSurface(
    new Cartesian2(
      canvas.clientWidth / 2,
      canvas.clientHeight / 2
    )
  )
}

// Capture on the container runs before the canvas's own listeners (the orbit
// camera and Cesium's picking), so a drag that starts on the marker never
// reaches them.
const canvasContainer: HTMLElement =
  viewer.scene.canvas.parentElement ??
  (viewer.container as HTMLElement)

canvasContainer.addEventListener(
  'pointerdown',
  (event) => {
    if (
      event.button !== 0 ||
      !isOverEditMarker(
        getCanvasPosition(event)
      )
    ) {
      return
    }

    draggingPointerId =
      event.pointerId

    event.stopPropagation()
    event.preventDefault()
  },
  { capture: true }
)

window.addEventListener(
  'pointermove',
  (event) => {
    const canvasPosition =
      getCanvasPosition(event)

    if (
      draggingPointerId === undefined ||
      event.pointerId !== draggingPointerId
    ) {
      if (editMarker) {
        viewer.scene.canvas.style.cursor =
          isOverEditMarker(canvasPosition)
            ? 'grab'
            : ''
      }

      return
    }

    viewer.scene.canvas.style.cursor = 'grabbing'

    const picked =
      pickEarthSurface(canvasPosition)

    if (!picked || !editMarker) {
      return
    }

    editMarker.latitude = picked.latitude
    editMarker.longitude = picked.longitude
    editMarker.onMove(
      picked.latitude,
      picked.longitude
    )
  }
)

function endDrag(
  event: PointerEvent
) {
  if (event.pointerId !== draggingPointerId) {
    return
  }

  draggingPointerId = undefined
  viewer.scene.canvas.style.cursor = ''
}

window.addEventListener('pointerup', endDrag)
window.addEventListener('pointercancel', endDrag)

// --------------------------------------------------
// PER-FRAME UPDATE
// --------------------------------------------------

let lastFrameTime: number | undefined

let wasAnimating = false

export function updateHistoricalEventMarkers(
  frame: EarthFrame,
  currentJulianDay: number,
  animating: boolean
) {
  earthFrame = frame

  // Real seconds since the last frame. Not capped like the camera's step,
  // so a ping lasts the same wall-clock time however slowly frames come.
  const now =
    performance.now()

  const deltaSeconds =
    lastFrameTime === undefined
      ? 0
      : Math.min(
          (now - lastFrameTime) / 1000,
          1
        )

  lastFrameTime = now

  if (
    markersEnabled &&
    lastJulianDay !== undefined
  ) {
    const crossed =
      findCrossedEvents(
        events,
        lastJulianDay,
        currentJulianDay
      )

    for (const event of crossed.slice(-MAX_PINGS_PER_STEP)) {
      pingEvent(event)
    }
  }

  const scrubbed =
    lastJulianDay !== undefined &&
    lastJulianDay !== currentJulianDay

  lastJulianDay = currentJulianDay

  // Pausing holds whatever is up at that moment, until the clock moves
  // again. Pings met while scrubbing aren't held, so they clear after the
  // usual few seconds.
  const justPaused =
    wasAnimating && !animating

  wasAnimating = animating

  for (const [id, ping] of pings) {
    ping.ageSeconds += deltaSeconds

    if (justPaused) {
      ping.held = true
    } else if (animating || scrubbed) {
      ping.held = false
    }

    if (!ping.held) {
      ping.remainingSeconds -= deltaSeconds
    }

    if (ping.remainingSeconds <= 0) {
      removePing(id)
      continue
    }

    const position =
      getSurfacePosition(
        frame,
        ping.event.latitude,
        ping.event.longitude,
        ping.position
      )

    ping.dot.position = position
    ping.ring.position = position
    ping.label.position = position

    const facing =
      isFacingCamera(frame, position)

    ping.dot.show = facing
    ping.ring.show = facing
    ping.label.show = facing

    // Fade in quickly, fade out over the last second.
    const alpha =
      Math.min(
        1,
        ping.ageSeconds / 0.25,
        ping.remainingSeconds
      )

    const pulse =
      (ping.ageSeconds % PULSE_PERIOD_SECONDS) /
      PULSE_PERIOD_SECONDS

    ping.ring.scale = 0.4 + pulse * 1.6
    ping.ring.color =
      PING_COLOUR.withAlpha(alpha * (1 - pulse))
    ping.dot.color =
      PING_COLOUR.withAlpha(alpha)
    ping.label.fillColor =
      Color.WHITE.withAlpha(alpha)
    ping.label.outlineColor =
      Color.BLACK.withAlpha(alpha)
  }

  updateToasts()

  if (editMarker) {
    const position =
      getSurfacePosition(
        frame,
        editMarker.latitude,
        editMarker.longitude,
        editMarker.position
      )

    editMarker.dot.position = position
    editMarker.ring.position = position

    const facing =
      isFacingCamera(frame, position)

    editMarker.dot.show = facing
    editMarker.ring.show = facing
  }
}
