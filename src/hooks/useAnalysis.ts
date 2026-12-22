import { useEffect, useState } from 'react'
import type { AnalysisJob, Result } from '../sim/analysis.worker.ts'

export function useAnalysis(job: AnalysisJob) {
  const [result, setResult] = useState<Result | null>(null)
  useEffect(() => {
    const worker = new Worker(new URL('../sim/analysis.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = ({ data }: MessageEvent<Result>) => setResult(data)
    worker.onerror = () => setResult({ error: '无法启动分析线程，请检查页面资源后重试。' })
    worker.postMessage(job)
    return () => worker.terminate()
  }, [job])
  return result
}
