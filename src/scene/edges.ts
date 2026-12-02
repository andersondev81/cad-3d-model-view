import { BufferAttribute, BufferGeometry, EdgesGeometry } from "three"

const THRESHOLD_ANGLE = 30

const cache = new WeakMap<BufferGeometry, BufferGeometry>()

export function edgesOf(geometry: BufferGeometry): BufferGeometry {
  let edges = cache.get(geometry)
  if (!edges) {
    edges = new EdgesGeometry(geometry, THRESHOLD_ANGLE)
    cache.set(geometry, edges)
  }
  return edges
}

let worker: Worker | null = null
let nextId = 0
const pending = new Map<number, (positions: Float32Array) => void>()

function edgesWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL("./edges.worker.ts", import.meta.url), { type: "module" })
    worker.onmessage = (e: MessageEvent<{ id: number; positions: Float32Array }>) => {
      pending.get(e.data.id)?.(e.data.positions)
      pending.delete(e.data.id)
    }
  }
  return worker
}

export async function primeEdges(geometries: BufferGeometry[], onEach: (done: number) => void) {
  let done = 0
  await Promise.all(
    geometries.map(async (geometry) => {
      if (!cache.has(geometry)) {
        const positions = new Float32Array(geometry.getAttribute("position").array as ArrayLike<number>)
        const source = geometry.getIndex()
        const index = source ? new Uint32Array(source.array as ArrayLike<number>) : null
        const id = nextId++
        const out = await new Promise<Float32Array>((resolve) => {
          pending.set(id, resolve)
          const transfer: Transferable[] = [positions.buffer]
          if (index) transfer.push(index.buffer)
          edgesWorker().postMessage({ id, positions, index, thresholdAngle: THRESHOLD_ANGLE }, transfer)
        })
        const edges = new BufferGeometry()
        edges.setAttribute("position", new BufferAttribute(out, 3))
        cache.set(geometry, edges)
      }
      onEach(++done)
    })
  )
}
