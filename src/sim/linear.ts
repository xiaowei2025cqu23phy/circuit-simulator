/** 部分主元 LU。lu 对角线及上方存 U，严格下三角存单位下三角阵 L 的非对角元。 */
export interface LU {
  lu: Float64Array[]
  order: Int32Array
}

export function zeros(size: number) {
  return Array.from({ length: size }, () => new Float64Array(size))
}

/** 保留调用者的矩阵，分解一次后可反复求解不同的右端项。 */
export function factorLU(matrix: ReadonlyArray<ArrayLike<number>>): LU | null {
  const n = matrix.length
  if (matrix.some(row => row.length !== n)) throw new Error('需要方阵')
  const lu = matrix.map(row => Float64Array.from(row))
  const order = Int32Array.from({ length: n }, (_, i) => i)

  for (let k = 0; k < n; k++) {
    let pivot = k
    for (let i = k + 1; i < n; i++) {
      if (Math.abs(lu[i][k]) > Math.abs(lu[pivot][k])) pivot = i
    }
    if (lu[pivot][k] === 0 || !Number.isFinite(lu[pivot][k])) return null
    if (pivot !== k) {
      const row = lu[k]
      lu[k] = lu[pivot]
      lu[pivot] = row
      const index = order[k]
      order[k] = order[pivot]
      order[pivot] = index
    }
    const top = lu[k]
    for (let i = k + 1; i < n; i++) {
      const row = lu[i]
      if (!row[k]) continue
      const multiplier = row[k] / top[k]
      row[k] = multiplier
      for (let j = k + 1; j < n; j++) row[j] -= multiplier * top[j]
    }
  }
  return { lu, order }
}

/** 先解 Ly = Pb，再解 Ux = y。允许复用上一步输出缓冲，不能和 b 共用。 */
export function solveLU({ lu, order }: LU, b: ArrayLike<number>, x: Float64Array = new Float64Array(lu.length)) {
  const n = lu.length
  if (b.length !== n || x.length !== n || b === x) throw new Error('求解向量无效')
  for (let i = 0; i < n; i++) {
    const row = lu[i]
    let value = b[order[i]]
    for (let j = 0; j < i; j++) value -= row[j] * x[j]
    x[i] = value
  }
  for (let i = n - 1; i >= 0; i--) {
    const row = lu[i]
    let value = x[i]
    for (let j = i + 1; j < n; j++) value -= row[j] * x[j]
    x[i] = value / row[i]
    if (!Number.isFinite(x[i])) throw new Error('数值溢出，请检查参数或减小仿真步长。')
  }
  return x
}

/** 仅保留给 v1 调用方和原回归测试。仿真与分析均直接调用 solveLU。 */
export function invertMatrix(matrix: number[][]) {
  const lu = factorLU(matrix)
  if (!lu) return null
  const inverse = matrix.map(row => row.slice())
  const unit = new Float64Array(matrix.length)
  for (let j = 0; j < matrix.length; j++) {
    unit[j] = 1
    const col = solveLU(lu, unit)
    for (let i = 0; i < matrix.length; i++) inverse[i][j] = col[i]
    unit[j] = 0
  }
  return inverse
}
