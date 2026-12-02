import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { Canvas, useThree } from "@react-three/fiber"
import {
  ContactShadows,
  Environment,
  Grid,
  Lightformer,
  OrbitControls,
} from "@react-three/drei"
import { PMREMGenerator, type Box3, type Group, type Object3D } from "three"
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js"
import { HOME_SHOT } from "../config/model.ts"
import { useViewer, type Backdrop } from "../state/viewer.ts"
import { CUT_PLANES, SectionClip } from "../cut/sectionCut.tsx"
import CameraRig from "../camera/CameraRig.tsx"
import { frameHome } from "../camera/camera.ts"
import ModelView from "./ModelView.tsx"
import PostFX from "./PostFX.tsx"
import Ocean from "./Ocean.tsx"
import SizeGuides from "./SizeGuides.tsx"
import BlueprintSky from "./BlueprintSky.tsx"
import TickGrid from "./TickGrid.tsx"
import Warmup from "./Warmup.tsx"
import type { LoadedModel } from "./loadModel.ts"

const OUTLINE: Record<Backdrop, string> = {
  dark: "#787878",
  studio: "#272730",
  blueprint: "#cfe9ff",
}

type Props = {
  model: LoadedModel

  generation: number
  onFocusPart: (name: string) => void
}

export default function Viewport({ model, generation, onFocusPart }: Props) {
  const backdrop = useViewer(s => s.backdrop)
  const select = useViewer(s => s.select)
  const studio = backdrop === "studio"

  return (
    <Canvas
      camera={{ position: HOME_SHOT.position, fov: 45 }}
      dpr={[1, 2]}
      gl={{ preserveDrawingBuffer: true }}
      onPointerMissed={event => {
        if (event.button === 0) select(null)
      }}
    >
      <Suspense fallback={null}>
        {backdrop === "studio" && <StudioLights />}
        {backdrop === "dark" && <DarkLights />}
        {backdrop === "blueprint" && <BlueprintLights />}
      </Suspense>
      <Scene model={model} generation={generation} onFocusPart={onFocusPart} />
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        maxPolarAngle={studio ? Math.PI / 2 - 0.03 : Math.PI}
      />
      <CameraRig />
    </Canvas>
  )
}

function StudioLights() {
  return (
    <>
      <ambientLight intensity={0.7 * Math.PI} />
      <spotLight
        intensity={0.5 * Math.PI}
        decay={0}
        angle={0.1}
        penumbra={1}
        position={[10, 15, 10]}
      />
      <Environment resolution={256}>
        <Lightformer intensity={2} position={[0, 5, -9]} scale={[10, 10, 1]} />
        <Lightformer
          intensity={1.5}
          position={[-5, 1, -1]}
          rotation-y={Math.PI / 2}
          scale={[10, 2, 1]}
        />
        <Lightformer
          intensity={1.5}
          position={[10, 1, 0]}
          rotation-y={-Math.PI / 2}
          scale={[20, 2, 1]}
        />
        <Lightformer intensity={1} position={[0, 4, 6]} scale={[10, 4, 1]} />
      </Environment>
    </>
  )
}

function DarkLights() {
  return (
    <>
      <Room />
      <directionalLight position={[4, 6, 3]} intensity={1.8} />
      <directionalLight position={[-5, -1, -4]} intensity={0.35} />
      <ambientLight intensity={0.2} />
    </>
  )
}

function Room() {
  const gl = useThree(s => s.gl)
  const scene = useThree(s => s.scene)
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl)
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    scene.environment = env
    scene.environmentIntensity = 0.35
    return () => {
      scene.environment = null
      scene.environmentIntensity = 1
      env.dispose()
      pmrem.dispose()
    }
  }, [gl, scene])
  return null
}

function BlueprintLights() {
  return (
    <>
      <ambientLight intensity={0.9 * Math.PI} color="#dceaf9" />
      <directionalLight position={[5, 8, 4]} intensity={2.2} color="#f6faff" />
      <directionalLight position={[-6, 2, -5]} intensity={1} color="#a9c8e8" />
      <directionalLight position={[0, -4, 2]} intensity={0.5} color="#8fb0d6" />
      <Environment resolution={256} environmentIntensity={1.8}>
        <Lightformer
          intensity={4}
          color="#ffffff"
          position={[0, 5, -9]}
          scale={[10, 10, 1]}
        />
        <Lightformer
          intensity={3}
          color="#e4f0ff"
          position={[-5, 1, -1]}
          rotation-y={Math.PI / 2}
          scale={[10, 2, 1]}
        />
        <Lightformer
          intensity={3}
          color="#e4f0ff"
          position={[10, 1, 0]}
          rotation-y={-Math.PI / 2}
          scale={[20, 2, 1]}
        />
        <Lightformer
          intensity={2}
          color="#c7dcf2"
          position={[0, 4, 6]}
          scale={[10, 4, 1]}
        />
        <Lightformer
          intensity={1.5}
          color="#bcd4ec"
          position={[0, -6, 0]}
          scale={[14, 14, 1]}
          rotation-x={-Math.PI / 2}
        />
      </Environment>
    </>
  )
}

function Scene({ model, generation, onFocusPart }: Props) {
  const backdrop = useViewer(s => s.backdrop)
  const selected = useViewer(s => s.selected)
  const hovered = useViewer(s => s.hovered)
  const sizeShown = useViewer(s => s.sizeShown)
  const groups = useRef(new Map<string, Group>())
  const [outline, setOutline] = useState<Object3D[]>([])

  const register = useCallback((name: string, group: Group | null) => {
    if (group) groups.current.set(name, group)
    else groups.current.delete(name)
  }, [])

  useEffect(() => {
    const names = [
      ...new Set([hovered, selected].filter((n): n is string => Boolean(n))),
    ]
    setOutline(
      names
        .map(n => groups.current.get(n))
        .filter((g): g is Group => Boolean(g)),
    )
  }, [hovered, selected])

  const box = useRef(model.box)
  box.current = model.box
  useEffect(() => {
    frameHome(box.current)
  }, [generation])

  const selectedPart = selected
    ? (model.parts.find(p => p.name === selected) ?? null)
    : null
  const cutPart = selectedPart?.name ?? null
  const cutBox: Box3 = selectedPart?.box ?? model.box
  const floor = model.box.min.y - 0.01
  const pedestalRadius = useMemo(() => {
    const b = model.box
    return (Math.hypot(b.max.x - b.min.x, b.max.z - b.min.z) / 2) * 1.12
  }, [model])

  return (
    <>
      <PostFX
        outline={outline}
        outlineColor={OUTLINE[backdrop]}
        clip={cutPart ? null : CUT_PLANES}
        outlineClip={CUT_PLANES}
      />
      <SectionClip box={cutBox} />
      <ModelView
        model={model}
        cutPart={cutPart}
        onFocusPart={onFocusPart}
        register={register}
      />
      <Warmup model={model} />

      {backdrop === "dark" && (
        <TickGrid
          position={[0, floor - 0.002, 0]}
          cellSize={0.1}
          sectionSize={2.5}
          cellColor="#2c2c34"
          sectionColor="#39393a"
          thickness={0.8}
          sectionThickness={1.1}
          cellArm={0.1}
          sectionArm={0.05}
          opacity={0.2}
          cellOpacity={0.45}
          fadeDistance={18}
        />
      )}

      {backdrop === "blueprint" && (
        <>
          <BlueprintSky />
          <Grid
            userData={{ noAO: true }}
            args={[14, 14]}
            position={[0, floor - 0.002, 0]}
            cellSize={0.25}
            sectionSize={1.25}
            cellThickness={0.35}
            sectionThickness={0.6}
            cellColor="#8bb2dd"
            sectionColor="#b6d2ee"
            fadeDistance={16}
            fadeStrength={1.8}
            infiniteGrid
          />
        </>
      )}

      {backdrop === "studio" && (
        <Suspense fallback={null}>
          <Ocean floor={floor} radius={pedestalRadius} />
        </Suspense>
      )}

      <ContactShadows
        userData={{ noAO: true }}
        position={[0, floor, 0]}
        color={backdrop === "blueprint" ? "#214973" : "#000000"}
        opacity={backdrop === "blueprint" ? 0.35 : 0.6}
        scale={10}
        blur={2}
        far={2.2}
      />

      {selectedPart && sizeShown && (
        <SizeGuides box={selectedPart.box} mmPerUnit={model.mmPerUnit} />
      )}
    </>
  )
}
