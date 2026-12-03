import {
  Cartesian2,
  Cartesian3,
  ConstantPositionProperty,
  ConstantProperty,
  Entity,
  Material,
  Primitive,
} from 'cesium'

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export type OrbitalValue = {
  base: number
  rate: number
}

export type PlanetData = {
  name: string
  radius: number
  colour: string
  massKg?: number

  a: OrbitalValue
  e: OrbitalValue
  i: OrbitalValue
  L: OrbitalValue

  longitudePerihelion: OrbitalValue
  longitudeAscendingNode: OrbitalValue
}

export type MoonData = {
  name: string
  parent: string
  radius: number
  massKg?: number
  orbitRadius: number
  orbitalPeriodDays: number
  colour: string
  phaseOffset: number
  inclination: number
  longitudeAscendingNode: number
  nodeRateDegreesPerDay?: number
  // Moon orbits are measured from the parent's equator unless marked as
  // ecliptic-referenced (Earth's Moon, and the stylised JWST halo).
  orbitReference?: 'ecliptic'
  // Display-only: retrograde orbits come from an inclination above 90 deg.
  retrograde?: boolean
  isSpacecraft?: boolean
  modelSpanMetres?: number
}

export type BodyTexture = string

export type BodySpin = {
  // Negative periods mark retrograde rotation for the info panel.
  rotationPeriodHours: number
  axialTiltDegrees: number
  phaseDegrees?: number
  // Spin axis (right-hand rule, so rotation is always counter-clockwise
  // about it) in J2000 equatorial coordinates, from the IAU WGCCRE report.
  poleRightAscensionDegrees?: number
  poleDeclinationDegrees?: number
}

export type LitBodyPrimitive = {
  material: Material
  sunDirectionEC: Cartesian3
  selfIlluminated: boolean
}

export type EarthTextureTier = {
  image: string
  minimumPixelDiameter: number
  downgradePixelDiameter: number
}

export type BillboardState = {
  alpha: number
  visible: boolean
  hiddenBySize: boolean
  suppressedByContext: boolean
  pixelDiameter: number
}

export type OrbitGap = {
  centre: Cartesian2
  radius: number
}

export type OrbitOccluder = {
  position: Cartesian3
  radius: number
}

export type SegmentInterval = {
  start: number
  end: number
}

export type OrbitGapOptions = {
  iconPixels: number
  minRadius: number
  maxRadius: number
  padding: number
}

export type PlanetRenderData = {
  planet: PlanetData
  entity: Entity
  bodyPrimitive: Primitive
  positionProperty: ConstantPositionProperty
  billboardColor: ConstantProperty
  billboardState: BillboardState
  physicalPosition: Cartesian3
  currentPosition: Cartesian3
  orbitNormal: Cartesian3
  physicalOrbitPositions: Cartesian3[]
  orbitPositions: ConstantProperty
  binaryOrbitPositions?: ConstantProperty
}

export type MoonRenderData = {
  moon: MoonData
  parent: PlanetRenderData
  entity: Entity
  bodyPrimitive: Primitive
  positionProperty: ConstantPositionProperty
  billboardColor: ConstantProperty
  billboardState: BillboardState
  physicalPosition: Cartesian3
  currentPosition: Cartesian3
  orbitNormal: Cartesian3
  orbitPositions: ConstantProperty
}
