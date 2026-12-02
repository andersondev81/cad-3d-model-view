import { useEffect, useMemo, useState } from "react"
import { DEFAULT_CREASE_DEGREES } from "../lib/optimise.ts"

export type OptimiseStats = {
  before: number
  after: number
  ms: number
  attempts: number
  methods: { kept: number; "edge-collapse": number; cluster: number }
  keptWhole: number

  scope: string | null
} | null

type Scope = "part" | "model"

const FRACTIONS = [0.5, 0.25, 0.1, 0.05]

const num = (n: number) => n.toLocaleString("en-US")

function niceRound(value: number): number {
  if (value <= 0) return 0
  const decade = Math.pow(10, Math.floor(Math.log10(value)))
  const scaled = value / decade
  const step = scaled >= 5 ? 5 : scaled >= 2 ? 2 : 1
  return step * decade
}

const compact = (n: number) =>
  n >= 1000 ? `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, "")}k` : String(n)

export default function OptimisePanel({
  triangles,
  selected,
  selectedTriangles,
  stats,
  busy,
  progress,
  reduced,
  onRun,
  onRestore,
}: {
  triangles: number
  selected: string | null
  selectedTriangles: number
  stats: OptimiseStats
  busy: boolean
  progress: number
  reduced: boolean
  onRun: (target: number, creaseDegrees: number, only: string | null) => void
  onRestore: () => void
}) {
  const [scope, setScope] = useState<Scope>("part")
  const [crease, setCrease] = useState(DEFAULT_CREASE_DEGREES)
  const [target, setTarget] = useState("")

  const effective: Scope = selected ? scope : "model"
  const inScope = effective === "part" ? selectedTriangles : triangles

  const presets = useMemo(() => {
    const out: number[] = []
    for (const fraction of FRACTIONS) {
      const value = niceRound(inScope * fraction)
      if (value >= 50 && value < inScope && !out.includes(value)) out.push(value)
    }
    return out
  }, [inScope])

  useEffect(() => {
    setTarget(String(presets[1] ?? presets[0] ?? Math.max(50, Math.round(inScope / 4))))
  }, [presets, inScope])

  const parsed = Number(target.replace(/[^\d]/g, ""))
  const valid = Number.isFinite(parsed) && parsed >= 4

  const current = effective === "part" ? selected : null
  const shown = stats && reduced && stats.scope === current ? stats : null

  return (
    <>
      <div className="chip-group inline" role="group" aria-label="Scope">
        <button
          className={effective === "part" ? "active" : undefined}
          aria-pressed={effective === "part"}
          disabled={busy || !selected}
          title={selected ? `Reduce only ${selected}` : "Select a part on the model first"}
          onClick={() => setScope("part")}
        >
          {selected ? "Selected part" : "No selection"}
        </button>
        <button
          className={effective === "model" ? "active" : undefined}
          aria-pressed={effective === "model"}
          disabled={busy}
          onClick={() => setScope("model")}
        >
          Whole model
        </button>
      </div>

      <p className="hint inline">
        {effective === "part" ? selected : "Whole model"} · {num(inScope)} triangles
      </p>

      <p className="hint inline scope-note">
        This measures what a budget costs, it does not replace a retopology. The production mesh still comes out of
        Blender, ZBrush or the CAD tool that made it — what you get here is the target to aim at, and what reaching it
        does to the surface.
      </p>

      <div className="chip-group inline">
        {presets.map((n) => (
          <button
            key={n}
            className={parsed === n ? "active" : undefined}
            aria-pressed={parsed === n}
            disabled={busy}
            title={`${((n / Math.max(1, inScope)) * 100).toFixed(0)}% of what is in scope — ${num(n)} triangles`}
            onClick={() => setTarget(String(n))}
          >
            {compact(n)}
          </button>
        ))}
      </div>

      <label className="field">
        <span>Target triangles</span>
        <input
          type="text"
          inputMode="numeric"
          value={target}
          disabled={busy}
          onChange={(e) => setTarget(e.target.value)}
        />
      </label>

      <label className="field">
        <span>Auto smooth {crease}°</span>
        <input
          type="range"
          min={0}
          max={180}
          step={5}
          value={crease}
          disabled={busy}
          onChange={(e) => setCrease(Number(e.target.value))}
        />
      </label>

      <div className="row">
        <button
          className="export"
          disabled={busy || !valid}
          onClick={() => onRun(parsed, crease, effective === "part" ? selected : null)}
        >
          {busy ? "Reducing…" : "Reduce"}
        </button>
        {reduced && (
          <button className="export ghost" disabled={busy} onClick={onRestore}>
            Restore
          </button>
        )}
      </div>

      {busy && (
        <div className="reduce-progress">
          <div className="load-bar" aria-hidden>
            <div className="load-fill" style={{ transform: `scaleX(${progress})` }} />
          </div>
          <span>{Math.round(progress * 100)}%</span>
        </div>
      )}

      {shown && (
        <>
          <dl className="stats">
            <Stat label="Before" value={num(shown.before)} />
            <Stat label="After" value={num(shown.after)} />
            <Stat label="Kept" value={`${((shown.after / Math.max(1, shown.before)) * 100).toFixed(1)}%`} />
            <Stat label="Took" value={`${(shown.ms / 1000).toFixed(1)} s`} />
          </dl>
          <dl className="stats">
            <Stat label="Edge collapse" value={num(shown.methods["edge-collapse"])} />
            <Stat label="Clustered" value={num(shown.methods.cluster)} />
            <Stat label="Kept whole" value={num(shown.methods.kept)} />
            <Stat label="Passes" value={num(shown.attempts)} />
          </dl>
          {shown.methods.cluster > 0 && (
            <p className="hint inline">
              {shown.methods.cluster === 1 ? "One mesh was" : `${num(shown.methods.cluster)} meshes were`} too heavy
              for edge collapse and went through clustering, which averages each cell but splits it where faces
              turn more than 50°, so edges and thin walls survive. Across a UV seam that average still lands between
              two charts, so a texture can smear there.
            </p>
          )}
        </>
      )}
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
