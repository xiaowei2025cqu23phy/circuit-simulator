import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Simulation } from './simulation.ts'
import { measure, scopeCSV, tracePath, Trace, visibleRange } from './traces.ts'
import { PREDEFINED_CIRCUITS as examples } from '../sim/presets.ts'

const dt = 1e-5
const { elements } = examples.lowpass
const close = (x, expected, tol = 1e-8) => assert.ok(Math.abs(x - expected) < tol, `${x} 应接近 ${expected}`)

test('同一求解步采集两个探针，预览有独立的零初态', () => {
  const sim = new Simulation(elements)
  sim.start('preview')
  assert.equal(sim.getControls().status, 'preview')
  close(sim.getFrame().time, 0.04)
  const [a, b] = sim.traces
  const end = sim.getFrame().steps
  assert.equal(a.end, end)
  assert.equal(b.end, end)
  close(a.value('v', 250), 5)
  assert.ok(b.value('v', 250) < 5)
  close(b.value('v', end - 1), sim.read('t1').v)
  sim.toggle()
  assert.equal(sim.getControls().status, 'running')
  assert.equal(a.end, 1)
  assert.equal(b.end, 1)
  close(sim.getFrame().time, 0)
})

test('暂停后时钟不推进，单步、恢复、变步长和停止的行为可预测', () => {
  const sim = new Simulation(elements)
  sim.start()
  sim.advance(100)
  sim.toggle()
  sim.advance(300)
  assert.equal(sim.getFrame().steps, 101)
  sim.step()
  assert.equal(sim.getFrame().steps, 102)
  assert.equal(sim.getControls().status, 'paused')
  sim.toggle()
  sim.advance(5)
  assert.equal(sim.getFrame().steps, 107)
  sim.setDt(1e-4)
  assert.equal(sim.getFrame().steps, 1)
  assert.equal(sim.getControls().status, 'running')
  sim.stop()
  assert.equal(sim.read('v1'), null)
  assert.equal(sim.traces[0].end, 0)
})

test('只对已发布的仿真帧通知订阅者，退出订阅后不再触发', () => {
  const sim = new Simulation(elements)
  sim.start()
  const controls = sim.getControls()
  let changes = 0
  const off = sim.subscribe(() => changes++)
  sim.advance(15, false)
  assert.equal(changes, 0)
  sim.advance(5)
  assert.equal(changes, 1)
  assert.equal(sim.getFrame().steps, 21)
  assert.equal(sim.getControls(), controls)
  off()
  sim.stop()
  assert.equal(changes, 1)
})

test('实时调整元件保持时间，结构变更清空当前运行结果，失败可恢复', () => {
  const sim = new Simulation(elements)
  sim.start()
  sim.advance(250)
  const updated = { ...elements[0], value: 12 }
  sim.edit([updated, ...elements.slice(1)], updated)
  sim.advance(1)
  assert.equal(sim.getFrame().steps, 252)
  assert.ok(sim.read('v1').v > 11)
  sim.edit([])
  assert.equal(sim.getControls().status, 'idle')
  sim.start()
  assert.match(sim.getControls().error, /空/)
  sim.load(elements, true)
  assert.equal(sim.getControls().error, '')
})

test('中途更换测点只清空对应记录，切换同一测点电流保留历史，CSV 按同一时间戳对齐', () => {
  const sim = new Simulation(elements)
  sim.start()
  sim.advance(10)
  sim.setProbe(0, { id: 'v1', signal: 'i' })
  assert.equal(sim.traces[0].start, 0)
  sim.setProbe(1, { id: 'c1', signal: 'i' })
  assert.equal(sim.traces[0].start, 0)
  assert.equal(sim.traces[1].start, 10)
  sim.advance(2)
  const range = visibleRange(13, dt, 0.5)
  const csv = scopeCSV(sim.traces, sim.getControls().probes, ['VIN', 'C1'], range, dt)
  const lines = csv.trim().split('\r\n')
  assert.equal(lines.length, 14)
  assert.equal(lines[0], '时间_s,A_VIN_A,B_C1_A')
  assert.ok(lines[1].endsWith(','))
  assert.ok(!lines[11].endsWith(','))
  close(Number(lines[13].split(',')[0]), 12 * dt)
})

test('100 Hz 正弦波的峰峰值、偏置、总有效值与频率接近解析解', () => {
  const trace = new Trace(dt)
  const range = { start: 0, end: 4000 }
  for (let i = 0; i < 4000; i++) {
    trace.append(i, { v: 3 + 2 * Math.sin(2 * Math.PI * 100 * i * dt), i: -3 })
  }
  const stats = measure(trace, 'v', range, dt)
  close(stats.pp, 4)
  close(stats.rms, Math.sqrt(11))
  close(stats.mean, 3)
  close(stats.frequency, 100)
  assert.equal(measure(trace, 'i', range, dt).frequency, null)
  assert.equal(measure(trace, 'v', { start: 0, end: 200 }, dt).frequency, null)
})

test('200 ms 环形历史覆盖旧点后，短时基测量不会读到已覆盖数据', () => {
  const trace = new Trace(dt)
  for (let i = 0; i <= 30000; i++) trace.append(i, { v: i, i: -i })
  const range = visibleRange(trace.end, dt, 0.5)
  const stats = measure(trace, 'i', range, dt)
  assert.equal(stats.count, 51)
  assert.equal(stats.min, -30000)
  assert.equal(stats.max, -29950)
  assert.equal(trace.value('v', trace.start - 1), null)
  assert.equal(measure(trace, 'v', visibleRange(trace.end, dt, 200), dt).count, 20001)
})

test('高密度抽稀保留单步正负尖峰及最后一个点', () => {
  const trace = new Trace(dt)
  for (let i = 0; i < 20000; i++) trace.append(i, { v: i === 337 ? 500 : i === 338 ? -50 : 0, i: 0 })
  const path = []
  tracePath(trace, 'v', { start: 0, end: trace.end }, 100, (index, v) => path.push([index, v]))
  assert.ok(path.length <= 201)
  assert.deepEqual(path.filter(([, v]) => v), [[337, 500], [338, -50]])
  assert.equal(path.at(-1)[0], 19999)
})
