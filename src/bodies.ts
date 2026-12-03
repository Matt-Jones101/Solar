import {
  type PlanetData,
  type MoonData,
  type BodySpin,
} from './types'

// --------------------------------------------------
// PLANET DATA
// --------------------------------------------------

export const planets: PlanetData[] = [
  {
    name: 'Mercury',
    radius: 2_439_700,
    colour: '#9b9b9b',

    a: { base: 0.38709927, rate: 0.00000037 },
    e: { base: 0.20563593, rate: 0.00001906 },
    i: { base: 7.00497902, rate: -0.00594749 },
    L: { base: 252.25032350, rate: 149472.67411175 },

    longitudePerihelion: {
      base: 77.45779628,
      rate: 0.16047689,
    },

    longitudeAscendingNode: {
      base: 48.33076593,
      rate: -0.12534081,
    },
  },

  {
    name: 'Venus',
    radius: 6_051_800,
    colour: '#d7a85c',

    a: { base: 0.72333566, rate: 0.00000390 },
    e: { base: 0.00677672, rate: -0.00004107 },
    i: { base: 3.39467605, rate: -0.00078890 },
    L: { base: 181.97909950, rate: 58517.81538729 },

    longitudePerihelion: {
      base: 131.60246718,
      rate: 0.00268329,
    },

    longitudeAscendingNode: {
      base: 76.67984255,
      rate: -0.27769418,
    },
  },

  {
    name: 'Earth',
    radius: 6_371_000,
    colour: '#3d7fff',

    a: { base: 1.00000261, rate: 0.00000562 },
    e: { base: 0.01671123, rate: -0.00004392 },
    i: { base: -0.00001531, rate: -0.01294668 },
    L: { base: 100.46457166, rate: 35999.37244981 },

    longitudePerihelion: {
      base: 102.93768193,
      rate: 0.32327364,
    },

    longitudeAscendingNode: {
      base: 0,
      rate: 0,
    },
  },

  {
    name: 'Mars',
    radius: 3_389_500,
    colour: '#c85c3b',

    a: { base: 1.52371034, rate: 0.00001847 },
    e: { base: 0.09339410, rate: 0.00007882 },
    i: { base: 1.84969142, rate: -0.00813131 },
    L: { base: -4.55343205, rate: 19140.30268499 },

    longitudePerihelion: {
      base: -23.94362959,
      rate: 0.44441088,
    },

    longitudeAscendingNode: {
      base: 49.55953891,
      rate: -0.29257343,
    },
  },

  {
    name: 'Jupiter',
    radius: 69_911_000,
    colour: '#d0ad83',

    a: { base: 5.20288700, rate: -0.00011607 },
    e: { base: 0.04838624, rate: -0.00013253 },
    i: { base: 1.30439695, rate: -0.00183714 },
    L: { base: 34.39644051, rate: 3034.74612775 },

    longitudePerihelion: {
      base: 14.72847983,
      rate: 0.21252668,
    },

    longitudeAscendingNode: {
      base: 100.47390909,
      rate: 0.20469106,
    },
  },

  {
    name: 'Saturn',
    radius: 58_232_000,
    colour: '#decf91',

    a: { base: 9.53667594, rate: -0.00125060 },
    e: { base: 0.05386179, rate: -0.00050991 },
    i: { base: 2.48599187, rate: 0.00193609 },
    L: { base: 49.95424423, rate: 1222.49362201 },

    longitudePerihelion: {
      base: 92.59887831,
      rate: -0.41897216,
    },

    longitudeAscendingNode: {
      base: 113.66242448,
      rate: -0.28867794,
    },
  },

  {
    name: 'Uranus',
    radius: 25_362_000,
    colour: '#7bd5df',

    a: { base: 19.18916464, rate: -0.00196176 },
    e: { base: 0.04725744, rate: -0.00004397 },
    i: { base: 0.77263783, rate: -0.00242939 },
    L: { base: 313.23810451, rate: 428.48202785 },

    longitudePerihelion: {
      base: 170.95427630,
      rate: 0.40805281,
    },

    longitudeAscendingNode: {
      base: 74.01692503,
      rate: 0.04240589,
    },
  },

  {
    name: 'Neptune',
    radius: 24_622_000,
    colour: '#4266db',

    a: { base: 30.06992276, rate: 0.00026291 },
    e: { base: 0.00859048, rate: 0.00005105 },
    i: { base: 1.77004347, rate: 0.00035372 },
    L: { base: -55.12002969, rate: 218.45945325 },

    longitudePerihelion: {
      base: 44.96476227,
      rate: -0.32241464,
    },

    longitudeAscendingNode: {
      base: 131.78422574,
      rate: -0.00508664,
    },
  },

  {
    name: 'Pluto',
    radius: 1_188_300,
    colour: '#a8947a',
    massKg: 1.303e22,

    a: { base: 39.48211675, rate: -0.00031596 },
    e: { base: 0.24882730, rate: 0.00005170 },
    i: { base: 17.14001206, rate: 0.00004818 },
    L: { base: 238.92903833, rate: 145.20780515 },

    longitudePerihelion: {
      base: 224.06891629,
      rate: -0.04062942,
    },

    longitudeAscendingNode: {
      base: 110.30393684,
      rate: -0.01183482,
    },
  },
]

export const majorMoons: MoonData[] = [
  {
    name: 'Moon',
    parent: 'Earth',
    radius: 1_737_400,
    orbitRadius: 384_400_000,
    orbitalPeriodDays: 27.3217,
    colour: '#c9c7bc',
    // Mean elements at J2000 (Meeus): mean longitude 218.3165 deg, node
    // 125.0445 deg regressing 0.0529538 deg/day. The phase is the mean
    // longitude measured from the node. The orbit stays circular, so the
    // Moon can still be up to ~6 deg (about half a day) from its true place.
    phaseOffset: 93.272,
    inclination: 5.145,
    longitudeAscendingNode: 125.0445,
    nodeRateDegreesPerDay: -0.0529538,
    orbitReference: 'ecliptic',
  },

  {
    name: 'ISS',
    parent: 'Earth',
    // A deliberately simple, circular low-Earth orbit. The visual model is
    // approximately the station's 109 m solar-array span rather than a sphere.
    radius: 55,
    orbitRadius: 6_771_000,
    orbitalPeriodDays: 0.0646,
    colour: '#e8eef7',
    phaseOffset: 235,
    inclination: 51.6,
    longitudeAscendingNode: 20,
    isSpacecraft: true,
    modelSpanMetres: 109,
  },

  {
    name: 'JWST',
    parent: 'Earth',
    // A simple Earth-centred stand-in for the Sun-Earth L2 halo orbit. The
    // viewing scale is useful here while the information panel names it as a
    // stylised representation rather than a precise ephemeris.
    radius: 11,
    orbitRadius: 1_500_000_000,
    orbitalPeriodDays: 180,
    colour: '#d9b75c',
    phaseOffset: 35,
    inclination: 28,
    longitudeAscendingNode: 112,
    orbitReference: 'ecliptic',
    isSpacecraft: true,
    modelSpanMetres: 21,
  },

  {
    name: 'Phobos',
    parent: 'Mars',
    radius: 11_100,
    orbitRadius: 9_376_000,
    orbitalPeriodDays: 0.3189,
    colour: '#8a7a70',
    phaseOffset: 20,
    inclination: 1.1,
    longitudeAscendingNode: 35,
  },

  {
    name: 'Deimos',
    parent: 'Mars',
    radius: 6_200,
    orbitRadius: 23_463_000,
    orbitalPeriodDays: 1.2624,
    colour: '#7b706a',
    phaseOffset: 160,
    inclination: 1.8,
    longitudeAscendingNode: 80,
  },

  {
    name: 'Io',
    parent: 'Jupiter',
    radius: 1_821_600,
    orbitRadius: 421_800_000,
    orbitalPeriodDays: 1.7691,
    colour: '#d8c25b',
    phaseOffset: 15,
    inclination: 1.3,
    longitudeAscendingNode: 25,
  },

  {
    name: 'Europa',
    parent: 'Jupiter',
    radius: 1_560_800,
    orbitRadius: 671_100_000,
    orbitalPeriodDays: 3.5512,
    colour: '#d6cdbf',
    phaseOffset: 105,
    inclination: 1.8,
    longitudeAscendingNode: 35,
  },

  {
    name: 'Ganymede',
    parent: 'Jupiter',
    radius: 2_634_100,
    orbitRadius: 1_070_400_000,
    orbitalPeriodDays: 7.1546,
    colour: '#a99577',
    phaseOffset: 205,
    inclination: 2.2,
    longitudeAscendingNode: 45,
  },

  {
    name: 'Callisto',
    parent: 'Jupiter',
    radius: 2_410_300,
    orbitRadius: 1_882_700_000,
    orbitalPeriodDays: 16.6890,
    colour: '#806f63',
    phaseOffset: 300,
    inclination: 2.0,
    longitudeAscendingNode: 60,
  },

  {
    name: 'Mimas',
    parent: 'Saturn',
    radius: 198_200,
    orbitRadius: 185_540_000,
    orbitalPeriodDays: 0.9424,
    colour: '#b8b4aa',
    phaseOffset: 10,
    inclination: 1.6,
    longitudeAscendingNode: 75,
  },

  {
    name: 'Enceladus',
    parent: 'Saturn',
    radius: 252_100,
    orbitRadius: 238_040_000,
    orbitalPeriodDays: 1.3702,
    colour: '#d9dce0',
    phaseOffset: 70,
    inclination: 0.0,
    longitudeAscendingNode: 80,
  },

  {
    name: 'Tethys',
    parent: 'Saturn',
    radius: 531_100,
    orbitRadius: 294_670_000,
    orbitalPeriodDays: 1.8878,
    colour: '#d0cbc0',
    phaseOffset: 125,
    inclination: 1.1,
    longitudeAscendingNode: 85,
  },

  {
    name: 'Dione',
    parent: 'Saturn',
    radius: 561_400,
    orbitRadius: 377_420_000,
    orbitalPeriodDays: 2.7369,
    colour: '#c7c5bf',
    phaseOffset: 185,
    inclination: 0.0,
    longitudeAscendingNode: 90,
  },

  {
    name: 'Rhea',
    parent: 'Saturn',
    radius: 763_800,
    orbitRadius: 527_070_000,
    orbitalPeriodDays: 4.5182,
    colour: '#b9b7b0',
    phaseOffset: 240,
    inclination: 0.3,
    longitudeAscendingNode: 95,
  },

  {
    name: 'Titan',
    parent: 'Saturn',
    radius: 2_574_700,
    orbitRadius: 1_221_870_000,
    orbitalPeriodDays: 15.9454,
    colour: '#c99042',
    phaseOffset: 305,
    inclination: 0.3,
    longitudeAscendingNode: 105,
  },

  {
    name: 'Iapetus',
    parent: 'Saturn',
    radius: 734_500,
    orbitRadius: 3_560_820_000,
    orbitalPeriodDays: 79.3215,
    colour: '#928a7f',
    phaseOffset: 30,
    inclination: 15.5,
    longitudeAscendingNode: 120,
  },

  {
    name: 'Miranda',
    parent: 'Uranus',
    radius: 235_800,
    orbitRadius: 129_390_000,
    orbitalPeriodDays: 1.4135,
    colour: '#aaa9a2',
    phaseOffset: 40,
    inclination: 4.3,
    longitudeAscendingNode: 210,
  },

  {
    name: 'Ariel',
    parent: 'Uranus',
    radius: 578_900,
    orbitRadius: 191_020_000,
    orbitalPeriodDays: 2.5204,
    colour: '#c8c7bf',
    phaseOffset: 110,
    inclination: 0.0,
    longitudeAscendingNode: 215,
  },

  {
    name: 'Umbriel',
    parent: 'Uranus',
    radius: 584_700,
    orbitRadius: 266_300_000,
    orbitalPeriodDays: 4.1442,
    colour: '#716d68',
    phaseOffset: 175,
    inclination: 0.1,
    longitudeAscendingNode: 220,
  },

  {
    name: 'Titania',
    parent: 'Uranus',
    radius: 788_900,
    orbitRadius: 435_910_000,
    orbitalPeriodDays: 8.7059,
    colour: '#b7b3aa',
    phaseOffset: 245,
    inclination: 0.1,
    longitudeAscendingNode: 225,
  },

  {
    name: 'Oberon',
    parent: 'Uranus',
    radius: 761_400,
    orbitRadius: 583_520_000,
    orbitalPeriodDays: 13.4632,
    colour: '#9f9587',
    phaseOffset: 315,
    inclination: 0.1,
    longitudeAscendingNode: 230,
  },

  {
    name: 'Triton',
    parent: 'Neptune',
    radius: 1_353_400,
    orbitRadius: 354_760_000,
    orbitalPeriodDays: 5.8769,
    colour: '#d0aaa0',
    phaseOffset: 135,
    inclination: 157.0,
    longitudeAscendingNode: 260,
    retrograde: true,
  },

  {
    name: 'Charon',
    parent: 'Pluto',
    radius: 606_000,
    massKg: 1.586e21,
    orbitRadius: 19_596_000,
    orbitalPeriodDays: 6.3872,
    colour: '#b0a59c',
    phaseOffset: 280,
    inclination: 0.0,
    longitudeAscendingNode: 110,
  },
]

// The exact meridian phase is only important for textured bodies. Earth uses
// Greenwich sidereal time below and the Moon uses the IAU prime meridian; the
// remaining values keep their spin rates physically plausible without
// introducing a second time system.
//
// Pole directions are the IAU J2000 values. Venus and Uranus are listed by
// their right-hand spin axis, which is the opposite end from the IAU "north"
// pole, so every body can spin counter-clockwise about its axis.
export const namedBodySpins: Record<string, BodySpin> = {
  Sun: {
    rotationPeriodHours: 609.12,
    axialTiltDegrees: 7.25,
    poleRightAscensionDegrees: 286.13,
    poleDeclinationDegrees: 63.87,
  },
  Mercury: {
    rotationPeriodHours: 1_407.6,
    axialTiltDegrees: 0.03,
    poleRightAscensionDegrees: 281.0103,
    poleDeclinationDegrees: 61.4155,
  },
  Venus: {
    rotationPeriodHours: -5_832.5,
    axialTiltDegrees: 177.36,
    poleRightAscensionDegrees: 92.76,
    poleDeclinationDegrees: -67.16,
  },
  Earth: {
    rotationPeriodHours: 23.9344696,
    axialTiltDegrees: 23.43928,
    poleRightAscensionDegrees: 0,
    poleDeclinationDegrees: 90,
  },
  Mars: {
    rotationPeriodHours: 24.6229,
    axialTiltDegrees: 25.19,
    poleRightAscensionDegrees: 317.681,
    poleDeclinationDegrees: 52.887,
  },
  Jupiter: {
    rotationPeriodHours: 9.925,
    axialTiltDegrees: 3.13,
    poleRightAscensionDegrees: 268.057,
    poleDeclinationDegrees: 64.495,
  },
  Saturn: {
    rotationPeriodHours: 10.656,
    axialTiltDegrees: 26.73,
    poleRightAscensionDegrees: 40.589,
    poleDeclinationDegrees: 83.537,
  },
  Uranus: {
    rotationPeriodHours: -17.24,
    axialTiltDegrees: 97.77,
    poleRightAscensionDegrees: 77.311,
    poleDeclinationDegrees: 15.175,
  },
  Neptune: {
    rotationPeriodHours: 16.11,
    axialTiltDegrees: 28.32,
    poleRightAscensionDegrees: 299.36,
    poleDeclinationDegrees: 43.46,
  },
  Pluto: {
    rotationPeriodHours: -153.2928,
    axialTiltDegrees: 119.59,
    poleRightAscensionDegrees: 132.993,
    poleDeclinationDegrees: -6.163,
  },
  Moon: {
    rotationPeriodHours: 655.7199,
    axialTiltDegrees: 6.68,
    poleRightAscensionDegrees: 269.9949,
    poleDeclinationDegrees: 66.5392,
    // IAU W0: puts longitude 0 (the near side) toward the mean Earth.
    phaseDegrees: 38.3213,
  },
}
