import { useEffect, useRef, useState } from "react"
import { usePreload } from "../state/preload.ts"
import { useViewer } from "../state/viewer.ts"

const MAX_SHOWS = 3
const HOVER_MS = 450
const LIFE_MS = 9000

export default function FocusHint({ touch }: { touch: boolean }) {
  const ready = usePreload((s) => s.stage) === "ready"
  const hovered = useViewer((s) => s.hovered)
  const solo = useViewer((s) => s.solo)
  const [shown, setShown] = useState(false)
  const shows = useRef(0)
  const learned = useRef(false)

  useEffect(() => {
    if (solo) learned.current = true
  }, [solo])

  useEffect(() => {
    if (!hovered) {
      setShown(false)
      return
    }
    if (!ready || learned.current || shows.current >= MAX_SHOWS) return

    const open = window.setTimeout(() => setShown(true), HOVER_MS)
    return () => window.clearTimeout(open)
  }, [ready, hovered])

  useEffect(() => {
    if (!shown) return
    shows.current += 1
    const life = window.setTimeout(() => setShown(false), LIFE_MS)
    return () => window.clearTimeout(life)
  }, [shown])

  if (!shown) return null

  return (
    <div className="focus-hint" role="status">
      <span className="focus-hint-glyph" aria-hidden>
        <span className="focus-hint-ping" />
        <span className="focus-hint-ping" />
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 11.5V5a1.5 1.5 0 0 1 3 0v6" />
          <path d="M12 10.5V9a1.5 1.5 0 0 1 3 0v2" />
          <path d="M15 11.5V10a1.5 1.5 0 0 1 3 0v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-4.3-2.4l-2-3.3a1.5 1.5 0 0 1 2.5-1.7l1.3 2" />
        </svg>
      </span>
      <span className="focus-hint-text">
        {touch ? "Double-tap to focus this part" : "Double-click to focus this part"}
      </span>
    </div>
  )
}
