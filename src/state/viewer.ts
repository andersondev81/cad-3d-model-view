import { create } from "zustand"

export type Finish = "standard" | "matte" | "gloss"
export type FocusStyle = "xray" | "neutral" | "hide"
export type Backdrop = "dark" | "studio" | "blueprint"

export type LayerState = { visible: boolean; locked: boolean; label?: string }

export const DEFAULT_LAYER: LayerState = { visible: true, locked: false }
export const NO_TINT = "#ffffff"

export const DEFAULT_WIRE_COLOR = "#8fa6c4"

type ViewerState = {
  selected: string | null
  hovered: string | null
  solo: string | null
  focusStyle: FocusStyle
  focusAll: boolean
  layers: Record<string, LayerState>
  finishes: Record<string, Finish>
  tints: Record<string, string>
  backdrop: Backdrop
  sizeShown: boolean

  wireframe: boolean
  wireColor: string

  select: (name: string | null) => void
  hover: (name: string | null) => void
  setSolo: (name: string | null) => void
  pickFocusStyle: (style: FocusStyle) => void
  setLayer: (name: string, change: Partial<LayerState>) => void
  setLayers: (layers: Record<string, LayerState>) => void
  setFinish: (name: string, finish: Finish) => void
  setTint: (name: string, hex: string) => void
  setBackdrop: (backdrop: Backdrop) => void
  toggleSize: () => void
  toggleWireframe: () => void
  setWireColor: (hex: string) => void
}

export const useViewer = create<ViewerState>((set, get) => ({
  selected: null,
  hovered: null,
  solo: null,
  focusStyle: "xray",
  focusAll: false,
  layers: {},
  finishes: {},
  tints: {},
  backdrop: "dark",
  sizeShown: false,
  wireframe: false,
  wireColor: DEFAULT_WIRE_COLOR,
  select: (name) => set((s) => ({ selected: name, solo: s.solo && s.solo !== name ? null : s.solo })),
  hover: (name) => set({ hovered: name }),
  setSolo: (name) => set({ solo: name }),
  pickFocusStyle: (style) => {
    const { solo, selected, focusAll, focusStyle } = get()
    if (!solo && !selected) set({ focusAll: !(focusAll && style === focusStyle) })
    set({ focusStyle: style })
  },
  setLayer: (name, change) => {
    const current = get().layers[name] ?? DEFAULT_LAYER
    set((s) => ({ layers: { ...s.layers, [name]: { ...current, ...change } } }))
    if ((change.locked || change.visible === false) && get().selected === name) get().select(null)
  },
  setLayers: (layers) => set({ layers }),
  setFinish: (name, finish) => set((s) => ({ finishes: { ...s.finishes, [name]: finish } })),
  setTint: (name, hex) => set((s) => ({ tints: { ...s.tints, [name]: hex } })),
  setBackdrop: (backdrop) => set({ backdrop }),
  toggleSize: () => set((s) => ({ sizeShown: !s.sizeShown })),
  toggleWireframe: () => set((s) => ({ wireframe: !s.wireframe })),
  setWireColor: (hex) => set({ wireColor: hex }),
}))

export const layerOf = (layers: Record<string, LayerState>, name: string) => layers[name] ?? DEFAULT_LAYER

export const labelOf = (layers: Record<string, LayerState>, name: string) =>
  layers[name]?.label?.trim() || name

export function focusOf(state: Pick<ViewerState, "solo" | "focusAll" | "selected" | "focusStyle">) {
  const on = Boolean(state.solo) || state.focusAll
  if (!on) return null
  return { part: state.solo ?? (state.focusAll ? state.selected : null), style: state.focusStyle }
}
