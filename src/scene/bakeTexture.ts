import {
  ClampToEdgeWrapping,
  Color,
  SRGBColorSpace,
  type Material,
  type Texture,
} from "three"
import { fromSRGB } from "./color.ts"

export type Sampler = (u: number, v: number, out: Color) => void

export type SamplerResult =
  | { kind: "none" }
  | { kind: "unreadable"; reason: string }
  | { kind: "sampler"; sample: Sampler }

const cache = new WeakMap<object, ImageData | null>()

export function samplerFor(material: Material | undefined): SamplerResult {
  const texture = (material as { map?: Texture | null } | undefined)?.map
  if (!texture) return { kind: "none" }

  const image = texture.image as
    | (CanvasImageSource & { width?: number; height?: number })
    | null
  if (!image) return { kind: "unreadable", reason: "texture has no image data" }

  if (!image.width || !image.height) {
    return {
      kind: "unreadable",
      reason: "compressed texture (KTX2 or Basis) — no pixels to read",
    }
  }

  const pixels = decode(image)
  if (!pixels) {
    return { kind: "unreadable", reason: "texture could not be drawn to a canvas" }
  }

  const { width, height, data } = pixels
  const tint = (material as { color?: Color }).color ?? new Color(1, 1, 1)

  const encoded = texture.colorSpace === SRGBColorSpace

  const repeatU = texture.repeat?.x ?? 1
  const repeatV = texture.repeat?.y ?? 1
  const offsetU = texture.offset?.x ?? 0
  const offsetV = texture.offset?.y ?? 0
  const clampU = texture.wrapS === ClampToEdgeWrapping
  const clampV = texture.wrapT === ClampToEdgeWrapping

  const flipY = texture.flipY

  return {
    kind: "sampler",
    sample: (u, v, out) => {
      let s = u * repeatU + offsetU
      let t = v * repeatV + offsetV
      s = clampU ? clamp01(s) : wrap01(s)
      t = clampV ? clamp01(t) : wrap01(t)

      const x = Math.min(width - 1, Math.floor(s * width))
      const row = flipY ? 1 - t : t
      const y = Math.min(height - 1, Math.floor(row * height))

      const i = (y * width + x) * 4
      const r = data[i] / 255
      const g = data[i + 1] / 255
      const b = data[i + 2] / 255

      out.setRGB(
        (encoded ? fromSRGB(r) : r) * tint.r,
        (encoded ? fromSRGB(g) : g) * tint.g,
        (encoded ? fromSRGB(b) : b) * tint.b
      )
    },
  }
}

function decode(
  image: CanvasImageSource & { width?: number; height?: number }
): ImageData | null {
  const cached = cache.get(image as object)
  if (cached !== undefined) return cached

  let pixels: ImageData | null = null
  try {
    const width = image.width as number
    const height = image.height as number
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height

    const context = canvas.getContext("2d", { willReadFrequently: true })
    if (context) {
      context.drawImage(image, 0, 0)
      pixels = context.getImageData(0, 0, width, height)
    }
  } catch {

    pixels = null
  }

  cache.set(image as object, pixels)
  return pixels
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const wrap01 = (v: number) => {
  const w = v % 1
  return w < 0 ? w + 1 : w
}
