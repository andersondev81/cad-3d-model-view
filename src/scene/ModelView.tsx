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
import {
  NEUTRAL_MATERIAL,
  WIREFRAME_MATERIAL,
  XRAY_LINE_MATERIAL,
  XRAY_SHELL_MATERIAL,
  materialInFinish,
  tinted,
} from "./materials.ts"
import { edgesOf } from "./edges.ts"
import type { LoadedModel } from "./loadModel.ts"

const DOUBLE_TAP_MS = 420
const TAP_SLOP = 10
const TAP_NEAR = 34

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
  const wireframe = useViewer((s) => s.wireframe)
  const wireColor = useViewer((s) => s.wireColor)
  const cutting = useCutting()

  WIREFRAME_MATERIAL.color.set(wireColor)
  const lastTap = useRef<{ name: string; at: number; x: number; y: number } | null>(null)
  const armed = useRef<{ name: string; x: number; y: number } | null>(null)
  const focusedAt = useRef(0)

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

        const onTapDown = (event: ThreeEvent<PointerEvent>) => {
          if (!visible || layer.locked) return
          const now = performance.now()
          const last = lastTap.current
          const near = last !== null && Math.hypot(event.clientX - last.x, event.clientY - last.y) < TAP_NEAR
          if (last && near && last.name === part.name && now - last.at < DOUBLE_TAP_MS) {
            lastTap.current = null
            armed.current = { name: part.name, x: event.clientX, y: event.clientY }
            return
          }
          armed.current = null
          lastTap.current = { name: part.name, at: now, x: event.clientX, y: event.clientY }
        }

        const onTapUp = (event: ThreeEvent<PointerEvent>) => {
          const arm = armed.current
          armed.current = null
          if (!arm || arm.name !== part.name) return
          if (Math.hypot(event.clientX - arm.x, event.clientY - arm.y) > TAP_NEAR) return
          focusedAt.current = performance.now()
          event.stopPropagation()
          onFocusPart(part.name)
        }

        const onClick = (event: ThreeEvent<MouseEvent>) => {
          if (!visible || event.delta > TAP_SLOP) return
          event.stopPropagation()
          if (performance.now() - focusedAt.current < DOUBLE_TAP_MS) return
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
            onPointerDown={onTapDown}
            onPointerUp={onTapUp}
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
                  {wireframe && !dimmed && (
                    <mesh
                      geometry={m.geometry}
                      material={cut ? clippedMaterial(WIREFRAME_MATERIAL) : WIREFRAME_MATERIAL}
                      matrixAutoUpdate={false}
                      matrix={m.matrix}
                      raycast={() => null}
                      renderOrder={3}
                      userData={{ noAO: true }}
                      onBeforeRender={clipPass}
                      onAfterRender={unclipPass}
                    />
                  )}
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
