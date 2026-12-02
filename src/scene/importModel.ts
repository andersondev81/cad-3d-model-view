import {
  Box3,
  BufferAttribute,
  BufferGeometry,
  Color,
  ExtrudeGeometry,
  Matrix4,
  Mesh,
  Quaternion,
  Vector3,
  type InterleavedBufferAttribute,
  type Material,
  type Object3D,
} from "three"
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js"
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js"
import { MTLLoader } from "three/examples/jsm/loaders/MTLLoader.js"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js"

let draco: DRACOLoader | null = null
function gltfLoader(): GLTFLoader {
  if (!draco) {
    draco = new DRACOLoader()
    draco.setDecoderPath(`${import.meta.env.BASE_URL}draco/`)
  }
  return new GLTFLoader().setDRACOLoader(draco)
}
import { ThreeMFLoader } from "three/examples/jsm/loaders/3MFLoader.js"
import { SVGLoader } from "three/examples/jsm/loaders/SVGLoader.js"
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js"
import { samplerFor } from "./bakeTexture.ts"

export const ACCEPTED = ".stl,.obj,.mtl,.glb,.gltf,.3mf,.svg,.3dm"

const MODEL_EXTENSIONS = ["stl", "obj", "glb", "gltf", "3mf", "svg", "3dm"]

const SVG_DEPTH = 0.18

const SCENE_SIZE = 2.6

export const DEFAULT_MM_PER_UNIT = 60 / SCENE_SIZE

const MM_PER_FILE_UNIT: Record<string, number> = { glb: 1000, gltf: 1000 }

const WHITE = new Color(1, 1, 1)

type Options = {

  mtl?: File

  materials?: Material[]
}

export type LoadedModel = {
  geometry: BufferGeometry

  mmPerUnit: number

  warnings: string[]
}

export async function loadModelFile(
  file: File,
  options: Options = {}
): Promise<LoadedModel> {

  if (extensionOf(file.name) === "3dm") return loadRhinoFile(file)
  const warnings: string[] = []
  const geometries = await geometriesOf(file, options, warnings)
  return finish(geometries, extensionOf(file.name), warnings)
}

const RHINO_LIBRARY = `${import.meta.env.BASE_URL}rhino3dm/`

async function loadRhinoFile(file: File): Promise<LoadedModel> {
  const { Rhino3dmLoader } = await import("three/examples/jsm/loaders/3DMLoader.js")
  const loader = new Rhino3dmLoader()
  loader.setLibraryPath(RHINO_LIBRARY)
  const buffer = await file.arrayBuffer()
  const root = await new Promise<Object3D>((resolve, reject) => loader.parse(buffer, resolve, reject))
  loader.dispose()

  const warnings: string[] = []
  for (const w of ((root.userData.warnings ?? []) as { message?: string }[]).slice(0, 5)) {
    if (w.message) warnings.push(`3dm: ${w.message}`)
  }
  const layers = (root.userData.layers ?? []) as { name?: string }[]
  const taken = new Map<string, number>()
  const gathered: Gathered[] = []

  root.rotation.x = -Math.PI / 2
  root.updateMatrixWorld(true)
  root.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh || !mesh.geometry) return

    let shown = true
    for (let n: Object3D | null = mesh; n; n = n.parent) if (!n.visible) shown = false
    if (!shown) return
    const attributes = mesh.userData.attributes as { name?: string; layerIndex?: number } | undefined
    const base =
      mesh.name ||
      attributes?.name ||
      (attributes?.layerIndex !== undefined ? layers[attributes.layerIndex]?.name : undefined) ||
      "Part"

    const n = (taken.get(base) ?? 0) + 1
    taken.set(base, n)
    const name = n === 1 ? base : `${base} ${n}`
    const pieces = collect(mesh, warnings)
    if (pieces.length) gathered.push({ name, pieces })
  })
  if (!gathered.length) {
    throw new Error("No meshes in this .3dm — save it from Rhino with render meshes, or export a mesh")
  }
  return assemble(gathered, "3dm", warnings)
}

export type ModelPart = {
  file: File

  name?: string

  color?: Color

  materials?: Material[]
}

export type PartRange = {
  name: string
  start: number
  count: number

  pivot?: [number, number, number]
  rotation?: [number, number, number, number]

  applied?: number[]

  restPivot?: [number, number, number]
  restRotation?: [number, number, number, number]
}

export type Frame = { center: [number, number, number]; fit: number }

type Pivot = { position: Vector3; quaternion: Quaternion }

export function partsOf(geometry: BufferGeometry): PartRange[] | null {
  const parts = geometry.userData.parts as PartRange[] | undefined
  if (!parts?.length) return null
  const last = parts[parts.length - 1]
  const total = geometry.getAttribute("position").count
  return last.start + last.count === total ? parts : null
}

export async function loadModelFiles(parts: ModelPart[]): Promise<LoadedModel> {
  if (parts.length === 0) throw new Error("No parts to load")
  const warnings: string[] = []
  const gathered: Gathered[] = []
  for (const part of parts) {
    const origin: { pivot?: Pivot } = {}
    const pieces = await geometriesOf(part.file, { materials: part.materials }, warnings, origin)
    gathered.push({
      name: part.name ?? part.file.name,
      pieces: part.color ? pieces.map((p) => paint(p, part.color!)) : pieces,
      pivot: origin.pivot,
    })
  }
  return assemble(gathered, extensionOf(parts[0].file.name), warnings)
}

type Gathered = { name: string; pieces: BufferGeometry[]; pivot?: Pivot }

function assemble(parts: Gathered[], extension: string, warnings: string[]): LoadedModel {
  const geometries: BufferGeometry[] = []
  const ranges: PartRange[] = []
  const pivots = new Map<number, Pivot>()
  let start = 0
  for (const part of parts) {
    let count = 0
    for (const piece of part.pieces) {
      count += piece.getAttribute("position").count
      geometries.push(piece)
    }
    ranges.push({ name: part.name, start, count })
    if (part.pivot) pivots.set(ranges.length - 1, part.pivot)
    start += count
  }

  const textured = geometries.some((g) => g.userData.material)
  if (textured) {
    for (const g of geometries) {
      if (!g.getAttribute("uv")) {
        const count = g.getAttribute("position").count
        g.setAttribute("uv", new BufferAttribute(new Float32Array(count * 2), 2))
      }
    }
  }
  const { center, fit, ...loaded } = finish(geometries, extension, warnings)
  if (textured) {
    const materials: Material[] = []
    let offset = 0
    for (const g of geometries) {
      const count = g.getAttribute("position").count
      const material = (g.userData.material as Material | undefined) ?? null
      let index = material ? materials.indexOf(material) : -1
      if (material && index < 0) index = materials.push(material) - 1
      loaded.geometry.addGroup(offset, count, Math.max(index, 0))
      offset += count
    }
    loaded.geometry.userData.materials = materials
  }
  loaded.geometry.userData.frame = {
    center: [center.x, center.y, center.z],
    fit,
  } satisfies Frame

  for (const [i, origin] of pivots) {
    const p = origin.position.clone().sub(center).multiplyScalar(fit)
    const q = origin.quaternion
    ranges[i].pivot = [p.x, p.y, p.z]
    ranges[i].rotation = [q.x, q.y, q.z, q.w]
  }

  const restPosition = loaded.geometry.getAttribute("position").array as Float32Array
  for (const range of ranges) {
    if (!range.pivot) {
      const box = new Box3()
      const v = new Vector3()
      for (let i = range.start; i < range.start + range.count; i++) {
        box.expandByPoint(v.fromArray(restPosition, i * 3))
      }
      range.pivot = box.getCenter(new Vector3()).toArray() as [number, number, number]
    }
    range.restPivot = range.pivot
    range.restRotation = range.rotation ?? [0, 0, 0, 1]
  }
  const restNormal = loaded.geometry.getAttribute("normal")?.array as Float32Array | undefined
  loaded.geometry.userData.rest = {
    position: new Float32Array(restPosition),
    normal: restNormal ? new Float32Array(restNormal) : null,
  }

  loaded.geometry.userData.parts = ranges
  return loaded
}

function paint(geometry: BufferGeometry, color: Color): BufferGeometry {
  geometry.deleteAttribute("color")
  return withColor(geometry, color)
}

async function geometriesOf(
  file: File,
  options: Options,
  warnings: string[],
  pivotOut?: { pivot?: Pivot }
): Promise<BufferGeometry[]> {
  const extension = extensionOf(file.name)
  let geometries: BufferGeometry[]
  switch (extension) {
    case "stl":
      geometries = [withColor(new STLLoader().parse(await file.arrayBuffer()), WHITE)]
      break

    case "obj": {
      const loader = new OBJLoader()
      if (options.mtl) {

        const materials = new MTLLoader().parse(await options.mtl.text(), "")
        materials.preload()
        loader.setMaterials(materials)
      }
      geometries = collect(loader.parse(await file.text()), warnings)
      break
    }

    case "glb":
    case "gltf": {
      const gltf = await gltfLoader().parseAsync(await file.arrayBuffer(), "")
      if (pivotOut) pivotOut.pivot = originOf(gltf.scene) ?? undefined
      const materials = options.materials
      if (materials?.length) {
        let i = 0
        gltf.scene.traverse((node) => {
          const mesh = node as Mesh
          if (!mesh.isMesh) return
          mesh.material = materials[Math.min(i++, materials.length - 1)]
        })
      }
      geometries = collect(gltf.scene, warnings, Boolean(materials?.length))
      break
    }

    case "3mf":
      geometries = collect(
        new ThreeMFLoader().parse(await file.arrayBuffer()),
        warnings
      )
      break

    case "svg":
      geometries = extrudeSVG(await file.text())
      break

    default:
      throw new Error(`Unsupported file type: .${extension}`)
  }

  if (geometries.length === 0) {
    throw new Error(`No mesh found in ${file.name}`)
  }
  return geometries
}

function finish(
  geometries: BufferGeometry[],
  extension: string,
  warnings: string[]
): LoadedModel & { center: Vector3; fit: number } {
  const merged =
    geometries.length === 1
      ? geometries[0]
      : (mergeGeometries(geometries, false) ?? geometries[0])

  const { largest, center, fit } = normalise(merged)
  const perFileUnit = MM_PER_FILE_UNIT[extension] ?? 1

  return {
    center,
    fit,
    geometry: merged,
    mmPerUnit:
      largest > 0 ? (largest * perFileUnit) / SCENE_SIZE : DEFAULT_MM_PER_UNIT,
    warnings: [...new Set(warnings)],
  }
}

export async function loadInFrame(
  file: File,
  frame: Frame | null
): Promise<{ geometry: BufferGeometry; origin: Vector3 }> {
  const warnings: string[] = []
  const found: { pivot?: Pivot } = {}
  const geometries = await geometriesOf(file, {}, warnings, found)
  if (geometries.length === 0) throw new Error(`No mesh found in ${file.name}`)
  const geometry =
    geometries.length === 1
      ? geometries[0]
      : (mergeGeometries(geometries, false) ?? geometries[0])

  let origin: Vector3
  if (frame) {
    const [x, y, z] = frame.center
    geometry.translate(-x, -y, -z)
    geometry.scale(frame.fit, frame.fit, frame.fit)
    origin = found.pivot
      ? found.pivot.position.clone().sub(new Vector3(x, y, z)).multiplyScalar(frame.fit)
      : (geometry.computeBoundingBox(), geometry.boundingBox!.getCenter(new Vector3()))
  } else {
    normalise(geometry)
    origin = new Vector3()
  }
  geometry.translate(-origin.x, -origin.y, -origin.z)
  geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  geometry.computeBoundingSphere()
  return { geometry, origin }
}

export function extensionOf(name: string): string {
  return name.split(".").pop()?.toLowerCase() ?? ""
}

export function pickModelFile(files: File[]): { model: File; mtl?: File } | null {
  const model = files.find((f) => MODEL_EXTENSIONS.includes(extensionOf(f.name)))
  if (!model) return null
  const mtl = files.find((f) => extensionOf(f.name) === "mtl")
  return mtl ? { model, mtl } : { model }
}

function collect(root: Object3D, warnings: string[], textured = false): BufferGeometry[] {
  const out: BufferGeometry[] = []
  root.updateMatrixWorld(true)

  root.traverse((node) => {
    const mesh = node as Mesh
    if (!mesh.isMesh || !mesh.geometry) return

    const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)

    if (!textured) warnings.push(...bakeMaterialColor(geometry, mesh.material))

    const plain = geometry.index ? geometry.toNonIndexed() : geometry
    const clean = new BufferGeometry()
    clean.setAttribute("position", plain.getAttribute("position").clone())
    if (textured) {
      const count = plain.getAttribute("position").count
      clean.setAttribute("color", new BufferAttribute(new Float32Array(count * 3).fill(1), 3))
      const uv = plain.getAttribute("uv")
      const normal = plain.getAttribute("normal")
      if (uv) clean.setAttribute("uv", uv.clone())

      if (normal) clean.setAttribute("normal", normal.clone())
      else clean.computeVertexNormals()
      clean.userData.material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
    } else {
      clean.setAttribute("color", floatColor(plain.getAttribute("color")))
      clean.computeVertexNormals()
    }

    out.push(clean)
    if (plain !== geometry) plain.dispose()
    geometry.dispose()
  })

  return out
}

function bakeMaterialColor(
  geometry: BufferGeometry,
  material: Material | Material[]
): string[] {
  if (geometry.getAttribute("color")) return []

  const count = geometry.getAttribute("position").count
  const colors = new Float32Array(count * 3)
  const index = geometry.getIndex()
  const uv = geometry.getAttribute("uv")
  const warnings: string[] = []
  const sampled = new Color()

  const paint = (vertex: number, color: Color) => {
    colors[vertex * 3] = color.r
    colors[vertex * 3 + 1] = color.g
    colors[vertex * 3 + 2] = color.b
  }

  const fill = (from: number, to: number, source: Material | undefined) => {
    const result = samplerFor(source)

    if (result.kind === "unreadable") {
      warnings.push(result.reason)
    }
    if (result.kind === "none" && hasTexture(source)) {
      warnings.push("texture is not a base colour map")
    }

    const canSample = result.kind === "sampler" && uv
    if (result.kind === "sampler" && !uv) {
      warnings.push("texture found but the mesh has no UVs to sample it with")
    }

    const flat = colorOf(source)
    for (let i = from; i < to; i++) {
      const vertex = index ? index.getX(i) : i
      if (canSample && result.kind === "sampler") {
        result.sample(uv.getX(vertex), uv.getY(vertex), sampled)
        paint(vertex, sampled)
      } else {
        paint(vertex, flat)
      }
    }
  }

  const list = Array.isArray(material) ? material : [material]
  const groups = geometry.groups
  const slots = index ? index.count : count

  if (list.length > 1 && groups.length > 0) {
    for (const group of groups) {
      const end = group.count === Infinity ? slots : group.start + group.count
      fill(group.start, end, list[group.materialIndex ?? 0])
    }
  } else {
    fill(0, slots, list[0])
  }

  geometry.setAttribute("color", new BufferAttribute(colors, 3))
  return [...new Set(warnings)]
}

function hasTexture(material: Material | undefined): boolean {
  const m = material as { map?: unknown } | undefined
  return Boolean(m && "map" in m && m.map)
}

function floatColor(attribute: BufferAttribute | InterleavedBufferAttribute) {
  if (
    attribute instanceof BufferAttribute &&
    attribute.array instanceof Float32Array &&
    attribute.itemSize === 3 &&
    !attribute.normalized
  ) {
    return attribute.clone()
  }

  const colors = new Float32Array(attribute.count * 3)
  for (let i = 0; i < attribute.count; i++) {
    colors[i * 3] = attribute.getX(i)
    colors[i * 3 + 1] = attribute.getY(i)
    colors[i * 3 + 2] = attribute.getZ(i)
  }
  return new BufferAttribute(colors, 3)
}

function colorOf(material: Material | undefined): Color {
  const color = (material as { color?: Color } | undefined)?.color
  return color ?? WHITE
}

function withColor(geometry: BufferGeometry, color: Color): BufferGeometry {
  const plain = geometry.index ? geometry.toNonIndexed() : geometry
  if (plain !== geometry) geometry.dispose()

  const existing = plain.getAttribute("color")
  if (existing) {
    plain.setAttribute("color", floatColor(existing))
    return plain
  }

  const count = plain.getAttribute("position").count
  const colors = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r
    colors[i * 3 + 1] = color.g
    colors[i * 3 + 2] = color.b
  }
  plain.setAttribute("color", new BufferAttribute(colors, 3))
  return plain
}

function extrudeSVG(text: string): BufferGeometry[] {
  const parsed = new SVGLoader().parse(text)
  const out: BufferGeometry[] = []

  let width = 0
  for (const path of parsed.paths) {
    for (const shape of SVGLoader.createShapes(path)) {
      const points = shape.getPoints(4)
      for (const point of points) width = Math.max(width, Math.abs(point.x))
    }
  }
  const depth = Math.max(width * SVG_DEPTH, 1e-3)

  for (const path of parsed.paths) {
    const color = path.color ?? WHITE
    for (const shape of SVGLoader.createShapes(path)) {
      const geometry = new ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: false,
        curveSegments: 12,
      })
      geometry.scale(1, -1, 1)

      const flat = geometry.index ? geometry.toNonIndexed() : geometry
      if (flat !== geometry) geometry.dispose()
      flipWinding(flat)

      const clean = new BufferGeometry()
      clean.setAttribute("position", flat.getAttribute("position").clone())
      clean.computeVertexNormals()
      flat.dispose()

      out.push(withColor(clean, color))
    }
  }

  return out
}

function flipWinding(geometry: BufferGeometry) {
  const position = geometry.getAttribute("position").array as Float32Array
  for (let i = 0; i < position.length; i += 9) {
    for (let k = 0; k < 3; k++) {
      const b = i + 3 + k
      const c = i + 6 + k
      const swap = position[b]
      position[b] = position[c]
      position[c] = swap
    }
  }
}

function normalise(geometry: BufferGeometry): {
  largest: number
  center: Vector3
  fit: number
} {
  geometry.computeBoundingBox()
  const box = geometry.boundingBox ?? new Box3()

  const center = new Vector3()
  box.getCenter(center)
  geometry.translate(-center.x, -center.y, -center.z)

  const size = new Vector3()
  box.getSize(size)
  const largest = Math.max(size.x, size.y, size.z)
  const fit = largest > 0 ? SCENE_SIZE / largest : 1
  if (largest > 0) geometry.scale(fit, fit, fit)

  if (!geometry.getAttribute("normal")) geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return { largest, center, fit }
}

function originOf(root: Object3D): Pivot | null {
  root.updateMatrixWorld(true)
  let found: Object3D | null = null
  root.traverse((o) => {
    if (!found && (o as Mesh).isMesh) found = o
  })
  if (!found) return null
  const mesh = found as Object3D
  if (mesh.matrixWorld.equals(new Matrix4())) return null
  const position = new Vector3()
  const quaternion = new Quaternion()
  mesh.matrixWorld.decompose(position, quaternion, new Vector3())
  return { position, quaternion }
}
