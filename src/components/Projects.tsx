import { useState } from 'react'
import { ChevronRight, Download, FilePlus2, Folder, Save, Trash2, Upload } from 'lucide-react'
import type { Editor } from '../hooks/useEditor.ts'
import {
  deleteProject, listProjects, loadProject, parseElements, parseJSON, saveProject, type Project,
} from '../io/projects.ts'
import { download } from '../io/download.ts'
import { PREDEFINED_CIRCUITS } from '../sim/presets.ts'
import { IconButton } from './Controls.tsx'
import { Modal } from './Modal.tsx'

type Message = (message: string) => void
interface Props { editor: Editor, close: () => void, notify: Message }

function message(error: unknown) {
  return error instanceof Error ? error.message : '无法访问浏览器本地存储。'
}

export function SaveDialog({ editor, close, notify }: Props) {
  const [name, setName] = useState(editor.name)
  const [error, setError] = useState('')
  function submit() {
    try {
      const project = { name: name.trim(), elements: editor.elements }
      saveProject(localStorage, project)
      editor.rename(project.name)
      notify(`已保存工程「${project.name}」`)
      close()
    } catch (e) { setError(message(e)) }
  }
  return <Modal title="保存工程" close={close}>
    <form className="modal-stack" onSubmit={e => { e.preventDefault(); submit() }}>
      <label className="field">工程名称
        <input autoFocus required type="text" value={name} onChange={e => setName(e.target.value)} onFocus={e => e.target.select()} />
      </label>
      <p className="subtle">保存到当前浏览器。每次保存都创建副本，已有工程会保留。</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary"><Save size={17} />保存到本地</button>
    </form>
  </Modal>
}

type Confirm = { title: string, detail: string, run: () => void }
const tabs = ['示例电路', '我的工程', '导入', '导出'] as const
type Tab = typeof tabs[number]

function readList() {
  try {
    return { list: listProjects(localStorage), error: '' }
  } catch (e) {
    return { list: [], error: message(e) }
  }
}

export function Projects({ editor, close, notify }: Props) {
  const [tab, setTab] = useState<Tab>('示例电路')
  const [text, setText] = useState('')
  const [filename, setFilename] = useState('导入的电路')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [projects, setProjects] = useState(readList)
  const json = tab === '导出' ? JSON.stringify(editor.elements, null, 2) : ''

  function attempt(task: () => void) {
    setError('')
    try { task() } catch (e) { setError(message(e)) }
  }

  function open(project: Project, dropped = 0, preview = false) {
    editor.load(project, preview)
    close()
    notify(dropped ? `已加载，忽略 ${dropped} 个无效条目` : `已打开「${project.name}」`)
  }

  function remove(id: string, name: string) {
    setConfirm({
      title: '删除本地工程',
      detail: `删除「${name}」后无法从浏览器恢复。`,
      run: () => {
        deleteProject(localStorage, id)
        setProjects(readList())
        setConfirm(null)
      },
    })
  }

  function newProject() {
    setConfirm({
      title: '清空画布',
      detail: '将开始一个空白电路。可以用撤销恢复当前画布。',
      run: () => open({ name: '未命名电路', elements: [] }),
    })
  }

  async function readFile(file?: File) {
    if (!file) return
    try {
      const contents = await file.text()
      setText(contents)
      setFilename(file.name.replace(/\.json$/i, '') || '导入的电路')
      setError('')
    } catch { setError('无法读取文件，请粘贴 JSON 文本。') }
  }

  return <Modal title="工程管理" className="projects-dialog" close={close}>
    <div className="modal-stack">
      {confirm ? <>
        <h3>{confirm.title}</h3><p>{confirm.detail}</p>
        <div className="button-row">
          <button className="secondary" onClick={() => { setError(''); setConfirm(null) }}>取消</button>
          <button className="danger" onClick={() => attempt(confirm.run)}>确认{confirm.title}</button>
        </div>
      </> : <>
        <div className="tabs">
          {tabs.map(t => <button key={t} aria-pressed={tab === t} onClick={() => {
            setError('')
            setTab(t)
            if (t === '我的工程') setProjects(readList())
          }}>{t}</button>)}
        </div>
        {(tab === '示例电路' || tab === '我的工程') && <div className="project-heading">
          <p className="subtle">打开后替换画布，可撤销。</p>
          <button className="secondary" onClick={newProject}><FilePlus2 size={16} />新建空白</button>
        </div>}
        {tab === '示例电路' && <div className="project-list">
          {Object.entries(PREDEFINED_CIRCUITS).map(([key, example], i) => <button key={key} data-preset={key}
            onClick={() => attempt(() => open({ name: example.name, elements: parseElements(example.elements).elements }, 0, true))}>
            <span className="project-number">{String(i + 1).padStart(2, '0')}</span>
            <span><strong>{example.name}</strong><small>{example.description}</small></span>
            <ChevronRight size={16} />
          </button>)}
        </div>}
        {tab === '我的工程' && <>
          {projects.error && <p className="form-error" role="alert">{projects.error}</p>}
          {!projects.list.length && !projects.error && <p className="note">还没有本地工程。点击工具栏的保存按钮即可创建。</p>}
          <div className="project-list">
            {projects.list.map(item => <div className="saved-row" key={item.id}>
              <button disabled={!item.valid} onClick={() => attempt(() => {
                const loaded = loadProject(localStorage, item.id)
                open({ name: loaded.name, elements: loaded.elements }, loaded.dropped)
              })}>
                <Folder size={19} />
                <span><strong>{item.name}</strong>
                  <small>{item.valid ? `${item.count} 个元件` : '格式无效'}
                    {/^[0-9]{13}$/.test(item.id) && ' · ' + new Date(Number(item.id)).toLocaleString('zh-CN')}</small>
                </span>
              </button>
              <IconButton label={`删除工程 ${item.name}`} onClick={() => remove(item.id, item.name)}><Trash2 /></IconButton>
            </div>)}
          </div>
        </>}
        {tab === '导入' && <>
          <label className="field">选择电路 JSON 文件
            <input type="file" accept=".json,application/json" onChange={e => void readFile(e.target.files?.[0])} />
          </label>
          <textarea aria-label="粘贴 JSON 元件数组" value={text} placeholder="或在这里粘贴 JSON 元件数组"
            onChange={e => setText(e.target.value)} />
          <button className="primary" disabled={!text.trim()} onClick={() => attempt(() => {
            const parsed = parseJSON(text)
            open({ name: filename, elements: parsed.elements }, parsed.dropped)
          })}><Upload size={16} />确认导入</button>
        </>}
        {tab === '导出' && <>
          <textarea aria-label="电路 JSON" value={json} readOnly onFocus={e => e.target.select()} />
          <button className="primary" onClick={() => download(editor.name, json, 'json')}>
            <Download size={16} />下载 JSON
          </button>
        </>}
      </>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  </Modal>
}
