import { useState } from "react"
import { describeMeshes, type MeshInfo } from "../lib/meshInfo.ts"
import type { LoadedModel } from "../scene/loadModel.ts"

const num = (n: number | undefined) => (n === undefined ? "—" : n.toLocaleString("en-US"))

export default function MeshPanel({ model }: { model: LoadedModel }) {
  const [info, setInfo] = useState<MeshInfo | null>(null)
  return (
    <>
      <dl className="stats">
        <Stat label="Triangles" value={num(info?.triangles)} />
        <Stat label="Welded vertices" value={num(info?.vertices)} />
        <Stat label="Open edges" value={num(info?.openEdges)} emphasis={info ? info.openEdges > 0 : false} />
        <Stat label="Pieces" value={num(info?.pieces)} />
      </dl>
      <button className="export" onClick={() => setInfo(describeMeshes(model.parts.flatMap((p) => p.meshes)))}>
        Inspect mesh
      </button>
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
