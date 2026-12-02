import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"

export default function InfoTip({ children, label = "About this" }: { children: React.ReactNode; label?: string }) {
  const [hover, setHoverNow] = useState(false)
  const leave = useRef(0)
  const setHover = (v: boolean) => {
    window.clearTimeout(leave.current)
    if (v) setHoverNow(true)
    else leave.current = window.setTimeout(() => setHoverNow(false), 140)
  }
  const [pinned, setPinned] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const bubble = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<{ x: number; y: number; above: boolean } | null>(null)
  const open = hover || pinned

  useLayoutEffect(() => {
    if (!open || !button.current) return
    const place = () => {
      const b = button.current!.getBoundingClientRect()
      const w = bubble.current?.offsetWidth ?? 280
      const h = bubble.current?.offsetHeight ?? 120
      const x = Math.min(Math.max(8, b.left + b.width / 2 - w / 2), window.innerWidth - w - 8)
      const below = b.bottom + 8
      const above = below + h > window.innerHeight - 8
      setAt({ x, y: above ? b.top - 8 - h : below, above })
    }
    place()
    window.addEventListener("resize", place)
    window.addEventListener("scroll", place, true)
    return () => {
      window.removeEventListener("resize", place)
      window.removeEventListener("scroll", place, true)
    }
  }, [open])

  useEffect(() => {
    if (!pinned) return
    const away = (e: PointerEvent) => {
      const t = e.target as Node
      if (!button.current?.contains(t) && !bubble.current?.contains(t)) setPinned(false)
    }
    const key = (e: KeyboardEvent) => e.key === "Escape" && setPinned(false)
    window.addEventListener("pointerdown", away)
    window.addEventListener("keydown", key)
    return () => {
      window.removeEventListener("pointerdown", away)
      window.removeEventListener("keydown", key)
    }
  }, [pinned])

  return (
    <>
      <button
        ref={button}
        type="button"
        className={open ? "info-tip open" : "info-tip"}
        aria-label={label}
        aria-expanded={open}
        onPointerEnter={() => setHover(true)}
        onPointerLeave={() => setHover(false)}
        onFocus={() => setHover(true)}
        onBlur={() => setHover(false)}
        onClick={(e) => {
          e.stopPropagation()
          setPinned((p) => !p)
        }}
        onKeyDown={(e) => e.stopPropagation()}
      >
        i
      </button>
      {open &&
        createPortal(
          <div
            ref={bubble}
            role="tooltip"
            className="info-tip-bubble"
            style={at ? { left: at.x, top: at.y } : { visibility: "hidden", left: 0, top: 0 }}
            onPointerEnter={() => setHover(true)}
            onPointerLeave={() => setHover(false)}
          >
            {children}
          </div>,
          document.body
        )}
    </>
  )
}
