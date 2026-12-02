import { useDragWindow } from "./useDragWindow.ts"

export type InfoState = "open" | "minimised" | "closed"

export type InfoRow = {
  label: string
  value: string

  warn?: boolean
}

export function InfoRows({ rows }: { rows: InfoRow[] }) {
  return (
    <div className="info-body">
      {rows.map((row) => (
        <div key={row.label} className="info-row">
          <span>{row.label}</span>
          <strong className={row.warn ? "warn" : undefined}>{row.value}</strong>
        </div>
      ))}
    </div>
  )
}

export default function InfoPanel({
  title = "Info",
  rows,
  brief,
  state,
  onState,
}: {
  title?: string
  rows: InfoRow[]

  brief: string
  state: InfoState
  onState: (next: InfoState) => void
}) {
  const drag = useDragWindow()

  if (state === "closed") return null

  return (
    <aside
      ref={drag.ref}
      className={[state === "minimised" && "minimised", drag.detached && "detached", "info"]
        .filter(Boolean)
        .join(" ")}
      style={drag.style}
      aria-label={title}
      data-tour="info"
    >
      <header className="info-bar" title="Drag to move · double-click to dock" {...drag.handlers}>
        <span className="info-title">{title}</span>
        <div className="lights">
          <button
            className="light green"
            title="Open"
            aria-label="Open"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onState("open")}
          />
          <button
            className="light amber"
            title="Minimise"
            aria-label="Minimise"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onState("minimised")}
          />
          <button
            className="light red"
            title="Close"
            aria-label="Close"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onState("closed")}
          />
        </div>
      </header>

      {state === "open" && <InfoRows rows={rows} />}
      {state === "minimised" && <div className="info-brief">{brief}</div>}
    </aside>
  )
}
