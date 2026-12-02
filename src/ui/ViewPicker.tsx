import { useViewer, type FocusStyle } from "../state/viewer.ts"

const STYLES: { id: FocusStyle; label: string; title: string }[] = [
  { id: "xray", label: "X-ray", title: "The other parts as outline edges" },
  { id: "neutral", label: "Neutral", title: "The other parts in plain matte grey" },
  { id: "hide", label: "Isolate", title: "Hide the other parts" },
]

export default function ViewPicker() {
  const focusStyle = useViewer((s) => s.focusStyle)
  const focusAll = useViewer((s) => s.focusAll)
  const selected = useViewer((s) => s.selected)
  const solo = useViewer((s) => s.solo)
  const pick = useViewer((s) => s.pickFocusStyle)

  return (
    <div className="chip-group view-picker" role="radiogroup" aria-label="View">
      <span className={focusAll ? "view-title on" : "view-title"}>View</span>
      {STYLES.map((s) => (
        <button
          key={s.id}
          role="radio"
          aria-checked={s.id === focusStyle}
          className={s.id === focusStyle ? (focusAll ? "active on" : "active") : undefined}
          title={selected || solo ? s.title : `${s.title} — on the whole model; click again to turn it off`}
          onClick={() => pick(s.id)}
        >
          {s.label}
        </button>
      ))}
    </div>
  )
}
