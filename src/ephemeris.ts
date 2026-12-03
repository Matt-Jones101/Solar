import {
  Cartesian3,
  JulianDate,
  Matrix3,
} from 'cesium'
import {
  AU,
  J2000_OBLIQUITY,
} from './constants'
import {
  type OrbitalValue,
  type PlanetData,
  type MoonData,
  type BodySpin,
} from './types'
import {
  planets,
  majorMoons,
  namedBodySpins,
} from './bodies'

// --------------------------------------------------
// BASIC MATH
// --------------------------------------------------

export function degToRad(degrees: number): number {
  return degrees * Math.PI / 180
}

export function normaliseRadians(angle: number): number {
  angle %= Math.PI * 2

  if (angle > Math.PI) angle -= Math.PI * 2
  if (angle < -Math.PI) angle += Math.PI * 2

  return angle
}


// --------------------------------------------------
// JULIAN TIME
// --------------------------------------------------

export function getJulianDay(time: JulianDate): number {
  const date = JulianDate.toDate(time)

  return date.getTime() / 86_400_000 + 2_440_587.5
}

export function getJulianCenturies(time: JulianDate): number {
  return (getJulianDay(time) - 2_451_545.0) / 36_525
}

export const J2000_JULIAN_DAY = 2_451_545.0

export function getEarthGreenwichSiderealAngle(
  time: JulianDate
) {
  const daysSinceJ2000 =
    getJulianDay(time) -
    J2000_JULIAN_DAY

  const degrees =
    280.46061837 +
    360.98564736629 * daysSinceJ2000

  return normaliseRadians(
    degToRad(degrees)
  )
}

// General precession in longitude (IAU 2006), in radians. Earth's axis sweeps
// round the ecliptic pole once every ~25,800 years, carrying the equinox
// backwards along the ecliptic. Sidereal time is counted from the equinox of
// date, so the Earth's frame has to precess with it; otherwise noon drifts
// away from the Sun by about an hour every thousand years from J2000.
export function getEarthPrecessionAngle(
  time: JulianDate
) {
  const centuries =
    getJulianCenturies(time)

  const arcseconds =
    5028.796195 * centuries +
    1.1054348 * centuries * centuries

  return degToRad(
    arcseconds / 3600
  )
}

// Earth's equator-and-equinox of date in scene coordinates: the J2000 frame
// turned about the ecliptic pole so the equinox sits at longitude -p.
export function getEarthEquatorOfDateFrame(
  time: JulianDate
): Matrix3 {
  return Matrix3.multiply(
    Matrix3.fromRotationZ(
      -getEarthPrecessionAngle(time)
    ),
    ECLIPTIC_FROM_EQUATORIAL,
    new Matrix3()
  )
}

// The scene uses J2000 ecliptic coordinates. J2000 equatorial vectors map into
// it by rotating -obliquity about the shared equinox (X) axis, which puts
// Earth's north pole at ecliptic longitude 90 deg so it leans sunward in June.
export const ECLIPTIC_FROM_EQUATORIAL =
  Matrix3.fromRotationX(
    -J2000_OBLIQUITY
  )

export const bodyPoleFrames =
  new WeakMap<BodySpin, Matrix3>()

// Returns the body's equatorial frame (no spin) in ecliptic coordinates.
// Following the IAU convention, local X is the ascending node of the body's
// equator on the Earth's J2000 equator and local Z is the spin axis. Bodies
// without a known pole fall back to the ecliptic frame.
export function getBodyPoleFrame(
  spin: BodySpin
): Matrix3 {
  const cached =
    bodyPoleFrames.get(spin)

  if (cached) {
    return cached
  }

  let frame = Matrix3.IDENTITY

  if (
    spin.poleRightAscensionDegrees !== undefined &&
    spin.poleDeclinationDegrees !== undefined
  ) {
    const ra =
      degToRad(spin.poleRightAscensionDegrees)
    const dec =
      degToRad(spin.poleDeclinationDegrees)

    const pole =
      new Cartesian3(
        Math.cos(dec) * Math.cos(ra),
        Math.cos(dec) * Math.sin(ra),
        Math.sin(dec)
      )

    const node =
      new Cartesian3(
        -Math.sin(ra),
        Math.cos(ra),
        0
      )

    const third =
      Cartesian3.cross(
        pole,
        node,
        new Cartesian3()
      )

    const equatorial =
      new Matrix3(
        node.x, third.x, pole.x,
        node.y, third.y, pole.y,
        node.z, third.z, pole.z
      )

    frame =
      Matrix3.multiply(
        ECLIPTIC_FROM_EQUATORIAL,
        equatorial,
        new Matrix3()
      )
  }

  bodyPoleFrames.set(spin, frame)

  return frame
}

export function getBodySpin(
  name: string,
  moon: MoonData | undefined = undefined
): BodySpin | undefined {
  const namedSpin =
    namedBodySpins[name]

  if (namedSpin) {
    return namedSpin
  }

  if (!moon || moon.isSpacecraft) {
    return undefined
  }

  return {
    rotationPeriodHours:
      moon.orbitalPeriodDays *
      24 *
      (moon.retrograde ? -1 : 1),
    axialTiltDegrees: 0,
    phaseDegrees: moon.phaseOffset,
  }
}

// Angle between the Moon's equator and the ecliptic.
export const MOON_EQUATOR_INCLINATION_DEGREES = 1.5424

// The Moon follows Cassini's laws: its spin axis, the ecliptic pole and its
// orbit pole stay in one plane, with the ecliptic pole between the other two.
// So the axis leans 1.54 deg from the ecliptic pole, directly away from the
// orbit pole, and turns with the 18.6-year node cycle, keeping it 6.69 deg
// from the orbit normal. Local X is the orbit's ascending node, which is also
// where the equator crosses the ecliptic. Spinning by the angle travelled from
// that node keeps the near side, local -X in our texture, facing Earth.
export function getEarthMoonRotationMatrix(
  moon: MoonData,
  time: JulianDate
): Matrix3 {
  const frame =
    Matrix3.multiply(
      Matrix3.fromRotationZ(
        getMoonNodeLongitude(
          moon,
          time
        )
      ),
      Matrix3.fromRotationX(
        -degToRad(
          MOON_EQUATOR_INCLINATION_DEGREES
        )
      ),
      new Matrix3()
    )

  return Matrix3.multiply(
    frame,
    Matrix3.fromRotationZ(
      getMoonOrbitAngle(
        moon,
        time
      )
    ),
    frame
  )
}

export function getBodyRotationMatrix(
  name: string,
  time: JulianDate,
  moon: MoonData | undefined = undefined
) {
  // Moons without their own spin data are tidally locked: they turn once per
  // orbit about their orbit normal, keeping longitude 0 (local -X) towards
  // the parent.
  if (
    moon &&
    !moon.isSpacecraft &&
    !namedBodySpins[name]
  ) {
    return Matrix3.multiply(
      getMoonOrbitFrame(
        moon,
        time
      ),
      Matrix3.fromRotationZ(
        getMoonOrbitAngle(
          moon,
          time
        )
      ),
      new Matrix3()
    )
  }

  if (name === 'Moon') {
    const earthMoon =
      moon ??
      majorMoons.find(
        candidate => candidate.name === 'Moon'
      )

    if (earthMoon) {
      return getEarthMoonRotationMatrix(
        earthMoon,
        time
      )
    }
  }

  const spin =
    getBodySpin(name, moon)

  if (!spin) {
    return undefined
  }

  // The pole frame already points the spin axis the right way, so the spin
  // itself always runs forwards; the sign of the period is display-only.
  const spinAngle =
    name === 'Earth'
      ? getEarthGreenwichSiderealAngle(time)
      : normaliseRadians(
        (
          (getJulianDay(time) -
            J2000_JULIAN_DAY) *
          24 /
          Math.abs(spin.rotationPeriodHours)
        ) *
          Math.PI *
          2 +
        degToRad(spin.phaseDegrees ?? 0)
      )

  const axialTilt =
    name === 'Earth'
      ? getEarthEquatorOfDateFrame(time)
      : getBodyPoleFrame(spin)

  // EllipsoidGeometry maps the centre of an equirectangular texture (the
  // Greenwich meridian in our Earth map, the near side in our Moon map) to
  // its local negative-X axis. GMST and the IAU prime meridian angle are
  // measured from positive X, so textured bodies need this static half-turn
  // before their spin is applied.
  const textureMeridianOffset =
    name === 'Earth' || name === 'Moon'
      ? Math.PI
      : 0

  const bodySpin =
    Matrix3.fromRotationZ(
      spinAngle +
        textureMeridianOffset
    )

  return Matrix3.multiply(
    axialTilt,
    bodySpin,
    new Matrix3()
  )
}


// --------------------------------------------------
// ORBITAL ELEMENTS AT A GIVEN TIME
// --------------------------------------------------

export function orbitalValueAtTime(
  value: OrbitalValue,
  centuries: number
): number {
  return value.base + value.rate * centuries
}

export function getOrbitalElements(
  planet: PlanetData,
  time: JulianDate
) {
  const T = getJulianCenturies(time)

  return {
    a: orbitalValueAtTime(planet.a, T) * AU,

    e:
      orbitalValueAtTime(
        planet.e,
        T
      ),

    i:
      degToRad(
        orbitalValueAtTime(
          planet.i,
          T
        )
      ),

    L:
      degToRad(
        orbitalValueAtTime(
          planet.L,
          T
        )
      ),

    longitudePerihelion:
      degToRad(
        orbitalValueAtTime(
          planet.longitudePerihelion,
          T
        )
      ),

    longitudeAscendingNode:
      degToRad(
        orbitalValueAtTime(
          planet.longitudeAscendingNode,
          T
        )
      ),
  }
}


// --------------------------------------------------
// SOLVE KEPLER'S EQUATION
// --------------------------------------------------

export function solveEccentricAnomaly(
  meanAnomaly: number,
  eccentricity: number
): number {
  const M = normaliseRadians(meanAnomaly)

  let E = M

  for (let i = 0; i < 10; i++) {
    const error =
      E -
      eccentricity * Math.sin(E) -
      M

    const slope =
      1 -
      eccentricity * Math.cos(E)

    E -= error / slope
  }

  return E
}


// --------------------------------------------------
// ROTATE ORBIT INTO 3D SPACE
// --------------------------------------------------

export function orbitalPlaneToWorld(
  xPrime: number,
  yPrime: number,
  inclination: number,
  longitudeAscendingNode: number,
  argumentPerihelion: number
): Cartesian3 {
  const cosW = Math.cos(argumentPerihelion)
  const sinW = Math.sin(argumentPerihelion)

  const cosO = Math.cos(longitudeAscendingNode)
  const sinO = Math.sin(longitudeAscendingNode)

  const cosI = Math.cos(inclination)
  const sinI = Math.sin(inclination)

  const x =
    (cosW * cosO - sinW * sinO * cosI) * xPrime +
    (-sinW * cosO - cosW * sinO * cosI) * yPrime

  const y =
    (cosW * sinO + sinW * cosO * cosI) * xPrime +
    (-sinW * sinO + cosW * cosO * cosI) * yPrime

  const z =
    (sinW * sinI) * xPrime +
    (cosW * sinI) * yPrime

  return new Cartesian3(x, y, z)
}

export function getOrbitPlaneNormal(
  inclination: number,
  longitudeAscendingNode: number
): Cartesian3 {
  const xAxis =
    orbitalPlaneToWorld(
      1,
      0,
      inclination,
      longitudeAscendingNode,
      0
    )

  const yAxis =
    orbitalPlaneToWorld(
      0,
      1,
      inclination,
      longitudeAscendingNode,
      0
    )

  return Cartesian3.normalize(
    Cartesian3.cross(
      xAxis,
      yAxis,
      new Cartesian3()
    ),
    new Cartesian3()
  )
}

export function getPlanetOrbitNormal(
  planet: PlanetData,
  time: JulianDate
): Cartesian3 {
  const elements =
    getOrbitalElements(
      planet,
      time
    )

  return getOrbitPlaneNormal(
    elements.i,
    elements.longitudeAscendingNode
  )
}

export function getMoonOrbitNormal(
  moon: MoonData,
  time: JulianDate
): Cartesian3 {
  return Matrix3.getColumn(
    getMoonOrbitFrame(
      moon,
      time
    ),
    2,
    new Cartesian3()
  )
}


// --------------------------------------------------
// CALCULATE PLANET POSITION
// --------------------------------------------------

export function getPlanetPosition(
  planet: PlanetData,
  time: JulianDate
): Cartesian3 {
  const elements = getOrbitalElements(
    planet,
    time
  )

  const argumentPerihelion =
    elements.longitudePerihelion -
    elements.longitudeAscendingNode

  const meanAnomaly =
    elements.L -
    elements.longitudePerihelion

  const eccentricAnomaly =
    solveEccentricAnomaly(
      meanAnomaly,
      elements.e
    )

  const xPrime =
    elements.a *
    (
      Math.cos(eccentricAnomaly) -
      elements.e
    )

  const yPrime =
    elements.a *
    Math.sqrt(
      1 -
      elements.e * elements.e
    ) *
    Math.sin(eccentricAnomaly)

  return orbitalPlaneToWorld(
    xPrime,
    yPrime,
    elements.i,
    elements.longitudeAscendingNode,
    argumentPerihelion
  )
}


// --------------------------------------------------
// CREATE ORBIT ELLIPSE
// --------------------------------------------------

export function createOrbitPositions(
  planet: PlanetData,
  time: JulianDate,
  segments: number = 720
): Cartesian3[] {
  const elements = getOrbitalElements(
    planet,
    time
  )

  const argumentPerihelion =
    elements.longitudePerihelion -
    elements.longitudeAscendingNode

  const positions: Cartesian3[] = []

  for (let i = 0; i <= segments; i++) {
    const eccentricAnomaly =
      (i / segments) *
      Math.PI * 2

    const xPrime =
      elements.a *
      (
        Math.cos(eccentricAnomaly) -
        elements.e
      )

    const yPrime =
      elements.a *
      Math.sqrt(
        1 -
        elements.e * elements.e
      ) *
      Math.sin(eccentricAnomaly)

    positions.push(
      orbitalPlaneToWorld(
        xPrime,
        yPrime,
        elements.i,
        elements.longitudeAscendingNode,
        argumentPerihelion
      )
    )
  }

  return positions
}

export function getDaysSinceJ2000(
  time: JulianDate
) {
  return getJulianDay(
    time
  ) -
    J2000_JULIAN_DAY
}

// Longitude of the ascending node. Most moons use a fixed node; Earth's Moon
// regresses once every 18.6 years.
export function getMoonNodeLongitude(
  moon: MoonData,
  time: JulianDate
) {
  return degToRad(
    moon.longitudeAscendingNode +
    (moon.nodeRateDegreesPerDay ?? 0) *
    getDaysSinceJ2000(time)
  )
}

// Angle travelled along the orbit from the ascending node. phaseOffset is the
// J2000 value. Subtracting the node's drift keeps the moon's mean longitude
// advancing at the sidereal rate while the node itself moves.
export function getMoonOrbitAngle(
  moon: MoonData,
  time: JulianDate
) {
  const daysSinceJ2000 =
    getDaysSinceJ2000(time)

  // Always forwards: an inclination above 90 deg already makes the motion
  // retrograde, so flipping the direction as well would cancel it out.
  return degToRad(
    moon.phaseOffset -
    (moon.nodeRateDegreesPerDay ?? 0) *
    daysSinceJ2000
  ) +
    (
      daysSinceJ2000 /
      moon.orbitalPeriodDays
    ) *
    Math.PI *
    2
}

// Maps the moon's orbital plane (X towards the ascending node, Z along the
// orbit normal) into scene coordinates. Inclination and node are measured
// from the parent's equator, so Saturn's moons share the ring plane and
// Uranus's moons follow its sideways tilt.
export function getMoonOrbitFrame(
  moon: MoonData,
  time: JulianDate
): Matrix3 {
  const parentSpin =
    namedBodySpins[moon.parent]

  const referenceFrame =
    moon.orbitReference === 'ecliptic' ||
    !parentSpin
      ? Matrix3.IDENTITY
      : getBodyPoleFrame(parentSpin)

  const orbitPlane = Matrix3.multiply(
    Matrix3.fromRotationZ(
      getMoonNodeLongitude(
        moon,
        time
      )
    ),
    Matrix3.fromRotationX(
      degToRad(
        moon.inclination
      )
    ),
    new Matrix3()
  )

  return Matrix3.multiply(
    referenceFrame,
    orbitPlane,
    orbitPlane
  )
}

export function getMoonRelativePosition(
  moon: MoonData,
  time: JulianDate,
  orbitRadius: number = moon.orbitRadius
): Cartesian3 {
  const orbitAngle =
    getMoonOrbitAngle(
      moon,
      time
    )

  return Matrix3.multiplyByVector(
    getMoonOrbitFrame(
      moon,
      time
    ),
    new Cartesian3(
      orbitRadius * Math.cos(
        orbitAngle
      ),
      orbitRadius * Math.sin(
        orbitAngle
      ),
      0
    ),
    new Cartesian3()
  )
}

export function getMoonPosition(
  moon: MoonData,
  parentPosition: Cartesian3,
  time: JulianDate
): Cartesian3 {
  const relativePosition =
    getMoonRelativePosition(
      moon,
      time
    )

  return Cartesian3.add(
    parentPosition,
    relativePosition,
    new Cartesian3()
  )
}

export function createMoonOrbitPositions(
  moon: MoonData,
  parentPosition: Cartesian3,
  time: JulianDate,
  segments: number = 144,
  orbitRadius: number = moon.orbitRadius
): Cartesian3[] {
  const positions: Cartesian3[] = []

  const orbitFrame =
    getMoonOrbitFrame(
      moon,
      time
    )

  for (let i = 0; i <= segments; i++) {
    const orbitAngle =
      (
        i / segments
      ) *
      Math.PI *
      2

    const relativePosition =
      Matrix3.multiplyByVector(
        orbitFrame,
        new Cartesian3(
          orbitRadius * Math.cos(
            orbitAngle
          ),
          orbitRadius * Math.sin(
            orbitAngle
          ),
          0
        ),
        new Cartesian3()
      )

    positions.push(
      Cartesian3.add(
        parentPosition,
        relativePosition,
        new Cartesian3()
      )
    )
  }

  return positions
}

export function getPlutoCharonPhysicalPositions(
  time: JulianDate
) {
  const pluto =
    planets.find(
      (planet) =>
        planet.name === 'Pluto'
    )

  const charon =
    majorMoons.find(
      (moon) =>
        moon.name === 'Charon'
    )

  if (
    !pluto ||
    !charon ||
    !pluto.massKg ||
    !charon.massKg
  ) {
    return undefined
  }

  // Pluto's heliocentric elements locate the pair's barycentre. Their shared
  // separation then places both physical bodies on opposite sides of it.
  const barycentre =
    getPlanetPosition(
      pluto,
      time
    )

  const relativePosition =
    getMoonRelativePosition(
      charon,
      time
    )

  const totalMass =
    pluto.massKg +
    charon.massKg

  const plutoOffset =
    Cartesian3.multiplyByScalar(
      relativePosition,
      -charon.massKg / totalMass,
      new Cartesian3()
    )

  const charonOffset =
    Cartesian3.multiplyByScalar(
      relativePosition,
      pluto.massKg / totalMass,
      new Cartesian3()
    )

  return {
    barycentre,
    pluto: Cartesian3.add(
      barycentre,
      plutoOffset,
      new Cartesian3()
    ),
    charon: Cartesian3.add(
      barycentre,
      charonOffset,
      new Cartesian3()
    ),
    plutoOrbitRadius:
      charon.orbitRadius *
      charon.massKg / totalMass,
    charonOrbitRadius:
      charon.orbitRadius *
      pluto.massKg / totalMass,
  }
}

export function createPlutoBarycentricOrbitPositions(
  barycentre: Cartesian3,
  orbitRadius: number,
  time: JulianDate
) {
  const charon =
    majorMoons.find(
      (moon) =>
        moon.name === 'Charon'
    )

  if (!charon) {
    return []
  }

  return createMoonOrbitPositions(
    charon,
    barycentre,
    time,
    144,
    orbitRadius
  )
}
