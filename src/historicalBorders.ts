import {
  Cartesian2,
  Cartesian3,
  Color,
  EllipsoidGeometry,
  GeometryInstance,
  LabelCollection,
  LabelStyle,
  Material,
  MaterialAppearance,
  Matrix3,
  Matrix4,
  NearFarScalar,
  Primitive,
} from 'cesium'
import {
  BODY_SLICE_PARTITIONS,
  BODY_STACK_PARTITIONS,
} from './constants'
import {
  bodyDayNightMaterialSource,
  litBodyPrimitives,
  updateBodyPrimitiveTransform,
} from './bodyPrimitives'
import {
  formatYear,
} from './calendar'
import {
  latLonToLocal,
} from './eventMarkers'
import {
  viewer,
} from './viewer'
import {
  BASEMAPS_URL,
  type BorderFeature,
  type BorderLabel,
  type BorderSnapshot,
  getBorderColour,
  getBorderLabels,
  getPolygons,
  pickBorderSnapshot,
} from './historicalBorderData'

// --------------------------------------------------
// HISTORICAL BORDERS
// --------------------------------------------------
//
// Draws the maps from historicalBorderData.ts on Earth.
//
// Borders before about 1500 are rough and many are guesses; the dataset marks
// that itself. The app shows the most recent map at or before the clock's
// date, painted onto a transparent shell just above Earth's surface.

const TEXTURE_WIDTH = 4096
const TEXTURE_HEIGHT = 2048
// Just above the ground, under the event markers.
const SHELL_LIFT = 1.0015
const LABEL_LIFT = 1.01

type PreparedSnapshot = {
  snapshot: BorderSnapshot
  canvas: HTMLCanvasElement
  labels: BorderLabel[]
}

function drawSnapshot(
  features: BorderFeature[]
): HTMLCanvasElement {
  const canvas =
    document.createElement('canvas')

  canvas.width = TEXTURE_WIDTH
  canvas.height = TEXTURE_HEIGHT

  const context =
    canvas.getContext('2d')

  if (!context) {
    return canvas
  }

  const toX = (longitude: number) =>
    (longitude + 180) / 360 * TEXTURE_WIDTH

  const toY = (latitude: number) =>
    (90 - latitude) / 180 * TEXTURE_HEIGHT

  context.lineJoin = 'round'
  context.lineWidth = 2.5
  context.strokeStyle = 'rgba(255, 255, 255, 0.7)'

  for (const feature of features) {
    const fill =
      getBorderColour(feature)

    // Unnamed areas are land the dataset leaves unclaimed.
    if (!fill) {
      continue
    }

    context.beginPath()

    for (const polygon of getPolygons(feature)) {
      for (const ring of polygon) {
        ring.forEach(([longitude, latitude], index) => {
          if (index === 0) {
            context.moveTo(toX(longitude), toY(latitude))
          } else {
            context.lineTo(toX(longitude), toY(latitude))
          }
        })

        context.closePath()
      }
    }

    context.fillStyle = fill
    context.fill('evenodd')
    context.stroke()
  }

  return canvas
}

const prepared =
  new Map<string, Promise<PreparedSnapshot>>()

function loadSnapshot(
  snapshot: BorderSnapshot
): Promise<PreparedSnapshot> {
  let pending =
    prepared.get(snapshot.file)

  if (!pending) {
    pending =
      fetch(BASEMAPS_URL + snapshot.file)
        .then(response => {
          if (!response.ok) {
            throw new Error(
              `Couldn't load ${snapshot.file} (${response.status})`
            )
          }

          return response.json() as Promise<{ features: BorderFeature[] }>
        })
        .then(({ features }) => ({
          snapshot,
          canvas: drawSnapshot(features),
          labels: getBorderLabels(features),
        }))

    // Forget failures so a later visit can try again.
    pending.catch(() => {
      prepared.delete(snapshot.file)
    })

    prepared.set(snapshot.file, pending)
  }

  return pending
}

// --------------------------------------------------
// RENDERING
// --------------------------------------------------

let bordersEnabled = true
let labelsEnabled = true

let shell: Primitive | undefined
let shellMaterial: Material | undefined

const labels =
  viewer.scene.primitives.add(
    new LabelCollection()
  ) as LabelCollection

// Each label's direction from Earth's centre in Earth's own frame, used to
// hide names on the far side (their text would hang past the limb).
let labelDirections: Cartesian3[] = []
let labelNames: string[] = []

let wantedFile: string | undefined
let shownFile: string | undefined

const badge =
  document.createElement('div')

badge.className =
  'solar-borders-badge'

badge.hidden = true

document.body.append(badge)

function getShell(
  radius: number
): { primitive: Primitive, material: Material } {
  if (shell && shellMaterial) {
    return { primitive: shell, material: shellMaterial }
  }

  const blank =
    document.createElement('canvas')

  blank.width = 1
  blank.height = 1

  const sunDirectionEC =
    new Cartesian3(0, 0, 1)

  // Same day/night shading as the planets, so borders fade on the night side.
  const material =
    new Material({
      translucent: true,
      fabric: {
        type: 'SolarHistoricalBorders',
        uniforms: {
          image: blank,
          sunDirectionEC,
          selfIlluminated: 0,
        },
        source: bodyDayNightMaterialSource,
      },
    })

  const primitive =
    viewer.scene.primitives.add(
      new Primitive({
        geometryInstances:
          new GeometryInstance({
            geometry:
              new EllipsoidGeometry({
                radii: new Cartesian3(
                  radius * SHELL_LIFT,
                  radius * SHELL_LIFT,
                  radius * SHELL_LIFT
                ),
                stackPartitions: BODY_STACK_PARTITIONS,
                slicePartitions: BODY_SLICE_PARTITIONS,
                vertexFormat:
                  MaterialAppearance.MaterialSupport.TEXTURED.vertexFormat,
              }),
          }),
        appearance:
          new MaterialAppearance({
            closed: true,
            translucent: true,
            flat: false,
            materialSupport: MaterialAppearance.MaterialSupport.TEXTURED,
            material,
          }),
        asynchronous: false,
        show: false,
      })
    ) as Primitive

  litBodyPrimitives.set(primitive, {
    material,
    sunDirectionEC,
    selfIlluminated: false,
  })

  shell = primitive
  shellMaterial = material

  return { primitive, material }
}

function showSnapshot(
  data: PreparedSnapshot,
  radius: number
) {
  const { material } =
    getShell(radius)

  material.uniforms.image =
    data.canvas

  labels.removeAll()
  labelDirections = []
  labelNames = data.labels.map(label => label.name)

  for (const label of data.labels) {
    const direction =
      latLonToLocal(label.latitude, label.longitude)

    labelDirections.push(direction)

    labels.add({
      position:
        Cartesian3.multiplyByScalar(
          direction,
          radius * LABEL_LIFT,
          new Cartesian3()
        ),
      text: label.name,
      font: '600 13px sans-serif',
      fillColor: Color.WHITE,
      outlineColor: Color.BLACK.withAlpha(0.8),
      outlineWidth: 3,
      style: LabelStyle.FILL_AND_OUTLINE,
      // The far-side check in updateHistoricalBorders does the hiding. A
      // depth test would also clip letters where the curved surface rises
      // towards the camera across a long name.
      disableDepthTestDistance: Number.POSITIVE_INFINITY,
      // Fade names out as Earth shrinks on screen.
      translucencyByDistance:
        new NearFarScalar(radius * 3, 1, radius * 9, 0),
    })
  }

  shownFile = data.snapshot.file

  badge.textContent =
    `Borders: map of ${formatYear(data.snapshot.year)} · historical-basemaps`
}

export function setBordersEnabled(
  enabled: boolean
) {
  bordersEnabled = enabled
}

export function areBordersEnabled() {
  return bordersEnabled
}

export function setBorderLabelsEnabled(
  enabled: boolean
) {
  labelsEnabled = enabled
}

export function areBorderLabelsEnabled() {
  return labelsEnabled
}

export function getBordersShell() {
  return shell
}

const modelMatrixScratch =
  new Matrix4()

const rotationScratch =
  new Matrix3()

const worldScratch =
  new Cartesian3()

const screenScratch =
  new Cartesian2()

const toCameraScratch =
  new Cartesian3()

export function updateHistoricalBorders(
  earthPosition: Cartesian3,
  earthRotation: Matrix3,
  earthRadius: number,
  calendarYear: number
) {
  const snapshot =
    bordersEnabled
      ? pickBorderSnapshot(calendarYear)
      : undefined

  if (!snapshot) {
    if (shell) {
      shell.show = false
    }

    labels.show = false
    badge.hidden = true
    wantedFile = undefined
    return
  }

  if (snapshot.file !== wantedFile) {
    wantedFile = snapshot.file

    // Keep the old map up until the new one is ready; if the clock has moved
    // on again by then, the stale result is ignored.
    loadSnapshot(snapshot)
      .then(data => {
        if (data.snapshot.file === wantedFile) {
          showSnapshot(data, earthRadius)
        }
      })
      .catch(error => {
        console.error('Could not load historical borders', error)
      })
  }

  const ready =
    shownFile !== undefined &&
    shell !== undefined

  badge.hidden = !ready

  if (!shell || !ready) {
    labels.show = false
    return
  }

  shell.show = true

  updateBodyPrimitiveTransform(
    shell,
    earthPosition,
    earthRotation
  )

  labels.show = labelsEnabled

  if (labelsEnabled) {
    // A point on the sphere faces the camera when its outward direction is
    // within the cone the camera can see: dot(n, camera - centre) > R.
    const toCamera =
      Matrix3.multiplyByVector(
        Matrix3.transpose(
          earthRotation,
          rotationScratch
        ),
        Cartesian3.subtract(
          viewer.camera.positionWC,
          earthPosition,
          toCameraScratch
        ),
        toCameraScratch
      )

    const modelMatrix =
      Matrix4.fromRotationTranslation(
        earthRotation,
        earthPosition,
        modelMatrixScratch
      )

    // Greedy decluttering: walk the labels biggest place first and skip any
    // whose rough on-screen box would overlap one already shown.
    const placed: number[][] = []

    for (let index = 0; index < labelDirections.length; index++) {
      const label =
        labels.get(index)

      label.show = false

      if (
        Cartesian3.dot(labelDirections[index], toCamera) <=
          earthRadius * LABEL_LIFT
      ) {
        continue
      }

      const screen =
        viewer.scene.cartesianToCanvasCoordinates(
          Matrix4.multiplyByPoint(
            modelMatrix,
            label.position,
            worldScratch
          ),
          screenScratch
        )

      if (!screen) {
        continue
      }

      const halfWidth =
        labelNames[index].length * 3.8 + 4

      const box = [
        screen.x - halfWidth,
        screen.y - 10,
        screen.x + halfWidth,
        screen.y + 10,
      ]

      if (
        placed.some(other =>
          box[0] < other[2] &&
          box[2] > other[0] &&
          box[1] < other[3] &&
          box[3] > other[1]
        )
      ) {
        continue
      }

      placed.push(box)
      label.show = true
    }
  }

  labels.modelMatrix =
    Matrix4.fromRotationTranslation(
      earthRotation,
      earthPosition,
      modelMatrixScratch
    )
}
