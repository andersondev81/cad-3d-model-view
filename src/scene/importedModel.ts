import { Box3, BufferAttribute, BufferGeometry, Matrix4, MeshStandardMaterial } from "three"
import {
  ACCEPTED as MESH_ACCEPTED,
  loadModelFile,
  partsOf,
  type LoadedModel as ImportedGeometry,
} from "./importModel.ts"
import type { LoadedModel, LoadedPart, PartMesh } from "./loadModel.ts"

const NEUTRAL = 0xb9bec6

function materialFor(hasColor: boolean) {
  return new MeshStandardMaterial({
    color: hasColor ? 0xffffff : NEUTRAL,
    vertexColors: hasColor,
    metalness: 0.08,
    roughness: 0.52,
  })
}

function sliceGeometry(source: BufferGeometry, start: number, count: number): BufferGeometry {
  const out = new BufferGeometry()

  for (const name of ["position", "normal", "color", "uv"]) {
    const attribute = source.getAttribute(name)
    if (!attribute) continue

    const items = attribute.itemSize
    const values = new Float32Array(count * items)
    for (let i = 0; i < count; i++) {
      const v = start + i
      values[i * items] = attribute.getX(v)
      if (items > 1) values[i * items + 1] = attribute.getY(v)
      if (items > 2) values[i * items + 2] = attribute.getZ(v)
      if (items > 3) values[i * items + 3] = attribute.getW(v)
    }
    out.setAttribute(name, new BufferAttribute(values, items))
  }

  if (!out.getAttribute("normal")) out.computeVertexNormals()
  out.computeBoundingBox()
  return out
}

function uniqueName(taken: Set<string>, wanted: string): string {
  const base = wanted.trim() || "Part"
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

function toViewerModel(loaded: ImportedGeometry, fallbackName: string): LoadedModel {
  const { geometry, mmPerUnit } = loaded
  const hasColor = Boolean(geometry.getAttribute("color"))
  const material = materialFor(hasColor)
  const identity = new Matrix4()
  const ranges = partsOf(geometry)
  const taken = new Set<string>()

  const parts: LoadedPart[] = (
    ranges ?? [{ name: fallbackName, start: 0, count: geometry.getAttribute("position").count }]
  ).map((range) => {
    const sliced = ranges ? sliceGeometry(geometry, range.start, range.count) : geometry
    if (!sliced.boundingBox) sliced.computeBoundingBox()
    const mesh: PartMesh = { geometry: sliced, material, matrix: identity }
    return {
      name: uniqueName(taken, range.name),
      meshes: [mesh],
      box: new Box3().copy(sliced.boundingBox!),
    }
  })

  if (ranges) geometry.dispose()

  const box = new Box3()
  for (const part of parts) box.union(part.box)

  return { parts, box, mmPerUnit }
}

export function baseName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, "") || fileName
}

export type ImportResult = {
  model: LoadedModel

  warnings: string[]
  ms: number
}

export async function importModelFile(file: File, mtl?: File): Promise<ImportResult> {
  const start = performance.now()
  const loaded = await loadModelFile(file, mtl ? { mtl } : {})
  const model = toViewerModel(loaded, baseName(file.name))
  return { model, warnings: loaded.warnings, ms: performance.now() - start }
}

export { pickModelFile } from "./importModel.ts"

export const ACCEPTED = `${MESH_ACCEPTED},.step,.stp`
