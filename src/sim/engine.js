// v1 公共入口。保留原测试和既有调用方的 import 路径。
export { ptToStr, nextId } from './model.ts'
export { DSU, isPointOnSegment } from './netlist.ts'
export { factorLU, solveLU, invertMatrix } from './linear.ts'
// 保留旧导出。悬空和奇异电路由拓扑和 LU 检查，不添加隐式对地电导。
export const GMIN = 0
export { DEFAULT_DT, buildMNA } from './mna.ts'
export { getSourceValue } from './sources.ts'
export { sanitizeElements } from './sanitize.ts'
export { HISTORY_MAX, compileCircuit, stepEngine, readProbe, updateDevice } from './transient.ts'
