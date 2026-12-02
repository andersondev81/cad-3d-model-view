import { useState } from "react"
import { DEFAULT_WIRE_COLOR, useViewer, type FocusStyle } from "../state/viewer.ts"
import ColorPickerPanel from "./ColorPickerPanel.tsx"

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
  const wireframe = useViewer((s) => s.wireframe)
  const wireColor = useViewer((s) => s.wireColor)
  const toggleWireframe = useViewer((s) => s.toggleWireframe)
  const setWireColor = useViewer((s) => s.setWireColor)
  const [picking, setPicking] = useState<{ x: number; y: number } | null>(null)

  return (
    <div className="chip-group view-picker" aria-label="View" data-tour="view">
      <span className={focusAll ? "view-title on" : "view-title"}>View</span>

      <div role="radiogroup" aria-label="Focus style" style={{ display: "contents" }}>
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

      <button
        className={wireframe ? "active" : undefined}
        aria-pressed={wireframe}
        title="Draw the triangles over the surface, to see what the geometry actually is"
        onClick={toggleWireframe}
      >
        Wire
      </button>

      <button
        className="wire-swatch-button"
        title="Wireframe colour — pick one that reads against this surface"
        aria-label="Wireframe colour"

        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect()
          setPicking({ x: rect.left - 110, y: rect.top - 280 })
        }}
      >
        <span className="wire-swatch" style={{ background: wireColor }} aria-hidden />
      </button>

      {picking && (
        <ColorPickerPanel
          title="Wireframe"
          color={wireColor}
          x={picking.x}
          y={picking.y}
          onChange={setWireColor}
          onClose={() => setPicking(null)}
        >
          <div className="layer-finishes">
            <button className="layer-color-reset" onClick={() => setWireColor(DEFAULT_WIRE_COLOR)}>
              Reset
            </button>
          </div>
        </ColorPickerPanel>
      )}
    </div>
  )
}
