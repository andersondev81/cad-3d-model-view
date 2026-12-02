import { Vector3 } from "three"
import type { LoadedModel } from "../scene/loadModel.ts"
import { trianglesOf } from "./reduce.ts"

export type PartStats = {
  name: string
  triangles: number
  vertices: number

  size: [number, number, number]
}

export type ModelStats = {
  parts: PartStats[]
  triangles: number
  vertices: number
  size: [number, number, number]
  byName: Map<string, PartStats>
}

export function statsOf(model: LoadedModel): ModelStats {
  const scratch = new Vector3()
  const parts: PartStats[] = []
  let triangles = 0
  let vertices = 0

  for (const part of model.parts) {
    let partTriangles = 0
    let partVertices = 0
    for (const mesh of part.meshes) {
      partTriangles += trianglesOf(mesh.geometry)
      partVertices += mesh.geometry.getAttribute("position")?.count ?? 0
    }
    triangles += partTriangles
    vertices += partVertices

    part.box.getSize(scratch)
    parts.push({
      name: part.name,
      triangles: partTriangles,
      vertices: partVertices,
      size: [scratch.x * model.mmPerUnit, scratch.y * model.mmPerUnit, scratch.z * model.mmPerUnit],
    })
  }

  model.box.getSize(scratch)
  const byName = new Map(parts.map((p) => [p.name, p]))

  return {
    parts,
    triangles,
    vertices,
    size: [scratch.x * model.mmPerUnit, scratch.y * model.mmPerUnit, scratch.z * model.mmPerUnit],
    byName,
  }
}

const num = (n: number) => Math.round(n).toLocaleString("en-US")

export const formatSize = ([w, h, d]: [number, number, number]) =>
  `${w.toFixed(0)} × ${h.toFixed(0)} × ${d.toFixed(0)} mm`

export type InfoRow = { label: string; value: string; warn?: boolean }

export function infoRows(stats: ModelStats, selected: string | null): InfoRow[] {
  const part = selected ? stats.byName.get(selected) : undefined

  if (!part) {
    return [
      { label: "Parts", value: num(stats.parts.length) },
      { label: "Triangles", value: num(stats.triangles) },
      { label: "Vertices", value: num(stats.vertices) },
      { label: "Size", value: formatSize(stats.size) },
    ]
  }

  const share = stats.triangles > 0 ? (part.triangles / stats.triangles) * 100 : 0

  return [
    { label: "Part", value: part.name.length > 22 ? `${part.name.slice(0, 21)}…` : part.name },
    { label: "Triangles", value: num(part.triangles) },
    { label: "Share", value: `${share.toFixed(1)}%`, warn: share >= 20 },
    { label: "Vertices", value: num(part.vertices) },
    { label: "Size", value: formatSize(part.size) },
    { label: "Model", value: `${num(stats.triangles)} in ${num(stats.parts.length)}` },
  ]
}

export function briefOf(stats: ModelStats, selected: string | null): string {
  const part = selected ? stats.byName.get(selected) : undefined
  if (!part) {
    return `${num(stats.parts.length)} parts · ${num(stats.triangles)} tri · ${num(stats.vertices)} vert`
  }
  return `${num(part.triangles)} tri · ${num(part.vertices)} vert`
}
