import { describe, expect, it } from 'vitest'
import {
  BORDER_SNAPSHOTS,
  getBorderColour,
  getBorderLabels,
  getRingAreaAndCentre,
  pickBorderSnapshot,
} from '../src/historicalBorderData'

describe('border snapshots', () => {
  it('are in date order', () => {
    const years = BORDER_SNAPSHOTS.map(snapshot => snapshot.year)
    expect(years).toEqual([...years].sort((a, b) => a - b))
  })

  it.each([
    [1453, 'world_1400.geojson'],
    [1492, 'world_1492.geojson'],
    [-330, 'world_bc400.geojson'], // 331 BC
    [0, 'world_bc1.geojson'], // 1 BC
    [2026, 'world_2012.geojson'],
  ])('year %i uses %s', (year, file) => {
    expect(pickBorderSnapshot(year)?.file).toBe(file)
  })

  it('has no map before the earliest one', () => {
    expect(pickBorderSnapshot(-200_000)).toBeUndefined()
  })
})

describe('border shapes', () => {
  // A 10 x 10 degree square centred on 5E, 5N.
  const square = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]

  it('finds a ring centre and its rough area', () => {
    const { area, longitude, latitude } = getRingAreaAndCentre(square)
    expect(longitude).toBeCloseTo(5)
    expect(latitude).toBeCloseTo(5)
    expect(area).toBeCloseTo(100 * Math.cos(5 * Math.PI / 180))
  })

  it('labels each named place once, at its largest piece', () => {
    const small = [[20, 0], [21, 0], [21, 1], [20, 1], [20, 0]]
    const labels = getBorderLabels([
      { properties: { NAME: 'Rome' }, geometry: { type: 'MultiPolygon', coordinates: [[small], [square]] } },
      { properties: { NAME: null }, geometry: { type: 'Polygon', coordinates: [square] } },
      { properties: { NAME: 'Tiny' }, geometry: { type: 'Polygon', coordinates: [small] } },
    ])
    expect(labels.map(label => label.name)).toEqual(['Rome'])
    expect(labels[0].longitude).toBeCloseTo(5)
  })

  it('colours colonies like their ruler', () => {
    expect(getBorderColour({ properties: { NAME: 'India', SUBJECTO: 'United Kingdom' } }))
      .toBe(getBorderColour({ properties: { NAME: 'United Kingdom', SUBJECTO: 'United Kingdom' } }))
    expect(getBorderColour({ properties: { NAME: null } })).toBeUndefined()
  })
})
