import { useCallback, useEffect, useLayoutEffect, useState } from "react"
import { createPortal } from "react-dom"

const SEEN_KEY = "preview-lab.tour.seen"

export type Step = {
  target: string
  title: string
  body: string

  group?: string
}

export const STEPS: Step[] = [
  {
    target: "open",
    title: "Open your own file",
    body: "STEP, Rhino .3dm, STL, OBJ, GLB, glTF, 3MF or SVG — or drop one anywhere on the model. It is read in the browser; nothing is uploaded.",
  },
  {
    target: "info",
    title: "The numbers, live",
    body: "Parts, triangles, vertices and size. Select a part and it shows that part instead, with its share of the model — the figure that says whether it is worth reducing.",
  },
  {
    target: "import",
    title: "Formats, and the STEP tolerance",
    body: "Eight formats. STEP is the one that behaves differently: it carries parametric surfaces, not triangles, so its triangle count is your decision. The tolerance sets how far a triangle may stray from the true surface — tighter means more triangles, and it re-reads the file from scratch each time.",
    group: "Open a model",
  },
  {
    target: "layers",
    title: "Every part the file carried",
    body: "Hide, lock, rename or tint each one. A STEP assembly arrives with its real component names; a single-solid STL arrives as one part, because that is all it has.",
    group: "Layers",
  },
  {
    target: "optimise",
    title: "Reduce to a triangle budget",
    body: "Pick the scope first — the whole model, or just the part you have selected, leaving the rest untouched as a reference. Then a target: the chips are fractions of whatever is in scope, so they always mean something. Reduce, compare, and Restore if you went too far. Every run starts from the model as loaded, so changing the target never compounds the last result.",
    group: "Optimise",
  },
  {
    target: "optimise",
    title: "What the result tells you",
    body: "Before, after, and how long it took — measured, never estimated. Underneath, which algorithm handled each mesh: edge collapse keeps textures, clustering does not, and anything too small to reduce is left whole. Grey parts are the ones that went through clustering.",
    group: "Optimise",
  },
  {
    target: "view",
    title: "See what the reduction cost",
    body: "Wire draws the triangles over the surface, in any colour you pick. X-ray, Neutral and Isolate change how the rest of the model reads while you work on one part.",
  },
]

export function tourSeen(): boolean {
  try {
    return window.localStorage.getItem(SEEN_KEY) === "1"
  } catch {

    return false
  }
}

function markSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, "1")
  } catch {

  }
}

type Spot = { top: number; left: number; width: number; height: number }

const GAP = 12

const BUBBLE = { width: 320, height: 232 }

export default function Tour({
  onOpenGroup,
  onDone,
}: {
  onOpenGroup: (group: string) => void
  onDone: () => void
}) {
  const [index, setIndex] = useState(0)
  const [spot, setSpot] = useState<Spot | null>(null)
  const [remember, setRemember] = useState(true)
  const step = STEPS[index]

  const finish = useCallback(() => {
    if (remember) markSeen()
    onDone()
  }, [onDone, remember])

  useLayoutEffect(() => {
    if (step.group) onOpenGroup(step.group)
  }, [step, onOpenGroup])

  useLayoutEffect(() => {
    let frame = 0

    const measure = () => {
      const node = document.querySelector(`[data-tour="${step.target}"]`)
      if (!node) {
        setSpot(null)
        return
      }

      node.scrollIntoView({ block: "nearest" })
      setSpot(node.getBoundingClientRect().toJSON() as Spot)
    }

    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(measure)
    })

    window.addEventListener("resize", measure)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener("resize", measure)
    }
  }, [step])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish()
      if (e.key === "ArrowRight") setIndex((i) => Math.min(STEPS.length - 1, i + 1))
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1))
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [finish])

  const last = index === STEPS.length - 1

  const place = () => {
    if (!spot) return { left: 24, top: 80 }
    const below = spot.top + spot.height + GAP
    const above = spot.top - BUBBLE.height - GAP
    const top = below + BUBBLE.height < window.innerHeight ? below : Math.max(GAP, above)
    const left = Math.min(
      Math.max(GAP, spot.left + spot.width / 2 - BUBBLE.width / 2),
      window.innerWidth - BUBBLE.width - GAP
    )
    return { left, top }
  }

  return createPortal(
    <div className="tour" role="dialog" aria-label="Tour">
      <button className="tour-scrim" aria-label="Skip the tour" onClick={finish} />

      {spot && (
        <div
          className="tour-ring"
          style={{ top: spot.top - 4, left: spot.left - 4, width: spot.width + 8, height: spot.height + 8 }}
          aria-hidden
        />
      )}

      <div className="tour-bubble" style={{ ...place(), width: BUBBLE.width }}>
        <span className="tour-count">
          {index + 1} / {STEPS.length}
        </span>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <label className="tour-remember">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span>Don't show this again</span>
        </label>

        <div className="tour-actions">
          <button className="tour-skip" onClick={finish}>
            Skip
          </button>
          <span className="tour-spacer" />
          {index > 0 && (
            <button className="tour-back" onClick={() => setIndex((i) => i - 1)}>
              Back
            </button>
          )}
          <button className="tour-next" onClick={() => (last ? finish() : setIndex((i) => i + 1))}>
            {last ? "Done" : "Next"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
