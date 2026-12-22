import { test } from 'node:test'
import assert from 'node:assert/strict'
import { factorLU, solveLU } from './linear.ts'

test('LU 多次换行后复用分解和输出，原矩阵不变', () => {
  const a = [[0, 0, 2], [3, -1, 2], [1, 4, 3]]
  const original = structuredClone(a)
  const lu = factorLU(a)
  const output = new Float64Array(3)
  for (const solution of [[-2, 5, 6], [1, 2, 3], [0, 0, -2]]) {
    const rhs = a.map(row => row.reduce((sum, v, j) => sum + v * solution[j], 0))
    assert.equal(solveLU(lu, rhs, output), output)
    output.forEach((x, i) => assert.ok(Math.abs(x - solution[i]) < 1e-12))
  }
  assert.deepEqual(a, original)
})

test('LU 识别奇异矩阵并接受绝对量级很小的非奇异矩阵', () => {
  assert.equal(factorLU([[1, 2], [2, 4]]), null)
  assert.equal(factorLU([[NaN]]), null)
  const lu = factorLU([[1e-14, 0], [0, 2e-14]])
  assert.deepEqual([...solveLU(lu, [1e-14, 4e-14])], [1, 2])
  assert.throws(() => solveLU(lu, [Infinity, 1]), /溢出/)
})

test('LU 解稠密非对称方程组的残差', () => {
  const a = Array.from({ length: 42 }, (_, i) => Array.from({ length: 42 }, (_, j) =>
    i === j ? 36 : Math.sin(3 * i + j)))
  const rhs = a.map((_, i) => i - 10)
  const x = solveLU(factorLU(a), rhs)
  for (let i = 0; i < a.length; i++) {
    const ax = a[i].reduce((s, v, j) => s + v * x[j], 0)
    assert.ok(Math.abs(ax - rhs[i]) < 1e-11)
  }
})
