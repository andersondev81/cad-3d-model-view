import { useEffect } from "react"
import { useThree } from "@react-three/fiber"
import type { Material } from "three"
import { nextFrame, precompile, usePreload } from "../state/preload.ts"
import { CUT_EDGE_Y_MATERIAL, CUT_EDGE_Z_MATERIAL, CUT_INTERIOR_MATERIAL, clippedMaterial } from "../cut/sectionCut.tsx"
import { NEUTRAL_MATERIAL, XRAY_LINE_MATERIAL, XRAY_SHELL_MATERIAL, materialInFinish } from "./materials.ts"
import { edgesOf, primeEdges } from "./edges.ts"
import type { LoadedModel } from "./loadModel.ts"

export default function Warmup({ model }: { model: LoadedModel }) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)

  useEffect(() => {
    const store = usePreload.getState()
    const meshes = model.parts.flatMap((p) => p.meshes)
    if (!meshes.length) {
      store.set("ready", 1)
      return
    }
    let cancelled = false

    void (async () => {
      store.set("edges", 0)
      await nextFrame()
      await primeEdges(
        meshes.map((m) => m.geometry),
        (done) => store.set("edges", done / meshes.length)
      )
      if (cancelled) return

      store.set("shaders", 0)
      await nextFrame()
      const looks: Material[] = []
      for (const material of new Set(meshes.map((m) => m.material))) {
        for (const finish of ["standard", "matte", "gloss"] as const) looks.push(materialInFinish(material, finish))
      }
      looks.push(NEUTRAL_MATERIAL, XRAY_SHELL_MATERIAL)
      const meshMaterials = [...looks, ...looks.map(clippedMaterial), CUT_INTERIOR_MATERIAL, CUT_EDGE_Y_MATERIAL, CUT_EDGE_Z_MATERIAL]
      const lineMaterials = [XRAY_LINE_MATERIAL, clippedMaterial(XRAY_LINE_MATERIAL)]
      const sample = meshes[0].geometry
      await precompile(gl, scene, camera, sample, edgesOf(sample), meshMaterials, lineMaterials)
      if (cancelled) return

      store.set("effects", 0)
      await store.requestEffects()
      if (cancelled) return
      store.set("ready", 1)
    })()

    return () => {
      cancelled = true
    }
  }, [model, gl, scene, camera])

  return null
}
