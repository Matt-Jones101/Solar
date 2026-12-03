import {
  Cartesian3,
} from 'cesium'
import {
  sun_pos,
} from './constants'

export let renderOrigin =
  Cartesian3.clone(
    sun_pos
  )

export function setRenderOrigin(
  physicalPosition: Cartesian3
) {
  Cartesian3.clone(
    physicalPosition,
    renderOrigin
  )
}

export function toRenderPosition(
  physicalPosition: Cartesian3,
  result: Cartesian3 = new Cartesian3()
) {
  return Cartesian3.subtract(
    physicalPosition,
    renderOrigin,
    result
  )
}

export function toRenderPositions(
  physicalPositions: Cartesian3[]
) {
  return physicalPositions.map(
    (position) =>
      toRenderPosition(
        position,
        new Cartesian3()
      )
  )
}
