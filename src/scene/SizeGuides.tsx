import { useEffect, useMemo } from "react"
import { Html } from "@react-three/drei"
import { BoxGeometry, BufferAttribute, BufferGeometry, EdgesGeometry, Vector3, type Box3 } from "three"
import { AXIS_SHORT, formatSize, rulerTicks } from "../lib/size.ts"

const BOX_COLOR = "#6f7986"
const RULER_COLOR = "#aeb6c2"

export default function SizeGuides({ box, mmPerUnit }: { box: Box3; mmPerUnit: number }) {
  const drawing = useMemo(() => {
    const size = box.getSize(new Vector3())
    const center = box.getCenter(new Vector3())
    const longest = Math.max(size.x, size.y, size.z) || 1
    const gap = longest * 0.06
    const shortTick = gap * 0.35
    const longTick = gap * 0.8
    const x = box.max.x + gap
    const z = box.max.z + gap
    const points: number[] = []
    const segment = (ax: number, ay: number, az: number, bx: number, by: number, bz: number) =>
      points.push(ax, ay, az, bx, by, bz)

    segment(x, box.min.y, z, x, box.max.y, z)

    const heightMm = size.y * mmPerUnit
    const labels: { position: [number, number, number]; text: string }[] = []
    for (const tick of rulerTicks(heightMm)) {
      const y = box.min.y + tick.mm / mmPerUnit
      const length = tick.major ? longTick : shortTick
      segment(x, y, z, x + length, y, z)
      if (tick.major && tick.mm > 0 && tick.mm < heightMm * 0.88) {
        labels.push({ position: [x + length + gap * 0.3, y, z], text: formatSize(tick.mm) })
      }
    }

    labels.push({ position: [x + longTick + gap * 0.3, box.max.y, z], text: `${AXIS_SHORT.y} ${formatSize(heightMm)}` })
    labels.push({
      position: [center.x, box.min.y - gap, box.max.z + gap],
      text: `${AXIS_SHORT.x} ${formatSize(size.x * mmPerUnit)}`,
    })
    labels.push({
      position: [box.max.x + gap, box.min.y - gap, center.z],
      text: `${AXIS_SHORT.z} ${formatSize(size.z * mmPerUnit)}`,
    })

    const floor = box.min.y - gap
    segment(box.min.x, floor, box.max.z + gap, box.max.x, floor, box.max.z + gap)
    segment(box.max.x + gap, floor, box.min.z, box.max.x + gap, floor, box.max.z)

    const ruler = new BufferGeometry()
    ruler.setAttribute("position", new BufferAttribute(new Float32Array(points), 3))
    const cage = new BoxGeometry(size.x, size.y, size.z)
    const edges = new EdgesGeometry(cage)
    cage.dispose()
    return { ruler, edges, center, labels }
  }, [box, mmPerUnit])

  useEffect(
    () => () => {
      drawing.ruler.dispose()
      drawing.edges.dispose()
    },
    [drawing]
  )

  return (
    <group raycast={() => null} userData={{ noAO: true }}>
      <lineSegments geometry={drawing.edges} position={drawing.center.toArray()} raycast={() => null}>
        <lineBasicMaterial color={BOX_COLOR} transparent opacity={0.5} />
      </lineSegments>
      <lineSegments geometry={drawing.ruler} raycast={() => null}>
        <lineBasicMaterial color={RULER_COLOR} transparent opacity={0.85} />
      </lineSegments>
      {drawing.labels.map((label) => (
        <Html
          key={`${label.text}-${label.position.join(",")}`}
          position={label.position}
          center={false}
          zIndexRange={[20, 0]}
          style={{ pointerEvents: "none" }}
        >
          <span className="size-label">{label.text}</span>
        </Html>
      ))}
    </group>
  )
}
