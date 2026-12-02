import { labelOf, useViewer } from "../state/viewer.ts"
import { FINISHES } from "../scene/materials.ts"

export default function PartBar({ part }: { part: string }) {
  const layers = useViewer((s) => s.layers)
  const finish = useViewer((s) => s.finishes[part] ?? "standard")
  const sizeShown = useViewer((s) => s.sizeShown)
  const setFinish = useViewer((s) => s.setFinish)
  const toggleSize = useViewer((s) => s.toggleSize)
  const label = labelOf(layers, part)

  return (
    <div className="part-bar" role="toolbar" aria-label={label}>
      <span className="part-label" title={label}>
        {label}
      </span>
      <span className="part-divider" aria-hidden />
      <div role="radiogroup" aria-label="Material" style={{ display: "contents" }}>
        {FINISHES.map((f) => (
          <button
            key={f.id}
            role="radio"
            aria-checked={f.id === finish}
            className={f.id === finish ? "active" : undefined}
            title={f.title}
            onClick={() => setFinish(part, f.id)}
          >
            <span className={`finish-dot ${f.id}`} aria-hidden />
            <span>{f.label}</span>
          </button>
        ))}
      </div>


      <span className="part-divider" aria-hidden />
      <button
        className={sizeShown ? "active" : undefined}
        aria-pressed={sizeShown}
        title="Show or hide this part's size, with its bounding box and ruler"
        onClick={toggleSize}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M3 7h18v10H3zM7 7v3M11 7v4M15 7v3M19 7v4" />
        </svg>
        <span>Size</span>
      </button>
    </div>
  )
}
