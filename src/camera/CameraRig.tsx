import { useEffect, useRef } from "react"
import { useFrame, useThree } from "@react-three/fiber"
import { MathUtils, Spherical, Vector3 } from "three"
import { EDGE, ORBIT_EVENT, frameHome, listeners, mainTurn, shotScale, takePendingHome, type Ask } from "./camera.ts"

type Controls = {
  target: Vector3
  update: () => void
  addEventListener: (type: string, listener: () => void) => void
  removeEventListener: (type: string, listener: () => void) => void
}

type Move = {
  from: Spherical
  to: Spherical
  t: number
  target?: { from: Vector3; to: Vector3 }
}

function shortestTurn(from: Spherical, to: Spherical) {
  const d = to.theta - from.theta
  to.theta = from.theta + Math.atan2(Math.sin(d), Math.cos(d))
}

export default function CameraRig() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)
  const gl = useThree((s) => s.gl)
  const controls = useThree((s) => s.controls) as unknown as Controls | null
  const move = useRef<Move | null>(null)
  const sizeNow = useRef(size)
  sizeNow.current = size
  const turning = useRef(false)

  const place = (s: Spherical) => {
    if (!controls) return
    camera.position.copy(controls.target).add(new Vector3().setFromSpherical(s))
    camera.lookAt(controls.target)
    turning.current = true
    controls.update()
    turning.current = false
  }

  const viewSize = () => {
    const el = gl.domElement.parentElement ?? gl.domElement
    return {
      width: el.clientWidth || sizeNow.current.width,
      height: el.clientHeight || sizeNow.current.height,
    }
  }

  useEffect(() => {
    if (!controls) return
    const go = (a: Ask) => {
      const from = new Spherical().setFromVector3(camera.position.clone().sub(controls.target))

      if ("step" in a) {
        const to = new Spherical(
          from.radius,
          Math.min(Math.PI - EDGE, Math.max(EDGE, from.phi + a.step.phi)),
          from.theta + a.step.theta
        )
        move.current = { from, to, t: 0 }
        window.dispatchEvent(new Event(ORBIT_EVENT))
        return
      }

      if ("by" in a) {
        move.current = null
        from.theta += a.by.theta
        from.phi = Math.min(Math.PI - EDGE, Math.max(EDGE, from.phi + a.by.phi))
        place(from)
        window.dispatchEvent(new Event(ORBIT_EVENT))
        return
      }

      if ("shot" in a) {
        const target = new Vector3(...a.shot.target)
        const to = new Spherical().setFromVector3(new Vector3(...a.shot.position).sub(target))
        const { width, height } = viewSize()
        to.radius *= shotScale(width / Math.max(height, 1))
        shortestTurn(from, to)
        move.current = { from, to, t: 0, target: { from: controls.target.clone(), to: target } }
        return
      }

      if ("frame" in a) {
        const f = a.frame
        const { width: W, height: H } = viewSize()
        const free = f.free ?? { top: 0, right: 0, bottom: 0, left: 0 }
        const fw = Math.max(40, W - free.left - free.right)
        const fh = Math.max(40, H - free.top - free.bottom)
        const fov = "fov" in camera ? (camera as unknown as { fov: number }).fov : 45
        const tanV = Math.tan(MathUtils.degToRad(fov) / 2)
        const tanH = tanV * (W / H)
        const min = new Vector3(...f.min)
        const max = new Vector3(...f.max)
        const centre = min.clone().add(max).multiplyScalar(0.5)
        const back = new Vector3().setFromSpherical(new Spherical(1, f.phi, f.theta))
        const forward = back.clone().negate()
        const right = new Vector3().crossVectors(forward, new Vector3(0, 1, 0)).normalize()
        const up = new Vector3().crossVectors(right, forward)
        const tanVf = tanV * (fh / H)
        const tanHf = tanH * (fw / W)
        let distance = 0
        if (f.tight) {
          const corner = new Vector3()
          for (const cx of [min.x, max.x]) {
            for (const cy of [min.y, max.y]) {
              for (const cz of [min.z, max.z]) {
                corner.set(cx, cy, cz).sub(centre)
                const z = corner.dot(back)
                distance = Math.max(distance, z + Math.abs(corner.dot(right)) / tanHf, z + Math.abs(corner.dot(up)) / tanVf)
              }
            }
          }
          distance *= f.margin ?? 1.04
        } else {
          distance = ((max.distanceTo(min) / 2) * (f.margin ?? 1.15)) / Math.min(tanVf, tanHf)
        }
        const to = new Spherical(distance, f.phi, f.theta)
        const perPx = (distance * tanV) / (H / 2)
        const dx = (free.left + fw / 2 - W / 2) * perPx
        const dy = (free.top + fh / 2 - H / 2) * perPx
        const target = centre.clone().addScaledVector(right, -dx).addScaledVector(up, dy)
        shortestTurn(from, to)
        move.current = { from, to, t: 0, target: { from: controls.target.clone(), to: target } }
        return
      }

      const to = new Spherical(from.radius, a.to.phi, a.to.theta)
      shortestTurn(from, to)
      move.current = { from, to, t: 0 }
    }

    listeners.add(go)
    if (takePendingHome()) frameHome()
    return () => {
      listeners.delete(go)
    }
  }, [camera, controls])

  useEffect(() => {
    if (!controls) return
    const onStart = () => {
      if (turning.current) return
      move.current = null
      window.dispatchEvent(new Event(ORBIT_EVENT))
    }
    controls.addEventListener("start", onStart)
    return () => controls.removeEventListener("start", onStart)
  }, [controls])

  useFrame((_, dt) => {
    const m = move.current
    if (m && controls) {
      m.t = Math.min(1, m.t + Math.min(dt, 1 / 30) / (m.target ? 0.55 : 0.35))
      const k = 1 - Math.pow(1 - m.t, 3)
      if (m.target) controls.target.lerpVectors(m.target.from, m.target.to, k)
      place(
        new Spherical(
          m.from.radius + (m.to.radius - m.from.radius) * k,
          m.from.phi + (m.to.phi - m.from.phi) * k,
          m.from.theta + (m.to.theta - m.from.theta) * k
        )
      )
      if (m.t >= 1) move.current = null
    }
    mainTurn.copy(camera.quaternion)
  })

  return null
}
