import { useRef } from "react"
import type { ThreeEvent } from "@react-three/fiber"
import type { Group, Material } from "three"
import { layerOf, useViewer } from "../state/viewer.ts"
import {
  CUT_EDGE_Y_MATERIAL,
  CUT_EDGE_Z_MATERIAL,
  CUT_INTERIOR_MATERIAL,
  clipPass,
  clippedMaterial,
  unclipPass,
  useCutting,
} from "../cut/sectionCut.tsx"
import { NEUTRAL_MATERIAL, XRAY_LINE_MATERIAL, XRAY_SHELL_MATERIAL, materialInFinish, tinted } from "./materials.ts"
import { edgesOf } from "./edges.ts"
import type { LoadedModel } from "./loadModel.ts"

const DOUBLE_TAP_MS = 350
const TAP_SLOP = 8

type Props = {
  model: LoadedModel
  cutPart: string | null
  onFocusPart: (name: string) => void
  register: (name: string, group: Group | null) => void
}

export default function ModelView({ model, cutPart, onFocusPart, register }: Props) {
  const layers = useViewer((s) => s.layers)
  const finishes = useViewer((s) => s.finishes)
  const tints = useViewer((s) => s.tints)
  const solo = useViewer((s) => s.solo)
  const focusAll = useViewer((s) => s.focusAll)
  const selected = useViewer((s) => s.selected)
  const focusStyle = useViewer((s) => s.focusStyle)
  const select = useViewer((s) => s.select)
  const hover = useViewer((s) => s.hover)
  const cutting = useCutting()
  const lastTap = useRef<{ name: string; at: number } | null>(null)

  const focusOn = Boolean(solo) || focusAll
  const focusPart = solo ?? (focusAll ? selected : null)

  return (
    <>
      {model.parts.map((part) => {
        const layer = layerOf(layers, part.name)
        const isolatedAway = focusOn && focusStyle === "hide" && focusPart !== null && part.name !== focusPart
        const dimmed = focusOn && focusStyle !== "hide" && part.name !== focusPart ? focusStyle : null
        const cut = !cutPart || part.name === cutPart
        const visible = layer.visible && !isolatedAway

        const onClick = (event: ThreeEvent<MouseEvent>) => {
          if (!visible || event.delta > TAP_SLOP) return
          event.stopPropagation()
          const now = performance.now()
          const last = lastTap.current
          if (!layer.locked && last && last.name === part.name && now - last.at < DOUBLE_TAP_MS) {
            lastTap.current = null
            onFocusPart(part.name)
            return
          }
          lastTap.current = { name: part.name, at: now }
          select(layer.locked ? null : part.name)
        }

        return (
          <group
            key={part.name}
            ref={(group: Group | null) => register(part.name, group)}
            visible={visible}
            onPointerOver={(event: ThreeEvent<PointerEvent>) => {
              if (!visible) return
              event.stopPropagation()
              hover(part.name)
            }}
            onPointerOut={() => {
              if (useViewer.getState().hovered === part.name) hover(null)
            }}
            onClick={onClick}
          >
            {part.meshes.map((m, i) => {
              let look: Material
              if (dimmed === "neutral") look = NEUTRAL_MATERIAL
              else if (dimmed === "xray") look = XRAY_SHELL_MATERIAL
              else look = tinted(materialInFinish(m.material, finishes[part.name] ?? "standard"), part.name, tints[part.name])
              const material = cut ? clippedMaterial(look) : look
              return (
                <group key={i}>
                  <mesh
                    geometry={m.geometry}
                    material={material}
                    matrixAutoUpdate={false}
                    matrix={m.matrix}
                    userData={{ part: part.name, noAO: dimmed === "xray", passCut: Boolean(cutPart) && cut }}
                    onBeforeRender={clipPass}
                    onAfterRender={unclipPass}
                  />
                  {dimmed === "xray" && (
                    <lineSegments
                      geometry={edgesOf(m.geometry)}
                      material={cut ? clippedMaterial(XRAY_LINE_MATERIAL) : XRAY_LINE_MATERIAL}
                      matrixAutoUpdate={false}
                      matrix={m.matrix}
                      raycast={() => null}
                      userData={{ noAO: true }}
                    />
                  )}
                  {cut && cutting && visible && !dimmed && (
                    <>
                      <mesh
                        geometry={m.geometry}
                        material={CUT_INTERIOR_MATERIAL}
                        matrixAutoUpdate={false}
                        matrix={m.matrix}
                        raycast={() => null}
                        renderOrder={1}
                        userData={{ noAO: true }}
                      />
                      <mesh
                        geometry={m.geometry}
                        material={CUT_EDGE_Y_MATERIAL}
                        matrixAutoUpdate={false}
                        matrix={m.matrix}
                        raycast={() => null}
                        renderOrder={2}
                        userData={{ noAO: true }}
                      />
                      <mesh
                        geometry={m.geometry}
                        material={CUT_EDGE_Z_MATERIAL}
                        matrixAutoUpdate={false}
                        matrix={m.matrix}
                        raycast={() => null}
                        renderOrder={2}
                        userData={{ noAO: true }}
                      />
                    </>
                  )}
                </group>
              )
            })}
          </group>
        )
      })}
    </>
  )
}
