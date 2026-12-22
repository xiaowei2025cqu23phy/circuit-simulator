import { analyzeDC, sweepAC, type SweepConfig, type SweepPoint, type DCResult } from './analysis.ts'
import type { CircuitElement } from './model.ts'

export interface AnalysisJob { elements: CircuitElement[], sweep?: SweepConfig }
export type Result =
  | { dc: DCResult }
  | { points: SweepPoint[] }
  | { error: string }

self.onmessage = ({ data }: MessageEvent<AnalysisJob>) => {
  const { elements, sweep } = data
  try {
    const result: Result = sweep ? { points: sweepAC(elements, sweep) } : { dc: analyzeDC(elements) }
    self.postMessage(result)
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : '分析失败，请检查电路。' })
  }
}
