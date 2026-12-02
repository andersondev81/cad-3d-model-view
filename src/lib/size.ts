export type Axis = "x" | "y" | "z"

export const AXIS_SHORT: Record<Axis, string> = { x: "W", y: "H", z: "D" }

export function formatSize(mm: number): string {
  return `${mm.toFixed(1)} mm`
}

function niceStep(length: number, maxCount: number): number | null {
  if (!(length > 0) || !(maxCount > 0)) return null
  const rough = length / maxCount
  const decade = Math.pow(10, Math.floor(Math.log10(rough)))
  for (const m of [1, 2, 2.5, 5]) {
    const step = m * decade
    if (length / step <= maxCount) return step
  }
  return 10 * decade
}

export type Tick = { mm: number; major: boolean }

export function rulerTicks(length: number, maxMajor = 4, minorPerMajor = 5): Tick[] {
  const major = niceStep(length, maxMajor)
  if (!major) return []
  const minor = major / minorPerMajor
  const count = Math.floor(length / minor + 1e-9)
  const ticks: Tick[] = []
  for (let i = 0; i <= count; i++) ticks.push({ mm: i * minor, major: i % minorPerMajor === 0 })
  return ticks
}
