export function toSRGB(value: number): number {
  const c = Math.min(1, Math.max(0, value))
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
}

export function hexOf(r: number, g: number, b: number): string {
  const byte = (v: number) =>
    Math.round(toSRGB(v) * 255)
      .toString(16)
      .padStart(2, "0")
  return `#${byte(r)}${byte(g)}${byte(b)}`
}

export function fromSRGB(value: number): number {
  const c = Math.min(1, Math.max(0, value))
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
}
