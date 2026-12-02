import { Box3, DoubleSide, MeshStandardMaterial, type BufferGeometry, type Material } from "three"
import type { LoadedModel, LoadedPart, PartMesh } from "../scene/loadModel.ts"
import { KEEP_WHOLE_BELOW, reduceGeometry, shade, trianglesOf, type Method } from "./reduce.ts"

export const DEFAULT_CREASE_DEGREES = 30

const FLOOR = 4

export { trianglesOf }

export function countTriangles(model: LoadedModel): number {
  let total = 0
  for (const part of model.parts) for (const mesh of part.meshes) total += trianglesOf(mesh.geometry)
  return total
}

function reducedMaterial() {
  return new MeshStandardMaterial({
    color: 0xb9bec6,
    metalness: 0.08,
    roughness: 0.5,
    side: DoubleSide,
  })
}

const MAPS = ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap", "alphaMap"] as const

function stillFits(material: Material, geometry: BufferGeometry): boolean {
  const m = material as MeshStandardMaterial
  if (m.vertexColors && !geometry.getAttribute("color")) return false
  if (MAPS.some((name) => m[name]) && !geometry.getAttribute("uv")) return false
  return true
}

export type OptimiseResult = {
  model: LoadedModel
  before: number
  after: number
  ms: number
  attempts: number

  methods: Record<Method, number>

  keptWhole: number
}

const breathe = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

const YIELD_MS = 80

const emptyMethods = (): Record<Method, number> => ({ kept: 0, "edge-collapse": 0, cluster: 0 })

export async function decimateModel(
  base: LoadedModel,
  targetTriangles: number,
  creaseDegrees = DEFAULT_CREASE_DEGREES,
  only?: string | null,
  onProgress?: (fraction: number) => void
): Promise<OptimiseResult> {
  const start = performance.now()
  const scoped = only ? base.parts.filter((p) => p.name === only) : base.parts
  const before = trianglesIn(scoped)
  const target = Math.max(FLOOR, Math.round(targetTriangles))

  if (before <= target || scoped.length === 0) {
    onProgress?.(1)
    return {
      model: base,
      before,
      after: before,
      ms: performance.now() - start,
      attempts: 0,
      methods: { ...emptyMethods(), kept: scoped.length },
      keptWhole: before,
    }
  }

  let keptWhole = 0
  let reducible = 0
  for (const part of scoped) {
    for (const mesh of part.meshes) {
      const triangles = trianglesOf(mesh.geometry)
      if (triangles <= KEEP_WHOLE_BELOW) keptWhole += triangles
      else reducible += triangles
    }
  }
  const pool = Math.max(FLOOR, target - keptWhole)

  const material = reducedMaterial()
  const methods = emptyMethods()
  let attempts = 0

  let spent = 0
  let walked = 0
  let since = performance.now()
  onProgress?.(0)

  const parts: LoadedPart[] = []
  for (const part of base.parts) {
    if (only && part.name !== only) {
      parts.push(part)
      continue
    }

    const box = new Box3()
    const meshes: PartMesh[] = []

    for (const mesh of part.meshes) {
      const began = performance.now()
      const triangles = trianglesOf(mesh.geometry)
      const share =
        triangles <= KEEP_WHOLE_BELOW
          ? triangles
          : Math.max(FLOOR, Math.round((pool * triangles) / Math.max(1, reducible)))

      const run = reduceGeometry(mesh.geometry, share)
      methods[run.method]++
      attempts += run.attempts

      if (run.method === "kept") {
        box.union(part.box)
        meshes.push(mesh)
      } else {
        const geometry = shade(run.geometry, creaseDegrees)
        box.union(new Box3().copy(geometry.boundingBox!).applyMatrix4(mesh.matrix))

        const keeps = stillFits(mesh.material, geometry)
        meshes.push({ geometry, material: keeps ? mesh.material : material, matrix: mesh.matrix })
      }

      spent += performance.now() - began
      walked += triangles

      if (performance.now() - since > YIELD_MS) {
        onProgress?.(Math.min(0.99, walked / Math.max(1, before)))
        await breathe()
        since = performance.now()
      }
    }

    parts.push({ name: part.name, meshes, box: box.isEmpty() ? part.box : box })
  }

  onProgress?.(1)

  const box = new Box3()
  for (const part of parts) box.union(part.box)

  const model: LoadedModel = { parts, box, mmPerUnit: base.mmPerUnit }
  const after = trianglesIn(only ? parts.filter((p) => p.name === only) : parts)
  void start
  return { model, before, after, ms: spent, attempts, methods, keptWhole }
}

const trianglesIn = (parts: LoadedPart[]) =>
  parts.reduce((n, part) => n + part.meshes.reduce((m, mesh) => m + trianglesOf(mesh.geometry), 0), 0)

export function disposeModel(reduced: LoadedModel, base: LoadedModel | null) {
  const kept = new Set<unknown>()
  if (base) for (const part of base.parts) for (const mesh of part.meshes) kept.add(mesh.geometry)
  for (const part of reduced.parts) {
    for (const mesh of part.meshes) if (!kept.has(mesh.geometry)) mesh.geometry.dispose()
  }
}
