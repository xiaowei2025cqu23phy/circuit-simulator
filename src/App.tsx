import { useRef, useState } from 'react'
import { CircuitCanvas } from './components/CircuitCanvas.tsx'
import { ClockDisplay, Header, type Commands } from './components/Header.tsx'
import { Inspector } from './components/Inspector.tsx'
import { Library } from './components/Library.tsx'
import { Help } from './components/Help.tsx'
import { Modal } from './components/Modal.tsx'
import { Oscilloscope } from './components/Oscilloscope.tsx'
import { Projects, SaveDialog } from './components/Projects.tsx'
import { AnalysisDialog } from './components/AnalysisDialog.tsx'
import { useEditor } from './hooks/useEditor.ts'
import { useInterface } from './hooks/useInterface.ts'
import { useShortcuts } from './hooks/useShortcuts.ts'
import { useSimulation } from './hooks/useSimulation.ts'
import { PREDEFINED_CIRCUITS } from './sim/presets.ts'
import { parseElements } from './io/projects.ts'

const preset = PREDEFINED_CIRCUITS.lowpass
const initial = { name: preset.name, elements: parseElements(preset.elements).elements }
type Overlay = 'library' | 'inspector' | 'help' | 'projects' | 'save' | 'analysis' | 'more' | null

export default function App() {
  const { mobile, dark, toggleTheme, toast, notify } = useInterface()
  const { sim, controls } = useSimulation(initial.elements)
  const editor = useEditor(initial, sim, notify)
  const [overlay, setOverlay] = useState<Overlay>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const close = () => setOverlay(null)
  const openLibrary = () => setOverlay('library')
  const openInspector = () => setOverlay('inspector')
  const commands: Commands = {
    project: () => setOverlay('projects'), save: () => setOverlay('save'), more: () => setOverlay('more'),
    analysis: () => setOverlay('analysis'), help: () => setOverlay('help'), theme: toggleTheme,
    toggle: () => { editor.chooseTool('select'); sim.toggle() },
    step: () => { editor.chooseTool('select'); sim.step(); close() },
  }

  useShortcuts({
    editor, ...commands, open: commands.project,
    search: () => {
      if (mobile) openLibrary()
      requestAnimationFrame(() => searchRef.current?.focus())
    },
  })

  return (
    <div className="workbench">
      <Header name={editor.name} commands={commands} sim={sim} controls={controls} dark={dark} />
      <div className="workspace">
        {!mobile && <Library editor={editor} searchRef={searchRef} />}
        <main>
          <CircuitCanvas editor={editor} key={editor.viewKey} sim={sim} controls={controls}
            openLibrary={openLibrary} openInspector={openInspector} />
          <Oscilloscope sim={sim} controls={controls} elements={editor.elements} name={editor.name} />
        </main>
        {!mobile && <Inspector editor={editor} sim={sim} controls={controls} />}
      </div>

      {overlay === 'library' && <Modal title="元件库" className="drawer left" close={close}>
        <Library editor={editor} searchRef={searchRef} close={close} />
      </Modal>}
      {overlay === 'inspector' && <Modal title="元件属性" className="drawer right" close={close}>
        <Inspector editor={editor} sim={sim} controls={controls} />
      </Modal>}
      {overlay === 'more' && <Modal title="更多选项" close={close}>
        <div className="modal-stack">
          <ClockDisplay sim={sim} controls={controls} />
          <button className="secondary" onClick={commands.step} disabled={controls.status === 'running'}>单步仿真</button>
          <button className="secondary" onClick={commands.save}>保存工程</button>
          <button className="secondary" onClick={commands.theme}>{dark ? '切换为浅色' : '切换为深色'}</button>
          <button className="secondary" onClick={commands.help}>使用帮助</button>
        </div>
      </Modal>}
      {overlay === 'projects' && <Projects editor={editor} notify={notify} close={close} />}
      {overlay === 'save' && <SaveDialog editor={editor} notify={notify} close={close} />}
      {overlay === 'help' && <Help close={close} />}
      {overlay === 'analysis' && <AnalysisDialog name={editor.name} elements={editor.elements}
        output={controls.probes[1].id} close={close} />}
      {toast && <div role="status" className="toast">{toast}</div>}
    </div>
  )
}
