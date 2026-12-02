import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { HexColorInput, HexColorPicker } from "react-colorful"

type Props = {
  title: string
  color: string
  x: number
  y: number
  onChange: (hex: string) => void
  onClose: () => void
  children?: React.ReactNode
}

const INSET = 8

function clamp(x: number, y: number, width: number, height: number) {
  const maxX = Math.max(INSET, window.innerWidth - width - INSET)
  const maxY = Math.max(INSET, window.innerHeight - height - INSET)
  return {
    x: Math.min(Math.max(x, INSET), maxX),
    y: Math.min(Math.max(y, INSET), maxY),
  }
}

export default function ColorPickerPanel({ title, color, x, y, onChange, onClose, children }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number | null; dx: number; dy: number }>({ id: null, dx: 0, dy: 0 })
  const [pos, setPos] = useState({ x, y })
  const [dragging, setDragging] = useState(false)

  useLayoutEffect(() => {
    const rect = panel.current?.getBoundingClientRect()
    setPos(clamp(x, y, rect?.width ?? 0, rect?.height ?? 0))
  }, [x, y])

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (target && panel.current?.contains(target)) return
      onClose()
    }
    const armed = window.setTimeout(() => document.addEventListener("pointerdown", onPointerDown), 0)
    return () => {
      window.clearTimeout(armed)
      document.removeEventListener("pointerdown", onPointerDown)
    }
  }, [onClose])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    const onResize = () => {
      const rect = panel.current?.getBoundingClientRect()
      if (!rect) return
      setPos((p) => clamp(p.x, p.y, rect.width, rect.height))
    }
    window.addEventListener("keydown", onKey)
    window.addEventListener("resize", onResize)
    return () => {
      window.removeEventListener("keydown", onKey)
      window.removeEventListener("resize", onResize)
    }
  }, [onClose])

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = panel.current?.getBoundingClientRect()
    if (!rect) return
    drag.current = { id: e.pointerId, dx: e.clientX - rect.left, dy: e.clientY - rect.top }
    setDragging(true)
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current.id !== e.pointerId) return
    const rect = panel.current?.getBoundingClientRect()
    setPos(clamp(e.clientX - drag.current.dx, e.clientY - drag.current.dy, rect?.width ?? 0, rect?.height ?? 0))
  }

  const onUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current.id !== e.pointerId) return
    drag.current.id = null
    setDragging(false)
    e.currentTarget.releasePointerCapture(e.pointerId)
  }

  return createPortal(
    <div ref={panel} className="picker-panel" style={{ left: pos.x, top: pos.y }} role="dialog" aria-label={title}>
      <div
        className={dragging ? "picker-handle grabbing" : "picker-handle"}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        aria-hidden
      >
        <svg viewBox="0 0 24 24" fill="currentColor">
          <circle cx="9" cy="5" r="1.4" />
          <circle cx="15" cy="5" r="1.4" />
          <circle cx="9" cy="12" r="1.4" />
          <circle cx="15" cy="12" r="1.4" />
          <circle cx="9" cy="19" r="1.4" />
          <circle cx="15" cy="19" r="1.4" />
        </svg>
      </div>
      <div className="picker-head">
        <span className="picker-title">{title}</span>
        <div className="lights">
          <button className="light red" title="Close" aria-label="Close" onClick={onClose} />
        </div>
      </div>
      <HexColorPicker color={color} onChange={onChange} />
      <div className="picker-foot">
        <span className="picker-chip" style={{ background: color }} />
        <HexColorInput className="picker-hex" color={color} onChange={onChange} prefixed />
      </div>
      {children}
    </div>,
    document.body
  )
}
