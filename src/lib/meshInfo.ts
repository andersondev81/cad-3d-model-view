import type { BufferGeometry, Matrix4 } from "three"
import { Vector3 } from "three"

export type MeshInfo = {
  triangles: number
  vertices: number
  openEdges: number
  pieces: number
}

const quantize = (value: number) => Math.round(value * 1e5)

export function describeMeshes(meshes: { geometry: BufferGeometry; matrix: Matrix4 }[]): MeshInfo {
  const ids: number[] = []
  const seen = new Map<string, number>()
  const v = new Vector3()

  for (const { geometry, matrix } of meshes) {
    const position = geometry.getAttribute("position")
    const index = geometry.getIndex()
    const count = index ? index.count : position.count
    for (let i = 0; i < count; i++) {
      v.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(matrix)
      const key = `${quantize(v.x)},${quantize(v.y)},${quantize(v.z)}`
      let id = seen.get(key)
      if (id === undefined) {
        id = seen.size
        seen.set(key, id)
      }
      ids.push(id)
    }
  }

  const triangles = ids.length / 3
  const vertices = seen.size
  const parent = new Int32Array(vertices)
  for (let i = 0; i < vertices; i++) parent[i] = i
  const find = (i: number): number => {
    let root = i
    while (parent[root] !== root) root = parent[root]
    while (parent[i] !== root) {
      const next = parent[i]
      parent[i] = root
      i = next
    }
    return root
  }

  const edges = new Map<string, number>()
  for (let t = 0; t < triangles; t++) {
    const corners = [ids[t * 3], ids[t * 3 + 1], ids[t * 3 + 2]]
    const a = find(corners[0])
    const b = find(corners[1])
    if (a !== b) parent[b] = a
    const c = find(corners[2])
    if (find(a) !== c) parent[c] = find(a)
    for (let e = 0; e < 3; e++) {
      const x = corners[e]
      const y = corners[(e + 1) % 3]
      const key = x < y ? `${x}_${y}` : `${y}_${x}`
      edges.set(key, (edges.get(key) ?? 0) + 1)
    }
  }

  let openEdges = 0
  for (const n of edges.values()) if (n === 1) openEdges++

  const roots = new Set<number>()
  for (let t = 0; t < triangles; t++) roots.add(find(ids[t * 3]))

  return { triangles, vertices, openEdges, pieces: roots.size }
}
