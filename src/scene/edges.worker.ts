import { BufferAttribute, BufferGeometry, EdgesGeometry } from "three"

type Request = { id: number; positions: Float32Array; index: Uint32Array | null; thresholdAngle: number }

self.onmessage = (event: MessageEvent<Request>) => {
  const { id, positions, index, thresholdAngle } = event.data
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(positions, 3))
  if (index) geometry.setIndex(new BufferAttribute(index, 1))
  const edges = new EdgesGeometry(geometry, thresholdAngle)
  const out = edges.getAttribute("position").array as Float32Array
  ;(self as unknown as Worker).postMessage({ id, positions: out }, [out.buffer])
}
