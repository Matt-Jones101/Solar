import {
  Cartesian3,
} from 'cesium'

// --------------------------------------------------
// CONSTANTS
// --------------------------------------------------

// One Astronomical Unit:
// approximately the mean Earth-Sun distance.
export const AU = 149_597_870_700

// Sun radius in metres.
export const sun_rad = 696_340_000

// Heliocentric system:
// Sun is at the origin.
export const sun_pos = Cartesian3.ZERO

export const BODY_STACK_PARTITIONS = 128
export const BODY_SLICE_PARTITIONS = 128


// J2000 obliquity.
//
// Obliquity is the angle between Earth's equatorial
// plane and the ecliptic reference plane.
export const J2000_OBLIQUITY = 23.43928 * Math.PI / 180
