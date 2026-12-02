import { BufferAttribute, BufferGeometry, Vector3, type BufferGeometry as Geometry } from "three"

const CARRIED = ["uv", "uv1", "color"]

export const SPLIT_DEGREES = 50

type Cluster = {
  x: number
  y: number
  z: number
  nx: number
  ny: number
  nz: number
  n: number
  extra: Float64Array
}

function carriedOf(source: Geometry) {
  const out: { name: string; items: number; read: (i: number, at: number, into: Float64Array) => void }[] = []
  for (const name of CARRIED) {
    const attribute = source.getAttribute(name)
    if (!attribute) continue
    const items = Math.min(4, attribute.itemSize)
    out.push({
      name,
      items,
      read: (i, at, into) => {
        into[at] += attribute.getX(i)
        if (items > 1) into[at + 1] += attribute.getY(i)
        if (items > 2) into[at + 2] += attribute.getZ(i)
        if (items > 3) into[at + 3] += attribute.getW(i)
      },
    })
  }
  return out
}

export function decimateByClustering(
  geometry: BufferGeometry,
  targetTriangles: number,
  cellsOverride?: number,
  splitDegrees = SPLIT_DEGREES
): { geometry: BufferGeometry; ms: number; cells: number } {
  const start = performance.now()

  const source = geometry.index ? geometry.toNonIndexed() : geometry
  const position = source.getAttribute("position")
  const triangles = position.count / 3

  if (triangles <= targetTriangles) {
    const copy = source.clone()
    if (source !== geometry) source.dispose()
    return { geometry: copy, ms: performance.now() - start, cells: 0 }
  }

  source.computeBoundingBox()
  const box = source.boundingBox!
  const size = new Vector3()
  box.getSize(size)

  const cells = cellsOverride
    ? Math.min(512, Math.max(4, Math.round(cellsOverride)))
    : Math.min(220, Math.max(8, Math.round(Math.sqrt(targetTriangles) * 0.3)))
  const step = new Vector3(
    Math.max(size.x, 1e-6) / cells,
    Math.max(size.y, 1e-6) / cells,
    Math.max(size.z, 1e-6) / cells
  )

  const carried = carriedOf(source)
  const width = carried.reduce((n, a) => n + a.items, 0)
  const alike = Math.cos((splitDegrees * Math.PI) / 180)

  const clusters: Cluster[] = []
  const inCell = new Map<number, number[]>()
  const clusterOf = new Int32Array(position.count)
  const array = position.array as ArrayLike<number>

  const pa = new Vector3()
  const pb = new Vector3()
  const pc = new Vector3()
  const edge1 = new Vector3()
  const edge2 = new Vector3()
  const facing = new Vector3()

  for (let t = 0; t < triangles; t++) {
    face(array, t * 3, pa, pb, pc)
    facing.copy(edge1.subVectors(pb, pa).cross(edge2.subVectors(pc, pa)))
    const area = facing.length()
    if (area > 1e-12) facing.divideScalar(area)
    else facing.set(0, 0, 0)

    for (let k = 0; k < 3; k++) {
      const i = t * 3 + k
      const i3 = i * 3
      const x = array[i3]
      const y = array[i3 + 1]
      const z = array[i3 + 2]

      const cx = Math.min(cells - 1, ((x - box.min.x) / step.x) | 0)
      const cy = Math.min(cells - 1, ((y - box.min.y) / step.y) | 0)
      const cz = Math.min(cells - 1, ((z - box.min.z) / step.z) | 0)
      const key = (cx * cells + cy) * cells + cz

      let here = inCell.get(key)
      if (!here) {
        here = []
        inCell.set(key, here)
      }

      let found = -1
      for (const c of here) {
        const cluster = clusters[c]
        const length = Math.hypot(cluster.nx, cluster.ny, cluster.nz)
        if (length < 1e-9) {
          found = c
          break
        }
        const dot = (cluster.nx * facing.x + cluster.ny * facing.y + cluster.nz * facing.z) / length
        if (dot >= alike) {
          found = c
          break
        }
      }

      if (found < 0) {
        found = clusters.length
        clusters.push({ x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, n: 0, extra: new Float64Array(width) })
        here.push(found)
      }

      const cluster = clusters[found]
      cluster.x += x
      cluster.y += y
      cluster.z += z
      cluster.nx += facing.x
      cluster.ny += facing.y
      cluster.nz += facing.z
      cluster.n += 1
      clusterOf[i] = found

      let at = 0
      for (const attribute of carried) {
        attribute.read(i, at, cluster.extra)
        at += attribute.items
      }
    }
  }

  const vertices = new Float32Array(clusters.length * 3)
  const extras = carried.map((a) => new Float32Array(clusters.length * a.items))

  for (let c = 0; c < clusters.length; c++) {
    const cluster = clusters[c]
    vertices[c * 3] = cluster.x / cluster.n
    vertices[c * 3 + 1] = cluster.y / cluster.n
    vertices[c * 3 + 2] = cluster.z / cluster.n

    let at = 0
    for (let a = 0; a < carried.length; a++) {
      const items = carried[a].items
      for (let k = 0; k < items; k++) extras[a][c * items + k] = cluster.extra[at + k] / cluster.n
      at += items
    }
  }

  const indices: number[] = []
  const before = new Vector3()
  const after = new Vector3()

  for (let t = 0; t < triangles; t++) {
    const a = clusterOf[t * 3]
    const b = clusterOf[t * 3 + 1]
    const c = clusterOf[t * 3 + 2]

    if (a === b || b === c || a === c) continue

    face(array, t * 3, pa, pb, pc)
    before.copy(edge1.subVectors(pb, pa).cross(edge2.subVectors(pc, pa)))

    pa.set(vertices[a * 3], vertices[a * 3 + 1], vertices[a * 3 + 2])
    pb.set(vertices[b * 3], vertices[b * 3 + 1], vertices[b * 3 + 2])
    pc.set(vertices[c * 3], vertices[c * 3 + 1], vertices[c * 3 + 2])
    after.copy(edge1.subVectors(pb, pa).cross(edge2.subVectors(pc, pa)))

    if (before.dot(after) < 0) indices.push(a, c, b)
    else indices.push(a, b, c)
  }

  const out = new BufferGeometry()
  out.setAttribute("position", new BufferAttribute(vertices, 3))
  for (let a = 0; a < carried.length; a++) {
    out.setAttribute(carried[a].name, new BufferAttribute(extras[a], carried[a].items))
  }
  out.setIndex(indices)
  out.computeVertexNormals()

  if (source !== geometry) source.dispose()

  return { geometry: out, ms: performance.now() - start, cells }
}

function face(array: ArrayLike<number>, firstVertex: number, a: Vector3, b: Vector3, c: Vector3) {
  const i = firstVertex * 3
  a.set(array[i], array[i + 1], array[i + 2])
  b.set(array[i + 3], array[i + 4], array[i + 5])
  c.set(array[i + 6], array[i + 7], array[i + 8])
}
