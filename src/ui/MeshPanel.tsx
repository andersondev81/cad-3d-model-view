import { useEffect, useState } from "react"
import { describeMeshes, type MeshInfo } from "../lib/meshInfo.ts"
import { useViewer } from "../state/viewer.ts"
import type { LoadedModel } from "../scene/loadModel.ts"

const num = (n: number | undefined) => (n === undefined ? "—" : n.toLocaleString("en-US"))

export default function MeshPanel({ model }: { model: LoadedModel }) {
  const selected = useViewer((s) => s.selected)
  const [info, setInfo] = useState<MeshInfo | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setInfo(null)
  }, [model, selected])

  const inspect = () => {
    setBusy(true)

    window.setTimeout(() => {
      try {
        const parts = selected ? model.parts.filter((p) => p.name === selected) : model.parts
        setInfo(describeMeshes(parts.flatMap((p) => p.meshes)))
      } finally {
        setBusy(false)
      }
    }, 0)
  }

  return (
    <>
      <dl className="stats">
        <Stat label="Open edges" value={num(info?.openEdges)} emphasis={info ? info.openEdges > 0 : false} />
        <Stat label="Pieces" value={num(info?.pieces)} />
        <Stat label="Welded vertices" value={num(info?.vertices)} />
        <Stat label="Triangles" value={num(info?.triangles)} />
      </dl>

      <button className="export" disabled={busy} onClick={inspect}>
        {busy ? "Walking the mesh…" : selected ? `Inspect ${selected}` : "Inspect the whole model"}
      </button>

      {info && (
        <p className="hint inline">
          {info.openEdges === 0
            ? "Closed: every edge has two faces, so a slicer will take it."
            : `${num(info.openEdges)} open edges — holes a slicer will refuse, and they do not show on screen until the surface is cut open.`}
          {info.pieces > 1 && ` ${num(info.pieces)} disconnected bodies inside ${selected ? "this part" : "the model"}.`}
        </p>
      )}
    </>
  )
}

function Stat({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div className={emphasis ? "stat emphasis" : "stat"}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}
