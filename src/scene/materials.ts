import {
  Color,
  DoubleSide,
  LineBasicMaterial,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  TextureLoader,
  type Material,
  type Texture,
} from "three"
import { MATERIAL_MAPS } from "../config/model.ts"
import { NO_TINT, type Finish } from "../state/viewer.ts"

const TEXTURE_URL = `${import.meta.env.BASE_URL}texture/`

const textureCache = new Map<string, Promise<Texture>>()

function textureFor(file: string, color: boolean): Promise<Texture> {
  let texture = textureCache.get(file)
  if (!texture) {
    texture = new TextureLoader().loadAsync(TEXTURE_URL + file).then((map) => {
      map.flipY = false
      if (color) map.colorSpace = SRGBColorSpace
      map.anisotropy = 8
      return map
    })
    textureCache.set(file, texture)
  }
  return texture
}

const materialCache = new Map<string, Promise<Material>>()

export function materialFor(name: string): Promise<Material> {
  let material = materialCache.get(name)
  if (!material) {
    const maps = MATERIAL_MAPS[name]
    if (!maps) throw new Error(`No textures for material "${name}"`)
    material = Promise.all([
      textureFor(maps.color, true),
      textureFor(maps.metalness, false),
      textureFor(maps.roughness, false),
      textureFor(maps.normal, false),
      maps.emissive ? textureFor(maps.emissive, true) : null,
    ]).then(
      ([map, metalnessMap, roughnessMap, normalMap, emissiveMap]) =>
        new MeshStandardMaterial({
          map,
          metalnessMap,
          roughnessMap,
          normalMap,
          metalness: 1,
          roughness: 1,
          side: DoubleSide,
          ...(emissiveMap ? { emissiveMap, emissive: new Color(1, 1, 1) } : {}),
          ...(maps.alpha ? { transparent: true, alphaTest: 0.05, depthWrite: false } : {}),
        })
    )
    materialCache.set(name, material)
  }
  return material
}

export const FINISHES: { id: Finish; label: string; title: string }[] = [
  { id: "standard", label: "Default", title: "The material as it was authored" },
  { id: "matte", label: "Matte", title: "Matte: no shine, soft reflections" },
  { id: "gloss", label: "Gloss", title: "Gloss: lacquered, with a clear coat" },
]

const finishVariants = new WeakMap<Material, Partial<Record<Finish, Material>>>()

export function materialInFinish(material: Material, finish: Finish): Material {
  if (finish === "standard" || !(material instanceof MeshStandardMaterial)) return material
  let byFinish = finishVariants.get(material)
  if (!byFinish) finishVariants.set(material, (byFinish = {}))
  const cached = byFinish[finish]
  if (cached) return cached
  const made = finish === "matte" ? matte(material) : gloss(material)
  byFinish[finish] = made
  return made
}

function matte(source: MeshStandardMaterial): Material {
  const m = source.clone()
  m.roughnessMap = null
  m.roughness = 0.95
  m.metalness = 0.15
  m.envMapIntensity = 0.6
  m.needsUpdate = true
  return m
}

function gloss(source: MeshStandardMaterial): Material {
  const m = new MeshPhysicalMaterial()
  MeshStandardMaterial.prototype.copy.call(m, source)
  m.roughness = 0.25
  m.clearcoat = 1
  m.clearcoatRoughness = 0.04
  m.envMapIntensity = 1.4
  m.needsUpdate = true
  return m
}

const tintCopies = new Map<string, Material>()

export function tinted(material: Material, part: string, hex: string | undefined): Material {
  if (!hex || hex.toLowerCase() === NO_TINT || !("color" in material)) return material
  const key = `${material.uuid}|${part}`
  let copy = tintCopies.get(key)
  if (!copy) {
    copy = material.clone()
    tintCopies.set(key, copy)
  }
  ;(copy as MeshStandardMaterial).color.set(hex)
  return copy
}

export const NEUTRAL_MATERIAL = new MeshStandardMaterial({
  color: "#9aa0a8",
  roughness: 0.85,
  metalness: 0,
  side: DoubleSide,
})

export const XRAY_SHELL_MATERIAL = new MeshBasicMaterial({
  color: "#cfd6e0",
  transparent: true,
  opacity: 0.03,
  depthWrite: false,
  side: DoubleSide,
})

export const XRAY_LINE_MATERIAL = new LineBasicMaterial({
  color: "#9fb4cc",
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
})

export const WIREFRAME_MATERIAL = new MeshBasicMaterial({
  color: "#8fa6c4",
  wireframe: true,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
  polygonOffsetUnits: -1,
})
