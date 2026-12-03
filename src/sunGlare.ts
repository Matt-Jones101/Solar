import {
  Cartesian3,
  PerspectiveFrustum,
} from 'cesium'
import {
  AU,
} from './constants'
import {
  viewer,
} from './viewer'

// --------------------------------------------------
// SUN GLARE
// --------------------------------------------------
//
// A camera-lens look for the Sun, drawn in screen space over the scene: a
// soft bloom, a starburst, a long horizontal streak, a faint veil over the
// whole view and a row of lens ghosts mirrored through the centre of the
// screen. It fades smoothly when a planet or moon passes in front of the
// Sun, when the Sun leaves the screen, and when the camera is so close that
// the Sun fills the view. Further out than Earth it dims with distance.

export type GlareOccluder = {
  position: Cartesian3
  radius: number
}

// Points across the Sun's disc tested for cover, plus the centre.
const DISC_SAMPLES = 16

// Beyond 1 AU the glare dims with distance, gentler than the inverse square
// so it still reads at Neptune, and keeps fading the further out you go.
const DISTANCE_DIMMING_POWER = 0.6

// How quickly the glare follows changes in cover, per second.
const VISIBILITY_RATE = 10

let enabled = true

let visibility = 0

let lastTime: number | undefined

const canvas =
  document.createElement('canvas')

canvas.className =
  'solar-sun-glare'

const parent =
  viewer.scene.canvas.parentElement ??
  viewer.container

parent.appendChild(canvas)

const context =
  canvas.getContext('2d')

export function setSunGlareEnabled(
  value: boolean
) {
  enabled = value
}

export function isSunGlareEnabled() {
  return enabled
}

const toSunScratch =
  new Cartesian3()

const sideScratch =
  new Cartesian3()

const upScratch =
  new Cartesian3()

const sampleScratch =
  new Cartesian3()

const rayScratch =
  new Cartesian3()

const offsetScratch =
  new Cartesian3()

function isRayBlocked(
  origin: Cartesian3,
  direction: Cartesian3,
  distance: number,
  occluders: GlareOccluder[]
): boolean {
  for (const occluder of occluders) {
    const offset =
      Cartesian3.subtract(
        origin,
        occluder.position,
        offsetScratch
      )

    const b =
      Cartesian3.dot(
        offset,
        direction
      )

    const c =
      Cartesian3.magnitudeSquared(offset) -
      occluder.radius * occluder.radius

    // Inside the body: everything is hidden.
    if (c < 0) {
      return true
    }

    const discriminant =
      b * b - c

    if (discriminant <= 0) {
      continue
    }

    const hit =
      -b - Math.sqrt(discriminant)

    if (hit > 0 && hit < distance) {
      return true
    }
  }

  return false
}

// Fraction of the Sun's disc that is not behind a planet or moon.
function getUncoveredFraction(
  camera: Cartesian3,
  sunPosition: Cartesian3,
  sunRadius: number,
  occluders: GlareOccluder[]
): number {
  const toSun =
    Cartesian3.normalize(
      Cartesian3.subtract(
        sunPosition,
        camera,
        toSunScratch
      ),
      toSunScratch
    )

  // Any vector not parallel to the view gives a basis across the disc.
  const helper =
    Math.abs(toSun.z) < 0.9
      ? Cartesian3.UNIT_Z
      : Cartesian3.UNIT_X

  const side =
    Cartesian3.normalize(
      Cartesian3.cross(
        toSun,
        helper,
        sideScratch
      ),
      sideScratch
    )

  const up =
    Cartesian3.cross(
      side,
      toSun,
      upScratch
    )

  let clear = 0

  for (let index = 0; index <= DISC_SAMPLES; index++) {
    Cartesian3.clone(
      sunPosition,
      sampleScratch
    )

    if (index > 0) {
      const angle =
        (index / DISC_SAMPLES) * Math.PI * 2

      // Two rings, so a thin crescent of Sun still counts for something.
      const reach =
        sunRadius *
        (index % 2 ? 0.95 : 0.6)

      Cartesian3.add(
        sampleScratch,
        Cartesian3.multiplyByScalar(
          side,
          Math.cos(angle) * reach,
          rayScratch
        ),
        sampleScratch
      )

      Cartesian3.add(
        sampleScratch,
        Cartesian3.multiplyByScalar(
          up,
          Math.sin(angle) * reach,
          rayScratch
        ),
        sampleScratch
      )
    }

    const ray =
      Cartesian3.subtract(
        sampleScratch,
        camera,
        rayScratch
      )

    const distance =
      Cartesian3.magnitude(ray)

    Cartesian3.divideByScalar(
      ray,
      distance,
      ray
    )

    if (!isRayBlocked(camera, ray, distance, occluders)) {
      clear++
    }
  }

  return clear / (DISC_SAMPLES + 1)
}

function resizeCanvas(): number {
  const ratio =
    window.devicePixelRatio || 1

  const width =
    Math.round(parent.clientWidth * ratio)

  const height =
    Math.round(parent.clientHeight * ratio)

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }

  return ratio
}

function radialGlow(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  stops: Array<[number, string]>
) {
  if (radius <= 0) {
    return
  }

  const gradient =
    context.createRadialGradient(x, y, 0, x, y, radius)

  for (const [offset, colour] of stops) {
    gradient.addColorStop(offset, colour)
  }

  context.fillStyle = gradient
  context.beginPath()
  context.arc(x, y, radius, 0, Math.PI * 2)
  context.fill()
}

// A thin tapering spike from the centre, as a lens's aperture blades make.
function drawSpike(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  colour: string
) {
  context.save()
  context.translate(x, y)
  context.rotate(angle)

  const gradient =
    context.createLinearGradient(0, 0, length, 0)

  gradient.addColorStop(0, colour)
  gradient.addColorStop(1, 'rgba(255, 220, 160, 0)')

  context.fillStyle = gradient
  context.beginPath()
  context.moveTo(0, -width)
  context.lineTo(length, 0)
  context.lineTo(0, width)
  context.closePath()
  context.fill()
  context.restore()
}

function drawHexagon(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colour: string
) {
  context.fillStyle = colour
  context.beginPath()

  for (let side = 0; side < 6; side++) {
    const angle =
      Math.PI / 6 + (side / 6) * Math.PI * 2

    const px =
      x + Math.cos(angle) * radius

    const py =
      y + Math.sin(angle) * radius

    if (side === 0) {
      context.moveTo(px, py)
    } else {
      context.lineTo(px, py)
    }
  }

  context.closePath()
  context.fill()
}

// Lens ghosts along the line from the Sun through the screen centre:
// [distance along the line (1 = the centre, 2 = mirrored), size, colour,
// hexagon?]
const GHOSTS: Array<[number, number, string, boolean]> = [
  [0.45, 0.10, '255, 210, 140', false],
  [0.75, 0.05, '160, 220, 255', true],
  [1.15, 0.11, '120, 255, 190', true],
  [1.35, 0.07, '255, 170, 120', false],
  [1.65, 0.17, '150, 170, 255', true],
  [2.05, 0.12, '255, 230, 170', false],
]

export function updateSunGlare(
  sunPosition: Cartesian3,
  sunRadius: number,
  occluders: GlareOccluder[],
  // Extra fade from the caller, such as while time runs very fast.
  fade = 1
) {
  const now =
    performance.now()

  const deltaSeconds =
    lastTime === undefined
      ? 0
      : Math.min((now - lastTime) / 1000, 0.25)

  lastTime = now

  if (!context) {
    return
  }

  const ratio =
    resizeCanvas()

  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, canvas.width, canvas.height)

  if (!enabled) {
    visibility = 0
    return
  }

  const camera =
    viewer.camera

  const screen =
    viewer.scene.cartesianToCanvasCoordinates(
      sunPosition
    )

  const distance =
    Cartesian3.distance(
      camera.positionWC,
      sunPosition
    )

  const inFront =
    Cartesian3.dot(
      Cartesian3.subtract(
        sunPosition,
        camera.positionWC,
        toSunScratch
      ),
      camera.directionWC
    ) > 0

  const target =
    screen && inFront && distance > sunRadius
      ? getUncoveredFraction(
          camera.positionWC,
          sunPosition,
          sunRadius,
          occluders
        )
      : 0

  // Ease towards the new cover, so a moon sliding across dims the glare
  // rather than flicking it off.
  visibility +=
    (target - visibility) *
    Math.min(1, deltaSeconds * VISIBILITY_RATE)

  if (visibility < 0.005 || !screen || !inFront) {
    return
  }

  const width =
    parent.clientWidth

  const height =
    parent.clientHeight

  const minimum =
    Math.min(width, height)

  const frustum =
    camera.frustum as PerspectiveFrustum

  const fovy =
    frustum.fovy ?? Math.PI / 3

  const sunPixels =
    Math.tan(Math.asin(Math.min(1, sunRadius / distance))) /
    Math.tan(fovy / 2) *
    (height / 2)

  // Off the edge of the screen the glare fades over a short distance.
  const outside =
    Math.max(
      0,
      -screen.x,
      screen.x - width,
      -screen.y,
      screen.y - height
    )

  const onScreen =
    Math.max(0, 1 - outside / (minimum * 0.25))

  // Once the Sun fills much of the view, a camera would stop down; fade out.
  const nearFade =
    Math.max(
      0,
      Math.min(1, 1.6 - sunPixels / (minimum * 0.35))
    )

  const distanceFade =
    Math.min(
      1,
      Math.pow(AU / distance, DISTANCE_DIMMING_POWER)
    )

  const intensity =
    visibility * onScreen * nearFade * distanceFade * fade

  if (intensity < 0.005) {
    return
  }

  const x = screen.x
  const y = screen.y

  const glow =
    Math.min(
      minimum * 0.9,
      90 + sunPixels * 5
    )

  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.globalCompositeOperation = 'lighter'

  // Veil: the whole view brightens a little while the Sun is in it.
  const veil =
    context.createRadialGradient(
      x, y, 0,
      x, y, Math.hypot(width, height)
    )

  veil.addColorStop(0, `rgba(255, 236, 200, ${0.16 * intensity})`)
  veil.addColorStop(0.5, `rgba(255, 220, 180, ${0.05 * intensity})`)
  veil.addColorStop(1, 'rgba(255, 220, 180, 0)')

  context.fillStyle = veil
  context.fillRect(0, 0, width, height)

  // Bloom: a wide warm halo and a hot white core.
  radialGlow(context, x, y, glow * 2.2, [
    [0, `rgba(255, 214, 150, ${0.35 * intensity})`],
    [0.25, `rgba(255, 170, 80, ${0.12 * intensity})`],
    [1, 'rgba(255, 140, 40, 0)'],
  ])

  radialGlow(context, x, y, glow, [
    [0, `rgba(255, 255, 250, ${0.95 * intensity})`],
    [Math.min(0.9, (sunPixels + 4) / glow), `rgba(255, 248, 225, ${0.85 * intensity})`],
    [Math.min(0.95, (sunPixels + 4) / glow + 0.15), `rgba(255, 220, 160, ${0.3 * intensity})`],
    [1, 'rgba(255, 200, 120, 0)'],
  ])

  // Starburst.
  const spikeLength =
    glow * 1.9

  for (let spike = 0; spike < 8; spike++) {
    const long =
      spike % 2 === 0

    drawSpike(
      context,
      x,
      y,
      (spike / 8) * Math.PI * 2 + Math.PI / 8,
      spikeLength * (long ? 1 : 0.55),
      long ? 2.2 : 1.4,
      `rgba(255, 245, 225, ${(long ? 0.7 : 0.45) * intensity})`
    )
  }

  // Anamorphic streak across the screen.
  context.save()
  context.translate(x, y)
  context.scale(1, 0.018)

  radialGlow(context, 0, 0, width * 0.55, [
    [0, `rgba(235, 245, 255, ${0.8 * intensity})`],
    [0.3, `rgba(180, 210, 255, ${0.25 * intensity})`],
    [1, 'rgba(150, 190, 255, 0)'],
  ])

  context.restore()

  // Ghosts, mirrored through the centre of the screen.
  const centreX = width / 2
  const centreY = height / 2

  for (const [along, size, rgb, hexagon] of GHOSTS) {
    const gx =
      x + (centreX - x) * along

    const gy =
      y + (centreY - y) * along

    const radius =
      size * minimum * 0.5

    const alpha =
      0.08 * intensity

    if (hexagon) {
      drawHexagon(context, gx, gy, radius, `rgba(${rgb}, ${alpha})`)
    } else {
      radialGlow(context, gx, gy, radius, [
        [0, `rgba(${rgb}, ${alpha * 0.4})`],
        [0.8, `rgba(${rgb}, ${alpha})`],
        [1, `rgba(${rgb}, 0)`],
      ])
    }
  }

  context.globalCompositeOperation = 'source-over'
}
