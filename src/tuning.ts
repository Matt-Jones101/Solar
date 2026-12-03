export const SURFACE_ZOOM_LIMIT_MULTIPLIER = 1.55

export const CURSOR_ZOOM_START_ALTITUDE_MULTIPLIER =
  0.35
export type BodyKind =
  | 'sun'
  | 'planet'
  | 'moon'
  | 'spacecraft'

export type BodyTuningSettings = {
  iconFadeOutPixelDiameter: number
  iconFadeInPixelDiameter: number
  orbitHidePixelDiameter: number
  localViewPixelDiameter: number
  orbitGapIconPixels: number
  orbitGapMinRadius: number
  orbitGapMaxRadius: number
  orbitGapPadding: number
  spacecraftMinimumRange: number
}

export type OrbitTuningSettings = {
  alphaGapThreshold: number
  maxSegmentLengthRatio: number
  hidePlanetOrbitsInTrackedLocalView: boolean
  planetOrbitAlpha: number
  moonOrbitAlpha: number
  planetOrbitWidth: number
  moonOrbitWidth: number
}

export type CameraTuningSettings = {
  surfaceZoomLimitMultiplier: number
  zoomStepFraction: number
  orbitDegreesPerPixel: number
  cursorZoomStartAltitudeMultiplier: number
  flyToEnabled: boolean
  flyToSeconds: number
}

export function getDerivedIconFadeInPixelDiameter(
  iconFadeOutPixelDiameter: number
) {
  if (iconFadeOutPixelDiameter <= 0) {
    return 0
  }

  const hysteresis =
    Math.max(
      0.5,
      iconFadeOutPixelDiameter * 0.125
    )

  return Math.max(
    0,
    Math.round(
      (
        iconFadeOutPixelDiameter -
        hysteresis
      ) *
      100
    ) / 100
  )
}

export function syncDerivedBodyTuningSettings(
  settings: BodyTuningSettings
) {
  settings.iconFadeInPixelDiameter =
    getDerivedIconFadeInPixelDiameter(
      settings.iconFadeOutPixelDiameter
    )

  return settings
}

export const DEFAULT_BODY_TUNING_SETTINGS:
  Record<
    BodyKind,
    BodyTuningSettings
  > = {
    sun: {
      iconFadeOutPixelDiameter: 16,
      iconFadeInPixelDiameter:
        getDerivedIconFadeInPixelDiameter(
          16
        ),
      orbitHidePixelDiameter: 0,
      localViewPixelDiameter: 16,
      orbitGapIconPixels: 104,
      orbitGapMinRadius: 2,
      orbitGapMaxRadius: 74,
      orbitGapPadding: 5,
      spacecraftMinimumRange: 30,
    },

    planet: {
      iconFadeOutPixelDiameter: 16,
      iconFadeInPixelDiameter:
        getDerivedIconFadeInPixelDiameter(
          16
        ),
      orbitHidePixelDiameter: 0,
      localViewPixelDiameter: 16,
      orbitGapIconPixels: 32,
      orbitGapMinRadius: 2,
      orbitGapMaxRadius: 46,
      orbitGapPadding: 5,
      spacecraftMinimumRange: 30,
    },

    moon: {
      iconFadeOutPixelDiameter: 32,
      iconFadeInPixelDiameter:
        getDerivedIconFadeInPixelDiameter(
          32
        ),
      orbitHidePixelDiameter: 32,
      localViewPixelDiameter: 16,
      orbitGapIconPixels: 20,
      orbitGapMinRadius: 3,
      orbitGapMaxRadius: 14,
      orbitGapPadding: 4,
      spacecraftMinimumRange: 30,
    },

    spacecraft: {
      iconFadeOutPixelDiameter: 20,
      iconFadeInPixelDiameter:
        getDerivedIconFadeInPixelDiameter(
          20
        ),
      orbitHidePixelDiameter: 20,
      localViewPixelDiameter: 14,
      orbitGapIconPixels: 34,
      orbitGapMinRadius: 3,
      orbitGapMaxRadius: 18,
      orbitGapPadding: 4,
      spacecraftMinimumRange: 30,
    },
  }

export const bodyTuningSettings:
  Record<
    BodyKind,
    BodyTuningSettings
  > = {
    sun: {
      ...DEFAULT_BODY_TUNING_SETTINGS.sun,
    },

    planet: {
      ...DEFAULT_BODY_TUNING_SETTINGS.planet,
    },

    moon: {
      ...DEFAULT_BODY_TUNING_SETTINGS.moon,
    },

    spacecraft: {
      ...DEFAULT_BODY_TUNING_SETTINGS.spacecraft,
    },
  }

export const bodyTuningOverrides =
  new Map<
    string,
    BodyTuningSettings
  >()

export const DEFAULT_ORBIT_TUNING_SETTINGS:
  OrbitTuningSettings = {
  alphaGapThreshold: 0.05,
  maxSegmentLengthRatio: 0.7,
  hidePlanetOrbitsInTrackedLocalView: true,
  planetOrbitAlpha: 0.85,
  moonOrbitAlpha: 0.7,
  planetOrbitWidth: 1.5,
  moonOrbitWidth: 1,
}

export const orbitTuningSettings:
  OrbitTuningSettings = {
  ...DEFAULT_ORBIT_TUNING_SETTINGS,
}

export const DEFAULT_CAMERA_TUNING_SETTINGS:
  CameraTuningSettings = {
  surfaceZoomLimitMultiplier:
    SURFACE_ZOOM_LIMIT_MULTIPLIER,

  zoomStepFraction: 0.25,

  orbitDegreesPerPixel: 0.25,

  flyToEnabled: true,

  flyToSeconds: 2.5,

  cursorZoomStartAltitudeMultiplier:
    CURSOR_ZOOM_START_ALTITUDE_MULTIPLIER,
}

export const cameraTuningSettings:
  CameraTuningSettings = {
  ...DEFAULT_CAMERA_TUNING_SETTINGS,
}
