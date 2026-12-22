import { useEffect, useState, useSyncExternalStore } from 'react'
import type { CircuitElement } from '../sim/model.ts'
import { Simulation } from '../scope/simulation.ts'

/** 只有读数、元件状态与示波器订阅帧。工具栏和编辑器只订阅配置变化。 */
export function useFrame(sim: Simulation) {
  return useSyncExternalStore(sim.subscribe, sim.getFrame)
}

export function useSimulation(initial: CircuitElement[]) {
  const [sim] = useState(() => {
    const controller = new Simulation(initial)
    controller.start('preview')
    return controller
  })
  const controls = useSyncExternalStore(sim.subscribe, sim.getControls)

  useEffect(() => {
    if (controls.status !== 'running') return
    let request = 0, last = performance.now(), lastUI = last, remainder = 0
    function tick(now: number) {
      const elapsed = Math.max(0, Math.min(50, now - last))
      last = now
      // 标准档与原 60 Hz 下的每帧 50 步一致。留出主线程响应编辑与缩放的时间。
      const total = remainder + elapsed * 3 * sim.getControls().speed
      remainder = total % 1
      const publish = now - lastUI >= 32
      const deadline = performance.now() + 9
      sim.advance(Math.floor(total), publish, () => performance.now() > deadline)
      if (publish) lastUI = now
      if (sim.getControls().status === 'running') request = requestAnimationFrame(tick)
    }
    request = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(request)
  }, [sim, controls.status])
  return { sim, controls }
}
