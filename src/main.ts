import 'cesium/Build/Cesium/Widgets/widgets.css'
import './style.css'
import {
  ArcType,
  BoundingSphere,
  buildModuleUrl,
  Cartesian2,
  Cartesian3,
  Color,
  ConstantPositionProperty,
  ConstantProperty,
  CubeMapPanorama,
  Entity,
  IntersectionTests,
  JulianDate,
  Matrix3,
  Matrix4,
  NearFarScalar,
  Primitive,
  Quaternion,
  Ray,
  SceneTransforms,
  ScreenSpaceEventType,
} from 'cesium'
import {
  viewer,
} from './viewer'
import {
  AU,
  sun_rad,
  sun_pos,
  BODY_STACK_PARTITIONS,
  BODY_SLICE_PARTITIONS,
  J2000_OBLIQUITY,
} from './constants'
import {
  type BodyKind,
  type BodyTuningSettings,
  syncDerivedBodyTuningSettings,
  DEFAULT_BODY_TUNING_SETTINGS,
  bodyTuningSettings,
  bodyTuningOverrides,
  DEFAULT_ORBIT_TUNING_SETTINGS,
  orbitTuningSettings,
  DEFAULT_CAMERA_TUNING_SETTINGS,
  cameraTuningSettings,
} from './tuning'
import {
  type BodyTexture,
  type EarthTextureTier,
  type BillboardState,
  type OrbitGap,
  type OrbitOccluder,
  type SegmentInterval,
  type OrbitGapOptions,
  type PlanetRenderData,
  type MoonRenderData,
} from './types'
import {
  planets,
  majorMoons,
  namedBodySpins,
} from './bodies'
import {
  degToRad,
  getJulianDay,
  getBodySpin,
  getBodyRotationMatrix,
  getPlanetOrbitNormal,
  getMoonOrbitNormal,
  getPlanetPosition,
  createOrbitPositions,
  getMoonPosition,
  createMoonOrbitPositions,
  getPlutoCharonPhysicalPositions,
  createPlutoBarycentricOrbitPositions,
} from './ephemeris'
import {
  renderOrigin,
  setRenderOrigin,
  toRenderPosition,
  toRenderPositions,
} from './renderOrigin'
import {
  makeCircleIcon,
  makeSunFlareIcon,
  makeIssIcon,
  makeJwstIcon,
} from './icons'
import {
  createStylizedEarthTexture,
  moonSurfaceTexture,
} from './textures'
import {
  litBodyPrimitives,
  createBodyPrimitive,
  createIssPrimitive,
  createJwstPrimitive,
  createSaturnRingsPrimitive,
  updateBodyPrimitiveTransform,
  setBodyPrimitiveTexture,
} from './bodyPrimitives'
import './timeline'
import './timelineMenu'
import {
  type GlareOccluder,
  isSunGlareEnabled,
  setSunGlareEnabled,
  updateSunGlare,
} from './sunGlare'
import {
  julianDateFromJulianDay,
  julianDayFromJulianDate,
  julianDayToCalendar,
} from './calendar'
import {
  getEventJulianDay,
  type HistoricalEvent,
  loadHistoricalEvents,
} from './historicalEvents'
import {
  areEventMarkersEnabled,
  latLonToLocal,
  pickEarthAtViewCentre,
  setEventMarkersEnabled,
  pingEvent,
  resetEventClock,
  setHistoricalEvents,
  updateHistoricalEventMarkers,
} from './eventMarkers'
import {
  createEventsDialog,
} from './eventsDialog'
import {
  areBorderLabelsEnabled,
  areBordersEnabled,
  getBordersShell,
  setBorderLabelsEnabled,
  setBordersEnabled,
  updateHistoricalBorders,
} from './historicalBorders'


// --------------------------------------------------
// FAST TIME
// --------------------------------------------------
//
// When time runs fast or is scrubbed, the view used to be chaotic: the
// camera was fixed to the stars while the planet under it spun many times a
// second.
//
// Body-fixed camera: the orbit camera's yaw and pitch are measured in the
// tracked body's own rotating frame, so the body stays perfectly still on
// screen whatever the clock does. The Sun and stars move instead.
//
// Steady spin: above a threshold rate, planets are drawn at the same time of
// day as when fast time began, like a strobe, so the day/night line holds
// still too rather than flickering round. When time slows again the true
// time of day eases back in.

// Two hours of simulated time per real second.
const FAST_TIME_SECONDS_PER_SECOND = 2 * 3600

// Stay in fast mode this long after the rate drops, so the gaps between
// mouse moves while scrubbing don't flicker in and out of it.
const FAST_TIME_HOLD_SECONDS = 0.4

// How long the true time of day takes to ease back in afterwards.
const STEADY_SPIN_RELEASE_SECONDS = 0.8

// Faster than this, the seasons flick past in a second or two and the
// day/night line swings about, so the night shading fades away until time
// slows down again.
const NIGHT_HIDE_SECONDS_PER_SECOND = 30 * 86_400
const NIGHT_HIDE_HOLD_SECONDS = 0.6
const NIGHT_FADE_OUT_SECONDS = 0.25
const NIGHT_FADE_IN_SECONDS = 0.6

let nightHideHoldSeconds = 0

// 0 shows night shading as normal, 1 lights every body fully.
let nightShadingHidden = 0

let bodyFixedCameraEnabled = true

let steadySpinEnabled = true

let steadySpinAnchorJulianDay:
  | number
  | undefined

let fastTimeHoldSeconds = 0

// 1 while holding the time of day, falling to 0 as the true one eases back.
let steadySpinStrength = 0

let lastFastTimeSample:
  | { julianDay: number, realTime: number }
  | undefined

function updateFastTimeState() {
  const julianDay =
    getJulianDay(
      viewer.clock.currentTime
    )

  const realTime =
    performance.now()

  if (lastFastTimeSample) {
    const realSeconds =
      Math.max(
        (realTime - lastFastTimeSample.realTime) / 1000,
        1 / 240
      )

    const rate =
      Math.abs(
        julianDay -
          lastFastTimeSample.julianDay
      ) *
      86_400 /
      realSeconds

    nightHideHoldSeconds =
      rate > NIGHT_HIDE_SECONDS_PER_SECOND
        ? NIGHT_HIDE_HOLD_SECONDS
        : nightHideHoldSeconds - realSeconds

    nightShadingHidden =
      nightHideHoldSeconds > 0
        ? Math.min(
            1,
            nightShadingHidden +
              realSeconds / NIGHT_FADE_OUT_SECONDS
          )
        : Math.max(
            0,
            nightShadingHidden -
              realSeconds / NIGHT_FADE_IN_SECONDS
          )

    if (rate > FAST_TIME_SECONDS_PER_SECOND) {
      fastTimeHoldSeconds =
        FAST_TIME_HOLD_SECONDS

      if (steadySpinAnchorJulianDay === undefined) {
        steadySpinAnchorJulianDay =
          lastFastTimeSample.julianDay
      } else if (steadySpinStrength < 1) {
        // Back to fast time while easing out: re-anchor at the time of day
        // Earth is showing now, so nothing jumps.
        steadySpinAnchorJulianDay =
          lastFastTimeSample.julianDay -
          getSteadySpinOffsetDays(
            lastFastTimeSample.julianDay,
            1
          )
      }

      steadySpinStrength = 1
    } else if (steadySpinAnchorJulianDay !== undefined) {
      fastTimeHoldSeconds -=
        realSeconds

      if (fastTimeHoldSeconds <= 0) {
        steadySpinStrength -=
          realSeconds /
          STEADY_SPIN_RELEASE_SECONDS

        if (steadySpinStrength <= 0) {
          steadySpinStrength = 0
          steadySpinAnchorJulianDay =
            undefined
        }
      }
    }
  }

  lastFastTimeSample = {
    julianDay,
    realTime,
  }

}

// Earth repeats its look every solar day; other bodies every rotation.
function getSteadySpinPeriodDays(
  name: string
): number | undefined {
  if (name === 'Earth') {
    return 1
  }

  const spin =
    namedBodySpins[name]

  return spin && name !== 'Moon'
    ? Math.abs(spin.rotationPeriodHours) / 24
    : undefined
}

// How far back from the true time to draw a body so it shows the anchored
// time of day, scaled down while the true time of day eases back in.
function getSteadySpinOffsetDays(
  julianDay: number,
  period: number
): number {
  if (steadySpinAnchorJulianDay === undefined) {
    return 0
  }

  const cycles =
    (
      julianDay -
      steadySpinAnchorJulianDay
    ) /
    period

  const ease =
    steadySpinStrength *
    steadySpinStrength *
    (3 - 2 * steadySpinStrength)

  // Nearest whole rotation, so easing out takes the short way round.
  return (cycles - Math.round(cycles)) * period * ease
}

// The rotation to draw a body with: the true one, or during fast time the
// one at the same point in its day as when fast time began.
function getDisplayedBodyRotation(
  name: string,
  time: JulianDate
) {
  const period =
    getSteadySpinPeriodDays(
      name
    )

  if (
    !steadySpinEnabled ||
    steadySpinAnchorJulianDay === undefined ||
    !period
  ) {
    return getBodyRotationMatrix(
      name,
      time
    )
  }

  // (JulianDate.addDays only moves whole days, so step in seconds.)
  return getBodyRotationMatrix(
    name,
    JulianDate.addSeconds(
      time,
      -getSteadySpinOffsetDays(
        getJulianDay(time),
        period
      ) * 86_400,
      new JulianDate()
    )
  )
}

// World-from-camera-frame rotation for the orbit camera: the tracked body's
// drawn rotation, or the ecliptic frame when it has none.
const orbitFrame =
  Matrix3.clone(
    Matrix3.IDENTITY
  )

const orbitFrameTranspose =
  Matrix3.clone(
    Matrix3.IDENTITY
  )

let orbitFrameKey:
  | object
  | undefined

// The stars are drawn at orbitFrame · starFieldOffset · J2000. Keeping the
// offset fixed while the frame turns freezes them on screen; when the frame
// is swapped for another body's, the offset absorbs the change so they don't
// jump.
const starFieldOffset =
  Matrix3.clone(
    Matrix3.IDENTITY
  )

const previousOrbitFrame =
  new Matrix3()

const orbitOverlayCanvas =
  document.createElement('canvas')

const orbitOverlayParent =
  (
    viewer.scene.canvas.parentElement ??
    viewer.container
  ) as HTMLElement

if (
  getComputedStyle(
    orbitOverlayParent
  ).position === 'static'
) {
  orbitOverlayParent.style.position =
    'relative'
}

orbitOverlayCanvas.style.position =
  'absolute'
orbitOverlayCanvas.style.inset =
  '0'
orbitOverlayCanvas.style.width =
  '100%'
orbitOverlayCanvas.style.height =
  '100%'
orbitOverlayCanvas.style.pointerEvents =
  'none'
orbitOverlayCanvas.style.zIndex =
  '1'

orbitOverlayParent.appendChild(
  orbitOverlayCanvas
)



// --------------------------------------------------
// FIXED J2000 STAR BACKGROUND
// --------------------------------------------------

const skyBoxBaseUrl = buildModuleUrl(
  'Assets/Textures/SkyBox/tycho2t3_80'
)

const starFieldJ2000 = Matrix3.fromRotationX(
  -J2000_OBLIQUITY
)

// Turned each frame with the orbit camera's frame (see updateOrbitFrame), so
// the stars stay frozen on screen however the clock moves.
const starFieldTransform =
  Matrix3.clone(
    starFieldJ2000
  )

viewer.scene.primitives.add(
  new CubeMapPanorama({
    sources: {
      positiveX: `${skyBoxBaseUrl}_px.jpg`,
      negativeX: `${skyBoxBaseUrl}_mx.jpg`,
      positiveY: `${skyBoxBaseUrl}_py.jpg`,
      negativeY: `${skyBoxBaseUrl}_my.jpg`,
      positiveZ: `${skyBoxBaseUrl}_pz.jpg`,
      negativeZ: `${skyBoxBaseUrl}_mz.jpg`,
    },

    transform: starFieldTransform,
  })
)


const earthTextureTiers: EarthTextureTier[] = [
  {
    image:
      '/textures/earth-natural-2048.jpg',
    minimumPixelDiameter: 0,
    downgradePixelDiameter: 0,
  },

  {
    image:
      '/textures/earth-natural-4096.jpg',
    minimumPixelDiameter: 220,
    downgradePixelDiameter: 160,
  },

  {
    image:
      '/textures/earth-natural-8192.jpg',
    minimumPixelDiameter: 520,
    downgradePixelDiameter: 420,
  },
]

let activeEarthTextureTierIndex =
  earthTextureTiers.length - 1

const initialEarthSurfaceTexture:
  BodyTexture =
  earthTextureTiers[
    activeEarthTextureTierIndex
  ]?.image ??
  createStylizedEarthTexture().toDataURL()

for (const tier of earthTextureTiers) {
  const image =
    new Image()

  image.src =
    tier.image
}

function updateBodyDayNightMaterial(
  primitive: Primitive,
  bodyPosition: Cartesian3
) {
  const lighting =
    litBodyPrimitives.get(primitive)

  if (!lighting || lighting.selfIlluminated) {
    return
  }

  const sunDirectionWC =
    Cartesian3.subtract(
      sunRenderPosition,
      bodyPosition,
      new Cartesian3()
    )

  if (Cartesian3.magnitude(sunDirectionWC) < 1) {
    return
  }

  Matrix4.multiplyByPointAsVector(
    viewer.camera.viewMatrix,
    sunDirectionWC,
    lighting.sunDirectionEC
  )

  Cartesian3.normalize(
    lighting.sunDirectionEC,
    lighting.sunDirectionEC
  )

  // Material uniforms are copied when Cesium builds the fabric. Reassign the
  // updated vector so each frame receives the current sun direction.
  lighting.material.uniforms.sunDirectionEC =
    lighting.sunDirectionEC

  lighting.material.uniforms.selfIlluminated =
    nightShadingHidden
}

const sunBillboardColor =
  new ConstantProperty(
    Color.WHITE
  )

const sunPositionProperty =
  new ConstantPositionProperty(
    toRenderPosition(
      sun_pos
    )
  )

let sunRenderPosition =
  toRenderPosition(
    sun_pos
  )

let sunFlareRenderPosition =
  Cartesian3.add(
    sunRenderPosition,
    Cartesian3.multiplyByScalar(
      Cartesian3.UNIT_X,
      sun_rad * 1.002,
      new Cartesian3()
    ),
    new Cartesian3()
  )

const sunFlarePositionProperty =
  new ConstantPositionProperty(
    sunFlareRenderPosition
  )

const sunBillboardState: BillboardState = {
  alpha: 1,
  visible: true,
  hiddenBySize: false,
  suppressedByContext: false,
  pixelDiameter: 0,
}

const trackableBodies =
  new Set<Entity>()

const sunEntity = viewer.entities.add({
  name: 'Sun',

  position:
    sunPositionProperty,

  ellipsoid: {
    show:
      false,

    radii:
      new Cartesian3(
        sun_rad,
        sun_rad,
        sun_rad
      ),

    stackPartitions:
      BODY_STACK_PARTITIONS,

    slicePartitions:
      BODY_SLICE_PARTITIONS,

    material:
      Color.fromCssColorString(
        '#ffb300'
      ),
  },

})

const sunBodyPrimitive =
  createBodyPrimitive(
    sunEntity,
    sun_rad,
    '#ffb300',
    sunRenderPosition,
    undefined,
    true
  )

trackableBodies.add(
  sunEntity
)

// The flare lives just above the visible, camera-facing solar surface. That
// avoids it being depth-hidden by the Sun itself, while normal depth testing
// still hides it behind any nearer planet or moon.
const sunFlareEntity = viewer.entities.add({
  name: 'Sun flare',
  position: sunFlarePositionProperty,
  billboard: {
    image: makeSunFlareIcon(),
    width: 144,
    height: 144,
    scaleByDistance: new NearFarScalar(
      AU * 0.25,
      1,
      AU * 45,
      0.36
    ),
    color: sunBillboardColor,
  },
})


// --------------------------------------------------
// PLANETS
// --------------------------------------------------

const planetRenderData: PlanetRenderData[] = []

let saturnRingPrimitive:
  | Primitive
  | undefined

for (const planet of planets) {
  const plutoCharonPositions =
    planet.name === 'Pluto'
      ? getPlutoCharonPhysicalPositions(
          viewer.clock.currentTime
        )
      : undefined

  const initialPhysicalPosition =
    plutoCharonPositions?.pluto ??
    getPlanetPosition(
      planet,
      viewer.clock.currentTime
    )

  const initialPosition =
    toRenderPosition(
      initialPhysicalPosition
    )

  const positionProperty =
    new ConstantPositionProperty(
      initialPosition
    )

  const billboardColor =
    new ConstantProperty(
      Color.WHITE
    )

  const billboardState: BillboardState = {
    alpha: 1,
    visible: true,
    hiddenBySize: false,
    suppressedByContext: false,
    pixelDiameter: 0,
  }

  const physicalOrbitPositions =
    createOrbitPositions(
      planet,
      viewer.clock.currentTime
    )

  const orbitPositions =
    new ConstantProperty(
      toRenderPositions(
        physicalOrbitPositions
      )
    )

  const binaryOrbitPositions =
    plutoCharonPositions
      ? new ConstantProperty(
          toRenderPositions(
            createPlutoBarycentricOrbitPositions(
              plutoCharonPositions.barycentre,
              plutoCharonPositions.plutoOrbitRadius,
              viewer.clock.currentTime
            )
          )
        )
      : undefined


  // --------------------------------------------------
  // ORBIT
  // --------------------------------------------------

  viewer.entities.add({
    name:
      `${planet.name} Orbit`,

    polyline: {
      show:
        false,

      positions:
        orbitPositions,

      width: 2,

      arcType:
        ArcType.NONE,

      material:
        Color
          .fromCssColorString(
            planet.colour
          )
          .withAlpha(0.75),
    },
  })


  // --------------------------------------------------
  // PLANET
  // --------------------------------------------------

  const planetEntity = viewer.entities.add({
    name:
      planet.name,

    position:
      positionProperty,

    ellipsoid: {
      show:
        false,

      radii:
        new Cartesian3(
          planet.radius,
          planet.radius,
          planet.radius
        ),

      stackPartitions:
        BODY_STACK_PARTITIONS,

      slicePartitions:
        BODY_SLICE_PARTITIONS,

      material:
        Color.fromCssColorString(
          planet.colour
        ),
    },

    billboard: {
      image:
        makeCircleIcon(
          planet.colour
        ),

      width: 32,
      height: 32,

      color:
        billboardColor,

      disableDepthTestDistance:
        Number.POSITIVE_INFINITY,
    },
  })

  const bodyPrimitive =
    createBodyPrimitive(
      planetEntity,
      planet.radius,
      planet.colour,
      initialPosition,
      planet.name === 'Earth'
        ? initialEarthSurfaceTexture
        : undefined
    )

  if (planet.name === 'Saturn') {
    saturnRingPrimitive =
      createSaturnRingsPrimitive(
        planetEntity,
        planet.radius,
        initialPosition
      )
  }

  trackableBodies.add(
    planetEntity
  )

  planetRenderData.push({
    planet,
    entity: planetEntity,
    bodyPrimitive,
    positionProperty,
    billboardColor,
    billboardState,
    physicalPosition:
      initialPhysicalPosition,
    currentPosition: initialPosition,
    orbitNormal:
      getPlanetOrbitNormal(
        planet,
        viewer.clock.currentTime
      ),
    physicalOrbitPositions,
    orbitPositions,
    binaryOrbitPositions,
  })
}

const earthRenderData =
  planetRenderData.find(
    (renderData) =>
      renderData.planet.name ===
        'Earth'
  )

const moonRenderData: MoonRenderData[] = []

for (const moon of majorMoons) {
  const parent =
    planetRenderData.find(
      (
        renderData
      ) =>
        renderData.planet.name === moon.parent
    )

  if (!parent) {
    continue
  }

  const initialPhysicalPosition =
    getMoonPosition(
      moon,
      parent.physicalPosition,
      viewer.clock.currentTime
    )

  const initialPosition =
    toRenderPosition(
      initialPhysicalPosition
    )

  const positionProperty =
    new ConstantPositionProperty(
      initialPosition
    )

  const billboardColor =
    new ConstantProperty(
      Color.TRANSPARENT
    )

  const billboardState: BillboardState = {
    alpha: 0,
    visible: false,
    hiddenBySize: false,
    suppressedByContext: false,
    pixelDiameter: 0,
  }

  const orbitPositions =
    new ConstantProperty(
      toRenderPositions(
        createMoonOrbitPositions(
          moon,
          parent.physicalPosition,
          viewer.clock.currentTime
        )
      )
    )


  // --------------------------------------------------
  // MOON ORBIT
  // --------------------------------------------------

  viewer.entities.add({
    name:
      `${moon.name} Orbit`,

    polyline: {
      show:
        false,

      positions:
        orbitPositions,

      width: 1.5,

      arcType:
        ArcType.NONE,

      material:
        Color
          .fromCssColorString(
            moon.colour
          )
          .withAlpha(0.65),
    },
  })


  // --------------------------------------------------
  // MOON
  // --------------------------------------------------

  const moonEntity = viewer.entities.add({
    name:
      moon.name,

    position:
      positionProperty,

    ellipsoid: {
      show:
        false,

      radii:
        new Cartesian3(
          moon.radius,
          moon.radius,
          moon.radius
        ),

      stackPartitions:
        BODY_STACK_PARTITIONS,

      slicePartitions:
        BODY_SLICE_PARTITIONS,

      material:
        Color.fromCssColorString(
          moon.colour
        ),
    },

    billboard: {
      image:
        moon.isSpacecraft
          ? moon.name === 'JWST'
            ? makeJwstIcon()
            : makeIssIcon()
          : makeCircleIcon(
              moon.colour
            ),

      width:
        moon.isSpacecraft
          ? 34
          : 20,
      height:
        moon.isSpacecraft
          ? 34
          : 20,

      color:
        billboardColor,

      disableDepthTestDistance:
        Number.POSITIVE_INFINITY,
    },
  })

  const bodyPrimitive =
    moon.isSpacecraft
      ? moon.name === 'JWST'
        ? createJwstPrimitive(
          moonEntity,
          initialPosition
        )
        : createIssPrimitive(
          moonEntity,
          initialPosition
        )
      : createBodyPrimitive(
        moonEntity,
        moon.radius,
        moon.colour,
        initialPosition,
        moon.name === 'Moon'
          ? moonSurfaceTexture
          : undefined
      )

  trackableBodies.add(
    moonEntity
  )

  moonRenderData.push({
    moon,
    parent,
    entity: moonEntity,
    bodyPrimitive,
    positionProperty,
    billboardColor,
    billboardState,
    physicalPosition:
      initialPhysicalPosition,
    currentPosition: initialPosition,
    orbitNormal:
      getMoonOrbitNormal(
        moon,
        viewer.clock.currentTime
      ),
    orbitPositions,
  })
}


// --------------------------------------------------
// LIVE TUNING PANEL
// --------------------------------------------------

type SettingsTarget = {
  id: string
  label: string
  kind: BodyKind
  bodyName?: string
}

type RefreshableControl = {
  refresh: () => void
}

const settingsTargets: SettingsTarget[] = [
  {
    id: 'default:sun',
    label: 'Sun defaults',
    kind: 'sun',
  },

  {
    id: 'default:planet',
    label: 'Planet defaults',
    kind: 'planet',
  },

  {
    id: 'default:moon',
    label: 'Moon defaults',
    kind: 'moon',
  },

  {
    id: 'default:spacecraft',
    label: 'Spacecraft defaults',
    kind: 'spacecraft',
  },

  {
    id: 'body:Sun',
    label: 'Sun',
    kind: 'sun',
    bodyName: 'Sun',
  },

  ...planetRenderData.map(
    (renderData) => ({
      id:
        `body:${renderData.planet.name}`,
      label:
        renderData.planet.name,
      kind:
        'planet' as BodyKind,
      bodyName:
        renderData.planet.name,
    })
  ),

  ...moonRenderData
    .filter(
      (renderData) =>
        !renderData.moon.isSpacecraft
    )
    .map(
    (renderData) => ({
      id:
        `body:${renderData.moon.name}`,
      label:
        `${renderData.moon.name} (${renderData.parent.planet.name})`,
      kind:
        'moon' as BodyKind,
      bodyName:
        renderData.moon.name,
    })
  ),

  ...moonRenderData
    .filter(
      (renderData) =>
        renderData.moon.isSpacecraft
    )
    .map(
      (renderData) => ({
        id:
          `body:${renderData.moon.name}`,
        label:
          `${renderData.moon.name} (Spacecraft)`,
        kind:
          'spacecraft' as BodyKind,
        bodyName:
          renderData.moon.name,
      })
    ),
]

let activeSettingsTarget =
  settingsTargets[2]

const refreshableControls:
  RefreshableControl[] = []

const settingsButton =
  document.createElement(
    'button'
  )

settingsButton.type =
  'button'
settingsButton.className =
  'solar-settings-button'
settingsButton.textContent =
  'Settings'

const settingsPanel =
  document.createElement(
    'section'
  )

settingsPanel.className =
  'solar-settings-panel'
settingsPanel.hidden =
  true
settingsPanel.setAttribute(
  'aria-label',
  'Solar tuning settings'
)

const settingsHeader =
  document.createElement(
    'div'
  )

settingsHeader.className =
  'solar-settings-header'

const settingsTitle =
  document.createElement(
    'h2'
  )

settingsTitle.textContent =
  'Live settings'

const settingsCloseButton =
  document.createElement(
    'button'
  )

settingsCloseButton.type =
  'button'
settingsCloseButton.textContent =
  'Close'

settingsHeader.append(
  settingsTitle,
  settingsCloseButton
)

const settingsTargetRow =
  document.createElement(
    'label'
  )

settingsTargetRow.className =
  'solar-setting-row solar-setting-row-select'

const settingsTargetLabel =
  document.createElement(
    'span'
  )

settingsTargetLabel.textContent =
  'Target'
configureSettingLabel(
  settingsTargetLabel,
  'Choose whether the per-body controls edit a default body type or one specific body.'
)

const settingsTargetSelect =
  document.createElement(
    'select'
  )

for (const target of settingsTargets) {
  const option =
    document.createElement(
      'option'
    )

  option.value =
    target.id
  option.textContent =
    target.label

  settingsTargetSelect.appendChild(
    option
  )
}

settingsTargetSelect.value =
  activeSettingsTarget.id

settingsTargetRow.append(
  settingsTargetLabel,
  settingsTargetSelect
)

const settingsActions =
  document.createElement(
    'div'
  )

settingsActions.className =
  'solar-settings-actions'

const settingsUseSelectedButton =
  document.createElement(
    'button'
  )

settingsUseSelectedButton.type =
  'button'
settingsUseSelectedButton.textContent =
  'Switch to selected body'

const settingsResetButton =
  document.createElement(
    'button'
  )

settingsResetButton.type =
  'button'
settingsResetButton.textContent =
  "Reset this body's settings"

const settingsResetGlobalButton =
  document.createElement(
    'button'
  )

settingsResetGlobalButton.type =
  'button'
settingsResetGlobalButton.textContent =
  'Reset global settings'

const settingsCopyButton =
  document.createElement(
    'button'
  )

settingsCopyButton.type =
  'button'
settingsCopyButton.textContent =
  'Copy settings dump'

settingsActions.append(
  settingsUseSelectedButton,
  settingsResetButton,
  settingsResetGlobalButton,
  settingsCopyButton
)

const settingsCopyStatus =
  document.createElement(
    'div'
  )

settingsCopyStatus.className =
  'solar-settings-status'
settingsCopyStatus.setAttribute(
  'aria-live',
  'polite'
)

const settingsScopeNote =
  document.createElement(
    'p'
  )

settingsScopeNote.className =
  'solar-settings-note'
settingsScopeNote.textContent =
  'Per-body sections edit the selected target. Global sections affect every body.'

function getSettingsTargetById(
  targetId: string
) {
  return (
    settingsTargets.find(
      (target) =>
        target.id === targetId
    ) ??
    settingsTargets[2]
  )
}

function getActiveBodySettings() {
  if (
    activeSettingsTarget.bodyName
  ) {
    return getBodyTuningSettings(
      activeSettingsTarget.bodyName,
      activeSettingsTarget.kind
    )
  }

  return bodyTuningSettings[
    activeSettingsTarget.kind
  ]
}

function getMutableActiveBodySettings() {
  if (
    activeSettingsTarget.bodyName
  ) {
    const existingOverride =
      bodyTuningOverrides.get(
        activeSettingsTarget.bodyName
      )

    if (existingOverride) {
      return existingOverride
    }

    const override =
      cloneBodyTuningSettings(
        getBodyTuningSettings(
          activeSettingsTarget.bodyName,
          activeSettingsTarget.kind
        )
      )

    bodyTuningOverrides.set(
      activeSettingsTarget.bodyName,
      override
    )

    return override
  }

  return bodyTuningSettings[
    activeSettingsTarget.kind
  ]
}

function refreshSettingsControls() {
  spacecraftCameraSection.hidden =
    activeSettingsTarget.kind !==
    'spacecraft'

  for (const control of refreshableControls) {
    control.refresh()
  }
}

let settingsCopyStatusTimer:
  number |
  undefined

function showSettingsCopyStatus(
  text: string
) {
  settingsCopyStatus.textContent =
    text

  if (
    settingsCopyStatusTimer !==
    undefined
  ) {
    window.clearTimeout(
      settingsCopyStatusTimer
    )
  }

  settingsCopyStatusTimer =
    window.setTimeout(
      () => {
        settingsCopyStatus.textContent =
          ''
        settingsCopyStatusTimer =
          undefined
      },
      2500
    )
}

function createSettingsDump() {
  const bodyDefaults:
    Record<
      BodyKind,
      BodyTuningSettings
    > = {
      sun:
        cloneBodyTuningSettings(
          bodyTuningSettings.sun
        ),
      planet:
        cloneBodyTuningSettings(
          bodyTuningSettings.planet
        ),
      moon:
        cloneBodyTuningSettings(
          bodyTuningSettings.moon
        ),
      spacecraft:
        cloneBodyTuningSettings(
          bodyTuningSettings.spacecraft
        ),
    }

  const bodyOverrides =
    Object.fromEntries(
      Array
        .from(
          bodyTuningOverrides.entries()
        )
        .sort(
          ([left], [right]) =>
            left.localeCompare(
              right
            )
        )
        .map(
          ([
            bodyName,
            settings,
          ]) => [
            bodyName,
            cloneBodyTuningSettings(
              settings
            ),
          ]
        )
    )

  const resolvedBodies =
    Object.fromEntries(
      settingsTargets
        .filter(
          (target) =>
            Boolean(
              target.bodyName
            )
        )
        .map(
          (target) => {
            const bodyName =
              target.bodyName ??
              target.label

            return [
              bodyName,
              {
                label:
                  target.label,
                kind:
                  target.kind,
                settings:
                  cloneBodyTuningSettings(
                    getBodyTuningSettings(
                      bodyName,
                      target.kind
                    )
                  ),
              },
            ]
          }
        )
    )

  return JSON.stringify(
    {
      version: 2,
      activeTarget:
        {
          id:
            activeSettingsTarget.id,
          label:
            activeSettingsTarget.label,
          kind:
            activeSettingsTarget.kind,
          bodyName:
            activeSettingsTarget.bodyName,
        },
      bodyDefaults,
      bodyOverrides,
      resolvedBodies,
      globalOrbit:
        {
          ...orbitTuningSettings,
        },
      globalCamera:
        {
          ...cameraTuningSettings,
        },
    },
    null,
    2
  )
}

function fallbackCopyTextToClipboard(
  text: string
) {
  const textarea =
    document.createElement(
      'textarea'
    )

  textarea.value =
    text
  textarea.setAttribute(
    'readonly',
    'true'
  )
  textarea.style.position =
    'fixed'
  textarea.style.left =
    '-9999px'
  textarea.style.top =
    '0'

  document.body.appendChild(
    textarea
  )
  textarea.select()

  const copied =
    document.execCommand(
      'copy'
    )

  textarea.remove()

  if (!copied) {
    throw new Error(
      'Copy command was not available.'
    )
  }
}

async function copyTextToClipboard(
  text: string
) {
  if (
    navigator.clipboard &&
    navigator.clipboard.writeText
  ) {
    try {
      await navigator
        .clipboard
        .writeText(
          text
        )
      return
    } catch {
      // Fall back for browsers that expose the API
      // but deny writes outside their preferred path.
    }
  }

  fallbackCopyTextToClipboard(
    text
  )
}

function createSettingsSection(
  title: string
) {
  const section =
    document.createElement(
      'details'
    )

  section.className =
    'solar-settings-section'
  section.open =
    false

  const summary =
    document.createElement(
      'summary'
    )

  summary.textContent =
    title

  section.appendChild(
    summary
  )

  return section
}

function formatSettingNumber(
  value: number
) {
  return Number.isInteger(
    value
  )
    ? value.toString()
    : Number(
      value.toFixed(
        2
      )
    ).toString()
}

function configureSettingLabel(
  label: HTMLElement,
  tooltipText: string
) {
  label.className =
    'solar-setting-label'
  label.title =
    tooltipText
  label.tabIndex =
    0
}

type NumberControlOptions = {
  clamp?: boolean
}

function createNumberControl(
  section: HTMLElement,
  labelText: string,
  tooltipText: string,
  min: number,
  max: number,
  step: number,
  getValue: () => number,
  setValue: (value: number) => void,
  options: NumberControlOptions = {}
) {
  const clamp =
    options.clamp ?? true

  const row =
    document.createElement(
      'label'
    )

  row.className =
    'solar-setting-row'

  const label =
    document.createElement(
      'span'
    )

  label.textContent =
    labelText
  configureSettingLabel(
    label,
    tooltipText
  )

  const controls =
    document.createElement(
      'div'
    )

  controls.className =
    'solar-setting-control'

  const range =
    document.createElement(
      'input'
    )

  range.type =
    'range'
  range.min =
    min.toString()
  range.max =
    max.toString()
  range.step =
    step.toString()

  const number =
    document.createElement(
      'input'
    )

  number.type =
    'number'
  number.step =
    step.toString()

  if (clamp) {
    number.min =
      min.toString()
    number.max =
      max.toString()
  }

  const setInputs =
    (value: number) => {
      const text =
        value.toString()

      range.value =
        text
      number.value =
        text
    }

  const commitValue =
    (value: number) => {
      if (
        !Number.isFinite(
          value
        )
      ) {
        return
      }

      const nextValue =
        clamp
          ? Math.min(
              max,
              Math.max(
                min,
                value
              )
            )
          : value

      setValue(
        nextValue
      )
      setInputs(
        nextValue
      )
    }

  range.addEventListener(
    'input',
    () => {
      commitValue(
        Number(
          range.value
        )
      )
    }
  )

  number.addEventListener(
    'input',
    () => {
      commitValue(
        Number(
          number.value
        )
      )
    }
  )

  controls.append(
    range,
    number
  )

  row.append(
    label,
    controls
  )

  section.appendChild(
    row
  )

  const control = {
    refresh: () => {
      setInputs(
        getValue()
      )
    },
  }

  refreshableControls.push(
    control
  )

  control.refresh()
}

function createReadOnlyNumberControl(
  section: HTMLElement,
  labelText: string,
  tooltipText: string,
  getValue: () => number
) {
  const row =
    document.createElement(
      'div'
    )

  row.className =
    'solar-setting-row'

  const label =
    document.createElement(
      'span'
    )

  label.textContent =
    labelText
  configureSettingLabel(
    label,
    tooltipText
  )

  const output =
    document.createElement(
      'output'
    )

  output.className =
    'solar-setting-readonly'

  row.append(
    label,
    output
  )

  section.appendChild(
    row
  )

  const control = {
    refresh: () => {
      output.textContent =
        formatSettingNumber(
          getValue()
        )
    },
  }

  refreshableControls.push(
    control
  )

  control.refresh()
}

function createCheckboxControl(
  section: HTMLElement,
  labelText: string,
  tooltipText: string,
  getValue: () => boolean,
  setValue: (value: boolean) => void
) {
  const row =
    document.createElement(
      'label'
    )

  row.className =
    'solar-setting-row solar-setting-row-checkbox'

  const checkbox =
    document.createElement(
      'input'
    )

  checkbox.type =
    'checkbox'

  const label =
    document.createElement(
      'span'
    )

  label.textContent =
    labelText
  configureSettingLabel(
    label,
    tooltipText
  )

  checkbox.addEventListener(
    'change',
    () => {
      setValue(
        checkbox.checked
      )
    }
  )

  row.append(
    checkbox,
    label
  )

  section.appendChild(
    row
  )

  const control = {
    refresh: () => {
      checkbox.checked =
        getValue()
    },
  }

  refreshableControls.push(
    control
  )

  control.refresh()
}

const iconSection =
  createSettingsSection(
    'Per-body thresholds'
  )

createNumberControl(
  iconSection,
  'Icon fade out px',
  'Pixel diameter where this body starts switching from its icon to its physical sphere.',
  0,
  128,
  0.5,
  () =>
    getActiveBodySettings()
      .iconFadeOutPixelDiameter,
  (value) => {
    const settings =
      getMutableActiveBodySettings()

    settings.iconFadeOutPixelDiameter =
      value
    syncDerivedBodyTuningSettings(
      settings
    )
    refreshSettingsControls()
  }
)

createReadOnlyNumberControl(
  iconSection,
  'Icon fade in px',
  'Locked value derived from fade out. It gives the icon a small hysteresis gap so it does not flicker near the threshold.',
  () =>
    getActiveBodySettings()
      .iconFadeInPixelDiameter
)

createNumberControl(
  iconSection,
  'Orbit hide px',
  "Pixel diameter where this body's own orbit line hides as the body becomes large on screen.",
  0,
  256,
  0.5,
  () =>
    getActiveBodySettings()
      .orbitHidePixelDiameter,
  (value) => {
    getMutableActiveBodySettings()
      .orbitHidePixelDiameter =
      value
  }
)

createNumberControl(
  iconSection,
  'Local view px',
  'Pixel diameter that counts as a close local view around the tracked body for hiding distant clutter.',
  0,
  128,
  0.5,
  () =>
    getActiveBodySettings()
      .localViewPixelDiameter,
  (value) => {
    getMutableActiveBodySettings()
      .localViewPixelDiameter =
      value
  }
)

const gapSection =
  createSettingsSection(
    'Per-body orbit gaps'
  )

createNumberControl(
  gapSection,
  'Gap icon px',
  'Icon-size estimate used when cutting a gap in this body orbit line around the body marker.',
  0,
  96,
  0.5,
  () =>
    getActiveBodySettings()
      .orbitGapIconPixels,
  (value) => {
    getMutableActiveBodySettings()
      .orbitGapIconPixels =
      value
  }
)

const spacecraftCameraSection =
  createSettingsSection(
    'Spacecraft camera'
  )

spacecraftCameraSection.hidden =
  true

createNumberControl(
  spacecraftCameraSection,
  'Closest range m',
  'Closest distance the camera may come to this spacecraft, measured from its centre. Zoom slows smoothly as it approaches this range.',
  0.1,
  500,
  0.1,
  () =>
    getActiveBodySettings()
      .spacecraftMinimumRange,
  (value) => {
    getMutableActiveBodySettings()
      .spacecraftMinimumRange =
      value
  },
  {
    clamp: false,
  }
)

createNumberControl(
  gapSection,
  'Gap min radius',
  'Smallest screen-space gap radius allowed around this body on its orbit line.',
  0,
  64,
  0.5,
  () =>
    getActiveBodySettings()
      .orbitGapMinRadius,
  (value) => {
    getMutableActiveBodySettings()
      .orbitGapMinRadius =
      value
  }
)

createNumberControl(
  gapSection,
  'Gap max radius',
  'Largest screen-space gap radius allowed around this body on its orbit line.',
  0,
  128,
  0.5,
  () =>
    getActiveBodySettings()
      .orbitGapMaxRadius,
  (value) => {
    getMutableActiveBodySettings()
      .orbitGapMaxRadius =
      value
  }
)

createNumberControl(
  gapSection,
  'Gap padding',
  'Extra pixels added around the body marker before its orbit line resumes.',
  0,
  64,
  0.5,
  () =>
    getActiveBodySettings()
      .orbitGapPadding,
  (value) => {
    getMutableActiveBodySettings()
      .orbitGapPadding =
      value
  }
)

const globalOrbitSection =
  createSettingsSection(
    'Global orbit lines'
  )

createCheckboxControl(
  globalOrbitSection,
  'Hide planet orbits in local view',
  'When viewing a body up close, hide unrelated planet orbit lines so the local system stays readable.',
  () =>
    orbitTuningSettings
      .hidePlanetOrbitsInTrackedLocalView,
  (value) => {
    orbitTuningSettings
      .hidePlanetOrbitsInTrackedLocalView =
      value
  }
)

createNumberControl(
  globalOrbitSection,
  'Gap alpha threshold',
  'Lowest projected gap strength that still cuts the orbit line.',
  0,
  1,
  0.01,
  () =>
    orbitTuningSettings
      .alphaGapThreshold,
  (value) => {
    orbitTuningSettings
      .alphaGapThreshold =
      value
  }
)

createNumberControl(
  globalOrbitSection,
  'Max segment ratio',
  'Maximum orbit segment length relative to the viewport before the overlay splits or skips it.',
  0.1,
  2,
  0.05,
  () =>
    orbitTuningSettings
      .maxSegmentLengthRatio,
  (value) => {
    orbitTuningSettings
      .maxSegmentLengthRatio =
      value
  }
)

createNumberControl(
  globalOrbitSection,
  'Planet orbit alpha',
  'Opacity for all planet orbit lines.',
  0,
  1,
  0.01,
  () =>
    orbitTuningSettings
      .planetOrbitAlpha,
  (value) => {
    orbitTuningSettings
      .planetOrbitAlpha =
      value
  }
)

createNumberControl(
  globalOrbitSection,
  'Planet orbit width',
  'Line width in pixels for all planet orbit lines.',
  0.25,
  5,
  0.25,
  () =>
    orbitTuningSettings
      .planetOrbitWidth,
  (value) => {
    orbitTuningSettings
      .planetOrbitWidth =
      value
  }
)

createNumberControl(
  globalOrbitSection,
  'Moon orbit alpha',
  'Opacity for all moon orbit lines.',
  0,
  1,
  0.01,
  () =>
    orbitTuningSettings
      .moonOrbitAlpha,
  (value) => {
    orbitTuningSettings
      .moonOrbitAlpha =
      value
  }
)

createNumberControl(
  globalOrbitSection,
  'Moon orbit width',
  'Line width in pixels for all moon orbit lines.',
  0.25,
  5,
  0.25,
  () =>
    orbitTuningSettings
      .moonOrbitWidth,
  (value) => {
    orbitTuningSettings
      .moonOrbitWidth =
      value
  }
)

const cameraSection =
  createSettingsSection(
    'Global camera'
  )

createNumberControl(
  cameraSection,
  'Surface zoom x radius',
  'Closest radial camera distance from the active body centre. 1 touches the surface; the default 1.55 stops at 0.55 body radii above it. Values below 1 permit close-up views inside the rendered sphere. The number box accepts any value; the slider is only a convenient range.',
  0,
  2,
  0.01,
  () =>
    cameraTuningSettings
      .surfaceZoomLimitMultiplier,
  (value) => {
    cameraTuningSettings
      .surfaceZoomLimitMultiplier =
      value
  },
  {
    clamp: false,
  }
)

createNumberControl(
  cameraSection,
  'Zoom step',
  'Fraction of the remaining height above the surface limit that one wheel notch moves. The same step works at every scale, from spacecraft to the outer planets.',
  0.02,
  1,
  0.01,
  () =>
    cameraTuningSettings
      .zoomStepFraction,
  (value) => {
    cameraTuningSettings
      .zoomStepFraction =
      value
  },
  {
    clamp: false,
  }
)

createNumberControl(
  cameraSection,
  'Orbit speed deg/px',
  'Degrees the camera swings around the target for each pixel of drag.',
  0.02,
  1,
  0.01,
  () =>
    cameraTuningSettings
      .orbitDegreesPerPixel,
  (value) => {
    cameraTuningSettings
      .orbitDegreesPerPixel =
      value
  },
  {
    clamp: false,
  }
)

createNumberControl(
  cameraSection,
  'Cursor zoom starts x radius above surface',
  'Above this altitude, wheel and pinch zoom stay centred on the targeted body. At or below it, zoom follows the pointer for close inspection. Set 0 to keep centred zoom until the surface.',
  0,
  5,
  0.05,
  () =>
    cameraTuningSettings
      .cursorZoomStartAltitudeMultiplier,
  (value) => {
    cameraTuningSettings
      .cursorZoomStartAltitudeMultiplier =
      value
  },
  {
    clamp: false,
  }
)

createCheckboxControl(
  cameraSection,
  'Fly to new target',
  'Animate the camera from the current body to the new one when you double-click a body. Off switches instantly and keeps the current distance.',
  () =>
    cameraTuningSettings
      .flyToEnabled,
  (value) => {
    cameraTuningSettings
      .flyToEnabled =
      value
  }
)

createNumberControl(
  cameraSection,
  'Fly-to seconds',
  'How long a fly-to takes.',
  0.25,
  8,
  0.25,
  () =>
    cameraTuningSettings
      .flyToSeconds,
  (value) => {
    cameraTuningSettings
      .flyToSeconds =
      value
  },
  {
    clamp: false,
  }
)

createCheckboxControl(
  cameraSection,
  'Turn with the tracked body',
  'Turn the camera with the body you are tracking, so it stays perfectly still on screen while time runs or you scrub the timeline; the Sun and stars move instead. Off keeps the camera fixed to the stars.',
  () =>
    bodyFixedCameraEnabled,
  (value) => {
    bodyFixedCameraEnabled =
      value
  }
)

createCheckboxControl(
  cameraSection,
  'Sun glare',
  'Draw the Sun with a camera-lens glare: bloom, starburst and lens ghosts. It fades when a planet or moon covers the Sun.',
  () =>
    isSunGlareEnabled(),
  (value) => {
    setSunGlareEnabled(
      value
    )
  }
)

createCheckboxControl(
  cameraSection,
  'Steady spin in fast time',
  'When time runs faster than about two hours a second, or while scrubbing, hold each planet at the same time of day so the day/night line stays put. The true time of day eases back in when you stop.',
  () =>
    steadySpinEnabled,
  (value) => {
    steadySpinEnabled =
      value
  }
)

const historySection =
  createSettingsSection(
    'History on Earth'
  )

createCheckboxControl(
  historySection,
  'Historical borders',
  'Shade countries and empires on Earth using the most recent historical-basemaps map at or before the current date. Borders before about 1500 are rough.',
  areBordersEnabled,
  setBordersEnabled
)

createCheckboxControl(
  historySection,
  'Country names',
  'Label the larger countries and empires on the borders map.',
  areBorderLabelsEnabled,
  setBorderLabelsEnabled
)

createCheckboxControl(
  historySection,
  'Ping historical events',
  'Pulse a marker on Earth when the clock passes an event from the Events list.',
  areEventMarkersEnabled,
  setEventMarkersEnabled
)

settingsPanel.append(
  settingsHeader,
  settingsTargetRow,
  settingsActions,
  settingsCopyStatus,
  settingsScopeNote,
  iconSection,
  gapSection,
  spacecraftCameraSection,
  globalOrbitSection,
  cameraSection,
  historySection
)

const infoButton =
  document.createElement(
    'button'
  )

infoButton.type =
  'button'
infoButton.className =
  'solar-info-button'
infoButton.textContent =
  'Body info'
infoButton.hidden =
  true
infoButton.title =
  'Show information about the selected body.'

const infoPanel =
  document.createElement(
    'section'
  )

infoPanel.className =
  'solar-info-panel'
infoPanel.hidden =
  true
infoPanel.setAttribute(
  'aria-label',
  'Selected body information'
)

const infoHeader =
  document.createElement(
    'div'
  )

infoHeader.className =
  'solar-info-header'

const infoTitle =
  document.createElement(
    'h2'
  )

infoTitle.textContent =
  'Body information'

const infoCloseButton =
  document.createElement(
    'button'
  )

infoCloseButton.type =
  'button'
infoCloseButton.textContent =
  'Close'

infoHeader.append(
  infoTitle,
  infoCloseButton
)

const infoList =
  document.createElement(
    'dl'
  )

infoList.className =
  'solar-info-list'

infoPanel.append(
  infoHeader,
  infoList
)

orbitOverlayParent.append(
  settingsButton,
  infoButton,
  settingsPanel,
  infoPanel
)

settingsButton.addEventListener(
  'click',
  () => {
    settingsPanel.hidden =
      !settingsPanel.hidden
    infoPanel.hidden =
      true
  }
)

settingsCloseButton.addEventListener(
  'click',
  () => {
    settingsPanel.hidden =
      true
  }
)

infoButton.addEventListener(
  'click',
  () => {
    infoPanel.hidden =
      !infoPanel.hidden
    settingsPanel.hidden =
      true
    updateSelectedBodyInfo()
  }
)

infoCloseButton.addEventListener(
  'click',
  () => {
    infoPanel.hidden =
      true
  }
)

settingsTargetSelect.addEventListener(
  'change',
  () => {
    activeSettingsTarget =
      getSettingsTargetById(
        settingsTargetSelect.value
      )

    refreshSettingsControls()
  }
)

settingsUseSelectedButton.addEventListener(
  'click',
  () => {
    const info =
      getBodyInfoForEntity(
        viewer.selectedEntity ??
          activeCameraTargetEntity
      )

    if (!info) {
      return
    }

    const targetId =
      `body:${info.name}`

    activeSettingsTarget =
      getSettingsTargetById(
        targetId
      )

    settingsTargetSelect.value =
      activeSettingsTarget.id

    refreshSettingsControls()
  }
)

settingsResetButton.addEventListener(
  'click',
  () => {
    if (
      activeSettingsTarget.bodyName
    ) {
      bodyTuningOverrides.delete(
        activeSettingsTarget.bodyName
      )
    } else {
      Object.assign(
        bodyTuningSettings[
          activeSettingsTarget.kind
        ],
        DEFAULT_BODY_TUNING_SETTINGS[
          activeSettingsTarget.kind
        ]
      )
    }

    refreshSettingsControls()
  }
)

settingsResetGlobalButton.addEventListener(
  'click',
  () => {
    Object.assign(
      orbitTuningSettings,
      DEFAULT_ORBIT_TUNING_SETTINGS
    )

    Object.assign(
      cameraTuningSettings,
      DEFAULT_CAMERA_TUNING_SETTINGS
    )

    refreshSettingsControls()
  }
)

settingsCopyButton.addEventListener(
  'click',
  () => {
    copyTextToClipboard(
      createSettingsDump()
    )
      .then(
        () => {
          showSettingsCopyStatus(
            'Copied settings dump'
          )
        }
      )
      .catch(
        () => {
          showSettingsCopyStatus(
            'Copy failed'
          )
        }
      )
  }
)


// --------------------------------------------------
// BODY TRACKING
// --------------------------------------------------

const SELECTION_RETICLE_HALF_SIZE =
  42

function getSelectedBodyAtReticule(
  position: Cartesian2
) {
  const selectedEntity =
    viewer.selectedEntity

  if (
    !selectedEntity ||
    !trackableBodies.has(
      selectedEntity
    )
  ) {
    return undefined
  }

  const bodyPosition =
    getEntityRenderPosition(
      selectedEntity
    )

  if (!bodyPosition) {
    return undefined
  }

  const reticuleCentre =
    getScreenPosition(
      bodyPosition
    )

  if (!reticuleCentre) {
    return undefined
  }

  return (
    Math.abs(
      position.x - reticuleCentre.x
    ) <= SELECTION_RETICLE_HALF_SIZE &&
    Math.abs(
      position.y - reticuleCentre.y
    ) <= SELECTION_RETICLE_HALF_SIZE
  )
    ? selectedEntity
    : undefined
}

function getTrackableBodyAt(
  position: Cartesian2,
  includeSelectedReticule = false
) {
  if (includeSelectedReticule) {
    const selectedReticuleEntity =
      getSelectedBodyAtReticule(
        position
      )

    if (selectedReticuleEntity) {
      return selectedReticuleEntity
    }
  }

  const picked =
    viewer.scene.pick(
      position
    ) as
      | {
        id?: Entity
      }
      | undefined

  if (picked?.id === sunFlareEntity) {
    return sunEntity
  }

  if (
    picked?.id &&
    trackableBodies.has(
      picked.id
    )
  ) {
    return picked.id
  }

  return undefined
}

function getDistanceToScreenSegment(
  point: Cartesian2,
  start: Cartesian2,
  end: Cartesian2
) {
  const deltaX =
    end.x - start.x
  const deltaY =
    end.y - start.y
  const lengthSquared =
    deltaX * deltaX +
    deltaY * deltaY

  if (lengthSquared === 0) {
    return Cartesian2.distance(
      point,
      start
    )
  }

  const progress =
    Math.max(
      0,
      Math.min(
        1,
        (
          (point.x - start.x) * deltaX +
          (point.y - start.y) * deltaY
        ) / lengthSquared
      )
    )

  return Math.hypot(
    point.x - (start.x + deltaX * progress),
    point.y - (start.y + deltaY * progress)
  )
}

function getOrbitEntityAt(
  position: Cartesian2
) {
  const candidates = [
    ...planetRenderData.flatMap(
      (renderData) => [
        {
          entity: renderData.entity,
          positions: renderData.orbitPositions,
        },
        ...(
          renderData.binaryOrbitPositions
            ? [
                {
                  entity: renderData.entity,
                  positions:
                    renderData.binaryOrbitPositions,
                },
              ]
            : []
        ),
      ]
    ),
    ...moonRenderData.map(
      (renderData) => ({
        entity: renderData.entity,
        positions: renderData.orbitPositions,
      })
    ),
  ]
  const maximumSegmentLength =
    Math.max(
      viewer.scene.canvas.clientWidth,
      viewer.scene.canvas.clientHeight
    ) *
    orbitTuningSettings
      .maxSegmentLengthRatio

  let closestEntity:
    | Entity
    | undefined
  let closestDistance =
    10

  for (const candidate of candidates) {
    const positions =
      candidate.positions.getValue(
        viewer.clock.currentTime
      ) as
        | Cartesian3[]
        | undefined

    if (!positions) {
      continue
    }

    for (
      let index = 1;
      index < positions.length;
      index += 1
    ) {
      const start =
        getScreenPosition(
          positions[index - 1]
        )
      const end =
        getScreenPosition(
          positions[index]
        )

      if (
        !start ||
        !end ||
        Cartesian2.distance(start, end) >
          maximumSegmentLength
      ) {
        continue
      }

      const distance =
        getDistanceToScreenSegment(
          position,
          start,
          end
        )

      if (distance < closestDistance) {
        closestDistance =
          distance
        closestEntity =
          candidate.entity
      }
    }
  }

  return closestEntity
}

function selectBody(
  entity: Entity
) {
  // Selection drives Cesium's green reticule. It intentionally does not alter
  // the camera target, which remains the body at the orbit centre.
  viewer.selectedEntity =
    entity
}

let activeCameraTargetEntity:
  | Entity
  | undefined

viewer.selectedEntityChanged.addEventListener(
  () => {
    updateSelectedBodyInfo()
  }
)

let redirectingNativeTracking =
  false

function getEntityPhysicalPosition(
  entity: Entity
) {
  if (entity === sunEntity) {
    return sun_pos
  }

  const planet =
    planetRenderData.find(
      (renderData) =>
        renderData.entity === entity
    )

  if (planet) {
    return planet.physicalPosition
  }

  const moon =
    moonRenderData.find(
      (renderData) =>
        renderData.entity === entity
    )

  if (moon) {
    return moon.physicalPosition
  }

  return undefined
}

function getEntityRenderPosition(
  entity: Entity
) {
  if (entity === sunEntity) {
    return sunRenderPosition
  }

  const planet =
    planetRenderData.find(
      (renderData) =>
        renderData.entity === entity
    )

  if (planet) {
    return planet.currentPosition
  }

  const moon =
    moonRenderData.find(
      (renderData) =>
        renderData.entity === entity
    )

  if (moon) {
    return moon.currentPosition
  }

  return undefined
}

function getEntityRadius(
  entity: Entity
) {
  if (entity === sunEntity) {
    return sun_rad
  }

  const planet =
    planetRenderData.find(
      (renderData) =>
        renderData.entity === entity
    )

  if (planet) {
    return planet.planet.radius
  }

  const moon =
    moonRenderData.find(
      (renderData) =>
        renderData.entity === entity
    )

  if (moon) {
    return moon.moon.radius
  }

  return undefined
}

function cloneBodyTuningSettings(
  settings: BodyTuningSettings
): BodyTuningSettings {
  return {
    ...settings,
  }
}

function getBodyTuningSettings(
  bodyName: string,
  bodyKind: BodyKind
) {
  return (
    bodyTuningOverrides.get(
      bodyName
    ) ??
    bodyTuningSettings[
      bodyKind
    ]
  )
}

function getBodyInfoForEntity(
  entity:
    | Entity
    | undefined
) {
  if (!entity) {
    return undefined
  }

  if (entity === sunEntity) {
    return {
      name: 'Sun',
      kind:
        'sun' as BodyKind,
    }
  }

  const planet =
    planetRenderData.find(
      (renderData) =>
        renderData.entity === entity
    )

  if (planet) {
    return {
      name:
        planet.planet.name,
      kind:
        'planet' as BodyKind,
    }
  }

  const moon =
    moonRenderData.find(
      (renderData) =>
        renderData.entity === entity
    )

  if (moon) {
    return {
      name:
        moon.moon.name,
      kind:
        moon.moon.isSpacecraft
          ? 'spacecraft' as BodyKind
          : 'moon' as BodyKind,
    }
  }

  return undefined
}

function formatInfoNumber(
  value: number,
  maximumFractionDigits = 2
) {
  const rounded = Number(
    value.toFixed(maximumFractionDigits)
  )

  return new Intl.NumberFormat(
    'en-GB',
    {
      maximumFractionDigits,
    }
  ).format(
    Object.is(rounded, -0) ? 0 : rounded
  )
}

function formatInfoDistance(
  metres: number
) {
  const kilometres =
    metres / 1000

  if (metres >= AU * 0.1) {
    return `${formatInfoNumber(metres / AU, 3)} AU`
  }

  return `${Math.round(kilometres).toLocaleString()} km`
}

function formatInfoPeriod(
  hours: number
) {
  const absoluteHours =
    Math.abs(hours)
  const direction =
    hours < 0
      ? ' retrograde'
      : ''

  if (absoluteHours >= 24 * 365) {
    const years =
      absoluteHours / (24 * 365.25)
    const roundedYears = Number(
      years.toFixed(2)
    )

    return `${formatInfoNumber(years)} ${roundedYears === 1 ? 'year' : 'years'}${direction}`
  }

  if (absoluteHours >= 48) {
    const days = absoluteHours / 24
    const roundedDays = Number(
      days.toFixed(2)
    )

    return `${formatInfoNumber(days)} ${roundedDays === 1 ? 'day' : 'days'}${direction}`
  }

  const roundedHours = Number(
    absoluteHours.toFixed(2)
  )

  return `${formatInfoNumber(absoluteHours)} ${roundedHours === 1 ? 'hour' : 'hours'}${direction}`
}

function appendInfoRow(
  label: string,
  value: string
) {
  const term =
    document.createElement(
      'dt'
    )
  const description =
    document.createElement(
      'dd'
    )

  term.textContent =
    label
  description.textContent =
    value

  infoList.append(
    term,
    description
  )
}

function updateSelectedBodyInfo() {
  infoList.replaceChildren()

  const selectedEntity =
    viewer.selectedEntity
  const selected =
    getBodyInfoForEntity(
      selectedEntity
    )

  infoButton.hidden =
    !selected
  infoButton.textContent =
    selected?.name ??
    'Body info'

  infoTitle.textContent =
    selected
      ? selected.name
      : 'Body information'

  if (!selectedEntity || !selected) {
    infoPanel.hidden =
      true

    return
  }

  if (selectedEntity === sunEntity) {
    const spin =
      getBodySpin('Sun')

    appendInfoRow(
      'Radius',
      formatInfoDistance(sun_rad)
    )
    appendInfoRow(
      'Rotation',
      spin
        ? formatInfoPeriod(
            spin.rotationPeriodHours
          )
        : 'Unknown'
    )

    return
  }

  const planet =
    planetRenderData.find(
      (renderData) =>
        renderData.entity === selectedEntity
    )

  if (planet) {
    const spin =
      getBodySpin(
        planet.planet.name
      )
    const orbitalPeriodDays =
      Math.sqrt(
        planet.planet.a.base ** 3
      ) * 365.25

    appendInfoRow(
      'Radius',
      formatInfoDistance(
        planet.planet.radius
      )
    )
    appendInfoRow(
      'Solar distance',
      `${formatInfoNumber(planet.planet.a.base, 3)} AU`
    )
    appendInfoRow(
      'Orbital period',
      formatInfoPeriod(
        orbitalPeriodDays * 24
      )
    )
    appendInfoRow(
      'Eccentricity',
      formatInfoNumber(
        planet.planet.e.base,
        4
      )
    )
    appendInfoRow(
      'Inclination',
      `${formatInfoNumber(planet.planet.i.base)} deg`
    )
    appendInfoRow(
      'Rotation',
      spin
        ? formatInfoPeriod(
            spin.rotationPeriodHours
          )
        : 'Unknown'
    )
    appendInfoRow(
      'Axis tilt',
      spin
        ? `${formatInfoNumber(spin.axialTiltDegrees)} deg`
        : 'Unknown'
    )

    if (planet.planet.name === 'Pluto') {
      appendInfoRow(
        'Binary companion',
        'Charon, shared barycentre'
      )
    }

    return
  }

  const moon =
    moonRenderData.find(
      (renderData) =>
        renderData.entity === selectedEntity
    )

  if (!moon) {
    return
  }

  if (moon.moon.isSpacecraft) {
    appendInfoRow(
      'Model span',
      `${moon.moon.modelSpanMetres ?? moon.moon.radius * 2} m`
    )
    appendInfoRow(
      moon.moon.name === 'JWST'
        ? 'Orbit'
        : 'Orbit altitude',
      formatInfoDistance(
        moon.moon.orbitRadius -
        moon.parent.planet.radius
      )
    )

    if (moon.moon.name === 'JWST') {
      appendInfoRow(
        'Orbit type',
        'Stylised Sun-Earth L2 halo'
      )
    }
  } else {
    const spin =
      getBodySpin(
        moon.moon.name,
        moon.moon
      )

    appendInfoRow(
      'Radius',
      formatInfoDistance(
        moon.moon.radius
      )
    )
    appendInfoRow(
      'Orbit radius',
      formatInfoDistance(
        moon.moon.orbitRadius
      )
    )
    appendInfoRow(
      'Orbital period',
      formatInfoPeriod(
        moon.moon.orbitalPeriodDays * 24
      )
    )
    appendInfoRow(
      'Inclination',
      `${formatInfoNumber(moon.moon.inclination)} deg`
    )
    appendInfoRow(
      'Rotation',
      spin
        ? formatInfoPeriod(
            spin.rotationPeriodHours
          )
        : 'Unknown'
    )
  }
}

function getBodyTuningForEntity(
  entity:
    | Entity
    | undefined
) {
  const info =
    getBodyInfoForEntity(
      entity
    )

  if (!info) {
    return undefined
  }

  return getBodyTuningSettings(
    info.name,
    info.kind
  )
}

function getPlanetTuning(
  renderData: PlanetRenderData
) {
  return getBodyTuningSettings(
    renderData.planet.name,
    'planet'
  )
}

function getMoonTuning(
  renderData: MoonRenderData
) {
  return getBodyTuningSettings(
    renderData.moon.name,
    renderData.moon.isSpacecraft
      ? 'spacecraft'
      : 'moon'
  )
}

function updateRenderOriginForCameraTarget() {
  if (!activeCameraTargetEntity) {
    setRenderOrigin(
      sun_pos
    )

    return
  }

  const physicalPosition =
    getEntityPhysicalPosition(
      activeCameraTargetEntity
    )

  if (physicalPosition) {
    setRenderOrigin(
      physicalPosition
    )
  }
}

function updateRenderedBodyPositions(
  currentTime: JulianDate,
  updatePlanetOrbitShapes: boolean
) {
  const plutoCharonPositions =
    getPlutoCharonPhysicalPositions(
      currentTime
    )

  sunRenderPosition =
    toRenderPosition(
      sun_pos,
      sunRenderPosition
    )

  sunPositionProperty.setValue(
    sunRenderPosition
  )

  updateBodyPrimitiveTransform(
    sunBodyPrimitive,
    sunRenderPosition,
    getDisplayedBodyRotation(
      'Sun',
      currentTime
    )
  )

  updateBodyDayNightMaterial(
    sunBodyPrimitive,
    sunRenderPosition
  )

  for (const renderData of planetRenderData) {
    renderData.currentPosition =
      toRenderPosition(
        renderData.physicalPosition,
        renderData.currentPosition
      )

    renderData.positionProperty.setValue(
      renderData.currentPosition
    )

    const rotation =
      getDisplayedBodyRotation(
        renderData.planet.name,
        currentTime
      )

    updateBodyPrimitiveTransform(
      renderData.bodyPrimitive,
      renderData.currentPosition,
      rotation
    )

    if (
      renderData.planet.name === 'Saturn' &&
      saturnRingPrimitive
    ) {
      updateBodyPrimitiveTransform(
        saturnRingPrimitive,
        renderData.currentPosition,
        rotation
      )
    }

    updateBodyDayNightMaterial(
      renderData.bodyPrimitive,
      renderData.currentPosition
    )

    if (updatePlanetOrbitShapes) {
      renderData.physicalOrbitPositions =
        createOrbitPositions(
          renderData.planet,
          currentTime
        )
    }

    renderData.orbitPositions.setValue(
      toRenderPositions(
        renderData.physicalOrbitPositions
      )
    )

    if (
      renderData.planet.name === 'Pluto' &&
      renderData.binaryOrbitPositions &&
      plutoCharonPositions
    ) {
      renderData.binaryOrbitPositions.setValue(
        toRenderPositions(
          createPlutoBarycentricOrbitPositions(
            plutoCharonPositions.barycentre,
            plutoCharonPositions.plutoOrbitRadius,
            currentTime
          )
        )
      )
    }
  }

  for (const renderData of moonRenderData) {
    renderData.currentPosition =
      toRenderPosition(
        renderData.physicalPosition,
        renderData.currentPosition
      )

    renderData.positionProperty.setValue(
      renderData.currentPosition
    )

    updateBodyPrimitiveTransform(
      renderData.bodyPrimitive,
      renderData.currentPosition,
      getBodyRotationMatrix(
        renderData.moon.name,
        currentTime,
        renderData.moon
      )
    )

    updateBodyDayNightMaterial(
      renderData.bodyPrimitive,
      renderData.currentPosition
    )

    renderData.orbitPositions.setValue(
      toRenderPositions(
        createMoonOrbitPositions(
          renderData.moon,
          renderData.moon.name === 'Charon' &&
          plutoCharonPositions
            ? plutoCharonPositions.barycentre
            : renderData.parent.physicalPosition,
          currentTime,
          144,
          renderData.moon.name === 'Charon' &&
          plutoCharonPositions
            ? plutoCharonPositions.charonOrbitRadius
            : renderData.moon.orbitRadius
        )
      )
    )
  }
}

function refreshEntityDisplayNow(
  currentTime: JulianDate
) {
  viewer.dataSourceDisplay.update(
    currentTime
  )

  viewer.scene.requestRender()
}

// --------------------------------------------------
// ORBIT CAMERA
// --------------------------------------------------
//
// The camera orbits the targeted body at a yaw, pitch and range. Yaw turns
// about ecliptic north and pitch stops short of the poles, so the view never
// rolls or flips, whatever the body's own tilt or where it is in its orbit.
// Zoom moves a fixed fraction of the height above the closest allowed range,
// so one wheel notch feels the same next to the ISS as outside Neptune.

const MAXIMUM_CAMERA_RANGE = AU * 2_000

const MAXIMUM_CAMERA_PITCH = degToRad(88)

const ZOOM_SMOOTHING_PER_SECOND = 12

const WHEEL_PIXELS_PER_ZOOM_STEP = 100

const DRAG_PIXELS_PER_ZOOM_STEP = 40

// Zoom steps act on the height above the closest range plus this fraction of
// that range, so the camera eases onto the limit and leaves it again at a
// useful pace instead of crawling.
const ZOOM_HEIGHT_OFFSET_RATIO = 0.2

const orbitCamera = {
  yaw: 0,
  pitch: 0,
  range: AU,
  targetRange: AU,
}

// A fly-to slides the orbit centre from the previous body to the new one
// while easing the range from where the camera was to a framing distance.
// Mid-flight the range swells towards the distance between the two bodies,
// so long trips pull back to show both ends.
type CameraFlight = {
  startOffset: Cartesian3
  startRange: number
  peakRange: number
  startTime: number
  durationSeconds: number
}

let cameraFlight:
  | CameraFlight
  | undefined

const flightCentreScratch =
  new Cartesian3()

const orbitUnitScratch =
  new Cartesian3()

const orbitOffsetScratch =
  new Cartesian3()

function isEntitySpacecraft(
  entity:
    | Entity
    | undefined
) {
  if (!entity) {
    return false
  }

  return moonRenderData.some(
    (renderData) =>
      renderData.entity === entity &&
      renderData.moon.isSpacecraft
  )
}

function getMinimumCameraRange(
  entity: Entity
) {
  if (
    isEntitySpacecraft(
      entity
    )
  ) {
    return Math.max(
      0.1,
      (
        getBodyTuningForEntity(
          entity
        ) ??
        bodyTuningSettings.spacecraft
      ).spacecraftMinimumRange
    )
  }

  const radius =
    getEntityRadius(
      entity
    ) ?? 1

  return Math.max(
    radius * 0.01,
    radius *
      cameraTuningSettings
        .surfaceZoomLimitMultiplier
  )
}

function clampCameraRange(
  range: number,
  entity: Entity
) {
  return Math.min(
    MAXIMUM_CAMERA_RANGE,
    Math.max(
      getMinimumCameraRange(
        entity
      ),
      range
    )
  )
}

function clampCameraPitch(
  pitch: number
) {
  return Math.max(
    -MAXIMUM_CAMERA_PITCH,
    Math.min(
      MAXIMUM_CAMERA_PITCH,
      pitch
    )
  )
}

// Unit vector from the target towards the camera.
function getOrbitUnitVector(
  result: Cartesian3 = new Cartesian3()
) {
  const cosPitch =
    Math.cos(
      orbitCamera.pitch
    )

  result.x =
    cosPitch *
    Math.cos(
      orbitCamera.yaw
    )
  result.y =
    cosPitch *
    Math.sin(
      orbitCamera.yaw
    )
  result.z =
    Math.sin(
      orbitCamera.pitch
    )

  return Matrix3.multiplyByVector(
    orbitFrame,
    result,
    result
  )
}

function setOrbitAnglesFromUnitVector(
  worldUnit: Cartesian3
) {
  const unit =
    Matrix3.multiplyByVector(
      orbitFrameTranspose,
      worldUnit,
      new Cartesian3()
    )

  orbitCamera.yaw =
    Math.atan2(
      unit.y,
      unit.x
    )

  orbitCamera.pitch =
    clampCameraPitch(
      Math.asin(
        Math.max(
          -1,
          Math.min(
            1,
            unit.z
          )
        )
      )
    )
}

const orbitUpScratch =
  new Cartesian3()

function applyOrbitCamera() {
  const entity =
    activeCameraTargetEntity

  if (!entity) {
    return
  }

  const bodyPosition =
    getEntityRenderPosition(
      entity
    )

  if (!bodyPosition) {
    return
  }

  const target =
    cameraFlight
      ? Cartesian3.add(
          bodyPosition,
          Cartesian3.multiplyByScalar(
            cameraFlight.startOffset,
            1 -
              getFlightProgress(
                cameraFlight
              ),
            flightCentreScratch
          ),
          flightCentreScratch
        )
      : bodyPosition

  const camera =
    viewer.camera

  if (
    !Matrix4.equals(
      camera.transform,
      Matrix4.IDENTITY
    )
  ) {
    camera.lookAtTransform(
      Matrix4.IDENTITY
    )
  }

  const unit =
    getOrbitUnitVector(
      orbitUnitScratch
    )

  Cartesian3.add(
    target,
    Cartesian3.multiplyByScalar(
      unit,
      orbitCamera.range,
      orbitOffsetScratch
    ),
    camera.position
  )

  Cartesian3.negate(
    unit,
    camera.direction
  )

  // Pitch never reaches the frame's poles, so its north always gives a
  // level right vector and the horizon never rolls.
  Cartesian3.normalize(
    Cartesian3.cross(
      camera.direction,
      Matrix3.getColumn(
        orbitFrame,
        2,
        orbitUpScratch
      ),
      camera.right
    ),
    camera.right
  )

  Cartesian3.normalize(
    Cartesian3.cross(
      camera.right,
      camera.direction,
      camera.up
    ),
    camera.up
  )
}

function easeInOut(
  t: number
) {
  return t < 0.5
    ? 4 * t * t * t
    : 1 - Math.pow(-2 * t + 2, 3) / 2
}

function getFlightLinearTime(
  flight: CameraFlight
) {
  return Math.min(
    1,
    (
      performance.now() -
      flight.startTime
    ) /
      1000 /
      Math.max(
        0.05,
        flight.durationSeconds
      )
  )
}

function getFlightProgress(
  flight: CameraFlight
) {
  return easeInOut(
    getFlightLinearTime(
      flight
    )
  )
}

function updateCameraFlight(
  flight: CameraFlight
) {
  const linear =
    getFlightLinearTime(
      flight
    )

  const progress =
    easeInOut(
      linear
    )

  // Range follows a log-space path from start to the (live) end range, with
  // a sine-shaped lift towards the peak in the middle of the trip.
  const startLog =
    Math.log(
      flight.startRange
    )
  const endLog =
    Math.log(
      orbitCamera.targetRange
    )
  const baseLog =
    startLog +
    (
      endLog -
      startLog
    ) *
      progress
  const lift =
    Math.max(
      0,
      Math.log(
        flight.peakRange
      ) -
        Math.max(
          startLog,
          endLog
        )
    ) *
    Math.sin(
      Math.PI *
        progress
    )

  orbitCamera.range =
    Math.exp(
      baseLog +
        lift
    )

  if (linear >= 1) {
    cameraFlight = undefined
    orbitCamera.range =
      orbitCamera.targetRange
  }
}

function updateOrbitCamera(
  deltaSeconds: number
) {
  const entity =
    activeCameraTargetEntity

  if (!entity) {
    return
  }

  const minimum =
    getMinimumCameraRange(
      entity
    )

  orbitCamera.targetRange =
    clampCameraRange(
      orbitCamera.targetRange,
      entity
    )

  if (cameraFlight) {
    updateCameraFlight(
      cameraFlight
    )

    applyOrbitCamera()

    return
  }

  // Ease the height above the closest range in log space, so a zoom across
  // AU and a zoom across metres take the same time.
  const floor =
    minimum *
    1e-4

  const height =
    Math.max(
      orbitCamera.range - minimum,
      floor
    )

  const targetHeight =
    Math.max(
      orbitCamera.targetRange - minimum,
      floor
    )

  const blend =
    1 -
    Math.exp(
      -ZOOM_SMOOTHING_PER_SECOND *
        deltaSeconds
    )

  const nextHeight =
    Math.exp(
      Math.log(height) +
        (
          Math.log(targetHeight) -
          Math.log(height)
        ) *
          blend
    )

  orbitCamera.range =
    Math.abs(
      nextHeight -
      targetHeight
    ) <=
    targetHeight * 0.001
      ? orbitCamera.targetRange
      : minimum + nextHeight

  applyOrbitCamera()
}

function orbitCameraBy(
  deltaX: number,
  deltaY: number
) {
  const radiansPerPixel =
    degToRad(
      cameraTuningSettings
        .orbitDegreesPerPixel
    )

  // Grab-and-drag: dragging right swings the camera left around the body,
  // so the surface follows the pointer.
  orbitCamera.yaw -=
    deltaX *
    radiansPerPixel

  orbitCamera.pitch =
    clampCameraPitch(
      orbitCamera.pitch +
        deltaY *
          radiansPerPixel
    )

  applyOrbitCamera()
}

// Close to the surface, zooming in also turns the camera towards the point
// under the pointer, by the same fraction as the zoom step.
function turnCameraTowardsPointer(
  entity: Entity,
  screenPosition: Cartesian2,
  fraction: number
) {
  const target =
    getEntityRenderPosition(
      entity
    )

  const radius =
    getEntityRadius(
      entity
    )

  if (
    !target ||
    !radius ||
    fraction <= 0
  ) {
    return
  }

  if (
    orbitCamera.range - radius >
    radius *
      cameraTuningSettings
        .cursorZoomStartAltitudeMultiplier
  ) {
    return
  }

  const ray =
    viewer.camera.getPickRay(
      screenPosition
    )

  if (!ray) {
    return
  }

  const hit =
    IntersectionTests.raySphere(
      ray,
      new BoundingSphere(
        target,
        radius
      )
    )

  if (!hit) {
    return
  }

  const pointUnit =
    Cartesian3.normalize(
      Cartesian3.subtract(
        Ray.getPoint(
          ray,
          hit.start
        ),
        target,
        new Cartesian3()
      ),
      new Cartesian3()
    )

  const current =
    getOrbitUnitVector()

  const angle =
    Cartesian3.angleBetween(
      current,
      pointUnit
    )

  if (angle < 1e-9) {
    return
  }

  const axis =
    Cartesian3.normalize(
      Cartesian3.cross(
        current,
        pointUnit,
        new Cartesian3()
      ),
      new Cartesian3()
    )

  const turned =
    Matrix3.multiplyByVector(
      Matrix3.fromQuaternion(
        Quaternion.fromAxisAngle(
          axis,
          angle *
            Math.min(
              1,
              fraction
            )
        )
      ),
      current,
      new Cartesian3()
    )

  setOrbitAnglesFromUnitVector(
    turned
  )
}

// Positive steps zoom out, negative steps zoom in.
function zoomCamera(
  steps: number,
  screenPosition?: Cartesian2
) {
  const entity =
    activeCameraTargetEntity

  if (
    !entity ||
    steps === 0 ||
    !Number.isFinite(steps)
  ) {
    return
  }

  const minimum =
    getMinimumCameraRange(
      entity
    )

  const offset =
    minimum *
    ZOOM_HEIGHT_OFFSET_RATIO

  const height =
    Math.max(
      orbitCamera.targetRange - minimum,
      0
    ) +
    offset

  const nextHeight =
    height *
    Math.pow(
      1 +
        Math.max(
          0.01,
          cameraTuningSettings
            .zoomStepFraction
        ),
      steps
    )

  orbitCamera.targetRange =
    clampCameraRange(
      minimum +
        Math.max(
          0,
          nextHeight - offset
        ),
      entity
    )

  if (
    steps < 0 &&
    screenPosition
  ) {
    turnCameraTowardsPointer(
      entity,
      screenPosition,
      1 -
        nextHeight /
          height
    )
  }
}

function getCanvasPosition(
  event: MouseEvent
) {
  const bounds =
    viewer.scene.canvas
      .getBoundingClientRect()

  return new Cartesian2(
    event.clientX - bounds.left,
    event.clientY - bounds.top
  )
}

const activeCameraPointers =
  new Map<number, Cartesian2>()

let cameraDragButton = 0

let cameraPinchDistance = 0

function getCameraPinchDistance() {
  const [first, second] =
    [...activeCameraPointers.values()]

  return first && second
    ? Cartesian2.distance(
        first,
        second
      )
    : 0
}

function releaseCameraPointer(
  pointerId: number
) {
  activeCameraPointers.delete(
    pointerId
  )

  cameraPinchDistance =
    getCameraPinchDistance()
}

viewer.scene.canvas.addEventListener(
  'pointerdown',
  (event) => {
    activeCameraPointers.set(
      event.pointerId,
      getCanvasPosition(
        event
      )
    )

    if (activeCameraPointers.size === 1) {
      cameraDragButton =
        event.button
    }

    cameraPinchDistance =
      getCameraPinchDistance()
  }
)

window.addEventListener(
  'pointermove',
  (event) => {
    const previous =
      activeCameraPointers.get(
        event.pointerId
      )

    if (!previous) {
      return
    }

    if (
      event.pointerType === 'mouse' &&
      event.buttons === 0
    ) {
      releaseCameraPointer(
        event.pointerId
      )

      return
    }

    const current =
      getCanvasPosition(
        event
      )

    activeCameraPointers.set(
      event.pointerId,
      current
    )

    if (activeCameraPointers.size >= 2) {
      const distance =
        getCameraPinchDistance()

      if (
        cameraPinchDistance > 0 &&
        distance > 0
      ) {
        zoomCamera(
          Math.log(
            cameraPinchDistance /
              distance
          ) /
            Math.log(
              1 +
                Math.max(
                  0.01,
                  cameraTuningSettings
                    .zoomStepFraction
                )
            )
        )
      }

      cameraPinchDistance =
        distance

      return
    }

    const deltaX =
      current.x - previous.x
    const deltaY =
      current.y - previous.y

    if (
      deltaX === 0 &&
      deltaY === 0
    ) {
      return
    }

    if (cameraDragButton === 2) {
      // Right-drag: up zooms in, down zooms out.
      zoomCamera(
        deltaY /
          DRAG_PIXELS_PER_ZOOM_STEP
      )

      return
    }

    orbitCameraBy(
      deltaX,
      deltaY
    )
  }
)

for (const type of [
  'pointerup',
  'pointercancel',
] as const) {
  window.addEventListener(
    type,
    (event) => {
      releaseCameraPointer(
        event.pointerId
      )
    }
  )
}

window.addEventListener(
  'blur',
  () => {
    activeCameraPointers.clear()
    cameraPinchDistance = 0
  }
)

viewer.scene.canvas.addEventListener(
  'wheel',
  (event) => {
    event.preventDefault()

    const pixels =
      event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? event.deltaY * 40
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? event.deltaY * 800
          : event.deltaY

    zoomCamera(
      pixels /
        WHEEL_PIXELS_PER_ZOOM_STEP,
      getCanvasPosition(
        event
      )
    )
  },
  {
    passive: false,
  }
)

viewer.scene.canvas.addEventListener(
  'contextmenu',
  (event) => {
    event.preventDefault()
  }
)

function clearNativeTrackedEntity() {
  if (!viewer.trackedEntity) {
    return
  }

  redirectingNativeTracking =
    true

  viewer.trackedEntity =
    undefined

  redirectingNativeTracking =
    false
}

function centreCameraOnBody(
  entity: Entity,
  physicalPosition: Cartesian3,
  range: number,
  directionWC: Cartesian3
) {
  activeCameraTargetEntity =
    entity

  setRenderOrigin(
    physicalPosition
  )

  updateRenderedBodyPositions(
    viewer.clock.currentTime,
    false
  )

  refreshEntityDisplayNow(
    viewer.clock.currentTime
  )

  updateOrbitFrame()

  setOrbitAnglesFromUnitVector(
    Cartesian3.normalize(
      Cartesian3.negate(
        directionWC,
        new Cartesian3()
      ),
      new Cartesian3()
    )
  )

  orbitCamera.range =
    clampCameraRange(
      range,
      entity
    )

  orbitCamera.targetRange =
    orbitCamera.range

  applyOrbitCamera()

  updateSelectedBodyInfo()
}

// Switching target keeps the current view direction and distance, so the new
// body slides to the centre rather than the camera jumping.
function trackBody(
  entity: Entity
) {
  const physicalPosition =
    getEntityPhysicalPosition(
      entity
    )

  if (!physicalPosition) {
    return
  }

  clearNativeTrackedEntity()

  const previousEntity =
    activeCameraTargetEntity

  const previousCentre =
    previousEntity
      ? getEntityRenderPosition(
          previousEntity
        )
      : undefined

  if (
    !cameraTuningSettings.flyToEnabled ||
    !previousEntity ||
    previousEntity === entity ||
    !previousCentre
  ) {
    cameraFlight = undefined

    centreCameraOnBody(
      entity,
      physicalPosition,
      orbitCamera.range,
      Cartesian3.clone(
        viewer.camera.directionWC
      )
    )

    return
  }

  const previousPhysical =
    Cartesian3.add(
      previousCentre,
      renderOrigin,
      new Cartesian3()
    )

  const startOffset =
    Cartesian3.subtract(
      previousPhysical,
      physicalPosition,
      new Cartesian3()
    )

  const startRange =
    orbitCamera.range

  const directionWC =
    Cartesian3.clone(
      viewer.camera.directionWC
    )

  centreCameraOnBody(
    entity,
    physicalPosition,
    startRange,
    directionWC
  )

  // Arrive framing the whole body; the flight eases the range there.
  orbitCamera.targetRange =
    clampCameraRange(
      getWholeBodyCameraRange(
        getEntityRadius(
          entity
        ) ?? 1
      ),
      entity
    )

  cameraFlight = {
    startOffset,
    startRange:
      Math.max(
        startRange,
        1
      ),
    peakRange:
      Cartesian3.magnitude(
        startOffset
      ) * 0.8,
    startTime:
      performance.now(),
    durationSeconds:
      cameraTuningSettings.flyToSeconds,
  }

  // centreCameraOnBody snapped the range; restart from the old one so the
  // first frame matches where the camera already was.
  orbitCamera.range =
    cameraFlight.startRange

  applyOrbitCamera()
}

function getWholeBodyCameraRange(
  radius: number
) {
  const frustum =
    viewer.camera.frustum

  const fovy =
    'fovy' in frustum &&
    typeof frustum.fovy ===
      'number'
      ? frustum.fovy
      : Math.PI / 3

  return (
    radius /
    Math.sin(
      fovy / 2
    ) *
    1.42
  )
}

function frameBodyAtRange(
  entity: Entity,
  range: number,
  directionWC: Cartesian3
) {
  const physicalPosition =
    getEntityPhysicalPosition(
      entity
    )

  if (!physicalPosition) {
    return false
  }

  clearNativeTrackedEntity()

  cameraFlight = undefined

  centreCameraOnBody(
    entity,
    physicalPosition,
    range,
    directionWC
  )

  return true
}

viewer
  .trackedEntityChanged
  .addEventListener(
    (
      entity:
        | Entity
        | undefined
    ) => {
      if (
        redirectingNativeTracking ||
        !entity ||
        !trackableBodies.has(
          entity
        )
      ) {
        return
      }

      redirectingNativeTracking =
        true

      viewer.trackedEntity =
        undefined

      redirectingNativeTracking =
        false

      trackBody(
        entity
      )
    }
  )

viewer
  .cesiumWidget
  .screenSpaceEventHandler
  .removeInputAction(
    ScreenSpaceEventType.LEFT_DOUBLE_CLICK
  )

viewer
  .cesiumWidget
  .screenSpaceEventHandler
  .setInputAction(
  (
    movement: {
      position: Cartesian2
    }
  ) => {
    const entity =
      getTrackableBodyAt(
        movement.position
      ) ??
      getOrbitEntityAt(
        movement.position
      )

    if (entity) {
      selectBody(
        entity
      )

      return
    }

    viewer.selectedEntity =
      undefined
  },
  ScreenSpaceEventType.LEFT_CLICK
)

viewer
  .cesiumWidget
  .screenSpaceEventHandler
  .setInputAction(
  (
    movement: {
      position: Cartesian2
    }
  ) => {
    const entity =
      getTrackableBodyAt(
        movement.position,
        true
      )

    if (entity) {
      selectBody(
        entity
      )
      trackBody(
        entity
      )
    }
  },
  ScreenSpaceEventType.LEFT_DOUBLE_CLICK
)

viewer.scene.canvas.addEventListener(
  'dblclick',
  (event) => {
    const bounds =
      viewer
        .scene
        .canvas
        .getBoundingClientRect()

    const entity =
      getTrackableBodyAt(
        new Cartesian2(
          event.clientX - bounds.left,
          event.clientY - bounds.top
        ),
        true
      )

    if (!entity) {
      return
    }

    event.preventDefault()
    event.stopImmediatePropagation()

    selectBody(
      entity
    )

    trackBody(
      entity
    )
  },
  true
)


// --------------------------------------------------
// ORBIT OVERLAY
// --------------------------------------------------

function prepareOrbitOverlay() {
  const width =
    orbitOverlayCanvas.clientWidth

  const height =
    orbitOverlayCanvas.clientHeight

  const dpr =
    window.devicePixelRatio ||
    1

  const bufferWidth =
    Math.max(
      1,
      Math.floor(
        width * dpr
      )
    )

  const bufferHeight =
    Math.max(
      1,
      Math.floor(
        height * dpr
      )
    )

  if (
    orbitOverlayCanvas.width !== bufferWidth ||
    orbitOverlayCanvas.height !== bufferHeight
  ) {
    orbitOverlayCanvas.width =
      bufferWidth

    orbitOverlayCanvas.height =
      bufferHeight
  }

  const context =
    orbitOverlayCanvas.getContext(
      '2d'
    )

  if (!context) {
    return undefined
  }

  context.setTransform(
    dpr,
    0,
    0,
    dpr,
    0,
    0
  )

  context.clearRect(
    0,
    0,
    width,
    height
  )

  return {
    context,
    width,
    height,
  }
}

function getScreenPosition(
  position: Cartesian3
) {
  const cameraToPosition =
    Cartesian3.subtract(
      position,
      viewer.camera.positionWC,
      new Cartesian3()
    )

  if (
    Cartesian3.dot(
      cameraToPosition,
      viewer.camera.directionWC
    ) <= 0
  ) {
    return undefined
  }

  return SceneTransforms
    .worldToWindowCoordinates(
      viewer.scene,
      position
    )
}

function getBodyPixelRadius(
  position: Cartesian3,
  radius: number
) {
  const edgePosition =
    Cartesian3.add(
      position,
      Cartesian3.multiplyByScalar(
        viewer.camera.rightWC,
        radius,
        new Cartesian3()
      ),
      new Cartesian3()
    )

  const edge =
    getScreenPosition(
      edgePosition
    )

  const centre =
    getScreenPosition(
      position
    )

  if (
    !centre ||
    !edge
  ) {
    return 0
  }

  return Cartesian2.distance(
    centre,
    edge
  )
}

function createOrbitGap(
  position: Cartesian3,
  radius: number,
  state: BillboardState,
  options: OrbitGapOptions
) {
  const centre =
    getScreenPosition(
      position
    )

  if (!centre) {
    return undefined
  }

  const bodyPixels =
    getBodyPixelRadius(
      position,
      radius
    )

  const iconBaseRadius =
    options.iconPixels / 2

  const iconRadius =
    (
      !state.suppressedByContext &&
      (
        state.visible ||
        state.alpha >
          orbitTuningSettings.alphaGapThreshold ||
        (
          state.hiddenBySize &&
          bodyPixels < iconBaseRadius
        )
      )
    )
      ? iconBaseRadius
      : 0

  const visibleRadius =
    Math.max(
      bodyPixels,
      iconRadius
    )

  if (
    visibleRadius <
    options.minRadius
  ) {
    return undefined
  }

  return {
    centre:
      Cartesian2.clone(
        centre
      ),

    radius:
      (
        bodyPixels >
        iconRadius
      )
        ? bodyPixels +
          options.padding
        : Math.min(
          options.maxRadius,
          visibleRadius +
          options.padding
        ),
  }
}

function getSegmentGapInterval(
  start: Cartesian2,
  end: Cartesian2,
  gap: OrbitGap
): SegmentInterval | undefined {
  const dx =
    end.x - start.x

  const dy =
    end.y - start.y

  const a =
    dx * dx +
    dy * dy

  if (a <= 0) {
    return undefined
  }

  const startX =
    start.x - gap.centre.x

  const startY =
    start.y - gap.centre.y

  const endX =
    end.x - gap.centre.x

  const endY =
    end.y - gap.centre.y

  const radiusSquared =
    gap.radius * gap.radius

  const startInside =
    (
      startX * startX +
      startY * startY
    ) <= radiusSquared

  const endInside =
    (
      endX * endX +
      endY * endY
    ) <= radiusSquared

  const b =
    2 *
    (
      startX * dx +
      startY * dy
    )

  const c =
    (
      startX * startX +
      startY * startY
    ) -
    radiusSquared

  const discriminant =
    b * b -
    4 * a * c

  if (discriminant < 0) {
    return startInside || endInside
      ? {
        start: 0,
        end: 1,
      }
      : undefined
  }

  const root =
    Math.sqrt(
      discriminant
    )

  const first =
    (
      -b -
      root
    ) /
    (
      2 * a
    )

  const second =
    (
      -b +
      root
    ) /
    (
      2 * a
    )

  if (
    second < 0 ||
    first > 1
  ) {
    return startInside && endInside
      ? {
        start: 0,
        end: 1,
      }
      : undefined
  }

  const intervalStart =
    Math.max(
      0,
      first
    )

  const intervalEnd =
    Math.min(
      1,
      second
    )

  if (
    intervalEnd <=
    intervalStart
  ) {
    return undefined
  }

  return {
    start:
      intervalStart,
    end:
      intervalEnd,
  }
}

function getVisibleSegmentIntervals(
  start: Cartesian2,
  end: Cartesian2,
  gaps: OrbitGap[]
) {
  if (gaps.length === 0) {
    return [
      {
        start: 0,
        end: 1,
      },
    ]
  }

  const gapIntervals =
    gaps
      .map(
        (gap) =>
          getSegmentGapInterval(
            start,
            end,
            gap
          )
      )
      .filter(
        (
          interval
        ): interval is SegmentInterval =>
          Boolean(
            interval
          )
      )
      .sort(
        (
          left,
          right
        ) =>
          left.start -
          right.start
      )

  if (gapIntervals.length === 0) {
    return [
      {
        start: 0,
        end: 1,
      },
    ]
  }

  const visibleIntervals:
    SegmentInterval[] = []

  let visibleStart =
    0

  for (const interval of gapIntervals) {
    if (
      interval.start >
      visibleStart
    ) {
      visibleIntervals.push({
        start:
          visibleStart,
        end:
          interval.start,
      })
    }

    visibleStart =
      Math.max(
        visibleStart,
        interval.end
      )

    if (visibleStart >= 1) {
      break
    }
  }

  if (visibleStart < 1) {
    visibleIntervals.push({
      start:
        visibleStart,
      end: 1,
    })
  }

  return visibleIntervals
}

function interpolateScreenPoint(
  start: Cartesian2,
  end: Cartesian2,
  amount: number
) {
  return new Cartesian2(
    start.x +
    (
      end.x - start.x
    ) *
    amount,
    start.y +
    (
      end.y - start.y
    ) *
    amount
  )
}

function getOrbitOccluders() {
  const occluders: OrbitOccluder[] = []

  const addOccluder = (
    position: Cartesian3,
    radius: number
  ) => {
    if (
      getBodyPixelRadius(
        position,
        radius
      ) >= 0.75
    ) {
      occluders.push({
        position,
        radius,
      })
    }
  }

  addOccluder(
    sunRenderPosition,
    sun_rad
  )

  for (const renderData of planetRenderData) {
    addOccluder(
      renderData.currentPosition,
      renderData.planet.radius
    )
  }

  for (const renderData of moonRenderData) {
    addOccluder(
      renderData.currentPosition,
      renderData.moon.radius
    )
  }

  return occluders
}

function isPointVisibleInFrontOfBodies(
  point: Cartesian3,
  occluders: OrbitOccluder[]
) {
  const camera = viewer.camera.positionWC
  const pointX = point.x - camera.x
  const pointY = point.y - camera.y
  const pointZ = point.z - camera.z
  const pointDistanceSquared =
    pointX * pointX +
    pointY * pointY +
    pointZ * pointZ

  if (pointDistanceSquared <= 0) {
    return false
  }

  for (const occluder of occluders) {
    const bodyX =
      occluder.position.x - camera.x
    const bodyY =
      occluder.position.y - camera.y
    const bodyZ =
      occluder.position.z - camera.z
    const projection =
      (
        bodyX * pointX +
        bodyY * pointY +
        bodyZ * pointZ
      ) /
      pointDistanceSquared

    // The body must sit strictly between the camera and this orbit sample. It
    // is therefore not its own occluder at the orbit's body position.
    if (projection <= 0 || projection >= 1) {
      continue
    }

    const closestDistanceSquared =
      bodyX * bodyX +
      bodyY * bodyY +
      bodyZ * bodyZ -
      projection *
        projection *
        pointDistanceSquared

    if (
      closestDistanceSquared <
      occluder.radius * occluder.radius
    ) {
      return false
    }
  }

  return true
}

function drawOrbitPath(
  context: CanvasRenderingContext2D,
  positions: Cartesian3[] | undefined,
  colour: string,
  alpha: number,
  width: number,
  gaps: OrbitGap[],
  canvasWidth: number,
  canvasHeight: number,
  isPointVisible: (
    (position: Cartesian3) => boolean
  ) | undefined = undefined
) {
  if (
    !positions ||
    positions.length < 2
  ) {
    return
  }

  const maxSegmentLength =
    Math.max(
      canvasWidth,
      canvasHeight
    ) *
    orbitTuningSettings
      .maxSegmentLengthRatio

  context.strokeStyle =
    colour
  context.globalAlpha =
    alpha
  context.lineWidth =
    width
  context.lineCap =
    'round'
  context.lineJoin =
    'round'

  let drawing =
    false

  let previousPoint:
    Cartesian2 |
    undefined

  const finishStroke =
    () => {
      if (drawing) {
        context.stroke()
        drawing =
          false
      }
    }

  for (const position of positions) {
    if (
      isPointVisible &&
      !isPointVisible(
        position
      )
    ) {
      finishStroke()
      previousPoint =
        undefined
      continue
    }

    const point =
      getScreenPosition(
        position
      )

    if (!point) {
      finishStroke()
      previousPoint =
        undefined
      continue
    }

    if (!previousPoint) {
      previousPoint =
        point
      continue
    }

    if (
      Cartesian2.distance(
        point,
        previousPoint
      ) > maxSegmentLength
    ) {
      finishStroke()
      previousPoint =
        point
      continue
    }

    const visibleIntervals =
      getVisibleSegmentIntervals(
        previousPoint,
        point,
        gaps
      )

    if (
      visibleIntervals.length === 0
    ) {
      finishStroke()
      previousPoint =
        point
      continue
    }

    for (
      let index = 0;
      index < visibleIntervals.length;
      index++
    ) {
      const interval =
        visibleIntervals[index]

      if (
        interval.end <=
        interval.start
      ) {
        continue
      }

      if (
        !drawing ||
        interval.start > 0 ||
        index > 0
      ) {
        finishStroke()

        const startPoint =
          interpolateScreenPoint(
            previousPoint,
            point,
            interval.start
          )

        context.beginPath()
        context.moveTo(
          startPoint.x,
          startPoint.y
        )
        drawing =
          true
      }

      const endPoint =
        interpolateScreenPoint(
          previousPoint,
          point,
          interval.end
        )

      context.lineTo(
        endPoint.x,
        endPoint.y
      )

      if (interval.end < 1) {
        finishStroke()
      }
    }

    previousPoint =
      point
  }

  finishStroke()

  context.globalAlpha =
    1
}

function createBodyOrbitGap(
  position: Cartesian3,
  radius: number,
  settings: BodyTuningSettings,
  state: BillboardState
) {
  return createOrbitGap(
    position,
    radius,
    state,
    {
      iconPixels:
        settings.orbitGapIconPixels,
      minRadius:
        settings.orbitGapMinRadius,
      maxRadius:
        settings.orbitGapMaxRadius,
      padding:
        settings.orbitGapPadding,
    }
  )
}

// Close to a planet, the icons and orbits of its moons and spacecraft only
// get in the way.
const MOON_HIDE_RANGE_RADII = 8

function isMoonHiddenNearPlanet(
  renderData: MoonRenderData
): boolean {
  if (
    activeCameraTargetEntity !==
      renderData.parent.entity
  ) {
    return false
  }

  return (
    Cartesian3.distance(
      viewer.camera.positionWC,
      renderData.parent.currentPosition
    ) <
    renderData.parent.planet.radius *
      MOON_HIDE_RANGE_RADII
  )
}

function shouldHideOrbitForBody(
  position: Cartesian3,
  radius: number,
  settings: BodyTuningSettings
) {
  return (
    settings.orbitHidePixelDiameter > 0 &&
    getPixelDiameter(
      position,
      radius
    ) >= settings.orbitHidePixelDiameter
  )
}

function drawOrbitOverlay() {
  const overlay =
    prepareOrbitOverlay()

  if (!overlay) {
    return
  }

  const hidePlanetOrbits =
    orbitTuningSettings
      .hidePlanetOrbitsInTrackedLocalView &&
    isTrackedBodyLocalView()

  const sunSettings =
    getBodyTuningSettings(
      'Sun',
      'sun'
    )

  const sunGap =
    createBodyOrbitGap(
      sunRenderPosition,
      sun_rad,
      sunSettings,
      sunBillboardState
    )

  const orbitOccluders =
    getOrbitOccluders()
  const isOrbitPointVisible = (
    position: Cartesian3
  ) =>
    isPointVisibleInFrontOfBodies(
      position,
      orbitOccluders
    )

  if (!hidePlanetOrbits) {
    for (const renderData of planetRenderData) {
      const planetSettings =
        getPlanetTuning(
          renderData
        )

      const planetGap =
        createBodyOrbitGap(
          renderData.currentPosition,
          renderData.planet.radius,
          planetSettings,
          renderData.billboardState
        )

      const gaps =
        [
          sunGap,
          planetGap,
        ].filter(
          (
            gap
          ): gap is OrbitGap =>
            Boolean(
              gap
            )
        )

      drawOrbitPath(
        overlay.context,
        renderData.orbitPositions.getValue(
          viewer.clock.currentTime
        ) as Cartesian3[] | undefined,
        renderData.planet.colour,
        orbitTuningSettings.planetOrbitAlpha,
        orbitTuningSettings.planetOrbitWidth,
        gaps,
        overlay.width,
        overlay.height,
        isOrbitPointVisible
      )

    }
  }

  for (const renderData of planetRenderData) {
    if (!renderData.binaryOrbitPositions) {
      continue
    }

    const planetGap =
      createBodyOrbitGap(
        renderData.currentPosition,
        renderData.planet.radius,
        getPlanetTuning(
          renderData
        ),
        renderData.billboardState
      )

    drawOrbitPath(
      overlay.context,
      renderData.binaryOrbitPositions.getValue(
        viewer.clock.currentTime
      ) as Cartesian3[] | undefined,
      renderData.planet.colour,
      orbitTuningSettings.moonOrbitAlpha,
      orbitTuningSettings.moonOrbitWidth,
      planetGap
        ? [planetGap]
        : [],
      overlay.width,
      overlay.height,
      isOrbitPointVisible
    )
  }

  const moonSystemGapsByParent =
    new Map<
      PlanetRenderData,
      OrbitGap[]
    >()

  const getMoonSystemGaps =
    (
      parent:
        PlanetRenderData
    ) => {
      const existingGaps =
        moonSystemGapsByParent.get(
          parent
        )

      if (existingGaps) {
        return existingGaps
      }

      const parentGap =
        createBodyOrbitGap(
          parent.currentPosition,
          parent.planet.radius,
          getPlanetTuning(
            parent
          ),
          parent.billboardState
        )

      const moonGaps =
        moonRenderData
          .filter(
            (renderData) =>
              renderData.parent === parent
          )
          .map(
            (renderData) =>
              createBodyOrbitGap(
                renderData.currentPosition,
                renderData.moon.radius,
                getMoonTuning(
                  renderData
                ),
                renderData.billboardState
              )
          )

      const gaps =
        [
          parentGap,
          ...moonGaps,
        ].filter(
          (
            gap
          ): gap is OrbitGap =>
            Boolean(
              gap
            )
        )

      moonSystemGapsByParent.set(
        parent,
        gaps
      )

      return gaps
    }

  for (const renderData of moonRenderData) {
    if (
      isMoonHiddenNearPlanet(
        renderData
      ) ||
      shouldHideOrbitForBody(
        renderData.currentPosition,
        renderData.moon.radius,
        getMoonTuning(
          renderData
        )
      )
    ) {
      continue
    }

    const isSpacecraft =
      Boolean(
        renderData.moon
          .isSpacecraft
      )

    const gaps =
      isSpacecraft
        ? [
          createBodyOrbitGap(
            renderData.currentPosition,
            renderData.moon.radius,
            getMoonTuning(
              renderData
            ),
            renderData.billboardState
          ),
        ].filter(
          (
            gap
          ): gap is OrbitGap =>
            Boolean(
              gap
            )
        )
        : getMoonSystemGaps(
          renderData.parent
        )

    drawOrbitPath(
      overlay.context,
      renderData.orbitPositions.getValue(
        viewer.clock.currentTime
      ) as Cartesian3[] | undefined,
      renderData.moon.colour,
      orbitTuningSettings.moonOrbitAlpha,
      orbitTuningSettings.moonOrbitWidth,
      gaps,
      overlay.width,
      overlay.height,
      isOrbitPointVisible
    )
  }
}


// --------------------------------------------------
// BILLBOARD FADE
// --------------------------------------------------

function getPixelDiameter(
  position: Cartesian3,
  radius: number
) {
  const distance =
    Cartesian3.distance(
      viewer.camera.positionWC,
      position
    )

  const angularDiameter =
    2 *
    Math.atan(
      radius / distance
    )

  const frustum =
    viewer.camera.frustum

  const fovy =
    'fovy' in frustum
      ? frustum.fovy
      : undefined

  if (typeof fovy !== 'number') {
    return 0
  }

  return (
    (
      angularDiameter /
      fovy
    ) *
    viewer.scene.canvas.clientHeight
  )
}

function getEarthTextureTierIndex(
  pixelDiameter: number
) {
  let tierIndex =
    activeEarthTextureTierIndex

  while (
    tierIndex <
      earthTextureTiers.length - 1 &&
    pixelDiameter >=
      earthTextureTiers[
        tierIndex + 1
      ].minimumPixelDiameter
  ) {
    tierIndex += 1
  }

  while (
    tierIndex > 0 &&
    pixelDiameter <
      earthTextureTiers[
        tierIndex
      ].downgradePixelDiameter
  ) {
    tierIndex -= 1
  }

  return tierIndex
}

function updateEarthTextureTier() {
  if (!earthRenderData) {
    return
  }

  const pixelDiameter =
    getPixelDiameter(
      earthRenderData.currentPosition,
      earthRenderData.planet.radius
    )

  const tierIndex =
    getEarthTextureTierIndex(
      pixelDiameter
    )

  if (
    tierIndex ===
    activeEarthTextureTierIndex
  ) {
    return
  }

  activeEarthTextureTierIndex =
    tierIndex

  setBodyPrimitiveTexture(
    earthRenderData.bodyPrimitive,
    earthTextureTiers[
      activeEarthTextureTierIndex
    ].image
  )

  viewer.scene.requestRender()
}

// --------------------------------------------------
// ICON VISIBILITY
// --------------------------------------------------
//
// One pass per frame owns every icon. It first decides each icon's target
// from this frame's state only, then fades each icon once. Decisions never
// read another icon's half-faded alpha, and every cut-off has a lower level
// for switching back, so small camera movements near a threshold cannot make
// icons flicker or pop.

const ICON_FADE_IN_SECONDS = 0.2
const ICON_FADE_OUT_SECONDS = 0.3

// Local view starts at localViewPixelDiameter and only ends once the target
// shrinks below this fraction of it.
const LOCAL_VIEW_EXIT_RATIO = 0.8

let localViewActive = false

function isTrackedBodyLocalView() {
  return localViewActive
}

function updateLocalViewState() {
  const trackedEntity =
    activeCameraTargetEntity

  const position =
    trackedEntity
      ? getEntityRenderPosition(
          trackedEntity
        )
      : undefined

  const radius =
    trackedEntity
      ? getEntityRadius(
          trackedEntity
        )
      : undefined

  if (
    !trackedEntity ||
    !position ||
    !radius
  ) {
    localViewActive = false

    return
  }

  const threshold =
    (
      getBodyTuningForEntity(
        trackedEntity
      ) ??
      bodyTuningSettings.planet
    ).localViewPixelDiameter

  const pixelDiameter =
    getPixelDiameter(
      position,
      radius
    )

  localViewActive =
    localViewActive
      ? pixelDiameter >=
        threshold * LOCAL_VIEW_EXIT_RATIO
      : pixelDiameter >= threshold
}

// Size rule: an icon stands in for a body until the body itself is big enough
// to see. It hides at fadeOut pixels and only returns below fadeIn pixels.
function updateIconSizeState(
  state: BillboardState,
  position: Cartesian3,
  radius: number,
  fadeOutThreshold: number,
  fadeInThreshold: number
) {
  const pixelDiameter =
    getPixelDiameter(
      position,
      radius
    )

  state.pixelDiameter =
    pixelDiameter

  if (
    state.visible &&
    pixelDiameter >= fadeOutThreshold
  ) {
    state.visible = false
  } else if (
    !state.visible &&
    pixelDiameter <= fadeInThreshold
  ) {
    state.visible = true
  }

  state.hiddenBySize =
    !state.visible
}

function fadeIcon(
  billboardColor: ConstantProperty,
  state: BillboardState,
  deltaSeconds: number,
  alphaScale: number = 1
) {
  const show =
    state.visible &&
    !state.suppressedByContext

  state.alpha =
    show
      ? Math.min(
          1,
          state.alpha +
            deltaSeconds /
              ICON_FADE_IN_SECONDS
        )
      : Math.max(
          0,
          state.alpha -
            deltaSeconds /
              ICON_FADE_OUT_SECONDS
        )

  billboardColor.setValue(
    Color.WHITE.withAlpha(
      state.alpha *
        alphaScale
    )
  )
}

function getSunIconDistanceAlpha() {
  const distanceInAu =
    Cartesian3.distance(
      viewer.camera.positionWC,
      sunRenderPosition
    ) / AU

  return Math.max(
    0.18,
    Math.min(
      1,
      0.85 /
        Math.sqrt(
          Math.max(0.25, distanceInAu)
        )
    )
  )
}

function updateSunFlarePosition() {
  const cameraToSun =
    Cartesian3.subtract(
      viewer.camera.positionWC,
      sunRenderPosition,
      new Cartesian3()
    )

  if (Cartesian3.magnitude(cameraToSun) < 1) {
    return
  }

  Cartesian3.normalize(
    cameraToSun,
    cameraToSun
  )

  Cartesian3.multiplyByScalar(
    cameraToSun,
    sun_rad * 1.002,
    cameraToSun
  )

  Cartesian3.add(
    sunRenderPosition,
    cameraToSun,
    sunFlareRenderPosition
  )

  sunFlarePositionProperty.setValue(
    sunFlareRenderPosition
  )
}

function updateIconVisibility(
  deltaSeconds: number
) {
  updateLocalViewState()

  // In local view every planet icon and the Sun's icon step aside. Moons of
  // a targeted planet stay available; when the Sun, a moon or a spacecraft is
  // the target, every moon icon steps aside too.
  const activePlanet =
    localViewActive
      ? planetRenderData.find(
          (renderData) =>
            renderData.entity ===
            activeCameraTargetEntity
        )
      : undefined

  const sunSettings =
    getBodyTuningSettings(
      'Sun',
      'sun'
    )

  updateIconSizeState(
    sunBillboardState,
    sunRenderPosition,
    sun_rad,
    sunSettings.iconFadeOutPixelDiameter,
    sunSettings.iconFadeInPixelDiameter
  )

  sunBillboardState.suppressedByContext =
    localViewActive

  // While night shading is faded out for fast time, the Sun and the Moon
  // fade with it, so they don't flick about the sky.
  const fastTimeAlpha =
    1 - nightShadingHidden

  sunBodyPrimitive.show =
    nightShadingHidden < 0.5

  fadeIcon(
    sunBillboardColor,
    sunBillboardState,
    deltaSeconds,
    getSunIconDistanceAlpha() *
      fastTimeAlpha
  )

  for (const renderData of planetRenderData) {
    const settings =
      getPlanetTuning(
        renderData
      )

    updateIconSizeState(
      renderData.billboardState,
      renderData.currentPosition,
      renderData.planet.radius,
      settings.iconFadeOutPixelDiameter,
      settings.iconFadeInPixelDiameter
    )

    renderData.billboardState.suppressedByContext =
      localViewActive

    fadeIcon(
      renderData.billboardColor,
      renderData.billboardState,
      deltaSeconds
    )
  }

  // Planets are decided above, so moons read their parent's decision for
  // this frame. Outside local view a moon icon waits until its parent's icon
  // has stepped aside, which hands the system over from one icon to many.
  for (const renderData of moonRenderData) {
    const settings =
      getMoonTuning(
        renderData
      )

    updateIconSizeState(
      renderData.billboardState,
      renderData.currentPosition,
      renderData.moon.radius,
      settings.iconFadeOutPixelDiameter,
      settings.iconFadeInPixelDiameter
    )

    const parentState =
      renderData.parent.billboardState

    renderData.billboardState.suppressedByContext =
      isMoonHiddenNearPlanet(
        renderData
      ) ||
      (
        localViewActive
          ? renderData.parent !== activePlanet
          : parentState.visible &&
            !parentState.suppressedByContext
      )

    const isEarthMoon =
      renderData.moon.name === 'Moon'

    if (isEarthMoon) {
      renderData.bodyPrimitive.show =
        nightShadingHidden < 0.5
    }

    fadeIcon(
      renderData.billboardColor,
      renderData.billboardState,
      deltaSeconds,
      isEarthMoon
        ? fastTimeAlpha
        : 1
    )
  }
}

// --------------------------------------------------
// HISTORICAL EVENTS
// --------------------------------------------------

// Camera moves wait for the next frame so Earth's position is current for
// the (possibly new) clock time.
let pendingEarthFocus:
  | { latitude: number, longitude: number }
  | undefined

function focusEarthLocation(
  latitude: number,
  longitude: number
) {
  pendingEarthFocus = {
    latitude,
    longitude,
  }
}

function applyPendingEarthFocus() {
  if (
    !pendingEarthFocus ||
    !earthRenderData
  ) {
    return
  }

  const rotation =
    getDisplayedBodyRotation(
      'Earth',
      viewer.clock.currentTime
    )

  if (!rotation) {
    return
  }

  const up =
    Matrix3.multiplyByVector(
      rotation,
      latLonToLocal(
        pendingEarthFocus.latitude,
        pendingEarthFocus.longitude
      ),
      new Cartesian3()
    )

  pendingEarthFocus = undefined

  const wholeEarthRange =
    getWholeBodyCameraRange(
      earthRenderData.planet.radius
    )

  // Keep a closer zoom if the camera is already on Earth.
  const range =
    activeCameraTargetEntity === earthRenderData.entity
      ? Math.min(
          orbitCamera.targetRange,
          wholeEarthRange
        )
      : wholeEarthRange

  frameBodyAtRange(
    earthRenderData.entity,
    range,
    Cartesian3.negate(
      up,
      up
    )
  )
}

function goToHistoricalEvent(
  event: HistoricalEvent
) {
  const julianDay =
    getEventJulianDay(event)

  viewer.clock.shouldAnimate =
    false

  viewer.clock.currentTime =
    julianDateFromJulianDay(
      julianDay
    )

  // A jump is not fast time: show the true time of day straight away.
  lastFastTimeSample = undefined
  steadySpinAnchorJulianDay = undefined
  fastTimeHoldSeconds = 0
  steadySpinStrength = 0
  nightHideHoldSeconds = 0
  nightShadingHidden = 0

  resetEventClock(
    julianDay
  )

  // Stays up until the clock moves on.
  pingEvent(
    event,
    true
  )

  // Show half a year either side so the timeline is in the right era.
  viewer.timeline?.zoomTo(
    julianDateFromJulianDay(julianDay - 182),
    julianDateFromJulianDay(julianDay + 183)
  )

  focusEarthLocation(
    event.latitude,
    event.longitude
  )
}

const eventsDialog =
  createEventsDialog({
    goToEvent: goToHistoricalEvent,
    focusLocation: focusEarthLocation,
    getViewLocation: pickEarthAtViewCentre,
  })

loadHistoricalEvents()
  .then((events) => {
    setHistoricalEvents(
      events
    )

    eventsDialog.refresh()
  })
  .catch((error) => {
    console.error(
      'Could not load historical events',
      error
    )
  })

function updateHistoricalEvents() {
  if (!earthRenderData) {
    return
  }

  const rotation =
    getDisplayedBodyRotation(
      'Earth',
      viewer.clock.currentTime
    )

  if (!rotation) {
    return
  }

  const julianDay =
    julianDayFromJulianDate(
      viewer.clock.currentTime
    )

  updateHistoricalEventMarkers(
    {
      position:
        earthRenderData.currentPosition,
      rotation,
      radius:
        earthRenderData.planet.radius,
    },
    julianDay,
    viewer.clock.shouldAnimate
  )

  updateHistoricalBorders(
    earthRenderData.currentPosition,
    rotation,
    earthRenderData.planet.radius,
    julianDayToCalendar(
      julianDay
    ).year
  )

  const bordersShell =
    getBordersShell()

  if (bordersShell?.show) {
    updateBodyDayNightMaterial(
      bordersShell,
      earthRenderData.currentPosition
    )
  }
}


function getTrackedBodyPrimitive(
  entity: Entity
): Primitive | undefined {
  if (entity === sunEntity) {
    return sunBodyPrimitive
  }

  return (
    planetRenderData.find(data => data.entity === entity) ??
    moonRenderData.find(data => data.entity === entity)
  )?.bodyPrimitive
}

const trackedRotationScratch =
  new Matrix3()

// Point the orbit camera's frame at the tracked body's current rotation, as
// drawn this frame. Call after the bodies' transforms are updated. When the
// target or the setting changes, the view direction is kept.
function updateOrbitFrame() {
  const entity =
    activeCameraTargetEntity

  const primitive =
    bodyFixedCameraEnabled && entity
      ? getTrackedBodyPrimitive(entity)
      : undefined

  const key =
    primitive

  const worldUnit =
    key !== orbitFrameKey
      ? getOrbitUnitVector()
      : undefined

  Matrix3.clone(
    orbitFrame,
    previousOrbitFrame
  )

  if (primitive) {
    Matrix4.getMatrix3(
      primitive.modelMatrix,
      trackedRotationScratch
    )

    Matrix3.clone(
      trackedRotationScratch,
      orbitFrame
    )
  } else {
    Matrix3.clone(
      Matrix3.IDENTITY,
      orbitFrame
    )
  }

  Matrix3.transpose(
    orbitFrame,
    orbitFrameTranspose
  )

  if (worldUnit) {
    orbitFrameKey = key

    setOrbitAnglesFromUnitVector(
      worldUnit
    )

    if (primitive) {
      // offset' = frame'ᵀ · frame · offset keeps the stars where they are.
      Matrix3.multiply(
        Matrix3.multiply(
          orbitFrameTranspose,
          previousOrbitFrame,
          trackedRotationScratch
        ),
        starFieldOffset,
        starFieldOffset
      )
    } else {
      // Camera fixed to the stars again: show them where they really are.
      Matrix3.clone(
        Matrix3.IDENTITY,
        starFieldOffset
      )
    }
  }

  Matrix3.multiply(
    Matrix3.multiply(
      orbitFrame,
      starFieldOffset,
      trackedRotationScratch
    ),
    starFieldJ2000,
    starFieldTransform
  )
}


// --------------------------------------------------
// UPDATE EVERYTHING EACH FRAME
// --------------------------------------------------

let previousFrameTime =
  performance.now()

let lastOrbitUpdateJulianDay =
  Number.NaN

viewer.scene.preUpdate.addEventListener(() => {
  const currentFrameTime =
    performance.now()

  let deltaSeconds =
    (
      currentFrameTime -
      previousFrameTime
    ) / 1000

  previousFrameTime =
    currentFrameTime

  deltaSeconds =
    Math.min(
      deltaSeconds,
      0.1
    )

  const currentTime =
    viewer.clock.currentTime

  const currentJulianDay =
    getJulianDay(
      currentTime
    )


  let updatePlanetOrbitShapes =
    false

  if (
    !Number.isFinite(
      lastOrbitUpdateJulianDay
    ) ||
    Math.abs(
      currentJulianDay -
        lastOrbitUpdateJulianDay
    ) >= 30
  ) {
    lastOrbitUpdateJulianDay =
      currentJulianDay

    updatePlanetOrbitShapes =
      true
  }


  // --------------------------------------------------
  // PHYSICAL POSITIONS
  // --------------------------------------------------

  const plutoCharonPositions =
    getPlutoCharonPhysicalPositions(
      currentTime
    )

  for (const renderData of planetRenderData) {
    renderData.physicalPosition =
      renderData.planet.name === 'Pluto' &&
      plutoCharonPositions
        ? plutoCharonPositions.pluto
        : getPlanetPosition(
            renderData.planet,
            currentTime
          )
  }

  for (const renderData of moonRenderData) {
    renderData.physicalPosition =
      renderData.moon.name === 'Charon' &&
      plutoCharonPositions
        ? plutoCharonPositions.charon
        : getMoonPosition(
            renderData.moon,
            renderData.parent.physicalPosition,
            currentTime
          )
  }

  updateFastTimeState()

  updateRenderOriginForCameraTarget()

  updateRenderedBodyPositions(
    currentTime,
    updatePlanetOrbitShapes
  )

  refreshEntityDisplayNow(
    currentTime
  )


  // --------------------------------------------------
  // CAMERA
  // --------------------------------------------------

  updateOrbitFrame()

  applyPendingEarthFocus()

  updateOrbitCamera(
    deltaSeconds
  )

  updateEarthTextureTier()

  updateHistoricalEvents()


  // --------------------------------------------------
  // ICONS
  // --------------------------------------------------

  updateSunFlarePosition()

  updateIconVisibility(
    deltaSeconds
  )
})

viewer.scene.postRender.addEventListener(
  drawOrbitOverlay
)

// Planets and moons that can pass in front of the Sun.
function getGlareOccluders(): GlareOccluder[] {
  const occluders: GlareOccluder[] = []

  for (const renderData of planetRenderData) {
    occluders.push({
      position: renderData.currentPosition,
      radius: renderData.planet.radius,
    })
  }

  for (const renderData of moonRenderData) {
    if (!renderData.moon.isSpacecraft) {
      occluders.push({
        position: renderData.currentPosition,
        radius: renderData.moon.radius,
      })
    }
  }

  return occluders
}

viewer.scene.postRender.addEventListener(() => {
  updateSunGlare(
    sunRenderPosition,
    sun_rad,
    getGlareOccluders(),
    1 - nightShadingHidden
  )
})


// --------------------------------------------------
// INITIAL CAMERA
// --------------------------------------------------

const initialEarthCameraDirection =
  Cartesian3.normalize(
    new Cartesian3(
      -0.82,
      -0.34,
      -0.46
    ),
    new Cartesian3()
  )

const openedOnEarth =
  earthRenderData
    ? frameBodyAtRange(
        earthRenderData.entity,
        getWholeBodyCameraRange(
          earthRenderData.planet.radius
        ),
        initialEarthCameraDirection
      )
    : false

if (openedOnEarth) {
  updateEarthTextureTier()
} else {
  frameBodyAtRange(
    sunEntity,
    AU * 90,
    new Cartesian3(
      0,
      -0.9,
      -0.44
    )
  )
}

updateSelectedBodyInfo()
