import { useEffect, useState } from 'react'
import { BookOpen, Bot, Camera, Check, Clipboard, Compass, Download, GraduationCap, Share2 } from 'lucide-react'
import { planRoles, roleMessages, localRoles, mergeRoleReplies, roleReport } from '../utils/planRoles'
import { parseAIJson } from '../utils/planAI'
import { chatLLM } from '../utils/llm'
import './PlanRoles.css'

const icons = { planner: Compass, culture: BookOpen, teacher: GraduationCap, director: Camera }

export function RolePicker({ selected, onChange }) {
  return <div className="pr-picker">
    <div className="pr-heading"><strong><Bot size={17} />专业智能体</strong>
      <span>可多选 · 已选 {selected.length} 位</span>
      <button type="button" onClick={() => onChange(selected.length === planRoles.length ? [] : planRoles.map((r) => r.id))}>
        {selected.length === planRoles.length ? '清空' : '全选'}
      </button>
    </div>
    <div className="pr-grid">
      {planRoles.map((r) => {
        const Icon = icons[r.id]
        const on = selected.includes(r.id)
        return <button type="button" key={r.id} aria-pressed={on}
          onClick={() => onChange(on ? selected.filter((id) => id !== r.id) : [...selected, r.id])}>
          <Icon size={19} /><span><b>{r.name}</b><small>{r.output}</small></span>{on && <Check size={15} />}
        </button>
      })}
    </div>
    <p>{selected.length ? '按站点、时长和同行类型分别创作，不发送原始需求。每份成果均可下载或转发。' : '生成基础行程，不调用专业智能体。'}</p>
  </div>
}

function ReportActions({ plan, date, outputs, current, scope, setScope }) {
  const [message, setMessage] = useState('')
  const [manual, setManual] = useState(false)
  const reports = scope === 'all' ? outputs : [current]
  const title = '嘉州文脉-' + date + '-' + (reports.length > 1 ? '多角色活化方案' : current.output)
  const text = roleReport(plan, reports, date)
  function download() {
    const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = title + '.txt'
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 30000)
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setMessage('已复制完整内容，可粘贴转发。')
    } catch {
      setManual(true)
      setMessage('请选中下方文字复制转发。')
    }
  }
  async function share() {
    if (navigator.share) {
      try { await navigator.share({ title, text }); return }
      catch (e) { if (e.name === 'AbortError') return }
    }
    await copy()
  }
  return <div className="pr-export">
    <div className="pr-actions">
      {outputs.length > 1 && <select aria-label="成果导出范围" value={scope} onChange={(e) => { setScope(e.target.value); setMessage(''); setManual(false) }}>
        <option value="all">全部角色与行程</option><option value="one">当前角色与行程</option>
      </select>}
      <button type="button" onClick={download}><Download size={15} />下载成果</button>
      <button type="button" onClick={share}><Share2 size={15} />转发成果</button>
      <button type="button" onClick={copy}><Clipboard size={14} />复制全文</button>
    </div>
    {message && <p role="status">{message}</p>}
    {manual && <textarea readOnly value={text} aria-label="成果全文" onFocus={(e) => e.target.select()} />}
  </div>
}

export function RoleResults({ plan, date, ready }) {
  const [active, setActive] = useState(0)
  const [scope, setScope] = useState('all')
  const [answer, setAnswer] = useState(null)
  const [retry, setRetry] = useState({ round: 0, keep: {} })
  const round = retry.round || 0
  const roles = planRoles.filter((r) => plan.roleIds.includes(r.id))
  const drafts = localRoles(plan, roles)
  const payload = JSON.stringify(roles.map((r) => ({ id: r.id, messages: roleMessages(plan, [r]) })))
  const completed = answer?.round === round ? Object.keys(answer.raw).length : 0
  const loading = ready && completed < roles.length
  useEffect(() => {
    if (!ready) return
    const controller = new AbortController()
    const queue = JSON.parse(payload).filter(({ id }) => !retry.keep?.[id])
    async function worker() {
      while (queue.length && !controller.signal.aborted) {
        const { id, messages } = queue.shift()
        let lines = null, error = ''
        try {
          const text = await chatLLM(messages, controller.signal, 'plan-role')
          const output = parseAIJson(text)?.[id]
          const task = planRoles.find((r) => r.id === id)
          lines = Array.isArray(output) ? output : task.headings.map((heading) => output?.[heading])
        } catch (e) {
          error = e.code === 'MODEL_AUTH' ? '模型鉴权未通过' : '模型暂时不可用'
        }
        if (controller.signal.aborted) return
        setAnswer((previous) => {
          const prior = previous?.round === round ? previous : null
          return { round, raw: { ...prior?.raw, [id]: lines }, error: error || prior?.error }
        })
      }
    }
    const timer = setTimeout(() => { void worker(); void worker() }, 350)
    return () => { clearTimeout(timer); controller.abort() }
  }, [payload, ready, retry, round])
  const outputs = mergeRoleReplies(drafts, completed ? answer.raw : null, plan)
  const current = outputs[active]
  const count = outputs.filter((r) => r.ai).length
  function regenerate() {
    const keep = count === outputs.length ? {} : Object.fromEntries(outputs.filter((r) => r.ai).map((r) => [r.id, r.lines]))
    setAnswer({ round: round + 1, raw: keep })
    setRetry({ round: round + 1, keep })
  }
  return <section className="pr-results" aria-label="专业角色成果">
    <div className="pr-heading"><strong><Bot size={18} />专业角色成果</strong>
      <span role="status">{loading ? '智能体创作中 · 已返回 ' + completed + ' / ' + roles.length + '，可先看本地草案' : !ready ? '模型离线，已生成本地草案'
        : !count ? (answer?.error || '模型内容未通过核对') + '，已保留本地草案'
          : count === outputs.length ? count + ' 份 AI 成果已生成' : '已生成 ' + count + ' 份 AI 成果。' + (answer?.error || '其余内容未通过核对') + '，已保留本地草案'}</span>
      {ready && <button type="button" disabled={loading} onClick={regenerate}>
        {loading ? '创作中' : count < outputs.length ? '重试未完成角色' : '重新创作'}
      </button>}
    </div>
    {plan.stops.some(({ spot }) => spot.tier === 'study') &&
      <p className="pr-study-note">现场体验须先确认预约和开放情况。无法动手操作时，可根据档案配图完成观察记录。</p>}
    <div className="pr-tabs">{outputs.map((r, i) => (
      <button type="button" key={r.id} aria-pressed={i === active} onClick={() => setActive(i)}>{r.name}{r.ai && ' ✓'}</button>
    ))}</div>
    {outputs.map((r, i) => <article className={'pr-sheet' + (active === i ? ' active' : '')} key={r.id}>
      <h3>{r.output}<small>{r.name} · {r.ai ? 'AI 创作' : '本地草案'}</small></h3>
      {r.lines.map((line, n) => <div key={n}><b>{r.headings[n]}</b><p>{line}</p></div>)}
    </article>)}
    <ReportActions key={current.id + '-' + round + '-' + completed} plan={plan} date={date}
      outputs={outputs} current={current} scope={scope} setScope={setScope} />
  </section>
}
