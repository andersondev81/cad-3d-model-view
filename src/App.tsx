import { useCallback, useEffect, useState } from "react"
import { MODEL, PART_CAMERAS } from "./config/model.ts"
import { labelOf, useViewer, type Backdrop } from "./state/viewer.ts"
import { usePreload } from "./state/preload.ts"
import { useMediaQuery } from "./hooks/useMediaQuery.ts"
import { loadModel, type LoadedModel } from "./scene/loadModel.ts"
import Viewport from "./scene/Viewport.tsx"
import { CutSliders } from "./cut/sectionCut.tsx"
import { flyTo, frameBox, refitHome } from "./camera/camera.ts"
import CameraControls from "./camera/CameraControls.tsx"
import Group from "./ui/Group.tsx"
import LayersPanel from "./ui/LayersPanel.tsx"
import MeshPanel from "./ui/MeshPanel.tsx"
import PartBar from "./ui/PartBar.tsx"
import ViewPicker from "./ui/ViewPicker.tsx"
import LoadingScreen from "./ui/LoadingScreen.tsx"
import ReviewPanel from "./review/ReviewPanel.tsx"

const PHONE = "(max-width: 760px)"
const CLOSE_UP_FREE = { top: 64, right: 0, bottom: 72, left: 0 }
const CLOSE_UP_ANGLE = { phi: Math.PI / 2 - 0.3, theta: Math.PI / 4, margin: 1.3 }

const BACKDROPS: [Backdrop, string][] = [
  ["dark", "Dark"],
  ["studio", "Studio"],
]

export default function App() {
  const [model, setModel] = useState<LoadedModel | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openGroup, setOpenGroup] = useState("Layers")
  const [panelMin, setPanelMin] = useState(false)
  const phone = useMediaQuery(PHONE)

  const selected = useViewer((s) => s.selected)
  const layers = useViewer((s) => s.layers)
  const backdrop = useViewer((s) => s.backdrop)
  const setBackdrop = useViewer((s) => s.setBackdrop)
  const select = useViewer((s) => s.select)
  const setSolo = useViewer((s) => s.setSolo)

  useEffect(() => {
    let cancelled = false
    const preload = usePreload.getState()
    preload.set("fetch", 0)
    loadModel((done, total) => preload.set("fetch", done / total))
      .then((loaded) => !cancelled && setModel(loaded))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      cancelled = true
    }
  }, [])

  const focusPart = useCallback(
    (name: string) => {
      select(name)
      setSolo(name)
      const shot = PART_CAMERAS[name]
      if (shot && "position" in shot) {
        flyTo(shot)
        return
      }
      const part = model?.parts.find((p) => p.name === name)
      if (!part) return
      const angle = shot ?? CLOSE_UP_ANGLE
      frameBox({
        min: part.box.min.toArray(),
        max: part.box.max.toArray(),
        phi: angle.phi,
        theta: angle.theta,
        margin: angle.margin ?? 1.3,
        free: CLOSE_UP_FREE,
      })
    },
    [model, select, setSolo]
  )

  useEffect(() => {
    const t = window.setTimeout(refitHome, 300)
    return () => window.clearTimeout(t)
  }, [panelMin, phone])

  useEffect(() => {
    let t = 0
    const onResize = () => {
      window.clearTimeout(t)
      t = window.setTimeout(refitHome, 200)
    }
    window.addEventListener("resize", onResize)
    return () => {
      window.removeEventListener("resize", onResize)
      window.clearTimeout(t)
    }
  }, [])

  useEffect(() => {
    if (!phone) return
    if (selected) {
      setPanelMin(false)
      setOpenGroup("Review")
    } else {
      setOpenGroup((current) => (current === "Review" ? "Layers" : current))
    }
  }, [phone, selected])

  const group = (title: string) => ({
    open: openGroup === title,
    onToggle: () => setOpenGroup((current) => (current === title ? "" : title)),
  })

  const review = selected ? (
    <ReviewPanel model={MODEL.id} part={selected} label={labelOf(layers, selected)} onClose={() => select(null)} />
  ) : null

  return (
    <div className="app">
      <main className={["viewport", backdrop === "studio" && "studio", selected && "part-on"].filter(Boolean).join(" ")}>
        {model && <Viewport model={model} onFocusPart={focusPart} />}
        <LoadingScreen error={error} />

        {!phone && review}

        <header className="appbar">
          <span />
          <h2 className="model-name">{MODEL.title}</h2>
          <div className="bar-right">
            <div className="chip-group in-bar" role="group" aria-label="Background">
              {BACKDROPS.map(([id, label]) => (
                <button
                  key={id}
                  className={id === backdrop ? "active" : undefined}
                  aria-pressed={id === backdrop}
                  onClick={() => setBackdrop(id)}
                >
                  <span className={`backdrop-dot ${id}`} aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </div>
        </header>

        {selected ? (
          <PartBar part={selected} />
        ) : (
          <div className="hint">Click a part to select it · double-click for a close-up · drag the sliders to cut it open.</div>
        )}
        {model && <CutSliders />}
        <ViewPicker />
        <CameraControls />
      </main>

      <aside className={panelMin && phone ? "panel min" : "panel"}>
        {phone && (
          <button className="panel-handle" aria-expanded={!panelMin} onClick={() => setPanelMin((v) => !v)}>
            <span className="panel-grip" aria-hidden />
            {panelMin ? "Show panel" : "Hide panel"}
          </button>
        )}

        <header className="brand">
          <h1>Preview Lab</h1>
          <p>
            An interactive 3D model viewer: explore every part, change its finish, and cut it open to see inside,
            rendered live in the browser.
          </p>
        </header>

        {phone && review && (
          <Group title="Review" {...group("Review")}>
            {review}
          </Group>
        )}

        <Group
          title="Layers"
          {...group("Layers")}
          info={
            <p>
              Click a part on the model or in the list to select it; double-click it on the model for a close-up. The
              eye hides a part, the lock keeps it from being selected. Double-click a name to rename it.
            </p>
          }
        >
          {model && <LayersPanel parts={model.parts.map((p) => p.name)} />}
        </Group>

        <Group
          title="Mesh"
          {...group("Mesh")}
          info={
            <p>
              Open edges are holes: a slicer refuses them and a boolean produces nonsense around them, and neither
              shows on screen until the surface is cut open. The walk is linear in the mesh, so it runs when asked
              rather than on every change.
            </p>
          }
        >
          {model && <MeshPanel model={model} />}
        </Group>
      </aside>
    </div>
  )
}
