import { useEffect, useRef, useState } from "react"
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber"
import { GizmoViewcube, OrthographicCamera } from "@react-three/drei"
import { MathUtils, Quaternion, Vector3, type Group } from "three"
import { EDGE, ORBIT_EVENT, VIEWS, ask, frameHome, mainTurn, type ViewName } from "./camera.ts"

const ORBIT_STEP = Math.PI / 4

const ORBIT_STEPS = {
  up: { theta: 0, phi: -ORBIT_STEP, title: "Turn the camera up" },
  down: { theta: 0, phi: ORBIT_STEP, title: "Turn the camera down" },
  left: { theta: -ORBIT_STEP, phi: 0, title: "Turn the camera left" },
  right: { theta: ORBIT_STEP, phi: 0, title: "Turn the camera right" },
}

const CUBE_FACES = ["Right", "Left", "Top", "Bottom", "Front", "Back"]
const CUBE_FILL = 0.92
const CUBE_HALF_DIAGONAL = (60 * Math.sqrt(3)) / 2
const ARROW_GAP = 3
const DRAG_SLOP = 4
const CUBE_CORNERS = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => new Vector3(x, y, z))))

export default function CameraControls() {
  const [active, setActive] = useState<ViewName | null>(null)
  const orbit = useRef<HTMLDivElement>(null)
  useHugCube(orbit)

  useEffect(() => {
    const off = () => setActive(null)
    window.addEventListener(ORBIT_EVENT, off)
    return () => window.removeEventListener(ORBIT_EVENT, off)
  }, [])

  const arrow = (dir: keyof typeof ORBIT_STEPS) => (
    <button
      className={`cam-arrow ${dir}`}
      title={ORBIT_STEPS[dir].title}
      aria-label={ORBIT_STEPS[dir].title}
      onClick={() => ask({ step: ORBIT_STEPS[dir] })}
    >
      <svg viewBox="0 0 24 24" aria-hidden>
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  )

  return (
    <div className="cam-views" role="group" aria-label="Camera angles">
      <div className="cam-orbit" ref={orbit}>
        <ViewCube />
        {arrow("up")}
        {arrow("left")}
        {arrow("right")}
        {arrow("down")}
      </div>
      <div className="cam-bottom">
        <button
          className="cam-button cam-reset"
          title="Back to the whole model"
          onClick={() => {
            setActive(null)
            frameHome()
          }}
        >
          Reset
        </button>
        {(["iso", "right", "top"] as const).map((v) => (
          <button
            key={v}
            className={["cam-button", v !== "iso" && "phone-only", active === v && "active"].filter(Boolean).join(" ")}
            title={VIEWS[v].title}
            onClick={() => {
              setActive(v)
              ask({ to: VIEWS[v] })
            }}
          >
            {v === "iso" ? (
              <>
                <span className="wide-only">Isometric</span>
                <span className="phone-only">Iso</span>
              </>
            ) : v === "right" ? (
              "Side"
            ) : (
              "Top"
            )}
          </button>
        ))}
      </div>
    </div>
  )
}

function useHugCube(orbit: React.RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const turn = new Quaternion()
    const v = new Vector3()
    let x = -1
    let y = -1
    let frame = 0
    const tick = () => {
      frame = requestAnimationFrame(tick)
      const el = orbit.current
      if (!el) return
      const cubePx = el.querySelector<HTMLElement>(".cam-cube")?.clientWidth ?? 96
      const unit = (cubePx * CUBE_FILL) / 2 / Math.sqrt(3)
      turn.copy(mainTurn).invert()
      let hx = 0
      let hy = 0
      for (const c of CUBE_CORNERS) {
        v.copy(c).applyQuaternion(turn)
        hx = Math.max(hx, Math.abs(v.x))
        hy = Math.max(hy, Math.abs(v.y))
      }
      const nx = Math.round(hx * unit + ARROW_GAP)
      const ny = Math.round(hy * unit + ARROW_GAP)
      if (nx !== x) el.style.setProperty("--hug-x", `${(x = nx)}px`)
      if (ny !== y) el.style.setProperty("--hug-y", `${(y = ny)}px`)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [orbit])
}

function ViewCube() {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null)

  const onPick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (drag.current?.moved) return null
    const d = new Vector3()
    if (e.object.position.lengthSq() > 0.001) d.copy(e.object.position).normalize()
    else if (e.face) d.copy(e.face.normal)
    else return null
    const phi = Math.min(Math.PI - EDGE, Math.max(EDGE, Math.acos(MathUtils.clamp(d.y, -1, 1))))
    ask({ to: { phi, theta: Math.atan2(d.x, d.z) } })
    return null
  }

  const onPointerDown = (event: React.PointerEvent) => {
    if (event.button !== 0) return
    const speed = Math.PI / (box.current?.clientWidth ?? 100)
    const state = { x: event.clientX, y: event.clientY, moved: false }
    drag.current = state
    const move = (m: PointerEvent) => {
      const dx = m.clientX - state.x
      const dy = m.clientY - state.y
      if (!state.moved && Math.hypot(dx, dy) < DRAG_SLOP) return
      state.moved = true
      state.x = m.clientX
      state.y = m.clientY
      ask({ by: { theta: -dx * speed, phi: -dy * speed } })
    }
    const up = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      window.removeEventListener("pointercancel", up)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
    window.addEventListener("pointercancel", up)
  }

  return (
    <div ref={box} className="cam-cube" onPointerDown={onPointerDown}>
      <Canvas flat dpr={[1, 2]} gl={{ antialias: true, alpha: true }} style={{ background: "transparent" }}>
        <OrthographicCamera makeDefault position={[0, 0, 200]} />
        <ambientLight intensity={1.8} />
        <directionalLight position={[100, 140, 160]} intensity={1.2} />
        <CubeRig onPick={onPick} />
      </Canvas>
    </div>
  )
}

function CubeRig({ onPick }: { onPick: (e: ThreeEvent<MouseEvent>) => null }) {
  const group = useRef<Group>(null)
  const size = useThree((s) => s.size)
  const fit = (Math.min(size.width, size.height) * CUBE_FILL) / (CUBE_HALF_DIAGONAL * 2)
  useFrame(() => {
    if (group.current) group.current.quaternion.copy(mainTurn).invert()
  })
  return (
    <group ref={group} scale={fit}>
      <GizmoViewcube
        faces={CUBE_FACES}
        color="#1d2226"
        hoverColor="#e0863a"
        textColor="#a8b0b7"
        strokeColor="#3a434b"
        opacity={1}
        onClick={onPick}
      />
    </group>
  )
}
