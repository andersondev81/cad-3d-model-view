import { useMemo, useRef } from "react"
import { useFrame } from "@react-three/fiber"
import { Color, DoubleSide, ShaderMaterial, Vector3 } from "three"

const vertexShader = /* glsl */ `
  varying vec3 vWorld;

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`

const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec3 vWorld;

  uniform vec3 uCellColor;
  uniform vec3 uSectionColor;
  uniform float uCellSize;
  uniform float uSectionSize;
  uniform float uThickness;
  uniform float uSectionThickness;
  uniform float uCellArm;
  uniform float uSectionArm;
  uniform float uFade;
  uniform float uOpacity;
  uniform float uCellOpacity;
  uniform vec3 uCamera;

  float tick(vec2 p, float size, float thickness, float arm) {
    vec2 q = p / size;
    vec2 w = fwidth(q);
    float aa = max(w.x, w.y);

    vec2 d = abs(fract(q + 0.5) - 0.5);

    float bar = thickness * 0.5 * aa;
    float reach = max(arm, bar * 2.5);

    float across = max(d.y - bar, d.x - reach);
    float down = max(d.x - bar, d.y - reach);

    return 1.0 - smoothstep(0.0, aa, min(across, down));
  }

  void main() {
    vec2 p = vWorld.xz;

    float cells = tick(p, uCellSize, uThickness, uCellArm);
    float sections = tick(p, uSectionSize, uSectionThickness, uSectionArm);

    float span = length(vWorld.xz - uCamera.xz);
    float fade = 1.0 - smoothstep(uFade * 0.35, uFade, span);

    vec3 color = mix(uCellColor, uSectionColor, sections);
    float alpha = max(cells * uCellOpacity, sections) * fade * uOpacity;

    if (alpha < 0.002) discard;
    gl_FragColor = vec4(color, alpha);
  }
`

export type TickGridProps = {
  size?: number
  cellSize?: number
  sectionSize?: number
  cellColor?: string
  sectionColor?: string
  thickness?: number
  sectionThickness?: number
  cellArm?: number
  sectionArm?: number
  opacity?: number
  cellOpacity?: number
  fadeDistance?: number
  position?: [number, number, number]
}

export default function TickGrid({
  size = 400,
  cellSize = 0.5,
  sectionSize = 2.5,
  cellColor = "#2c2c34",
  sectionColor = "#b2b2c3",
  thickness = 0.8,
  sectionThickness = 1.1,
  cellArm = 0.1,
  sectionArm = 0.05,
  opacity = 0.4,
  cellOpacity = 0.45,
  fadeDistance = 18,
  position = [0, 0, 0],
}: TickGridProps) {
  const material = useRef<ShaderMaterial>(null)

  const uniforms = useMemo(
    () => ({
      uCellColor: { value: new Color(cellColor) },
      uSectionColor: { value: new Color(sectionColor) },
      uCellSize: { value: cellSize },
      uSectionSize: { value: sectionSize },
      uThickness: { value: thickness },
      uSectionThickness: { value: sectionThickness },
      uCellArm: { value: cellArm },
      uSectionArm: { value: sectionArm },
      uFade: { value: fadeDistance },
      uOpacity: { value: opacity },
      uCellOpacity: { value: cellOpacity },
      uCamera: { value: new Vector3() },
    }),
    [
      cellColor,
      sectionColor,
      cellSize,
      sectionSize,
      thickness,
      sectionThickness,
      cellArm,
      sectionArm,
      opacity,
      cellOpacity,
      fadeDistance,
    ],
  )

  useFrame(({ camera }) => {
    const target = material.current?.uniforms.uCamera.value
    if (target) target.copy(camera.position)
  })

  return (
    <mesh
      rotation-x={-Math.PI / 2}
      position={position}
      userData={{ noAO: true }}
      raycast={() => null}
    >
      <planeGeometry args={[size, size]} />
      <shaderMaterial
        ref={material}
        uniforms={uniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        transparent
        depthWrite={false}
        side={DoubleSide}
      />
    </mesh>
  )
}
