import { TESSELLATION_PRESETS, type Tessellation } from "../scene/loadStep.ts"

export type ImportStatus =
  | { kind: "idle" }
  | { kind: "loading"; name: string }
  | { kind: "done"; name: string; parts: number; triangles: number; ms: number; warnings: string[] }
  | { kind: "error"; message: string }

const num = (n: number) => n.toLocaleString("en-US")

export default function ImportPanel({
  status,
  isStep,
  tessellation,
  onTessellation,
  onPick,
  onReset,
  canReset,
}: {
  status: ImportStatus

  isStep: boolean
  tessellation: Tessellation
  onTessellation: (next: Tessellation) => void

  onPick: () => void
  onReset: () => void
  canReset: boolean
}) {
  const busy = status.kind === "loading"

  return (
    <>
      <p className="hint inline">
        Drop a file anywhere on the model, or use <strong>Open</strong> in the bar. STEP, STL, OBJ (with its .mtl),
        GLB, glTF, 3MF, SVG and Rhino .3dm. Nothing is uploaded — the file is read in the browser.
      </p>

      <div className="row">
        <button className="export" disabled={busy} onClick={onPick}>
          {busy ? `Reading ${status.name}…` : "Open a model"}
        </button>
        {canReset && (
          <button className="export ghost" disabled={busy} onClick={onReset}>
            Back to the MP4/5
          </button>
        )}
      </div>

      {status.kind === "done" && (
        <>
          <dl className="stats">
            <Stat label="File" value={status.name} />
            <Stat label="Parts" value={num(status.parts)} />
            <Stat label="Triangles" value={num(status.triangles)} />
            <Stat label="Read in" value={`${(status.ms / 1000).toFixed(1)} s`} />
          </dl>
          {status.warnings.length > 0 && (
            <p className="hint inline warn">
              {status.warnings.length === 1
                ? status.warnings[0]
                : `${status.warnings.length} things the loader could not read: ${status.warnings.join("; ")}`}
            </p>
          )}
        </>
      )}

      {status.kind === "error" && <p className="hint inline warn">{status.message}</p>}

      <div className={isStep ? "step-tess" : "step-tess off"}>
        <p className="hint inline">
          <strong>STEP tolerance.</strong> A STEP file carries b-rep — parametric surfaces, not triangles — so its
          triangle count is a decision, not a property of the file. This is that decision: how far a triangle may
          stray from the true surface, in millimetres. It is absolute, so what is coarse on an assembly is
          destructive on a small part.
        </p>
        <div className="chip-group inline" role="group" aria-label="Tessellation tolerance">
          {TESSELLATION_PRESETS.map((preset) => {
            const active = preset.value.linearDeflection === tessellation.linearDeflection
            return (
              <button
                key={preset.id}
                className={active ? "active" : undefined}
                aria-pressed={active}
                disabled={busy || !isStep}
                title={preset.title}
                onClick={() => onTessellation(preset.value)}
              >
                {preset.label}
              </button>
            )
          })}
        </div>
        {!isStep && <p className="hint inline">Open a STEP file to use this.</p>}
        {isStep && (
          <p className="hint inline">
            Changing it tessellates the same file again from the b-rep, not from the previous mesh — so every vertex
            stays exactly on the true surface, which is what makes this a better reduction than decimating a fine
            mesh afterwards. It costs another read: on a 35 MB assembly that is most of a minute, almost all of it
            spent parsing rather than tessellating.
          </p>
        )}
      </div>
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
