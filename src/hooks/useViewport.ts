import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { fitView, zoomAt, type View } from '../editor/geometry.ts'
import type { CircuitElement } from '../sim/model.ts'

export function useViewport(elements: CircuitElement[]) {
  const svg = useRef<SVGSVGElement>(null)
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 })

  function fit() {
    const rect = svg.current?.getBoundingClientRect()
    if (rect?.width && rect.height) setView(fitView(elements, rect.width, rect.height))
  }
  function zoom(factor: number) {
    const rect = svg.current?.getBoundingClientRect()
    if (rect) setView(v => zoomAt(v, { x: rect.width / 2, y: rect.height / 2 }, factor))
  }

  const refit = useEffectEvent(fit)
  useLayoutEffect(() => {
    const canvas = svg.current!
    refit()
    const observer = new ResizeObserver(refit)
    observer.observe(canvas)
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const pt = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      setView(v => zoomAt(v, pt, event.deltaY < 0 ? 1.12 : 1 / 1.12))
    }
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      canvas.removeEventListener('wheel', wheel)
    }
  }, [])
  return { svg, view, fit, zoom, setView }
}
