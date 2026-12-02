import { useEffect, useMemo } from "react"
import { useFrame, useLoader } from "@react-three/fiber"
import { MeshReflectorMaterial, Sky } from "@react-three/drei"
import { LatheGeometry, PlaneGeometry, RepeatWrapping, TextureLoader, Vector2, Vector3 } from "three"
import { Water } from "three-stdlib"

const SUN = new Vector3(500, 150, -1000)
const RIPPLE_SCALE = 6
const MIRROR_SIZE = 512
const ABOVE_WATER = 0.08
const BELOW_WATER = 0.4
const BEVEL = 0.035
const TOP_MIRROR = 0.55
const TOP_MIRROR_SIZE = 512

export default function Ocean({ floor, radius }: { floor: number; radius: number }) {
  const normals = useLoader(TextureLoader, `${import.meta.env.BASE_URL}water/waternormals.jpeg`)

  const water = useMemo(() => {
    normals.wrapS = normals.wrapT = RepeatWrapping
    const w = new Water(new PlaneGeometry(1500, 1500), {
      textureWidth: MIRROR_SIZE,
      textureHeight: MIRROR_SIZE,
      waterNormals: normals,
      sunDirection: SUN.clone().normalize(),
      sunColor: 0xffffff,
      waterColor: 0x001e0f,
      distortionScale: 3.7,
      fog: true,
    })
    w.rotation.x = -Math.PI / 2
    w.material.uniforms.size.value = RIPPLE_SCALE
    w.userData.noAO = true
    return w
  }, [normals])

  useEffect(
    () => () => {
      water.geometry.dispose()
      water.material.dispose()
    },
    [water]
  )

  useFrame((_, delta) => {
    water.material.uniforms.time.value += delta * 0.5
  })

  return (
    <>
      <primitive object={water} position-y={floor - ABOVE_WATER} raycast={() => null} />
      <Pedestal top={floor - 0.003} radius={radius} />
      <group userData={{ noAO: true }}>
        <Sky distance={900} sunPosition={SUN.toArray()} turbidity={0.1} />
      </group>
    </>
  )
}

function Pedestal({ top, radius }: { top: number; radius: number }) {
  const height = ABOVE_WATER + BELOW_WATER
  const bevel = radius * BEVEL
  const body = useMemo(() => pedestalBody(radius, bevel, height), [radius, bevel, height])
  useEffect(() => () => body.dispose(), [body])

  return (
    <group position-y={top} raycast={() => null}>
      <mesh geometry={body} raycast={() => null}>
        <meshPhysicalMaterial
          color="#8d939b"
          metalness={0.25}
          roughness={0.18}
          clearcoat={1}
          clearcoatRoughness={0.06}
          envMapIntensity={1.4}
        />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.0005} raycast={() => null}>
        <circleGeometry args={[radius - bevel, 128]} />
        <MeshReflectorMaterial
          resolution={TOP_MIRROR_SIZE}
          mirror={TOP_MIRROR}
          blur={[200, 60]}
          mixBlur={0.6}
          mixStrength={1.6}
          depthScale={0.6}
          minDepthThreshold={0.6}
          maxDepthThreshold={1.2}
          color="#6f757d"
          metalness={0.3}
          roughness={0.3}
        />
      </mesh>
    </group>
  )
}

function pedestalBody(radius: number, bevel: number, height: number): LatheGeometry {
  const profile: Vector2[] = [new Vector2(0, 0), new Vector2(radius - bevel, 0)]
  const arc = 12
  for (let i = 1; i <= arc; i++) {
    const a = (i / arc) * (Math.PI / 2)
    profile.push(new Vector2(radius - bevel + Math.sin(a) * bevel, -bevel + Math.cos(a) * bevel))
  }
  profile.push(new Vector2(radius, -height))
  return new LatheGeometry(profile.reverse(), 160)
}
