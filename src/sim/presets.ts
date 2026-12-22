import type { CircuitElement } from './model.ts'

export interface Preset {
  name: string
  description: string
  elements: CircuitElement[]
}

// ============================================================
// 预置教学电路（坐标均为 20px 网格对齐）
// ============================================================

export const PREDEFINED_CIRCUITS: Record<string, Preset> = {
  rectifier: {
    name: "半波整流与平滑滤波",
    description: "50Hz 交流经二极管半波整流后由 470µF 电容滤波，输出峰值约 11.3V",
    elements: [
      { "id": "v1", "name": "AC_IN", "type": "voltage", "p1": { "x": 140, "y": 360 }, "p2": { "x": 140, "y": 260 }, "value": 12, "offset": 0, "waveType": "AC", "freq": 50, "duty": 50 },
      { "id": "w1", "type": "wire", "name": "", "p1": { "x": 140, "y": 260 }, "p2": { "x": 220, "y": 260 }, "value": 0 },
      { "id": "d1", "name": "D1", "type": "diode", "p1": { "x": 220, "y": 260 }, "p2": { "x": 320, "y": 260 } },
      { "id": "w2", "type": "wire", "name": "", "p1": { "x": 320, "y": 260 }, "p2": { "x": 400, "y": 260 }, "value": 0 },
      { "id": "t1", "type": "terminal", "name": "VOUT", "p1": { "x": 320, "y": 260 }, "p2": { "x": 320, "y": 260 }, "value": null },
      { "id": "c1", "name": "C1", "type": "capacitor", "p1": { "x": 320, "y": 260 }, "p2": { "x": 320, "y": 360 }, "value": 0.00047 },
      { "id": "r1", "name": "LOAD", "type": "resistor", "p1": { "x": 400, "y": 260 }, "p2": { "x": 400, "y": 360 }, "value": 100 },
      { "id": "w3", "type": "wire", "name": "", "p1": { "x": 400, "y": 360 }, "p2": { "x": 140, "y": 360 }, "value": 0 },
      { "id": "w4", "type": "wire", "name": "", "p1": { "x": 320, "y": 360 }, "p2": { "x": 400, "y": 360 }, "value": 0 },
      { "id": "g1", "type": "ground", "name": "", "p1": { "x": 260, "y": 360 }, "p2": { "x": 260, "y": 360 }, "value": null }
    ]
  },
  fullwave_rect: {
    name: "全波整流桥与滤波",
    description: "四个二极管构成全波整流桥，纹波频率为 100Hz，输出峰值约 10.6V",
    elements: [
      { "id": "v1", "name": "AC_IN", "type": "voltage", "p1": { "x": 140, "y": 420 }, "p2": { "x": 140, "y": 260 }, "value": 12, "offset": 0, "waveType": "AC", "freq": 50, "duty": 50 },
      { "id": "w1", "type": "wire", "name": "", "p1": { "x": 140, "y": 260 }, "p2": { "x": 260, "y": 260 }, "value": 0 },
      { "id": "w2", "type": "wire", "name": "", "p1": { "x": 140, "y": 420 }, "p2": { "x": 260, "y": 420 }, "value": 0 },
      { "id": "d1", "name": "D1", "type": "diode", "p1": { "x": 260, "y": 260 }, "p2": { "x": 340, "y": 180 } },
      { "id": "d2", "name": "D2", "type": "diode", "p1": { "x": 260, "y": 420 }, "p2": { "x": 340, "y": 180 } },
      { "id": "d3", "name": "D3", "type": "diode", "p1": { "x": 340, "y": 500 }, "p2": { "x": 260, "y": 260 } },
      { "id": "d4", "name": "D4", "type": "diode", "p1": { "x": 340, "y": 500 }, "p2": { "x": 260, "y": 420 } },
      { "id": "w3", "type": "wire", "name": "", "p1": { "x": 340, "y": 180 }, "p2": { "x": 380, "y": 180 }, "value": 0 },
      { "id": "w4", "type": "wire", "name": "", "p1": { "x": 340, "y": 500 }, "p2": { "x": 380, "y": 500 }, "value": 0 },
      { "id": "c1", "name": "C1", "type": "capacitor", "p1": { "x": 380, "y": 180 }, "p2": { "x": 380, "y": 500 }, "value": 0.00047 },
      { "id": "w5", "type": "wire", "name": "", "p1": { "x": 380, "y": 180 }, "p2": { "x": 500, "y": 180 }, "value": 0 },
      { "id": "w6", "type": "wire", "name": "", "p1": { "x": 380, "y": 500 }, "p2": { "x": 500, "y": 500 }, "value": 0 },
      { "id": "r1", "name": "LOAD", "type": "resistor", "p1": { "x": 500, "y": 180 }, "p2": { "x": 500, "y": 500 }, "value": 100 },
      { "id": "t1", "type": "terminal", "name": "VOUT", "p1": { "x": 500, "y": 180 }, "p2": { "x": 500, "y": 180 }, "value": null },
      { "id": "g1", "type": "ground", "name": "", "p1": { "x": 380, "y": 500 }, "p2": { "x": 380, "y": 500 }, "value": null }
    ]
  },
  rlc_step: {
    name: "RLC 串联阻尼振荡",
    description: "10V 阶跃激励 RLC 串联回路，欠阻尼振荡后收敛于 −10V",
    elements: [
      { "id": "v1", "name": "STEP", "type": "voltage", "p1": { "x": 140, "y": 360 }, "p2": { "x": 140, "y": 260 }, "value": 10, "waveType": "STEP", "stepTime": 0.002 },
      { "id": "w1", "type": "wire", "p1": { "x": 140, "y": 260 }, "p2": { "x": 220, "y": 260 } },
      { "id": "r1", "name": "R1", "type": "resistor", "p1": { "x": 220, "y": 260 }, "p2": { "x": 300, "y": 260 }, "value": 10 },
      { "id": "l1", "name": "L1", "type": "inductor", "p1": { "x": 300, "y": 260 }, "p2": { "x": 380, "y": 260 }, "value": 0.05 },
      { "id": "t1", "name": "VC", "type": "terminal", "p1": { "x": 380, "y": 260 }, "p2": { "x": 380, "y": 260 } },
      { "id": "c1", "name": "C1", "type": "capacitor", "p1": { "x": 380, "y": 260 }, "p2": { "x": 380, "y": 360 }, "value": 1e-5 },
      { "id": "w2", "type": "wire", "p1": { "x": 380, "y": 360 }, "p2": { "x": 140, "y": 360 } },
      { "id": "g1", "type": "ground", "p1": { "x": 260, "y": 360 }, "p2": { "x": 260, "y": 360 } }
    ]
  },
  rc_pwm: {
    name: "RC 充放电纹波 (方波)",
    description: "100Hz 5V 方波经 1kΩ 对 2.2µF 充放电，观察电容端电压纹波",
    elements: [
      { "id": "v1", "name": "PWM", "type": "voltage", "p1": { "x": 160, "y": 360 }, "p2": { "x": 160, "y": 260 }, "value": 5, "waveType": "SQUARE", "freq": 100, "duty": 50 },
      { "id": "w1", "type": "wire", "p1": { "x": 160, "y": 260 }, "p2": { "x": 260, "y": 260 } },
      { "id": "r1", "name": "R1", "type": "resistor", "p1": { "x": 260, "y": 260 }, "p2": { "x": 360, "y": 260 }, "value": 1000 },
      { "id": "t1", "name": "VC", "type": "terminal", "p1": { "x": 360, "y": 260 }, "p2": { "x": 360, "y": 260 } },
      { "id": "c1", "name": "C1", "type": "capacitor", "p1": { "x": 360, "y": 260 }, "p2": { "x": 360, "y": 360 }, "value": 2.2e-6 },
      { "id": "w2", "type": "wire", "p1": { "x": 360, "y": 360 }, "p2": { "x": 160, "y": 360 } },
      { "id": "g1", "type": "ground", "p1": { "x": 260, "y": 360 }, "p2": { "x": 260, "y": 360 } }
    ]
  },
  diode_clipper: {
    name: "二极管双向限幅钳位",
    description: "±10V 正弦经两只反向并联二极管双向限幅至约 ±0.7V",
    elements: [
      { "id": "v1", "name": "AC_IN", "type": "voltage", "p1": { "x": 120, "y": 340 }, "p2": { "x": 120, "y": 240 }, "value": 10, "waveType": "AC", "freq": 50 },
      { "id": "w1", "type": "wire", "p1": { "x": 120, "y": 240 }, "p2": { "x": 200, "y": 240 } },
      { "id": "r1", "name": "R_LIM", "type": "resistor", "p1": { "x": 200, "y": 240 }, "p2": { "x": 280, "y": 240 }, "value": 100 },
      { "id": "w2", "type": "wire", "p1": { "x": 280, "y": 240 }, "p2": { "x": 360, "y": 240 } },
      { "id": "d1", "name": "D1", "type": "diode", "p1": { "x": 280, "y": 240 }, "p2": { "x": 280, "y": 340 } },
      { "id": "d2", "name": "D2", "type": "diode", "p1": { "x": 360, "y": 340 }, "p2": { "x": 360, "y": 240 } },
      { "id": "t1", "name": "V_CLIP", "type": "terminal", "p1": { "x": 360, "y": 240 }, "p2": { "x": 360, "y": 240 } },
      { "id": "w3", "type": "wire", "p1": { "x": 360, "y": 340 }, "p2": { "x": 120, "y": 340 } },
      { "id": "g1", "type": "ground", "p1": { "x": 240, "y": 340 }, "p2": { "x": 240, "y": 340 } }
    ]
  },
  boost_inductor: {
    name: "电感断电高压尖峰",
    description: "开关断开瞬间电感电流被强迫流过 1e8Ω 开路电阻，产生高压尖峰（危险！续流二极管可消除）",
    elements: [
      { "id": "v1", "name": "DC_IN", "type": "voltage", "p1": { "x": 140, "y": 360 }, "p2": { "x": 140, "y": 260 }, "value": 5, "waveType": "DC" },
      { "id": "w1", "type": "wire", "p1": { "x": 140, "y": 260 }, "p2": { "x": 200, "y": 260 } },
      { "id": "sw1", "name": "SW1", "type": "switch", "p1": { "x": 200, "y": 260 }, "p2": { "x": 280, "y": 260 }, "control": "time", "timeOn": 0, "timeOff": 0.015, "state": true },
      { "id": "w2", "type": "wire", "p1": { "x": 280, "y": 260 }, "p2": { "x": 360, "y": 260 } },
      { "id": "l1", "name": "L_LOAD", "type": "inductor", "p1": { "x": 360, "y": 260 }, "p2": { "x": 360, "y": 360 }, "value": 0.1 },
      { "id": "t1", "name": "V_KICK", "type": "terminal", "p1": { "x": 360, "y": 260 }, "p2": { "x": 360, "y": 260 } },
      { "id": "w3", "type": "wire", "p1": { "x": 360, "y": 360 }, "p2": { "x": 140, "y": 360 } },
      { "id": "g1", "type": "ground", "p1": { "x": 260, "y": 360 }, "p2": { "x": 260, "y": 360 } }
    ]
  },
  freewheel: {
    name: "电感续流二极管钳位",
    description: "电感两端并联续流二极管，开关断开后输出电压被钳位在约 −0.7 V。",
    elements: [
      { "id": "v1", "name": "DC_IN", "type": "voltage", "p1": { "x": 140, "y": 260 }, "p2": { "x": 140, "y": 360 }, "value": 5, "waveType": "DC" },
      { "id": "w1", "type": "wire", "p1": { "x": 140, "y": 260 }, "p2": { "x": 200, "y": 260 } },
      { "id": "sw1", "name": "SW1", "type": "switch", "p1": { "x": 200, "y": 260 }, "p2": { "x": 280, "y": 260 }, "control": "time", "timeOn": 0, "timeOff": 0.015, "state": true },
      { "id": "w2", "type": "wire", "p1": { "x": 280, "y": 260 }, "p2": { "x": 360, "y": 260 } },
      { "id": "l1", "name": "L_LOAD", "type": "inductor", "p1": { "x": 360, "y": 260 }, "p2": { "x": 360, "y": 360 }, "value": 0.1 },
      { "id": "w3", "type": "wire", "p1": { "x": 360, "y": 260 }, "p2": { "x": 460, "y": 260 } },
      { "id": "w4", "type": "wire", "p1": { "x": 360, "y": 360 }, "p2": { "x": 460, "y": 360 } },
      { "id": "d1", "name": "D_FW", "type": "diode", "p1": { "x": 460, "y": 360 }, "p2": { "x": 460, "y": 260 } },
      { "id": "t1", "name": "V_SW", "type": "terminal", "p1": { "x": 360, "y": 260 }, "p2": { "x": 360, "y": 260 } },
      { "id": "w5", "type": "wire", "p1": { "x": 360, "y": 360 }, "p2": { "x": 140, "y": 360 } },
      { "id": "g1", "type": "ground", "p1": { "x": 260, "y": 360 }, "p2": { "x": 260, "y": 360 } }
    ]
  },
  divider: {
    name: '直流电阻分压器',
    description: '12 V 电源接 2 kΩ 和 1 kΩ 串联电阻。打开直流工作点，核对 VOUT 为 4 V、支路电流为 4 mA。',
    elements: [
      { id: 'v1', type: 'voltage', name: 'VIN', p1: { x: 120, y: 180 }, p2: { x: 120, y: 320 }, waveType: 'DC', value: 12 },
      { id: 'r1', type: 'resistor', name: 'R1', p1: { x: 120, y: 180 }, p2: { x: 280, y: 180 }, value: 2000 },
      { id: 'w1', type: 'wire', p1: { x: 280, y: 180 }, p2: { x: 400, y: 180 } },
      { id: 'r2', type: 'resistor', name: 'R2', p1: { x: 400, y: 180 }, p2: { x: 400, y: 320 }, value: 1000 },
      { id: 'w2', type: 'wire', p1: { x: 120, y: 320 }, p2: { x: 400, y: 320 } },
      { id: 'g1', type: 'ground', p1: { x: 260, y: 320 } },
      { id: 't1', type: 'terminal', name: 'VOUT', p1: { x: 400, y: 180 } },
    ],
  },
  lowpass: {
    name: 'RC 低通滤波器',
    description: '1 kΩ 与 1 µF，截止频率约 159.15 Hz。对 VOUT 扫频可读出 −3.01 dB 和 −45°。',
    elements: [
      { id: 'v1', type: 'voltage', name: 'VIN', p1: { x: 120, y: 180 }, p2: { x: 120, y: 320 }, waveType: 'AC', value: 5, freq: 100 },
      { id: 'r1', type: 'resistor', name: 'R1', p1: { x: 120, y: 180 }, p2: { x: 280, y: 180 }, value: 1000 },
      { id: 'w1', type: 'wire', p1: { x: 280, y: 180 }, p2: { x: 400, y: 180 } },
      { id: 'c1', type: 'capacitor', name: 'C1', p1: { x: 400, y: 180 }, p2: { x: 400, y: 320 }, value: 1e-6 },
      { id: 'w2', type: 'wire', p1: { x: 120, y: 320 }, p2: { x: 400, y: 320 } },
      { id: 'g1', type: 'ground', p1: { x: 260, y: 320 } },
      { id: 't1', type: 'terminal', name: 'VOUT', p1: { x: 400, y: 180 } },
    ],
  },
  voltageGain: {
    name: '压控电压放大器',
    description: 'E1 的电压增益为 3，1 V 峰值正弦输入，负载两端得到 3 V 峰值。',
    elements: controlledExample('vcvs', 3),
  },
  transconductance: {
    name: '压控电流源与负载',
    description: 'G1 的跨导为 2 mS，1 kΩ 负载上的输出电压与输入反相，幅值为输入的 2 倍。',
    elements: controlledExample('vccs', 0.002),
  },
  buckIdeal: {
    name: 'Buck 理想同步降压（CCM）',
    description: '0–12 V 方波等效同步桥臂，2 kHz、占空比 40%。观察 L1 三角电流和 4.8 V 输出。',
    elements: buckExample('ideal'),
  },
  buckAsync: {
    name: 'Buck 二极管续流（CCM）',
    description: '12 V 经 PWM 开关向 4 Ω 负载供电。关断时 D1 续流，观察 SW 负压和输出压降。',
    elements: buckExample('async'),
  },
  buckDcm: {
    name: 'Buck 轻载断续导通（DCM）',
    description: '负载为 40 Ω。将时基调至 2 ms，通道 B 选 SW，观察 L1 电流归零后的第三个电平。',
    elements: buckExample('dcm'),
  },
  buckTwoStage: {
    name: 'Buck 两级 LC 输出滤波',
    description: '异步 Buck 增加 L2、C2，比较 VMID 和 VOUT 的纹波与启动过冲。',
    elements: buckExample('filter'),
  },
  buckLoadStep: {
    name: 'Buck 负载电流阶跃',
    description: '异步 Buck 在 20 ms 时额外抽取 0.5 A，观察电容放电、输出跌落和电感电流恢复。',
    elements: buckExample('step'),
  },
}

/** 开环对照组。只有同步等效可直接驱动 SW，异步关断时由 D1 和 L1 决定节点电位。 */
function buckExample(mode: 'ideal' | 'async' | 'dcm' | 'filter' | 'step'): CircuitElement[] {
  const pwm = { freq: 2000, duty: 40 }
  const input = mode === 'ideal' ? 260 : 100
  const output = mode === 'filter' ? 600 : 440
  const load = output + 120
  const right = mode === 'step' ? load + 140 : load
  const top = (x: number) => ({ x, y: 160 })
  const bottom = (x: number) => ({ x, y: 360 })
  const elements: CircuitElement[] = []
  if (mode === 'ideal') {
    elements.push({
      id: 'v1', type: 'voltage', name: 'PWM', p1: top(input), p2: bottom(input),
      waveType: 'SQUARE', value: 6, offset: 6, ...pwm,
    })
  } else {
    elements.push(
      { id: 'v1', type: 'voltage', name: 'VIN', p1: top(input), p2: bottom(input), waveType: 'DC', value: 12 },
      { id: 'sw1', type: 'switch', name: 'S1', p1: top(input), p2: top(260), control: 'pwm', state: true, ...pwm },
      { id: 'd1', type: 'diode', name: 'D1', p1: bottom(260), p2: top(260) },
    )
  }
  elements.push(
    { id: 'l1', type: 'inductor', name: 'L1', p1: top(260), p2: top(440), value: 2.2e-3 },
    { id: 'c1', type: 'capacitor', name: 'C1', p1: top(440), p2: bottom(440), value: 220e-6 },
    { id: 't1', type: 'terminal', name: 'VOUT', p1: top(load) },
    { id: 't2', type: 'terminal', name: 'SW', p1: top(260) },
  )
  if (mode === 'filter') {
    elements.push(
      { id: 'l2', type: 'inductor', name: 'L2', p1: top(440), p2: top(output), value: 680e-6 },
      { id: 'c2', type: 'capacitor', name: 'C2', p1: top(output), p2: bottom(output), value: 100e-6 },
      { id: 't3', type: 'terminal', name: 'VMID', p1: top(440) },
    )
  }
  if (mode === 'step') {
    elements.push({
      id: 'i1', type: 'current', name: 'I_STEP', p1: top(right), p2: bottom(right),
      waveType: 'STEP', value: 0.5, stepTime: 0.02,
    })
  }
  elements.push(
    { id: 'r1', type: 'resistor', name: 'RL', p1: top(load), p2: bottom(load), value: mode === 'dcm' ? 40 : 4 },
    { id: 'w1', type: 'wire', p1: top(output), p2: top(right) },
    { id: 'w2', type: 'wire', p1: bottom(input), p2: bottom(right) },
    { id: 'g1', type: 'ground', p1: bottom(340) },
  )
  return elements
}

function controlledExample(type: 'vcvs' | 'vccs', value: number): CircuitElement[] {
  return [
    { id: 'v1', type: 'voltage', name: 'VIN', p1: { x: 80, y: 160 }, p2: { x: 80, y: 320 }, waveType: 'AC', value: 1, freq: 100 },
    { id: 'w1', type: 'wire', p1: { x: 80, y: 160 }, p2: { x: 200, y: 160 } },
    { id: 'w2', type: 'wire', p1: { x: 80, y: 320 }, p2: { x: 440, y: 320 } },
    {
      id: 'dep', name: type === 'vcvs' ? 'E1' : 'G1', type, value,
      cp: { x: 200, y: 160 }, cn: { x: 200, y: 320 }, p1: { x: 300, y: 160 }, p2: { x: 300, y: 320 },
    },
    { id: 'w3', type: 'wire', p1: { x: 300, y: 160 }, p2: { x: 440, y: 160 } },
    { id: 'r1', type: 'resistor', name: 'RL', p1: { x: 440, y: 160 }, p2: { x: 440, y: 320 }, value: 1000 },
    { id: 't1', type: 'terminal', name: 'VOUT', p1: { x: 440, y: 160 } },
    { id: 'g1', type: 'ground', p1: { x: 240, y: 320 } },
  ]
}
