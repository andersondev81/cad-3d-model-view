import { useMemo } from "react"
import { BackSide, Color, ShaderMaterial } from "three"

const vertexShader = /* glsl */ `
  varying vec3 vDir;

  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec3 vDir;

  uniform vec3 uHorizon;
  uniform vec3 uHigh;
  uniform vec3 uLow;

  void main() {
    float y = normalize(vDir).y;
    vec3 color = y >= 0.0
      ? mix(uHorizon, uHigh, smoothstep(0.0, 0.85, y))
      : mix(uHorizon, uLow, smoothstep(0.0, 0.7, -y));
    gl_FragColor = vec4(color, 1.0);
  }
`

export default function BlueprintSky() {
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: BackSide,
        depthWrite: false,
        uniforms: {
          uHorizon: { value: new Color("#6f9fd9") },
          uHigh: { value: new Color("#4b7cbb") },
          uLow: { value: new Color("#43709f") },
        },
      }),
    []
  )

  return (
    <mesh scale={200} userData={{ noAO: true }} raycast={() => null} renderOrder={-1}>
      <sphereGeometry args={[1, 32, 16]} />
      <primitive object={material} attach="material" />
    </mesh>
  )
}
