import { Box3, BufferAttribute, BufferGeometry, Color, DoubleSide, Matrix4, MeshStandardMaterial, Vector3 } from "three"
import type { Material } from "three"
import { SCENE_SIZE } from "../config/model.ts"
import type { LoadedModel, LoadedPart } from "./loadModel.ts"

const OCCT_PATH = `${import.meta.env.BASE_URL}occt/`

export type Tessellation = {

  linearDeflection: number

  angularDeflection: number
}

export const TESSELLATION_PRESETS: { id: string; label: string; title: string; value: Tessellation }[] = [
  { id: "30", label: "30 mm", title: "Coarse — roughly 136k triangles on a 540 mm assembly", value: { linearDeflection: 30, angularDeflection: 0.5 } },
  { id: "8", label: "8 mm", title: "Roughly 495k triangles on a 540 mm assembly", value: { linearDeflection: 8, angularDeflection: 0.26 } },
  { id: "2", label: "2 mm", title: "Fine — over a million triangles on a 540 mm assembly", value: { linearDeflection: 2, angularDeflection: 0.18 } },
  { id: "0.5", label: "0.5 mm", title: "Machining tolerance — only worth it on a small part", value: { linearDeflection: 0.5, angularDeflection: 0.12 } },
]

export const DEFAULT_TESSELLATION = TESSELLATION_PRESETS[0].value

type OcctMesh = {
  name?: string
  color?: [number, number, number]
  attributes: {
    position: { array: ArrayLike<number> }
    normal?: { array: ArrayLike<number> }
  }
  index: { array: ArrayLike<number> }
}

type OcctResult = {
  success: boolean
  root?: { name?: string; meshes?: number[]; children?: unknown[] }
  meshes?: OcctMesh[]
}

type Occt = {
  ReadStepFile: (content: Uint8Array, params: Record<string, unknown> | null) => OcctResult
}

let runtime: Promise<Occt> | null = null

function occt(): Promise<Occt> {
  if (!runtime) {
    runtime = import("occt-import-js").then((mod) => {
      const factory = (mod.default ?? mod) as (options: { locateFile: (name: string) => string }) => Promise<Occt>
      return factory({ locateFile: (name) => OCCT_PATH + name })
    })
  }
  return runtime
}

function materials() {
  const byColour = new Map<string, Material>()
  const neutral = new MeshStandardMaterial({ color: 0xb9bec6, metalness: 0.1, roughness: 0.5, side: DoubleSide })

  return (colour?: [number, number, number]): Material => {
    if (!colour) return neutral
    const hex = new Color(colour[0], colour[1], colour[2]).getHexString()
    let material = byColour.get(hex)
    if (!material) {
      material = new MeshStandardMaterial({
        color: new Color(colour[0], colour[1], colour[2]),
        metalness: 0.1,
        roughness: 0.5,
        side: DoubleSide,
      })
      byColour.set(hex, material)
    }
    return material
  }
}

function geometryOf(mesh: OcctMesh): BufferGeometry {
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(new Float32Array(mesh.attributes.position.array), 3))
  if (mesh.attributes.normal) {
    geometry.setAttribute("normal", new BufferAttribute(new Float32Array(mesh.attributes.normal.array), 3))
  }
  geometry.setIndex(new BufferAttribute(new Uint32Array(mesh.index.array), 1))
  if (!mesh.attributes.normal) geometry.computeVertexNormals()
  geometry.computeBoundingBox()
  return geometry
}

function namer() {
  const taken = new Set<string>()
  return (wanted: string | undefined, index: number): string => {
    const base = wanted?.trim() || `Part ${index + 1}`
    if (!taken.has(base)) {
      taken.add(base)
      return base
    }
    for (let n = 2; ; n++) {
      const candidate = `${base} ${n}`
      if (!taken.has(candidate)) {
        taken.add(candidate)
        return candidate
      }
    }
  }
}

export type StepResult = {
  model: LoadedModel

  triangles: number
  ms: number
}

export async function loadStepFile(file: File, tessellation = DEFAULT_TESSELLATION): Promise<StepResult> {
  const start = performance.now()
  const kernel = await occt()
  const bytes = new Uint8Array(await file.arrayBuffer())

  const result = kernel.ReadStepFile(bytes, {
    linearUnit: "millimeter",
    linearDeflectionType: "absolute_value",
    linearDeflection: tessellation.linearDeflection,
    angularDeflection: tessellation.angularDeflection,
  })

  if (!result.success || !result.meshes?.length) {
    throw new Error("OpenCascade could not read that STEP file, or it contains no solid geometry.")
  }

  const name = namer()
  const materialFor = materials()
  const raw = new Box3()
  const built = result.meshes.map((mesh, i) => {
    const geometry = geometryOf(mesh)
    raw.union(geometry.boundingBox!)
    return { name: name(mesh.name, i), geometry, material: materialFor(mesh.color) }
  })

  const size = raw.getSize(new Vector3())
  const centre = raw.getCenter(new Vector3())
  const largest = Math.max(size.x, size.y, size.z) || 1
  const fit = SCENE_SIZE / largest
  const normalise = new Matrix4()
    .makeScale(fit, fit, fit)
    .multiply(new Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z))

  let triangles = 0
  const parts: LoadedPart[] = built.map((part) => {
    triangles += (part.geometry.getIndex()?.count ?? 0) / 3
    return {
      name: part.name,
      meshes: [{ geometry: part.geometry, material: part.material, matrix: normalise }],
      box: new Box3().copy(part.geometry.boundingBox!).applyMatrix4(normalise),
    }
  })

  const box = new Box3()
  for (const part of parts) box.union(part.box)

  return {
    model: { parts, box, mmPerUnit: largest / SCENE_SIZE },
    triangles,
    ms: performance.now() - start,
  }
}

export const STEP_EXTENSIONS = ["step", "stp"]

export function isStepFile(name: string): boolean {
  const ext = name.split(".").pop()?.toLowerCase() ?? ""
  return STEP_EXTENSIONS.includes(ext)
}
