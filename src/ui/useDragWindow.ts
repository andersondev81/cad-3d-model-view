import { useCallback, useRef, useState } from "react"

export type WindowPosition = { x: number; y: number }

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high))

export function useDragWindow() {
  const [position, setPosition] = useState<WindowPosition | null>(null)
  const element = useRef<HTMLElement | null>(null)
  const grab = useRef<WindowPosition>({ x: 0, y: 0 })

  const onPointerDown = useCallback((event: React.PointerEvent) => {
    const node = element.current
    if (!node) return

    const box = node.getBoundingClientRect()
    const layer = node.offsetParent?.getBoundingClientRect()
    grab.current = { x: event.clientX - box.left, y: event.clientY - box.top }

    setPosition({ x: box.left - (layer?.left ?? 0), y: box.top - (layer?.top ?? 0) })

    event.currentTarget.setPointerCapture(event.pointerId)
  }, [])

  const onPointerMove = useCallback((event: React.PointerEvent) => {
    const node = element.current
    if (!node || !event.currentTarget.hasPointerCapture(event.pointerId)) return

    const layer = node.offsetParent?.getBoundingClientRect()
    setPosition({

      x: clamp(event.clientX - (layer?.left ?? 0) - grab.current.x, 0, (layer?.width ?? 0) - node.offsetWidth),
      y: clamp(event.clientY - (layer?.top ?? 0) - grab.current.y, 0, (layer?.height ?? 0) - node.offsetHeight),
    })
  }, [])

  const onPointerUp = useCallback((event: React.PointerEvent) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }, [])

  const dock = useCallback(() => setPosition(null), [])

  return {

    ref: element as React.RefObject<never>,

    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
      onDoubleClick: dock,
    },
    detached: position !== null,
    style: position ? { left: position.x, top: position.y } : undefined,
    dock,
  }
}
