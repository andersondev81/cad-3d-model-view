import { Box3, Matrix4, Vector3, type BufferGeometry, type Material, type Mesh, type Object3D } from "three"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js"
import { PARTS, SCENE_SIZE } from "../config/model.ts"
import { materialFor } from "./materials.ts"

export type PartMesh = {
  geometry: BufferGeometry
  material: Material
  matrix: Matrix4
}

export type LoadedPart = {
  name: string
  meshes: PartMesh[]
  box: Box3
}

export type LoadedModel = {
  parts: LoadedPart[]
  box: Box3
  mmPerUnit: number
}

const MODEL_URL = `${import.meta.env.BASE_URL}model/`
const MM_PER_FILE_UNIT = 1000

let draco: DRACOLoader | null = null

function gltfLoader(): GLTFLoader {
  if (!draco) {
    draco = new DRACOLoader()
    draco.setDecoderPath(`${import.meta.env.BASE_URL}draco/`)
  }
  return new GLTFLoader().setDRACOLoader(draco)
}

function meshesOf(root: Object3D): Mesh[] {
  const out: Mesh[] = []
  root.updateMatrixWorld(true)
  root.traverse((node) => {
    const mesh = node as Mesh
    if (mesh.isMesh && mesh.geometry) out.push(mesh)
  })
  return out
}

export async function loadModel(onProgress?: (done: number, total: number) => void): Promise<LoadedModel> {
  let done = 0
  const loaded = await Promise.all(
    PARTS.map(async (part) => {
      const [gltf, materials] = await Promise.all([
        gltfLoader().loadAsync(MODEL_URL + part.file),
        Promise.all(part.materials.map(materialFor)),
      ])
      const meshes = meshesOf(gltf.scene).map((mesh, i) => ({
        geometry: mesh.geometry,
        material: materials[Math.min(i, materials.length - 1)],
        matrix: mesh.matrixWorld.clone(),
      }))
      onProgress?.(++done, PARTS.length)
      return { name: part.name, meshes }
    })
  )

  const raw = new Box3()
  const partBox = new Box3()
  for (const part of loaded) {
    for (const m of part.meshes) {
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      raw.union(partBox.copy(m.geometry.boundingBox!).applyMatrix4(m.matrix))
    }
  }

  const size = raw.getSize(new Vector3())
  const center = raw.getCenter(new Vector3())
  const largest = Math.max(size.x, size.y, size.z) || 1
  const fit = SCENE_SIZE / largest
  const normalize = new Matrix4().makeScale(fit, fit, fit).multiply(new Matrix4().makeTranslation(-center.x, -center.y, -center.z))

  const parts: LoadedPart[] = loaded.map((part) => {
    const box = new Box3()
    const meshes = part.meshes.map((m) => {
      const matrix = normalize.clone().multiply(m.matrix)
      box.union(new Box3().copy(m.geometry.boundingBox!).applyMatrix4(matrix))
      return { ...m, matrix }
    })
    return { name: part.name, meshes, box }
  })

  const box = new Box3()
  for (const part of parts) box.union(part.box)

  return { parts, box, mmPerUnit: (largest * MM_PER_FILE_UNIT) / SCENE_SIZE }
}
