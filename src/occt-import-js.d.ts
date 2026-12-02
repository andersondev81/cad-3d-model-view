declare module "occt-import-js" {
  type OcctMesh = {
    name?: string
    color?: [number, number, number]
    attributes: {
      position: { array: ArrayLike<number> }
      normal?: { array: ArrayLike<number> }
    }
    index: { array: ArrayLike<number> }
  }

  type OcctResult = {
    success: boolean
    root?: { name?: string; meshes?: number[]; children?: unknown[] }
    meshes?: OcctMesh[]
  }

  type Occt = {
    ReadStepFile: (content: Uint8Array, params: Record<string, unknown> | null) => OcctResult
    ReadIgesFile: (content: Uint8Array, params: Record<string, unknown> | null) => OcctResult
    ReadBrepFile: (content: Uint8Array, params: Record<string, unknown> | null) => OcctResult
  }

  const factory: (options?: { locateFile?: (name: string) => string }) => Promise<Occt>
  export default factory
}
