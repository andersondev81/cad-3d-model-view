import { create } from "zustand"
import { Group, LineSegments, Mesh, type BufferGeometry, type Camera, type Material, type Scene, type WebGLRenderer } from "three"

export type PreloadStage = "fetch" | "edges" | "shaders" | "effects" | "ready"

const LABELS: Record<PreloadStage, string> = {
  fetch: "Downloading the model",
  edges: "Preparing the X-ray",
  shaders: "Compiling the materials",
  effects: "Preparing the effects",
  ready: "Ready",
}

const SPAN: Record<PreloadStage, [number, number]> = {
  fetch: [0, 0.45],
  edges: [0.45, 0.75],
  shaders: [0.75, 0.95],
  effects: [0.95, 1],
  ready: [1, 1],
}

type PreloadState = {
  stage: PreloadStage
  progress: number
  warmEffects: boolean
  set: (stage: PreloadStage, within: number) => void
  requestEffects: () => Promise<void>
  effectsWarmed: () => void
}

let effectsDone: (() => void) | null = null

export const usePreload = create<PreloadState>((set) => ({
  stage: "fetch",
  progress: 0,
  warmEffects: false,
  set: (stage, within) => {
    const [a, b] = SPAN[stage]
    set({ stage, progress: a + (b - a) * Math.min(1, Math.max(0, within)) })
  },
  requestEffects: () =>
    new Promise<void>((resolve) => {
      effectsDone = resolve
      set({ warmEffects: true })
    }),
  effectsWarmed: () => {
    set({ warmEffects: false })
    effectsDone?.()
    effectsDone = null
  },
}))

export const stageLabel = (stage: PreloadStage) => LABELS[stage]

export const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

export async function precompile(
  gl: WebGLRenderer,
  scene: Scene,
  camera: Camera,
  geometry: BufferGeometry,
  lines: BufferGeometry,
  meshMaterials: Material[],
  lineMaterials: Material[]
) {
  const group = new Group()
  for (const m of new Set(meshMaterials)) group.add(new Mesh(geometry, m))
  for (const m of new Set(lineMaterials)) group.add(new LineSegments(lines, m))
  const clipping = gl.localClippingEnabled
  gl.localClippingEnabled = true
  try {
    await gl.compileAsync(group, camera, scene)
  } catch {
    gl.compile(group, camera, scene)
  } finally {
    gl.localClippingEnabled = clipping
  }
}
