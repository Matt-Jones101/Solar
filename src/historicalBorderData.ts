// --------------------------------------------------
// HISTORICAL BORDER DATA
// --------------------------------------------------
//
// Country and empire outlines come from the historical-basemaps project
// (https://github.com/aourednik/historical-basemaps), a set of world maps at
// about 50 dates from 123,000 BC to AD 2012. Its data is GPL-3.0, so it isn't
// copied into this repo; the app downloads the map it needs from the jsDelivr
// CDN, pinned to one commit so the maps can't change underneath us.

const BASEMAPS_COMMIT =
  '2bc211ee968eef5706857a171e68c199ae47c80f'

export const BASEMAPS_URL =
  `https://cdn.jsdelivr.net/gh/aourednik/historical-basemaps@${BASEMAPS_COMMIT}/geojson/`

export type BorderSnapshot = {
  // Astronomical year: 1 BC is 0, 2 BC is -1.
  year: number
  file: string
}

// The dataset names BC maps world_bc<years>; world_bc1 is 1 BC.
const SNAPSHOT_NAMES = [
  'bc123000', 'bc10000', 'bc8000', 'bc5000', 'bc4000', 'bc3000', 'bc2000',
  'bc1500', 'bc1000', 'bc700', 'bc500', 'bc400', 'bc323', 'bc300', 'bc200',
  'bc100', 'bc1', '100', '200', '300', '400', '500', '600', '700', '800',
  '900', '1000', '1100', '1200', '1279', '1300', '1400', '1492', '1500',
  '1530', '1600', '1650', '1700', '1715', '1783', '1800', '1815', '1871',
  '1872', '1873', '1878', '1879', '1880', '1900', '1914', '1920', '1930',
  '1938', '1945', '1960', '1994', '2000', '2010', '2012',
]

export const BORDER_SNAPSHOTS: BorderSnapshot[] =
  SNAPSHOT_NAMES.map(name => ({
    year: name.startsWith('bc')
      ? 1 - Number(name.slice(2))
      : Number(name),
    file: `world_${name}.geojson`,
  }))

// The latest map dated at or before the given astronomical year.
export function pickBorderSnapshot(
  year: number
): BorderSnapshot | undefined {
  let picked: BorderSnapshot | undefined

  for (const snapshot of BORDER_SNAPSHOTS) {
    if (snapshot.year > year) {
      break
    }

    picked = snapshot
  }

  return picked
}

export type Ring = number[][]

export type BorderFeature = {
  properties: {
    NAME?: string | null
    SUBJECTO?: string | null
  }
  geometry: {
    type: 'Polygon' | 'MultiPolygon'
    coordinates: Ring[] | Ring[][]
  } | null
}

export type BorderLabel = {
  name: string
  latitude: number
  longitude: number
  area: number
}


// Labels only for places at least this big, in square degrees scaled by
// cos(latitude), to keep the map readable.
const LABEL_MIN_AREA = 6


export function getPolygons(
  feature: BorderFeature
): Ring[][] {
  const geometry =
    feature.geometry

  if (!geometry) {
    return []
  }

  return geometry.type === 'Polygon'
    ? [geometry.coordinates as Ring[]]
    : geometry.coordinates as Ring[][]
}

function hashString(
  text: string
) {
  let hash = 2166136261

  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }

  return hash >>> 0
}

// Colonies share their ruler's colour (SUBJECTO), so empires read as one.
export function getBorderColour(
  feature: Pick<BorderFeature, 'properties'>
): string | undefined {
  const key =
    feature.properties.SUBJECTO ||
    feature.properties.NAME

  if (!key) {
    return undefined
  }

  const hash =
    hashString(key)

  const hue =
    hash % 360

  const lightness =
    48 + (hash >> 9) % 18

  return `hsla(${hue}, 62%, ${lightness}%, 0.42)`
}

// Area (square degrees, shrunk towards the poles) and centre of a ring, by
// the shoelace formula on longitude/latitude. Rough, but fine for labels.
export function getRingAreaAndCentre(
  ring: Ring
): { area: number, longitude: number, latitude: number } {
  let twiceArea = 0
  let cx = 0
  let cy = 0

  for (let index = 0; index < ring.length - 1; index++) {
    const [x0, y0] = ring[index]
    const [x1, y1] = ring[index + 1]
    const cross = x0 * y1 - x1 * y0

    twiceArea += cross
    cx += (x0 + x1) * cross
    cy += (y0 + y1) * cross
  }

  if (Math.abs(twiceArea) < 1e-9) {
    const [x, y] = ring[0] ?? [0, 0]
    return { area: 0, longitude: x, latitude: y }
  }

  const longitude = cx / (3 * twiceArea)
  const latitude = cy / (3 * twiceArea)

  return {
    area:
      Math.abs(twiceArea / 2) *
      Math.cos(latitude * Math.PI / 180),
    longitude,
    latitude,
  }
}

export function getBorderLabels(
  features: BorderFeature[]
): BorderLabel[] {
  const largest =
    new Map<string, BorderLabel>()

  for (const feature of features) {
    const name =
      feature.properties.NAME

    if (!name) {
      continue
    }

    for (const polygon of getPolygons(feature)) {
      const outer =
        polygon[0]

      if (!outer || outer.length < 4) {
        continue
      }

      const { area, latitude, longitude } =
        getRingAreaAndCentre(outer)

      const existing =
        largest.get(name)

      if (!existing || area > existing.area) {
        largest.set(name, { name, area, latitude, longitude })
      }
    }
  }

  // Biggest first, so they win when names would overlap on screen.
  return [...largest.values()]
    .filter(label => label.area >= LABEL_MIN_AREA)
    .sort((a, b) => b.area - a.area)
}
