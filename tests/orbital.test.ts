import { describe, expect, it } from 'vitest'
import { Cartesian3, JulianDate, Matrix3 } from 'cesium'
import { majorMoons, namedBodySpins, planets } from '../src/bodies'
import { AU } from '../src/constants'
import { calendarToJulianDay, julianDateFromJulianDay } from '../src/calendar'
import {
  getBodyRotationMatrix,
  getMoonOrbitNormal,
  getMoonRelativePosition,
  getPlanetOrbitNormal,
  getPlanetPosition,
} from '../src/ephemeris'

const deg = (radians: number) => radians * 180 / Math.PI
const at = (iso: string) => JulianDate.fromIso8601(iso)
const planet = (name: string) => {
  const found = planets.find(p => p.name === name)
  if (!found) throw new Error(`No planet ${name}`)
  return found
}
const moon = (name: string) => {
  const found = majorMoons.find(m => m.name === name)
  if (!found) throw new Error(`No moon ${name}`)
  return found
}
const rotationOf = (...args: Parameters<typeof getBodyRotationMatrix>) => {
  const rotation = getBodyRotationMatrix(...args)
  if (!rotation) throw new Error(`No rotation for ${args[0]}`)
  return rotation
}
const unit = (v: Cartesian3) => Cartesian3.normalize(v, new Cartesian3())
const column = (m: Matrix3, i: number) => Matrix3.getColumn(m, i, new Cartesian3())
const negate = (v: Cartesian3) => Cartesian3.negate(v, new Cartesian3())
const eclipticLongitude = (v: Cartesian3) => ((deg(Math.atan2(v.y, v.x)) % 360) + 360) % 360
const eclipticLatitude = (v: Cartesian3) => deg(Math.asin(unit(v).z))
const angleBetween = (a: Cartesian3, b: Cartesian3) =>
  deg(Math.acos(Math.min(1, Math.max(-1, Cartesian3.dot(unit(a), unit(b))))))
/** Smallest signed difference a - b in degrees, in (-180, 180]. */
const longitudeDifference = (a: number, b: number) => {
  const d = ((a - b) % 360 + 540) % 360 - 180
  return d === -180 ? 180 : d
}

describe('Earth', () => {
  it('tilts its north pole towards the Sun at the June solstice', () => {
    const time = at('2026-06-21T08:24:00Z')
    const sunDirection = unit(negate(getPlanetPosition(planet('Earth'), time)))
    const pole = column(rotationOf('Earth', time), 2)

    expect(eclipticLongitude(sunDirection)).toBeCloseTo(90, 0)
    // sin(23.44 deg) = 0.398: the north pole leans fully sunward.
    expect(Cartesian3.dot(pole, sunDirection)).toBeCloseTo(0.398, 2)
    expect(eclipticLongitude(pole)).toBeCloseTo(90, 0)
    expect(eclipticLatitude(pole)).toBeCloseTo(66.56, 1)
  })

  it('puts the Sun at the March 2026 equinox, allowing for precession', () => {
    // The scene uses the fixed J2000 ecliptic. The equinox drifts about
    // 50.3 arcseconds a year westward, so in 2026 it sits about 0.36 deg
    // before J2000's 0 (longitudes of date grow as the equinox slides back).
    const sun = negate(getPlanetPosition(planet('Earth'), at('2026-03-20T14:46:00Z')))
    const precession = 26.2 * 50.29 / 3600
    expect(Math.abs(longitudeDifference(eclipticLongitude(sun), -precession))).toBeLessThan(0.05)
  })

  it.each([
    ['2026-01-03T17:00:00Z', 0.9833],
    ['2026-07-06T17:00:00Z', 1.0167],
  ])('has the right Sun distance at perihelion and aphelion (%s)', (iso, au) => {
    const distance = Cartesian3.magnitude(getPlanetPosition(planet('Earth'), at(iso))) / AU
    expect(distance).toBeCloseTo(au, 3)
  })

  it.each([
    '2026-03-20T12:00:00Z',
    '2026-06-21T12:00:00Z',
    '2026-12-21T12:00:00Z',
  ])('faces Greenwich to the Sun at 12:00 UTC, within the equation of time (%s)', iso => {
    const time = at(iso)
    const sun = unit(negate(getPlanetPosition(planet('Earth'), time)))
    const rotation = rotationOf('Earth', time)
    const pole = column(rotation, 2)
    // The texture's prime meridian maps to local -X.
    const greenwich = Matrix3.multiplyByVector(rotation, new Cartesian3(-1, 0, 0), new Cartesian3())
    const sunInEquator = unit(Cartesian3.subtract(
      sun,
      Cartesian3.multiplyByScalar(pole, Cartesian3.dot(sun, pole), new Cartesian3()),
      new Cartesian3()
    ))
    const hourAngle = deg(Math.atan2(
      Cartesian3.dot(Cartesian3.cross(sunInEquator, greenwich, new Cartesian3()), pole),
      Cartesian3.dot(sunInEquator, greenwich)
    ))
    expect(Math.abs(hourAngle)).toBeLessThan(5)
  })
})

describe('Earth through history', () => {
  // Sidereal time runs from the equinox of date, so without precession noon
  // would drift by about an hour per thousand years away from J2000.
  it.each([
    [-9499, 3, 1],
    [-1999, 6, 1],
    [1066, 10, 14],
    [2500, 12, 1],
  ])('faces Greenwich to the Sun at 12:00 UTC in year %i', (year, month, day) => {
    const time = julianDateFromJulianDay(calendarToJulianDay(year, month, day, 12))
    const sun = unit(negate(getPlanetPosition(planet('Earth'), time)))
    const rotation = rotationOf('Earth', time)
    const pole = column(rotation, 2)
    const greenwich = Matrix3.multiplyByVector(rotation, new Cartesian3(-1, 0, 0), new Cartesian3())
    const sunInEquator = unit(Cartesian3.subtract(
      sun,
      Cartesian3.multiplyByScalar(pole, Cartesian3.dot(sun, pole), new Cartesian3()),
      new Cartesian3()
    ))
    const hourAngle = deg(Math.atan2(
      Cartesian3.dot(Cartesian3.cross(sunInEquator, greenwich, new Cartesian3()), pole),
      Cartesian3.dot(sunInEquator, greenwich)
    ))
    expect(Math.abs(hourAngle)).toBeLessThan(6)
  })

  it('precesses the pole, so it leans sunward at the June solstice of 2000 BC', () => {
    // The Julian calendar ran about 16 days ahead of the seasons by 2000 BC
    // (year -1999), so the solstice fell near Julian 8 July.
    const time = julianDateFromJulianDay(calendarToJulianDay(-1999, 7, 8, 12))
    const sun = unit(negate(getPlanetPosition(planet('Earth'), time)))
    const pole = column(rotationOf('Earth', time), 2)
    expect(Cartesian3.dot(pole, sun)).toBeGreaterThan(0.39)
  })
})

describe('Moon at known eclipses', () => {
  it.each([
    ['2000-01-21T04:44:00Z', 180, 'total lunar eclipse'],
    ['2017-08-21T18:26:00Z', 0, 'total solar eclipse'],
    ['2024-04-08T18:18:00Z', 0, 'total solar eclipse'],
    ['2025-03-14T06:59:00Z', 180, 'total lunar eclipse'],
    ['2026-03-03T11:34:00Z', 180, 'total lunar eclipse'],
  ])('%s %s° from the Sun (%s), close to the ecliptic', (iso, elongation) => {
    const time = at(iso)
    const sun = negate(getPlanetPosition(planet('Earth'), time))
    const moonPosition = getMoonRelativePosition(moon('Moon'), time)
    const actual = longitudeDifference(eclipticLongitude(moonPosition), eclipticLongitude(sun))
    expect(Math.abs(longitudeDifference(actual, elongation))).toBeLessThan(6)
    expect(Math.abs(eclipticLatitude(moonPosition))).toBeLessThan(1)
  })

  it.each([
    '2000-01-21T04:44:00Z',
    '2024-04-08T18:18:00Z',
    '2026-12-02T00:00:00Z',
    '2026-12-09T00:00:00Z',
  ])('keeps its near side towards Earth (%s)', iso => {
    const time = at(iso)
    const rotation = rotationOf('Moon', time, moon('Moon'))
    const nearSide = Matrix3.multiplyByVector(rotation, new Cartesian3(-1, 0, 0), new Cartesian3())
    const toEarth = negate(getMoonRelativePosition(moon('Moon'), time))
    expect(angleBetween(nearSide, toEarth)).toBeLessThan(10)
  })
})

describe('Planet positions', () => {
  // At opposition the Sun, Earth and planet line up, so the planet and Earth
  // share the same heliocentric longitude. Dates are published opposition dates.
  it.each([
    ['Mars', '2025-01-16T00:00:00Z'],
    ['Jupiter', '2024-12-07T00:00:00Z'],
    ['Jupiter', '2026-01-10T00:00:00Z'],
    ['Saturn', '2025-09-21T00:00:00Z'],
    ['Uranus', '2025-11-21T00:00:00Z'],
    ['Neptune', '2025-09-23T00:00:00Z'],
  ])('%s is at opposition on %s', (name, iso) => {
    const time = at(iso)
    const earth = eclipticLongitude(getPlanetPosition(planet('Earth'), time))
    const target = eclipticLongitude(getPlanetPosition(planet(name), time))
    expect(Math.abs(longitudeDifference(target, earth))).toBeLessThan(1)
  })

  it('puts Venus at inferior conjunction on 2025-03-23', () => {
    const time = at('2025-03-23T00:00:00Z')
    const earth = eclipticLongitude(getPlanetPosition(planet('Earth'), time))
    const venus = eclipticLongitude(getPlanetPosition(planet('Venus'), time))
    expect(Math.abs(longitudeDifference(venus, earth))).toBeLessThan(1)
  })

  it.each([
    ['Mercury', 0.387],
    ['Venus', 0.723],
    ['Mars', 1.524],
    ['Jupiter', 5.203],
    ['Saturn', 9.537],
    ['Uranus', 19.19],
    ['Neptune', 30.07],
  ])('keeps %s within its orbit over a year', (name, semiMajorAxisAu) => {
    // Sampling a whole orbit would be slow for outer planets, so just check the
    // distance stays inside the perihelion/aphelion band set by eccentricity.
    for (let day = 0; day < 365; day += 30) {
      const time = JulianDate.addDays(at('2026-01-01T00:00:00Z'), day, new JulianDate())
      const distance = Cartesian3.magnitude(getPlanetPosition(planet(name), time)) / AU
      expect(distance).toBeGreaterThan(semiMajorAxisAu * 0.75)
      expect(distance).toBeLessThan(semiMajorAxisAu * 1.25)
    }
  })
})

describe('Spin axes', () => {
  const time = at('2026-06-21T00:00:00Z')
  const bodies = Object.keys(namedBodySpins).filter(name => name !== 'Moon')
  it.each(bodies)('%s axial tilt matches its table value', name => {
    const pole = column(rotationOf(name, time), 2)
    const orbitNormal =
      name === 'Sun' ? new Cartesian3(0, 0, 1) : getPlanetOrbitNormal(planet(name), time)
    // Allow ~1 deg: the Sun's tilt is quoted against the ecliptic and table
    // values are rounded.
    expect(Math.abs(angleBetween(pole, orbitNormal) - namedBodySpins[name].axialTiltDegrees))
      .toBeLessThan(1.1)
  })

  // The Moon follows Cassini's laws: its axis leans 1.54 deg from the ecliptic
  // pole, away from its orbit pole, and turns with the 18.6-year node cycle.
  it('Moon axis stays 6.68° from its orbit normal (Cassini state)', () => {
    for (const iso of ['2020-01-01T00:00:00Z', '2026-06-21T00:00:00Z', '2030-01-01T00:00:00Z']) {
      const t = at(iso)
      const pole = column(rotationOf('Moon', t, moon('Moon')), 2)
      const orbitNormal = getMoonOrbitNormal(moon('Moon'), t)
      expect(Math.abs(angleBetween(pole, orbitNormal) - 6.68)).toBeLessThan(0.2)
      expect(angleBetween(pole, new Cartesian3(0, 0, 1))).toBeCloseTo(1.54, 1)
    }
  })
})

describe('Moon orbit planes', () => {
  const time = at('2026-06-21T00:00:00Z')
  const orbitTiltToParentEquator = (name: string) => {
    const m = moon(name)
    const p0 = getMoonRelativePosition(m, time)
    const p1 = getMoonRelativePosition(m, JulianDate.addSeconds(time, 600, new JulianDate()))
    const angularMomentum = Cartesian3.cross(p0, p1, new Cartesian3())
    const parentPole = column(rotationOf(m.parent, time), 2)
    return angleBetween(angularMomentum, parentPole)
  }

  it.each(['Io', 'Titan', 'Enceladus', 'Miranda', 'Ariel', 'Titania', 'Charon'])(
    '%s orbits close to its parent equator',
    name => expect(orbitTiltToParentEquator(name)).toBeLessThan(5)
  )

  it('flies the ISS at 51.6° to the equator', () => {
    expect(orbitTiltToParentEquator('ISS')).toBeCloseTo(51.6, 0)
  })

  it('makes Triton orbit backwards at about 157°', () => {
    expect(Math.abs(orbitTiltToParentEquator('Triton') - 157)).toBeLessThan(2)
  })

  it.each(['Io', 'Titan', 'Miranda', 'Triton', 'Charon'])('%s is tidally locked', name => {
    const m = moon(name)
    const rotation = rotationOf(name, time, m)
    const nearSide = Matrix3.multiplyByVector(rotation, new Cartesian3(-1, 0, 0), new Cartesian3())
    expect(angleBetween(nearSide, negate(getMoonRelativePosition(m, time)))).toBeLessThan(1)
  })
})
