import { useEffectEvent, useLayoutEffect, useRef } from 'react'
import { drawScope, type Drawing } from '../scope/draw.ts'

export function useOscilloscope(data: Drawing) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const paint = useEffectEvent(() => {
    if (!canvas.current) return
    const el = canvas.current
    const { width, height } = el.getBoundingClientRect()
    if (!width || !height) return
    const dpr = window.devicePixelRatio || 1
    const w = Math.round(width * dpr), h = Math.round(height * dpr)
    if (w !== el.width || h !== el.height) {
      el.width = w
      el.height = h
    }
    const ctx = el.getContext('2d')
    if (!ctx) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    drawScope(ctx, width, height, data)
  })
  useLayoutEffect(() => { paint() })
  useLayoutEffect(() => {
    const observer = new ResizeObserver(paint)
    observer.observe(canvas.current!)
    window.addEventListener('resize', paint)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', paint)
    }
  }, [])
  return canvas
}
