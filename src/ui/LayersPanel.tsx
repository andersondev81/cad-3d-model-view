import { useEffect, useRef, useState } from "react"
import { NO_TINT, labelOf, layerOf, useViewer } from "../state/viewer.ts"
import { FINISHES } from "../scene/materials.ts"
import ColorPickerPanel from "./ColorPickerPanel.tsx"

export default function LayersPanel({ parts }: { parts: string[] }) {
  const layers = useViewer((s) => s.layers)
  const selected = useViewer((s) => s.selected)
  const finishes = useViewer((s) => s.finishes)
  const tints = useViewer((s) => s.tints)
  const select = useViewer((s) => s.select)
  const setLayer = useViewer((s) => s.setLayer)
  const setLayers = useViewer((s) => s.setLayers)
  const setFinish = useViewer((s) => s.setFinish)
  const setTint = useViewer((s) => s.setTint)
  const [editing, setEditing] = useState<{ name: string; at: { x: number; y: number } } | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)

  const editingName = editing?.name
  useEffect(() => {
    if (!editingName) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element
      if (target.closest?.(".picker-panel")) return
      const row = target.closest?.("[data-layer]")
      if (row?.getAttribute("data-layer") !== editingName) setEditing(null)
    }
    window.addEventListener("pointerdown", onDown)
    return () => window.removeEventListener("pointerdown", onDown)
  }, [editingName])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return
      if (e.key === "Escape" && !editingName) select(null)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [select, editingName])

  const allVisible = parts.every((name) => layerOf(layers, name).visible)

  return (
    <div className="layers">
      <div className="layers-head">
        <span className="note">{parts.length} parts</span>
        <button
          className="layer-icon"
          title={allVisible ? "Hide all" : "Show all"}
          aria-label={allVisible ? "Hide all" : "Show all"}
          onClick={() =>
            setLayers(Object.fromEntries(parts.map((name) => [name, { ...layerOf(layers, name), visible: !allVisible }])))
          }
        >
          <EyeIcon open={allVisible} />
        </button>
      </div>

      <ul className="layer-list">
        {parts.map((name) => {
          const layer = layerOf(layers, name)
          const finish = finishes[name] ?? "standard"
          const tint = tints[name] ?? NO_TINT
          const isOpen = editingName === name
          return (
            <li key={name} data-layer={name} className={name === selected ? "layer selected" : "layer"}>
              <div className="layer-row">
                {renaming === name ? (
                  <RenameField
                    initial={labelOf(layers, name)}
                    original={name}
                    onDone={(label) => {
                      setRenaming(null)
                      if (label !== null) setLayer(name, { label: label && label !== name ? label : undefined })
                    }}
                  />
                ) : (
                  <button
                    className="layer-name"
                    aria-disabled={layer.locked || !layer.visible}
                    aria-pressed={name === selected}
                    title="Double-click to rename"
                    onClick={() => {
                      if (!layer.locked && layer.visible) select(name)
                    }}
                    onDoubleClick={() => setRenaming(name)}
                  >
                    {labelOf(layers, name)}
                  </button>
                )}
                {finish !== "standard" && (
                  <span
                    className={`layer-finish ${finish}`}
                    title={FINISHES.find((f) => f.id === finish)?.label}
                    aria-label={`Finish: ${FINISHES.find((f) => f.id === finish)?.label}`}
                  >
                    {finish === "matte" ? "M" : "G"}
                  </span>
                )}
                <span className="layer-swatches">
                  <button
                    className={isOpen ? "layer-swatch open" : "layer-swatch"}
                    style={{ background: tint }}
                    title="Tint this part (white: its textures as they are)"
                    aria-label={`Change the colour of ${name}`}
                    aria-expanded={isOpen}
                    onClick={(e) => {
                      if (isOpen) {
                        setEditing(null)
                        return
                      }
                      const r = e.currentTarget.getBoundingClientRect()
                      setEditing({ name, at: { x: r.left - 252, y: r.top - 24 } })
                    }}
                  />
                </span>
                <button
                  className={layer.visible ? "layer-icon" : "layer-icon off"}
                  aria-pressed={!layer.visible}
                  title={layer.visible ? "Hide" : "Show"}
                  aria-label={`${layer.visible ? "Hide" : "Show"} ${name}`}
                  onClick={() => setLayer(name, { visible: !layer.visible })}
                >
                  <EyeIcon open={layer.visible} />
                </button>
                <button
                  className={layer.locked ? "layer-icon on" : "layer-icon"}
                  aria-pressed={layer.locked}
                  title={layer.locked ? "Unlock" : "Lock"}
                  aria-label={`${layer.locked ? "Unlock" : "Lock"} ${name}`}
                  onClick={() => setLayer(name, { locked: !layer.locked })}
                >
                  <LockIcon locked={layer.locked} />
                </button>
              </div>

              {isOpen && editing && (
                <ColorPickerPanel
                  title={labelOf(layers, name)}
                  color={tint}
                  x={editing.at.x}
                  y={editing.at.y}
                  onChange={(hex) => setTint(name, hex)}
                  onClose={() => setEditing(null)}
                >
                  <div className="layer-finishes" role="radiogroup" aria-label="Finish">
                    {FINISHES.map((f) => (
                      <button
                        key={f.id}
                        role="radio"
                        aria-checked={f.id === finish}
                        className={f.id === finish ? "active" : undefined}
                        title={f.title}
                        onClick={() => setFinish(name, f.id)}
                      >
                        <span className={`finish-dot ${f.id}`} aria-hidden />
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <button className="layer-color-reset" onClick={() => setTint(name, NO_TINT)}>
                    Original colours
                  </button>
                </ColorPickerPanel>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function RenameField({
  initial,
  original,
  onDone,
}: {
  initial: string
  original: string
  onDone: (label: string | null) => void
}) {
  const [value, setValue] = useState(initial)
  const done = useRef(false)
  const finish = (label: string | null) => {
    if (done.current) return
    done.current = true
    onDone(label)
  }
  return (
    <input
      className="layer-rename"
      value={value}
      autoFocus
      onFocus={(e) => e.currentTarget.select()}
      placeholder={original}
      aria-label={`Rename ${original}`}
      maxLength={40}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(value.trim())}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === "Enter") finish(value.trim())
        if (e.key === "Escape") finish(null)
      }}
    />
  )
}

function EyeIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {!open && <path d="M3 3l18 18" />}
    </svg>
  )
}

function LockIcon({ locked }: { locked: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d={locked ? "M8 11V7a4 4 0 0 1 8 0v4" : "M8 11V7a4 4 0 0 1 7.7-1.5"} />
    </svg>
  )
}
