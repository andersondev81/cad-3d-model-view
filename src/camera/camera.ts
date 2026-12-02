import { Quaternion, Spherical, Vector3, type Box3 } from "three"
import { HOME_SHOT, type CameraShot, type Vec3 } from "../config/model.ts"

export const EDGE = 0.0001
export const ORBIT_EVENT = "camera:orbit"

export type ViewName = "right" | "top" | "iso"

export const VIEWS: Record<ViewName, { title: string; phi: number; theta: number }> = {
  right: { title: "Side view", phi: Math.PI / 2, theta: Math.PI / 2 },
  top: { title: "Top view", phi: EDGE, theta: 0 },
  iso: { title: "Isometric view", phi: Math.PI / 4, theta: Math.PI / 4 },
}

export type Frame = {
  min: Vec3
  max: Vec3
  phi: number
  theta: number
  free?: { top: number; right: number; bottom: number; left: number }
  margin?: number
  tight?: boolean
}

export type Ask =
  | { to: { phi: number; theta: number } }
  | { by: { theta: number; phi: number } }
  | { step: { theta: number; phi: number } }
  | { frame: Frame }
  | { shot: CameraShot }

export const listeners = new Set<(a: Ask) => void>()

let atHome = false
let homeBox: { min: Vec3; max: Vec3 } | null = null
let homePending = false

if (typeof window !== "undefined") {
  window.addEventListener(ORBIT_EVENT, () => {
    atHome = false
  })
}

export function ask(a: Ask) {
  atHome = false
  listeners.forEach((f) => f(a))
}

export const mainTurn = new Quaternion()

const SHOT_ASPECT = 1.45
const MAX_SHOT_SCALE = 2

export function shotScale(aspect: number): number {
  return Math.min(MAX_SHOT_SCALE, Math.max(1, SHOT_ASPECT / aspect))
}

const HOME_ANGLE = new Spherical().setFromVector3(new Vector3(...HOME_SHOT.position).sub(new Vector3(...HOME_SHOT.target)))
const HOME_FREE = { top: 56, right: 0, bottom: 64, left: 0 }

export function frameHome(box?: Box3) {
  if (box) homeBox = { min: box.min.toArray(), max: box.max.toArray() }
  if (listeners.size === 0) {
    homePending = true
    return
  }
  if (!homeBox) {
    ask({ shot: HOME_SHOT })
    return
  }
  ask({ frame: { ...homeBox, phi: HOME_ANGLE.phi, theta: HOME_ANGLE.theta, tight: true, margin: 1.04, free: HOME_FREE } })
  atHome = true
}

export function takePendingHome(): boolean {
  const pending = homePending
  homePending = false
  return pending
}

export function refitHome() {
  if (atHome) frameHome()
}

export function flyTo(shot: CameraShot) {
  ask({ shot })
}

export function frameBox(frame: Frame) {
  ask({ frame })
}
