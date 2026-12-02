import { useEffect } from "react"
import { useThree } from "@react-three/fiber"
import { create } from "zustand"
import {
  BackSide,
  DoubleSide,
  MeshBasicMaterial,
  Plane,
  Vector3,
  type Box3,
  type BufferGeometry,
  type Camera,
  type Material,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three"

export const cutPlaneY = new Plane(new Vector3(0, -1, 0), 0)
const edgePlaneY = new Plane(new Vector3(0, 1, 0), 0)
export const cutPlaneZ = new Plane(new Vector3(0, 0, -1), 0)
const edgePlaneZ = new Plane(new Vector3(0, 0, 1), 0)

export const CUT_PLANES = [cutPlaneY, cutPlaneZ]

const EDGE_RATIO = 0.0008
const START_RATIO = 0.01

type Bounds = { min: [number, number, number]; max: [number, number, number] }

type CutState = {
  bounds: Bounds | null
  y: number
  yMax: number
  z: number
  zMax: number
  setBounds: (bounds: Bounds | null) => void
  setY: (y: number) => void
  setZ: (z: number) => void
}

let edgeY = 0
let edgeZ = 0

function placeY(y: number) {
  cutPlaneY.constant = y
  edgePlaneY.constant = -(y - edgeY)
}

function placeZ(z: number) {
  cutPlaneZ.constant = z
  edgePlaneZ.constant = -(z - edgeZ)
}

export const useCut = create<CutState>((set) => ({
  bounds: null,
  y: 0,
  yMax: 0,
  z: 0,
  zMax: 0,
  setBounds: (bounds) => {
    if (!bounds) {
      set({ bounds: null })
      return
    }
    const largest = Math.max(
      bounds.max[0] - bounds.min[0],
      bounds.max[1] - bounds.min[1],
      bounds.max[2] - bounds.min[2],
      1e-3
    )
    edgeY = edgeZ = largest * EDGE_RATIO
    const y = bounds.max[1] + largest * START_RATIO
    const z = bounds.max[2] + largest * START_RATIO
    placeY(y)
    placeZ(z)
    set({ bounds, y, yMax: y, z, zMax: z })
  },
  setY: (y) => {
    placeY(y)
    set({ y })
  },
  setZ: (z) => {
    placeZ(z)
    set({ z })
  },
}))

export function useCutting(): boolean {
  return useCut((s) => !!s.bounds && (s.y < s.bounds.max[1] || s.z < s.bounds.max[2]))
}

export const CUT_INTERIOR_MATERIAL = new MeshBasicMaterial({
  color: "#3b4350",
  side: BackSide,
  clippingPlanes: CUT_PLANES,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
})

const edgeMaterial = (planes: Plane[]) =>
  new MeshBasicMaterial({
    color: "#c403ff",
    side: DoubleSide,
    clippingPlanes: planes,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })

export const CUT_EDGE_Y_MATERIAL = edgeMaterial([cutPlaneY, edgePlaneY, cutPlaneZ])
export const CUT_EDGE_Z_MATERIAL = edgeMaterial([cutPlaneZ, edgePlaneZ, cutPlaneY])

const clippedCopies = new WeakMap<Material, Material>()

export function clippedMaterial(material: Material): Material {
  let copy = clippedCopies.get(material)
  if (!copy) {
    copy = material.clone()
    copy.clippingPlanes = CUT_PLANES
    copy.side = DoubleSide
    clippedCopies.set(material, copy)
  }
  const from = (material as { color?: { getHex(): number } }).color
  const to = (copy as { color?: { setHex(hex: number): void } }).color
  if (from && to) to.setHex(from.getHex())
  return copy
}

const passSaved = new Map<Material, { planes: Plane[] | null; side: Material["side"] }>()

export function clipPass(
  this: Object3D,
  _renderer: WebGLRenderer,
  scene: Scene,
  _camera: Camera,
  _geometry: BufferGeometry,
  material: Material
) {
  if (!this.userData?.passCut || scene.overrideMaterial !== material) return
  passSaved.set(material, { planes: material.clippingPlanes, side: material.side })
  material.clippingPlanes = CUT_PLANES
  material.side = DoubleSide
}

export function unclipPass(
  this: Object3D,
  _renderer: WebGLRenderer,
  _scene: Scene,
  _camera: Camera,
  _geometry: BufferGeometry,
  material: Material
) {
  const saved = passSaved.get(material)
  if (!saved) return
  material.clippingPlanes = saved.planes
  material.side = saved.side
  passSaved.delete(material)
}

export function SectionClip({ box }: { box: Box3 }) {
  const gl = useThree((s) => s.gl)
  const setBounds = useCut((s) => s.setBounds)

  useEffect(() => {
    const before = gl.localClippingEnabled
    gl.localClippingEnabled = true
    return () => {
      gl.localClippingEnabled = before
    }
  }, [gl])

  useEffect(() => {
    setBounds({ min: box.min.toArray(), max: box.max.toArray() })
    return () => setBounds(null)
  }, [box, setBounds])

  return null
}

export function CutSliders() {
  const bounds = useCut((s) => s.bounds)
  const y = useCut((s) => s.y)
  const yMax = useCut((s) => s.yMax)
  const z = useCut((s) => s.z)
  const zMax = useCut((s) => s.zMax)
  const setY = useCut((s) => s.setY)
  const setZ = useCut((s) => s.setZ)
  if (!bounds) return null
  const stepY = Math.max((yMax - bounds.min[1]) / 200, 0.001)
  const stepZ = Math.max((zMax - bounds.min[2]) / 200, 0.001)
  return (
    <>
      <div className="cut-slider vertical" title="Drag down to cut the model from the top">
        <span aria-hidden>Y</span>
        <input
          type="range"
          min={bounds.min[1]}
          max={yMax}
          step={stepY}
          value={y}
          aria-label="Reveal Y"
          onChange={(e) => setY(parseFloat(e.target.value))}
        />
      </div>
      <div className="cut-slider horizontal" title="Drag to cut the model from the nose back">
        <span aria-hidden>Z</span>
        <input
          type="range"
          min={bounds.min[2]}
          max={zMax}
          step={stepZ}
          value={z}
          aria-label="Reveal Z"
          onChange={(e) => setZ(parseFloat(e.target.value))}
        />
      </div>
    </>
  )
}
