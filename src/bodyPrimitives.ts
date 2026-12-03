import {
  BoxGeometry,
  Cartesian3,
  Color,
  ColorGeometryInstanceAttribute,
  EllipsoidGeometry,
  Entity,
  GeometryInstance,
  Material,
  MaterialAppearance,
  Matrix3,
  Matrix4,
  PerInstanceColorAppearance,
  Primitive,
} from 'cesium'
import {
  viewer,
} from './viewer'
import {
  BODY_STACK_PARTITIONS,
  BODY_SLICE_PARTITIONS,
} from './constants'
import {
  type BodyTexture,
  type LitBodyPrimitive,
} from './types'
import {
  getApproximateBodyTexture,
} from './textures'

export const litBodyPrimitives =
  new Map<Primitive, LitBodyPrimitive>()

// The lit colour goes out through emission with diffuse and specular zeroed,
// so Cesium's own Phong lighting (built for its globe's sun) adds nothing and
// the appearance can use smooth per-vertex normals. With a flat appearance the
// normals were per-triangle, which gave the day/night edge a jagged, blotchy
// look.
export const bodyDayNightMaterialSource = `
uniform sampler2D image;
uniform vec3 sunDirectionEC;
uniform float selfIlluminated;

czm_material czm_getMaterial(czm_materialInput materialInput)
{
  czm_material material = czm_getDefaultMaterial(materialInput);
  vec4 surface = texture(image, materialInput.st);
  float solarFacing = dot(
    normalize(materialInput.normalEC),
    normalize(sunDirectionEC)
  );
  // A soft twilight band about 15 degrees wide, then gentle Lambert-like
  // shading so the lit side reads as round rather than flat.
  float daylight = smoothstep(-0.12, 0.14, solarFacing);
  float shading = 0.5 + 0.5 * sqrt(clamp(solarFacing, 0.0, 1.0));
  // The night side stays faintly visible, slightly blue, like earthshine.
  vec3 night = surface.rgb * vec3(0.11, 0.13, 0.18);
  vec3 lit = mix(night, surface.rgb * shading, daylight);
  material.diffuse = vec3(0.0);
  material.specular = 0.0;
  material.emission = mix(lit, surface.rgb, selfIlluminated);
  material.alpha = surface.a;
  return material;
}
`

export function createBodyDayNightMaterial(
  texture: BodyTexture,
  selfIlluminated: boolean
) {
  const sunDirectionEC =
    new Cartesian3(0, 0, 1)

  const material =
    new Material({
      translucent: false,
      fabric: {
        type: 'SolarDayNight',
        uniforms: {
          image: texture,
          sunDirectionEC,
          selfIlluminated:
            selfIlluminated ? 1 : 0,
        },
        source:
          bodyDayNightMaterialSource,
      },
    })

  return {
    material,
    sunDirectionEC,
  }
}

export function createBodyPrimitive(
  entity: Entity,
  radius: number,
  colour: string,
  position: Cartesian3,
  texture:
    | BodyTexture
    | undefined =
    undefined,
  selfIlluminated = false
) {
  const surfaceTexture =
    texture ??
    getApproximateBodyTexture(
      entity.name ?? 'Body',
      colour
    )

  const {
    material,
    sunDirectionEC,
  } = createBodyDayNightMaterial(
    surfaceTexture,
    selfIlluminated
  )

  const primitive =
    viewer.scene.primitives.add(
    new Primitive({
      geometryInstances:
        new GeometryInstance({
          id:
            entity,

          geometry:
            new EllipsoidGeometry({
              radii:
                new Cartesian3(
                  radius,
                  radius,
                  radius
                ),

              stackPartitions:
                BODY_STACK_PARTITIONS,

              slicePartitions:
                BODY_SLICE_PARTITIONS,

              vertexFormat:
                MaterialAppearance
                  .MaterialSupport
                  .TEXTURED
                  .vertexFormat,
            }),
        }),

      appearance:
        new MaterialAppearance({
          closed: true,
          translucent: false,
          flat: false,
          materialSupport:
            MaterialAppearance
              .MaterialSupport
              .TEXTURED,
          material,
        }),

      asynchronous:
        false,

      cull:
        false,

      modelMatrix:
        Matrix4.fromTranslation(
          position
        ),
    })
  ) as Primitive

  litBodyPrimitives.set(
    primitive,
    {
      material,
      sunDirectionEC,
      selfIlluminated,
    }
  )

  return primitive
}

export function createIssPrimitive(
  entity: Entity,
  position: Cartesian3
) {
  const createBoxInstance = (
    dimensions: Cartesian3,
    offset: Cartesian3,
    colour: string
  ) =>
    new GeometryInstance({
      id: entity,
      geometry: BoxGeometry.fromDimensions({
        dimensions,
        vertexFormat:
          PerInstanceColorAppearance
            .VERTEX_FORMAT,
      }),
      modelMatrix:
        Matrix4.fromTranslation(
          offset
        ),
      attributes: {
        color:
          ColorGeometryInstanceAttribute
            .fromColor(
              Color.fromCssColorString(
                colour
              )
            ),
      },
    })

  return viewer.scene.primitives.add(
    new Primitive({
      geometryInstances: [
        createBoxInstance(
          new Cartesian3(18, 7, 7),
          Cartesian3.ZERO,
          '#e8eef7'
        ),
        createBoxInstance(
          new Cartesian3(44, 3, 0.5),
          new Cartesian3(-31, 0, 0),
          '#3d75b8'
        ),
        createBoxInstance(
          new Cartesian3(44, 3, 0.5),
          new Cartesian3(31, 0, 0),
          '#3d75b8'
        ),
      ],
      appearance:
        new PerInstanceColorAppearance({
          closed: true,
          translucent: false,
        }),
      asynchronous: false,
      cull: false,
      modelMatrix:
        Matrix4.fromTranslation(
          position
        ),
    })
  ) as Primitive
}

export function createJwstPrimitive(
  entity: Entity,
  position: Cartesian3
) {
  const createBoxInstance = (
    dimensions: Cartesian3,
    offset: Cartesian3,
    colour: string
  ) =>
    new GeometryInstance({
      id: entity,
      geometry: BoxGeometry.fromDimensions({
        dimensions,
        vertexFormat:
          PerInstanceColorAppearance
            .VERTEX_FORMAT,
      }),
      modelMatrix:
        Matrix4.fromTranslation(
          offset
        ),
      attributes: {
        color:
          ColorGeometryInstanceAttribute
            .fromColor(
              Color.fromCssColorString(
                colour
              )
            ),
      },
    })

  return viewer.scene.primitives.add(
    new Primitive({
      geometryInstances: [
        createBoxInstance(
          new Cartesian3(6.5, 4, 3.5),
          new Cartesian3(0, 0, 2),
          '#e7d18b'
        ),
        createBoxInstance(
          new Cartesian3(18, 14, 0.5),
          new Cartesian3(0, 0, -2),
          '#d8aa55'
        ),
        createBoxInstance(
          new Cartesian3(7, 2.5, 0.35),
          new Cartesian3(-7, 0, 1),
          '#496f9e'
        ),
        createBoxInstance(
          new Cartesian3(7, 2.5, 0.35),
          new Cartesian3(7, 0, 1),
          '#496f9e'
        ),
      ],
      appearance:
        new PerInstanceColorAppearance({
          closed: true,
          translucent: false,
        }),
      asynchronous: false,
      cull: false,
      modelMatrix:
        Matrix4.fromTranslation(
          position
        ),
    })
  ) as Primitive
}

export function createSaturnRingsPrimitive(
  entity: Entity,
  radius: number,
  position: Cartesian3
) {
  const ringBands = [
    {
      innerRadius: radius * 1.28,
      outerRadius: radius * 1.42,
      colour: '#8e7b56',
      alpha: 0.45,
    },
    {
      innerRadius: radius * 1.47,
      outerRadius: radius * 1.82,
      colour: '#d9c48f',
      alpha: 0.72,
    },
    {
      innerRadius: radius * 1.86,
      outerRadius: radius * 2.12,
      colour: '#a58d66',
      alpha: 0.5,
    },
  ]
  const segments = 112
  const geometryInstances: GeometryInstance[] = []

  for (const band of ringBands) {
    const centreRadius =
      (band.innerRadius + band.outerRadius) / 2
    const radialWidth =
      band.outerRadius - band.innerRadius

    for (
      let index = 0;
      index < segments;
      index += 1
    ) {
      const angle =
        (index / segments) * Math.PI * 2
      const arcLength =
        (Math.PI * 2 * centreRadius) / segments * 1.08
      const offset =
        new Cartesian3(
          Math.cos(angle) * centreRadius,
          Math.sin(angle) * centreRadius,
          0
        )
      const rotation =
        Matrix3.fromRotationZ(
          angle + Math.PI / 2,
          new Matrix3()
        )

      geometryInstances.push(
        new GeometryInstance({
          id: entity,
          geometry: BoxGeometry.fromDimensions({
            dimensions: new Cartesian3(
              arcLength,
              radialWidth,
              Math.max(radius * 0.003, 20_000)
            ),
            vertexFormat:
              PerInstanceColorAppearance
                .VERTEX_FORMAT,
          }),
          modelMatrix:
            Matrix4.fromRotationTranslation(
              rotation,
              offset
            ),
          attributes: {
            color:
              ColorGeometryInstanceAttribute
                .fromColor(
                  Color
                    .fromCssColorString(
                      band.colour
                    )
                    .withAlpha(
                      band.alpha
                    )
                ),
          },
        })
      )
    }
  }

  return viewer.scene.primitives.add(
    new Primitive({
      geometryInstances,
      appearance:
        new PerInstanceColorAppearance({
          closed: false,
          translucent: true,
          flat: true,
        }),
      asynchronous: false,
      cull: false,
      modelMatrix:
        Matrix4.fromTranslation(
          position
        ),
    })
  ) as Primitive
}

export function updateBodyPrimitiveTransform(
  primitive: Primitive,
  position: Cartesian3,
  rotation: Matrix3 | undefined =
    undefined
) {
  if (rotation) {
    Matrix4.fromRotationTranslation(
      rotation,
      position,
      primitive.modelMatrix
    )

    return
  }

  Matrix4.fromTranslation(position, primitive.modelMatrix)
}

export function setBodyPrimitiveTexture(
  primitive: Primitive,
  texture: BodyTexture
) {
  const appearance =
    primitive.appearance as
      | MaterialAppearance
      | undefined

  const material =
    appearance?.material

  if (!material?.uniforms) {
    return
  }

  material.uniforms.image =
    texture
}


// --------------------------------------------------
// SUN
// --------------------------------------------------
