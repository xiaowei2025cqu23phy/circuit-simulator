import {
  isDevice, pointsOf, ptToStr, wireSegments,
  type CircuitElement, type Device, type Point,
} from './model.ts'

export class DSU {
  private parent = new Map<string, string>()

  find(key: string): string {
    let root = key
    while (this.parent.has(root)) root = this.parent.get(root)!
    while (this.parent.has(key)) {
      const next = this.parent.get(key)!
      this.parent.set(key, root)
      key = next
    }
    return root
  }

  union(a: string, b: string) {
    const first = this.find(a)
    const second = this.find(b)
    if (first !== second) this.parent.set(first, second)
  }
}

export function isPointOnSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (dx === 0 && dy === 0) return a.x === p.x && a.y === p.y
  const cross = (p.y - a.y) * dx - (p.x - a.x) * dy
  const dot = (p.x - a.x) * dx + (p.y - a.y) * dy
  return Math.abs(cross) <= 1e-6 && dot >= 0 && dot <= dx * dx + dy * dy
}

/** 平行或共线由端点扫描处理。额外交叉点只连接导线，不把相邻网格的管脚吸入。 */
export function intersection(a: Point, b: Point, c: Point, d: Point): Point | null {
  const dx = b.x - a.x, dy = b.y - a.y
  const ex = d.x - c.x, ey = d.y - c.y
  const denom = dx * ey - dy * ex
  if (denom === 0) return null
  const t = ((c.x - a.x) * ey - (c.y - a.y) * ex) / denom
  const u = ((c.x - a.x) * dy - (c.y - a.y) * dx) / denom
  if (t < 0 || t > 1 || u < 0 || u > 1) return null
  return { x: a.x + t * dx, y: a.y + t * dy }
}

export type Connected = Device & { n1: number, n2: number, positive: number, negative: number }
export type Netlist = ReturnType<typeof createNetlist>

export function netName(el: CircuitElement) {
  return (el.type === 'label' ? el.value : el.type === 'terminal' ? el.name ?? '' : '').trim()
}

const GROUND = 'GND_SUPER'

/** 归并连线、同名网络和接地，再统一编号。地用 -1 表示，不占矩阵行。 */
export function createNetlist(elements: CircuitElement[]) {
  const dsu = new DSU()
  const allPts = elements.flatMap(pointsOf)
  const wires = elements.flatMap(el => el.type === 'wire' ? wireSegments(el) : [])
  let grounded = false
  for (const el of elements) {
    const name = netName(el).toUpperCase()
    if (el.type === 'ground' || name === 'GND' || name === '0V') {
      dsu.union(ptToStr(el.p1), GROUND)
      grounded = true
    } else if (name) dsu.union(ptToStr(el.p1), `net:${name}`)
  }
  if (!grounded) throw new Error('缺少接地端。请放置接地元件或命名为 GND 的端子。')
  for (let i = 0; i < wires.length; i++) {
    const [a, b] = wires[i]
    const start = ptToStr(a)
    dsu.union(start, ptToStr(b))
    for (const p of allPts) {
      if (isPointOnSegment(p, a, b)) dsu.union(ptToStr(p), start)
    }
    for (let j = 0; j < i; j++) {
      const [c, d] = wires[j]
      if (intersection(a, b, c, d)) dsu.union(start, ptToStr(c))
    }
  }

  const finalGroundRoot = dsu.find(GROUND)
  const nodeMap: Record<string, number> = Object.create(null)
  const nodePoints: Point[] = []
  const indexOf = (pt: Point) => {
    const root = dsu.find(ptToStr(pt))
    if (root === finalGroundRoot) return -1
    if (nodeMap[root] === undefined) nodeMap[root] = nodePoints.push(pt) - 1
    return nodeMap[root]
  }

  const validEls: Connected[] = []
  for (const el of elements) {
    if (!isDevice(el)) continue
    const n1 = indexOf(el.p1), n2 = indexOf(el.p2)
    if (n1 === n2 && (el.type === 'voltage' || el.type === 'vcvs')) {
      throw new Error(`电压源 ${el.name || el.id} 的输出端短路，请检查交叉导线和标签。`)
    }
    validEls.push({
      ...el, n1, n2, positive: el.cp ? indexOf(el.cp) : -1, negative: el.cn ? indexOf(el.cn) : -1,
    })
  }
  const N = nodePoints.length
  if (!validEls.length || !N) throw new Error('未发现有效电路，请连接元件与接地端。')
  const pointMap = new Map<string, number>()
  for (const pt of allPts) {
    const key = ptToStr(pt)
    const root = dsu.find(key)
    const index = root === finalGroundRoot ? -1 : nodeMap[root]
    if (index === undefined) throw new Error('存在悬空导线或端子，请将其连接到元件。')
    pointMap.set(key, index)
  }
  const nodeNames = nodePoints.map((_, i) => `N${i + 1}`)
  const probeNodes: Record<string, number> = Object.create(null)
  for (const el of elements) {
    if (isDevice(el)) continue
    const node = pointMap.get(ptToStr(el.p1))!
    probeNodes[el.id] = node
    if (node >= 0 && netName(el)) {
      nodeNames[node] = netName(el)
      nodePoints[node] = el.p1
    }
  }

  const branchEls = validEls.filter(el => ['voltage', 'inductor', 'vcvs'].includes(el.type))
  const branchMap: Record<string, number> = Object.create(null)
  branchEls.forEach((el, i) => { branchMap[el.id] = N + i })
  const M = branchEls.length
  return {
    N, M, size: N + M, validEls, branchEls, branchMap, nodePoints, nodeNames,
    probeNodes, pointEntries: [...pointMap], dsu, finalGroundRoot, nodeMap,
  }
}

/**
 * 分开检查电流通路和电位约束。VCCS 的输出可传导电流，控制端提供
 * 电压差约束，允许反馈跨导构成等效电阻。具体约束是否独立由 LU 检验。
 */
export function checkConnectivity(net: Netlist, dc: boolean) {
  const paths = new DSU()
  const references = new DSU()
  for (const el of net.validEls) {
    if (el.type === 'current' || (dc && el.type === 'capacitor')) continue
    if (el.type === 'vccs' && (!el.value || el.positive === el.negative || el.n1 === el.n2)) continue
    paths.union(String(el.n1), String(el.n2))
    if (el.type !== 'vccs') references.union(String(el.n1), String(el.n2))
    if ((el.type === 'vccs' || el.type === 'vcvs') && el.value) {
      references.union(String(el.positive), String(el.negative))
    }
  }
  for (let i = 0; i < net.N; i++) {
    if (paths.find(String(i)) !== paths.find('-1') || references.find(String(i)) !== references.find('-1')) {
      const detail = dc ? '直流下电容开路，请补充直流通路。' : '请检查接地、负载和控制端连线。'
      throw new Error(`悬空节点 ${net.nodeNames[i]}（${ptToStr(net.nodePoints[i])}）。${detail}`)
    }
  }
}
