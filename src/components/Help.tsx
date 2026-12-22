import { Modal } from './Modal.tsx'

const shortcuts = [
  ['Q / M / H / X', '选择、移动、平移、删除'],
  ['W / T / N / G', '导线、端子、标签、接地'],
  ['R / C / L / D / S', '电阻、电容、电感、二极管、开关'],
  ['V / I / E / J', '电压源、电流源、压控电压源、压控电流源'],
  ['Shift + R / 方向键', '顺时针旋转 90°、按网格移动'],
  ['Ctrl + A / C / V / D', '全选、复制、粘贴、创建副本'],
  ['Ctrl + Z / Y', '撤销、重做，也可用 Ctrl + Shift + Z 重做'],
  ['Ctrl + S / O', '保存工程、打开工程管理'],
  ['Delete / Esc', '删除所选、取消操作或关闭弹窗'],
  ['空格 / F', '运行或暂停、适应画布'],
  ['/', '搜索元件'],
]

export function Help({ close }: { close: () => void }) {
  return <Modal title="使用帮助" close={close} className="help-dialog">
    <div className="modal-stack">
      <h3>绘制与编辑</h3>
      <p>在元件库中选择元件，在画布上点按或拖拽放置。导线需要拖出起点和终点，交叉即连接。正交模式下按住 Shift 可切换拐弯方向。</p>
      <p>按 Q 回到选择工具。拖动元件或端点可移动或重连。在空白处拖出矩形可框选，按住 Shift 点击可加选或移除。右键拖动画布，滚轮或双指缩放。</p>
      <h3>仿真与探测</h3>
      <p>放置接地端，点击运行仿真。点击元件可切换 A 通道，点击示波器中的通道名称可分别选择测点和电压或电流。手动开关在仿真中点击切换。</p>
      <p>在波形上拖动光标可读数。测量与 CSV 只使用当前窗口。示例的预览取最初 40 ms，运行从零开始。修改步长会重启求解，停止后可继续修改布线。</p>
      <h3>分析</h3>
      <p>直流工作点显示节点电位和各支路功率。交流扫频用单位激励计算增益与相位。可打开 RC 低通示例，选择 VIN 和 VOUT，查看约 159 Hz 的截止点。</p>
      <h3>快捷键</h3>
      <dl className="shortcuts">{shortcuts.map(([keys, action]) =>
        <div key={keys}><dt>{keys}</dt><dd>{action}</dd></div>)}</dl>
    </div>
  </Modal>
}
