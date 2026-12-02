import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { MODEL, PART_CAMERAS } from "./config/model.ts"
import { labelOf, useViewer, type Backdrop } from "./state/viewer.ts"
import { usePreload } from "./state/preload.ts"
import { useMediaQuery } from "./hooks/useMediaQuery.ts"
import { loadModel, type LoadedModel } from "./scene/loadModel.ts"
import { ACCEPTED, importModelFile, pickModelFile } from "./scene/importedModel.ts"
import { DEFAULT_TESSELLATION, isStepFile, loadStepFile, type Tessellation } from "./scene/loadStep.ts"
import { countTriangles, decimateModel, disposeModel } from "./lib/optimise.ts"
import Viewport from "./scene/Viewport.tsx"
import { CutSliders } from "./cut/sectionCut.tsx"
import { flyTo, frameBox, refitHome } from "./camera/camera.ts"
import CameraControls from "./camera/CameraControls.tsx"
import Group from "./ui/Group.tsx"
import LayersPanel from "./ui/LayersPanel.tsx"
import MeshPanel from "./ui/MeshPanel.tsx"
import PartBar from "./ui/PartBar.tsx"
import ViewPicker from "./ui/ViewPicker.tsx"
import FocusHint from "./ui/FocusHint.tsx"
import LoadingScreen from "./ui/LoadingScreen.tsx"
import ReviewPanel from "./review/ReviewPanel.tsx"
import ImportPanel, { type ImportStatus } from "./ui/ImportPanel.tsx"
import OptimisePanel, { type OptimiseStats } from "./ui/OptimisePanel.tsx"
import InfoPanel, { InfoRows, type InfoState } from "./ui/InfoPanel.tsx"
import Tour, { tourSeen } from "./ui/Tour.tsx"
import { briefOf, infoRows, statsOf } from "./lib/modelStats.ts"

const PHONE = "(max-width: 760px)"
const CLOSE_UP_FREE = { top: 64, right: 0, bottom: 72, left: 0 }
const CLOSE_UP_ANGLE = { phi: Math.PI / 2 - 0.3, theta: Math.PI / 4, margin: 1.3 }

const BACKDROPS: [Backdrop, string][] = [
  ["dark", "Dark"],
  ["studio", "Studio"],
  ["blueprint", "Blueprint"],
]

export default function App() {

  const [base, setBase] = useState<LoadedModel | null>(null)

  const [model, setModel] = useState<LoadedModel | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [openGroup, setOpenGroup] = useState("Layers")
  const [panelMin, setPanelMin] = useState(false)
  const [imported, setImported] = useState<string | null>(null)
  const [importStatus, setImportStatus] = useState<ImportStatus>({ kind: "idle" })
  const [optimiseStats, setOptimiseStats] = useState<OptimiseStats>(null)
  const [reduceProgress, setReduceProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)

  const [generation, setGeneration] = useState(0)

  const [stepFile, setStepFile] = useState<File | null>(null)
  const [tessellation, setTessellation] = useState<Tessellation>(DEFAULT_TESSELLATION)
  const [infoState, setInfoState] = useState<InfoState>("open")

  const [tour, setTour] = useState(() => !tourSeen())

  const picker = useRef<HTMLInputElement>(null)
  const phone = useMediaQuery(PHONE)

  const selected = useViewer((s) => s.selected)
  const layers = useViewer((s) => s.layers)
  const backdrop = useViewer((s) => s.backdrop)
  const hovered = useViewer((s) => s.hovered)
  const setBackdrop = useViewer((s) => s.setBackdrop)
  const select = useViewer((s) => s.select)
  const setSolo = useViewer((s) => s.setSolo)
  const setLayers = useViewer((s) => s.setLayers)


  const resetForNewModel = useCallback(() => {
    select(null)
    setSolo(null)
    setLayers({})
    setOptimiseStats(null)
    window.setTimeout(refitHome, 120)
  }, [select, setSolo, setLayers])

  const loadOriginal = useCallback(() => {
    const preload = usePreload.getState()
    preload.set("fetch", 0)
    return loadModel((done, total) => preload.set("fetch", done / total))
  }, [])

  useEffect(() => {
    let cancelled = false
    loadOriginal()
      .then((loaded) => {
        if (cancelled) return
        setBase(loaded)
        setModel(loaded)
        setGeneration((n) => n + 1)
      })
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
    return () => {
      cancelled = true
    }
  }, [loadOriginal])

  const showReduced = useCallback(
    (next: LoadedModel | null) => {
      setModel((current) => {

        if (current && current !== base) disposeModel(current, base)
        return next ?? base
      })
    },
    [base]
  )

  const reportImportError = useCallback((error: unknown) => {
    setImportStatus({ kind: "error", message: error instanceof Error ? error.message : String(error) })
    setOpenGroup("Open a model")
  }, [])

  const adopt = useCallback(
    (loaded: LoadedModel, name: string | null) => {
      showReduced(null)
      setBase(loaded)
      setModel(loaded)
      setImported(name)
      setGeneration((n) => n + 1)
      resetForNewModel()
    },
    [resetForNewModel, showReduced]
  )

  const openStep = useCallback(
    async (file: File, tess: Tessellation) => {
      setBusy(true)
      setImportStatus({ kind: "loading", name: file.name })
      try {
        const { model: loaded, triangles, ms } = await loadStepFile(file, tess)
        adopt(loaded, file.name)
        setStepFile(file)
        setImportStatus({
          kind: "done",
          name: file.name,
          parts: loaded.parts.length,
          triangles,
          ms,
          warnings: [],
        })
        setOpenGroup("Optimise")
      } catch (e: unknown) {
        reportImportError(e)
      } finally {
        setBusy(false)
      }
    },
    [adopt, reportImportError]
  )

  const onFiles = useCallback(
    async (files: File[]) => {

      const step = files.find((f) => isStepFile(f.name))
      if (step) {
        await openStep(step, tessellation)
        return
      }

      const picked = pickModelFile(files)
      if (!picked) {
        reportImportError(new Error("No model there — expected STEP, STL, OBJ, GLB, glTF, 3MF, SVG or .3dm."))
        return
      }
      setBusy(true)
      setImportStatus({ kind: "loading", name: picked.model.name })
      try {
        const { model: loaded, warnings, ms } = await importModelFile(picked.model, picked.mtl)
        adopt(loaded, picked.model.name)
        setStepFile(null)
        setImportStatus({
          kind: "done",
          name: picked.model.name,
          parts: loaded.parts.length,
          triangles: countTriangles(loaded),
          ms,
          warnings,
        })
        setOpenGroup("Optimise")
      } catch (e: unknown) {
        reportImportError(e)
      } finally {
        setBusy(false)
      }
    },
    [adopt, openStep, reportImportError, tessellation]
  )

  const onTessellation = useCallback(
    (next: Tessellation) => {
      setTessellation(next)
      if (stepFile) void openStep(stepFile, next)
    },
    [openStep, stepFile]
  )

  const backToOriginal = useCallback(async () => {
    setBusy(true)
    try {
      const loaded = await loadOriginal()
      adopt(loaded, null)
      setStepFile(null)
      setImportStatus({ kind: "idle" })
    } catch (e: unknown) {
      reportImportError(e)
    } finally {
      setBusy(false)
    }
  }, [adopt, loadOriginal, reportImportError])

  const runOptimise = useCallback(
    (target: number, creaseDegrees: number, only: string | null) => {
      if (!base) return
      setBusy(true)
      setReduceProgress(0)

      void (async () => {
        try {
          const result = await decimateModel(base, target, creaseDegrees, only, setReduceProgress)
          showReduced(result.model === base ? null : result.model)
          setOptimiseStats({
            before: result.before,
            after: result.after,
            ms: result.ms,
            attempts: result.attempts,
            methods: result.methods,
            keptWhole: result.keptWhole,
            scope: only,
          })
        } finally {
          setBusy(false)
          setReduceProgress(0)
        }
      })()
    },
    [base, showReduced]
  )

  const focusPart = useCallback(
    (name: string) => {
      select(name)
      setSolo(name)

      const shot = imported ? undefined : PART_CAMERAS[name]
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
    [imported, model, select, setSolo]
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
    setInfoState((current) => (current === "closed" ? current : selected ? "minimised" : "open"))
  }, [selected])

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

  const reviewFor = (embedded: boolean) =>
    selected ? (
      <ReviewPanel
        model={imported ?? MODEL.id}
        part={selected}
        label={labelOf(layers, selected)}
        onClose={() => select(null)}
        embedded={embedded}
      />
    ) : null

  const title = imported ?? MODEL.title
  const reduced = Boolean(model && base && model !== base)

  const stats = useMemo(() => (model ? statsOf(model) : null), [model])

  return (
    <div className="app">
      <input
        ref={picker}
        type="file"
        accept={ACCEPTED}
        multiple
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          if (files.length) void onFiles(files)

          e.target.value = ""
        }}
      />

      <main
        className={["viewport", backdrop !== "dark" && backdrop, selected && "part-on", hovered && "over-part", dragging && "dropping"]
          .filter(Boolean)
          .join(" ")}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          const files = Array.from(e.dataTransfer.files ?? [])
          if (files.length) void onFiles(files)
        }}
      >
        {model && <Viewport model={model} generation={generation} onFocusPart={focusPart} />}
        <LoadingScreen error={error} />

        {!phone && (
          <div className="left-stack">
            {stats && (
              <InfoPanel
                rows={infoRows(stats, selected)}
                brief={briefOf(stats, selected)}
                state={infoState}
                onState={setInfoState}
              />
            )}
            {reviewFor(false)}
          </div>
        )}

        <header className="appbar">
          <div className="chip-group in-bar open-slot">
            <button
              className="bar-open"
              data-tour="open"
              disabled={busy}
              title="Open a STEP, STL, OBJ, GLB, glTF, 3MF, SVG or Rhino .3dm file"
              onClick={() => {

                setOpenGroup("Open a model")
                picker.current?.click()
              }}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden
              >
                <path d="M12 16V4M7 9l5-5 5 5M4 17v2a1 1 0 001 1h14a1 1 0 001-1v-2" />
              </svg>
              <span>{busy ? "Reading…" : "Open"}</span>
            </button>
          </div>
          <h2 className="model-name">{title}</h2>
          <div className="bar-right">
            {infoState === "closed" && !phone && (
              <div className="chip-group in-bar">
                <button title="Show the mesh numbers again" onClick={() => setInfoState("open")}>
                  Info
                </button>
              </div>
            )}
            {!phone && (
              <div className="chip-group in-bar">
                <button title="Walk through the panels again" onClick={() => setTour(true)}>
                  Tour
                </button>
              </div>
            )}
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

        {dragging && <div className="drop-hint">Drop the model to open it</div>}

        {model && !tour && !dragging && <FocusHint touch={phone} />}

        {tour && model && !phone && (
          <Tour onOpenGroup={setOpenGroup} onDone={() => setTour(false)} />
        )}

        {selected ? (
          <PartBar part={selected} />
        ) : (
          <div className="hint">
            Click a part to select it · double-click for a close-up · drag the sliders to cut it open · drop your own
            model anywhere.
          </div>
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
            An interactive 3D model viewer: open your own CAD file, explore every part, change its finish, cut it
            open to see inside, and reduce it to a triangle budget — all in the browser.
          </p>
        </header>

        {phone && selected && (
          <Group title="Review" {...group("Review")}>
            {reviewFor(true)}
          </Group>
        )}

        {phone && stats && (
          <Group
            title="Info"
            {...group("Info")}
            info={<p>The counts for the whole model, or for the selected part with its share of the total.</p>}
          >
            <InfoRows rows={infoRows(stats, selected)} />
          </Group>
        )}

        <Group
          title="Open a model"
          tourId="import"
          {...group("Open a model")}
          info={
            <>
              <p>
                The file is parsed in the browser and never leaves the machine. A file that carries parts keeps them
                — they show up in Layers; a single-solid STL arrives as one part, because that is all the file has.
              </p>
              <p>
                <strong>STEP</strong> carries b-rep — parametric surfaces, not triangles — so its triangle count is a
                decision rather than a property of the file. The tolerance is that decision: how far a triangle may
                stray from the true surface. Changing it tessellates the file again from the b-rep, so every vertex
                stays exactly on the real surface, which beats decimating a fine mesh afterwards.
              </p>
              <p>
                The value is absolute millimetres, not a ratio of the model, because this OpenCascade build ignores

                0.05, while absolute moved from 81k at 60 mm to 1.1M at 2 mm. So what is coarse on an assembly is
                destructive on a small part. Reading a 35 MB file costs most of a minute either way — almost all of
                it parsing, not tessellating.
              </p>
            </>
          }
        >
          <ImportPanel
            status={importStatus}
            isStep={Boolean(stepFile)}
            tessellation={tessellation}
            onTessellation={onTessellation}
            onPick={() => picker.current?.click()}
            onReset={() => void backToOriginal()}
            canReset={Boolean(imported)}
          />
        </Group>

        <Group
          title="Optimise"
          tourId="optimise"
          {...group("Optimise")}
          info={
            <>
              <p>
                A triangle budget for whatever is in scope, always computed from the model as loaded — so changing
                the target does not compound the error of the previous run. On the whole model the budget is shared
                between the parts in proportion to what each already has.
              </p>
              <p>
                Two algorithms, chosen per mesh by size. Under 40k triangles, <strong>edge collapse</strong> removes
                the cheapest edge first and carries UVs, normals and tangents through, so a textured part comes back
                textured. Above that its scan is quadratic, and{" "}
                <strong>clustering</strong> takes over: one linear pass over a grid, averaging every vertex that
                lands in the same cell. UVs and vertex colours ride through that average, so a textured part keeps
                its texture. A cell does not merge blindly: vertices whose faces point more than 50° apart stay
                separate, so a chamfer keeps its two sides and a thin wall keeps its two skins instead of collapsing
                into one. Faces that invert are caught and flipped back; left alone they shade black and read as
                holes.
              </p>
              <p>
                A mesh under 600 triangles is left whole. No algorithm reduces a 200-triangle gasket without erasing
                it, and on a 134-part assembly the small parts hold a few percent of the triangles while making up
                most of the count.
              </p>
              <p>
                <strong>Auto smooth</strong> re-derives normals, splitting a vertex where its faces meet at more than
                the angle. Below it the surface reads smooth, above it an edge stays an edge: 0° is fully faceted,
                180° averages every face at a vertex and melts chamfers into the flats they meet.
              </p>
            </>
          }
        >
          {model && (
            <OptimisePanel
              triangles={base ? countTriangles(base) : 0}
              selected={selected}
              selectedTriangles={
                selected && base
                  ? countTriangles({
                      ...base,
                      parts: base.parts.filter((p) => p.name === selected),
                    })
                  : 0
              }
              stats={optimiseStats}
              busy={busy}
              progress={reduceProgress}
              reduced={reduced}
              onRun={runOptimise}
              onRestore={() => showReduced(null)}
            />
          )}
        </Group>

        <Group
          title="Layers"
          tourId="layers"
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
