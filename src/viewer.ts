import {
  Viewer,
} from 'cesium'

// --------------------------------------------------
// CREATE VIEWER
// --------------------------------------------------

export const viewer = new Viewer('cesiumContainer', {
  baseLayerPicker: false,
  fullscreenButton: false,
  geocoder: false,
  homeButton: false,
  infoBox: false,
  navigationHelpButton: false,
  sceneModePicker: false,
})

// Allow Solar-System-scale viewing distances.
viewer.camera.frustum.far = 100_000_000_000_000

// Cesium's ScreenSpaceCameraController is built around one Earth-centred
// globe: rotate, tilt and zoom all work from geodetic normals and heights
// above its ellipsoid. This scene orbits many bodies of every size, so the
// app drives the camera itself (see ORBIT CAMERA) and Cesium only renders.
viewer.scene.screenSpaceCameraController.enableInputs =
  false


// --------------------------------------------------
// REMOVE EARTH-SPECIFIC CESIUM FEATURES
// --------------------------------------------------

viewer.scene.globe.show = false
if (viewer.scene.skyAtmosphere) {
  viewer.scene.skyAtmosphere.show = false
}
viewer.scene.fog.enabled = false
if (viewer.scene.sun) {
  viewer.scene.sun.show = false
}
if (viewer.scene.moon) {
  viewer.scene.moon.show = false
}
if (viewer.scene.skyBox) {
  viewer.scene.skyBox.show = false
}
export const creditContainer =
  viewer.cesiumWidget.creditContainer as HTMLElement

creditContainer.style.display =
  'none'
