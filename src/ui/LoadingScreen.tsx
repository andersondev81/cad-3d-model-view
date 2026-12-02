import { useEffect, useState } from "react"
import { stageLabel, usePreload } from "../state/preload.ts"

export default function LoadingScreen({ error }: { error: string | null }) {
  const stage = usePreload((s) => s.stage)
  const progress = usePreload((s) => s.progress)
  const ready = stage === "ready" && !error
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (!ready) {
      setGone(false)
      return
    }
    const t = window.setTimeout(() => setGone(true), 450)
    return () => window.clearTimeout(t)
  }, [ready])

  if (gone) return null

  return (
    <div className={ready ? "load-screen done" : "load-screen"} role="status" aria-live="polite">
      <div className="load-card">
        <span className="load-title">Preview Lab</span>
        {error ? (
          <span className="load-stage">Couldn't load the model — {error}</span>
        ) : (
          <>
            <div className="load-bar" aria-hidden>
              <div className="load-fill" style={{ transform: `scaleX(${progress})` }} />
            </div>
            <span className="load-stage">
              {stageLabel(stage)}… {Math.round(progress * 100)}%
            </span>
          </>
        )}
      </div>
    </div>
  )
}
