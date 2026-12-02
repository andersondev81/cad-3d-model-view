import type { BufferGeometry } from "three"
import { mergeVertices, toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { SimplifyModifier } from "three/examples/jsm/modifiers/SimplifyModifier.js"
import { decimateByClustering } from "./decimate.ts"

export const EDGE_COLLAPSE_CEILING = 40_000

export const KEEP_WHOLE_BELOW = 600

export type Method = "kept" | "edge-collapse" | "cluster"

export type Reduced = {
  geometry: BufferGeometry
  triangles: number
  method: Method
  attempts: number
}

export function trianglesOf(geometry: BufferGeometry): number {
  const index = geometry.getIndex()
  if (index) return index.count / 3
  const position = geometry.getAttribute("position")
  return position ? position.count / 3 : 0
}

function byEdgeCollapse(geometry: BufferGeometry, target: number): Reduced | null {
  let welded: BufferGeometry
  try {
    welded = mergeVertices(geometry)
  } catch {
    return null
  }

  const have = welded.getAttribute("position").count
  const modifier = new SimplifyModifier()

  let wantVertices = Math.max(4, Math.round(target / 2))
  let best: { geometry: BufferGeometry; triangles: number } | null = null
  let attempts = 0

  for (let i = 0; i < 3; i++) {
    const remove = Math.max(0, have - wantVertices)
    if (remove === 0) break

    let out: BufferGeometry
    try {
      out = modifier.modify(welded, remove)
    } catch {
      break
    }

    const triangles = trianglesOf(out)
    attempts++

    if (triangles === 0) {
      out.dispose()
      break
    }

    if (!best || Math.abs(triangles - target) < Math.abs(best.triangles - target)) {
      best?.geometry.dispose()
      best = { geometry: out, triangles }
    } else {
      out.dispose()
    }

    if (Math.abs(triangles - target) / target <= 0.1) break

    const next = Math.round(wantVertices * (target / Math.max(1, triangles)))
    if (next === wantVertices || next >= have) break
    wantVertices = Math.max(4, next)
  }

  welded.dispose()

  if (!best) return null
  return { geometry: best.geometry, triangles: best.triangles, method: "edge-collapse", attempts }
}

function byClustering(geometry: BufferGeometry, target: number): Reduced | null {
  let best: { geometry: BufferGeometry; triangles: number } | null = null
  let cells: number | undefined
  let attempts = 0

  for (let i = 0; i < 4; i++) {
    let run: { geometry: BufferGeometry; cells: number }
    try {
      run = decimateByClustering(geometry, target, cells)
    } catch {
      break
    }

    const triangles = trianglesOf(run.geometry)
    attempts++

    if (triangles === 0) {
      run.geometry.dispose()
      break
    }

    if (!best || Math.abs(triangles - target) < Math.abs(best.triangles - target)) {
      best?.geometry.dispose()
      best = { geometry: run.geometry, triangles }
    } else {
      run.geometry.dispose()
    }

    if (Math.abs(triangles - target) / target <= 0.12) break
    if (run.cells === 0) break

    const scale = Math.sqrt(target / Math.max(1, triangles))
    const next = Math.round(run.cells * Math.min(2.5, Math.max(0.4, scale)))
    if (next === run.cells) break
    cells = next
  }

  if (!best) return null
  return { geometry: best.geometry, triangles: best.triangles, method: "cluster", attempts }
}

export function shade(geometry: BufferGeometry, creaseDegrees: number): BufferGeometry {
  const creased = toCreasedNormals(geometry, (creaseDegrees * Math.PI) / 180)
  if (creased !== geometry) geometry.dispose()
  if (!creased.boundingBox) creased.computeBoundingBox()
  return creased
}

export function reduceGeometry(geometry: BufferGeometry, target: number): Reduced {
  const triangles = trianglesOf(geometry)

  if (triangles <= target || triangles <= KEEP_WHOLE_BELOW) {
    return { geometry, triangles, method: "kept", attempts: 0 }
  }

  const first = triangles <= EDGE_COLLAPSE_CEILING ? byEdgeCollapse : byClustering
  const done = first(geometry, target)
  if (done) return done

  const second = first === byEdgeCollapse ? byClustering : byEdgeCollapse
  const fallback = second(geometry, target)
  if (fallback) return { ...fallback, attempts: fallback.attempts + 1 }

  return { geometry, triangles, method: "kept", attempts: 1 }
}
