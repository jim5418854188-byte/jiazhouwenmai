import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import GoBack from '../components/GoBack'
import {
  ShieldCheck, ArrowLeft, Download, Inbox, CheckCircle2, XCircle,
  Hourglass, Archive, RotateCcw, AlertTriangle,
} from 'lucide-react'
import counties from '../data/counties.json'
import { api } from '../api/client'
import MomentReview from '../components/MomentReview'
import GovernanceReview from '../components/GovernanceReview'
import './ReviewPage.css'

const TYPE_LABEL = {
  relics: '文物古迹',
  heritage: '非遗民俗',
  figures: '乡土人物',
  foods: '风味物产',
  correction: '史料纠错',
  shop: '好店入驻',
}

// 各类型在审核台可编辑的"入库字段"（管理员编辑后优先于用户原始内容入库）
const EDIT_FIELDS = {
  relics: [{ k: 'level', label: '级别', ph: '如：全国重点文物保护单位' }],
  heritage: [{ k: 'level', label: '级别', ph: '如：国家级非物质文化遗产' }],
  figures: [{ k: 'dynasty', label: '朝代', ph: '如：清代 / 民国' }],
  foods: [
    { k: 'category', label: '类别', ph: '如：小吃 / 特产' },
    { k: 'taste', label: '口味', ph: '如：麻辣 / 鲜香' },
  ],
  customs: [
    { k: 'time', label: '时期', ph: '如：农历正月' },
    { k: 'category', label: '类别', ph: '如：节庆 / 民俗' },
  ],
  scenic: [
    { k: 'grade', label: '等级', ph: '如：4A 景区' },
    { k: 'category', label: '类别', ph: '如：自然风光' },
  ],
  // 好店不进主资源库，编辑的是名录里的招牌 / 品类信息
  shop: [
    { k: 'category', label: '经营品类', ph: '如：甜品冰粉 / 文创手作' },
    { k: 'products', label: '招牌产品', ph: '逗号分隔，如：三鲜冰粉，凉糕' },
  ],
}
const HAS_COORD = new Set(['relics', 'heritage', 'scenic'])
// 可入库的类型（纠错不建条目）
const MERGEABLE = new Set(['relics', 'heritage', 'figures', 'foods', 'customs', 'scenic'])

const initEditForm = (c) => {
  const ef = EDIT_FIELDS[c.type] || []
  const d = c.draft || {}
  const f = { name: c.name || '', county: c.county || '', desc: c.desc || '' }
  ef.forEach(({ k }) => { f[k] = d[k] != null ? d[k] : '' })
  if (HAS_COORD.has(c.type)) {
    f.lat = d.lat != null ? d.lat : ''
    f.lng = d.lng != null ? d.lng : ''
  }
  return f
}

const STATUS = {
  pending: { label: '待审核', cls: 'pending' },
  checking: { label: '核对中', cls: 'checking' },
  passed: { label: '已入库', cls: 'passed' },
  rejected: { label: '已驳回', cls: 'rejected' },
}

const TABS = [
  { id: 'all', label: '全部' },
  { id: 'pending', label: '待审核' },
  { id: 'checking', label: '核对中' },
  { id: 'passed', label: '已入库' },
  { id: 'rejected', label: '已驳回' },
]

const fmtDate = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export default function ReviewPage() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [fetchErr, setFetchErr] = useState('')
  const [tab, setTab] = useState('all')
  const [typeFilter, setTypeFilter] = useState('')
  const [countyFilter, setCountyFilter] = useState('')
  // 正在填写审核意见的线索：{ id, status }
  const [draft, setDraft] = useState(null)
  const [noteText, setNoteText] = useState('')
  const [err, setErr] = useState('')
  const [flash, setFlash] = useState('')
  // 正在编辑入库字段的线索 + 表单值
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({})
  const [editErr, setEditErr] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  // 审核台顶部切换：线索审核（投稿入库） / 研学动态（社区审核）
  const [mode, setMode] = useState('线索')

  useEffect(() => {
    let alive = true
    setLoading(true)
    api
      .get('/api/submissions', true)
      .then((data) => { if (alive) { setList(Array.isArray(data) ? data : []); setFetchErr('') } })
      .catch((e) => { if (alive) setFetchErr(e.message || '加载失败') })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [])

  const stat = (s) => (s ? list.filter((x) => x.status === s).length : list.length)

  const filtered = useMemo(() => list.filter((c) => {
    if (tab !== 'all' && c.status !== tab) return false
    if (typeFilter && c.type !== typeFilter) return false
    if (countyFilter && c.county !== countyFilter) return false
    return true
  }), [list, tab, typeFilter, countyFilter])

  // 写入审核结果：调后端 PATCH（管理员 JWT 校验），成功后更新本地列表
  const applyStatus = async (id, status, note) => {
    try {
      const updated = await api.patch(`/api/submissions/${id}`, { status, reviewNote: note || '' }, true)
      setList((prev) => prev.map((x) => (x.id === id ? updated : x)))
      // 闭环反馈：让用户看清"入库 / 移出资源库"已真正生效
      const kind = list.find((x) => x.id === id)?.type
      if (status === 'passed') {
        setFlash(updated.merged
          ? '已录入主资源库，可在对应区县页 / 分类资源库 / 地图查看，且署名了提供者'
          : kind === 'shop'
            ? '已通过：商家出现在「嘉州好店」名录，并进入活化方案候选池（不写入地图资源库）'
            : '该线索为史料纠错，已标记核实，不新增条目')
      } else if (updated.merged === false && (updated.mergedId)) {
        setFlash('已通过 → 已撤销，对应条目已从资源库移出')
      }
      setTimeout(() => setFlash(''), 4000)
    } catch (e) {
      setErr(e.message || '审核提交失败')
    }
  }

  const openDraft = (id, status) => {
    setErr('')
    setNoteText('')
    setDraft({ id, status })
  }

  const confirmDraft = async () => {
    if (!draft) return
    // 驳回必须写明理由——提交者会看到，这是对共建者的基本尊重
    if (draft.status === 'rejected' && noteText.trim().length < 5) {
      setErr('驳回请写明理由（不少于 5 字），提交者会看到这段话')
      return
    }
    await applyStatus(draft.id, draft.status, noteText.trim())
    setDraft(null)
    setNoteText('')
    setErr('')
  }

  const backToPending = (id) => applyStatus(id, 'pending', '')

  // 打开某条线索的"入库字段编辑"表单（管理员同意 → 编辑 → 入库）
  const openEdit = (c) => {
    setEditErr('')
    setEditingId(c.id)
    setEditForm(initEditForm(c))
  }
  const cancelEdit = () => {
    setEditingId(null)
    setEditForm({})
    setEditErr('')
  }
  // 保存编辑：merge=true 表示"保存并入库"（采用编辑后的内容入库），否则仅保存草稿
  const saveEdit = async (merge) => {
    const c = list.find((x) => x.id === editingId)
    if (!c) return
    setEditSaving(true)
    setEditErr('')
    const ef = EDIT_FIELDS[c.type] || []
    const edit = { name: editForm.name, county: editForm.county, desc: editForm.desc }
    ef.forEach(({ k }) => { if (editForm[k] !== '' && editForm[k] != null) edit[k] = editForm[k] })
    if (HAS_COORD.has(c.type)) {
      if (editForm.lat !== '' && editForm.lat != null) edit.lat = editForm.lat
      if (editForm.lng !== '' && editForm.lng != null) edit.lng = editForm.lng
    }
    try {
      const body = { edit }
      if (merge) body.status = 'passed'
      const updated = await api.patch(`/api/submissions/${editingId}`, body, true)
      setList((prev) => prev.map((x) => (x.id === editingId ? updated : x)))
      setEditingId(null)
      setEditForm({})
      if (merge) {
        setFlash(updated.merged
          ? '已录入主资源库，采用你编辑后的内容（可在区县页 / 资源库 / 地图查看并署名）'
          : '该线索为史料纠错，已标记核实，不新增条目')
      } else {
        setFlash(c.type === 'shop'
          ? '已保存商家信息；点「通过（核实）」后才会出现在嘉州好店名录'
          : '已保存编辑，尚未入库；点"保存并入库"才会写入资源库')
      }
      setTimeout(() => setFlash(''), 4500)
    } catch (e) {
      setEditErr(e.message || '保存失败')
    } finally {
      setEditSaving(false)
    }
  }

  // 导出线索，方便交给真实编辑部 / 二期导入数据库
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(list, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `嘉州文脉-线索-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const stats = [
    { key: 'all', label: '线索总数', value: stat(null), icon: Inbox, cls: '' },
    { key: 'pending', label: '待审核', value: stat('pending'), icon: Hourglass, cls: 'pending' },
    { key: 'checking', label: '核对中', value: stat('checking'), icon: AlertTriangle, cls: 'checking' },
    { key: 'passed', label: '已入库', value: stat('passed'), icon: CheckCircle2, cls: 'passed' },
    { key: 'rejected', label: '已驳回', value: stat('rejected'), icon: XCircle, cls: 'rejected' },
  ]

  return (
    <div className="rv">
      <header className="rv-hero">
        <motion.div
          className="container rv-hero-inner"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        >
          <span className="rv-kicker"><ShieldCheck size={15} /> 编辑部审核台</span>
          <h1>线索审核</h1>
          <p>
            「提交 → 核对 → 入库」的最后一关。每条线索都要对照县志、文物普查名录与政府公开资料核实，
            通过则录入平台并署名，驳回则写明理由退回。
          </p>
          <p className="rv-note-tip">
            二期已对接后端数据库与编辑账号权限：线索提交即入库，审核结果经管理员 JWT 校验后持久化。
          </p>
          <div className="rv-hero-actions">
            <GoBack to="/admin" className="rv-btn">
              <ArrowLeft size={15} /> 返回上一步
            </GoBack>
            <Link to="/contribute" className="rv-btn ghost">
              文脉共建
            </Link>
            <button type="button" className="rv-btn ghost" onClick={exportJson}>
              <Download size={15} /> 导出线索 JSON
            </button>
          </div>
        </motion.div>
      </header>

      <div className="rv-modebar container">
        <button
          className={'rv-mode-btn' + (mode === '线索' ? ' on' : '')}
          onClick={() => setMode('线索')}
        >
          线索审核
        </button>
        <button
          className={'rv-mode-btn' + (mode === '动态' ? ' on' : '')}
          onClick={() => setMode('动态')}
        >
          研学动态
        </button>
        <button
          className={'rv-mode-btn' + (mode === '治理' ? ' on' : '')}
          onClick={() => setMode('治理')}
        >
          评论与举报
        </button>
      </div>
      {mode === '动态' ? (
        <MomentReview />
      ) : mode === '治理' ? (
        <GovernanceReview />
      ) : (
        <div className="container rv-body">
        {flash && <div className="rv-flash">{flash}</div>}
        {/* 统计 */}
        <section className="rv-stats">
          {stats.map((s) => {
            const Icon = s.icon
            return (
              <button
                type="button"
                key={s.key}
                className={'rv-stat ' + s.cls + (tab === s.key ? ' on' : '')}
                onClick={() => setTab(s.key)}
              >
                <Icon size={18} />
                <b>{s.value}</b>
                <span>{s.label}</span>
              </button>
            )
          })}
        </section>

        {/* 筛选 */}
        <section className="rv-filter">
          <div className="rv-tabs">
            {TABS.map((t) => (
              <button
                type="button"
                key={t.id}
                className={'rv-tab' + (tab === t.id ? ' on' : '')}
                onClick={() => setTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="rv-selects">
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">全部类型</option>
              {Object.entries(TYPE_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <select value={countyFilter} onChange={(e) => setCountyFilter(e.target.value)}>
              <option value="">全部区县</option>
              {counties.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </section>

        {/* 列表 */}
        <section className="rv-list">
          {loading ? (
            <div className="rv-empty"><Inbox size={30} /><p>加载中…</p></div>
          ) : fetchErr ? (
            <div className="rv-empty"><Inbox size={30} /><p>{fetchErr}</p><span>请确认后端服务已启动（默认 :8787）且已登录管理员</span></div>
          ) : filtered.length === 0 ? (
            <div className="rv-empty">
              <Inbox size={30} />
              <p>这个筛选条件下没有线索</p>
              <span>
                {list.length === 0
                  ? '还没有收到任何线索，去共建页提交第一条试试。'
                  : '换个状态或筛选条件看看。'}
              </span>
              <Link to="/contribute" className="rv-btn small">去文脉共建</Link>
            </div>
          ) : (
            filtered.map((c) => {
              const st = STATUS[c.status] || STATUS.pending
              const drafting = draft && draft.id === c.id
              return (
                <article key={c.id} className="rv-item">
                  <div className="rv-item-head">
                    <span className="rv-item-type">{TYPE_LABEL[c.type] || c.typeLabel || '线索'}</span>
                    <span className={'rv-item-status ' + st.cls}>{st.label}</span>
                    <span className="rv-item-time">{fmtDate(c.createdAt)}</span>
                  </div>

                  <h3>{c.name}</h3>
                  <p className="rv-item-meta">
                    {c.countyName || ''}{c.era ? ` · ${c.era}` : ''}{c.place ? ` · ${c.place}` : ''}
                  </p>
                  <p className="rv-item-desc">{c.desc}</p>
                  {c.source && <p className="rv-item-src">出处：{c.source}</p>}
                  {c.contact && <p className="rv-item-src">联系方式：{c.contact}</p>}

                  {c.reviewNote && (
                    <div className="rv-item-note">
                      <b>{c.status === 'rejected' ? '驳回理由' : '审核意见'}</b>
                      <p>{c.reviewNote}</p>
                      {c.reviewedAt && <span>{fmtDate(c.reviewedAt)}</span>}
                    </div>
                  )}

                  {editingId === c.id ? (
                    <div className="rv-edit">
                      <div className="rv-edit-grid">
                        <label>名称
                          <input value={editForm.name || ''} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} placeholder="条目名称" />
                        </label>
                        <label>区县
                          <select value={editForm.county || ''} onChange={(e) => setEditForm({ ...editForm, county: e.target.value })}>
                            {counties.map((cn) => (
                              <option key={cn.id} value={cn.id}>{cn.name}</option>
                            ))}
                          </select>
                        </label>
                        {(EDIT_FIELDS[c.type] || []).map(({ k, label, ph }) => (
                          <label key={k}>{label}
                            <input value={editForm[k] || ''} onChange={(e) => setEditForm({ ...editForm, [k]: e.target.value })} placeholder={ph} />
                          </label>
                        ))}
                        {HAS_COORD.has(c.type) && (
                          <>
                            <label>纬度 lat
                              <input value={editForm.lat || ''} onChange={(e) => setEditForm({ ...editForm, lat: e.target.value })} placeholder="如 29.55" />
                            </label>
                            <label>经度 lng
                              <input value={editForm.lng || ''} onChange={(e) => setEditForm({ ...editForm, lng: e.target.value })} placeholder="如 103.76" />
                            </label>
                          </>
                        )}
                      </div>
                      <label className="rv-edit-desc">描述
                        <textarea value={editForm.desc || ''} onChange={(e) => setEditForm({ ...editForm, desc: e.target.value })} rows={4} placeholder="条目描述（入库后展示给用户）" />
                      </label>
                      {editErr && <p className="rv-err">{editErr}</p>}
                      <div className="rv-draft-actions">
                        <button type="button" className="rv-btn" onClick={cancelEdit} disabled={editSaving}>取消</button>
                        <button type="button" className="rv-btn" onClick={() => saveEdit(false)} disabled={editSaving}>保存修改</button>
                        {MERGEABLE.has(c.type) && (
                          <button type="button" className="rv-btn primary" onClick={() => saveEdit(true)} disabled={editSaving}>
                            <CheckCircle2 size={14} /> 保存并入库
                          </button>
                        )}
                      </div>
                    </div>
                  ) : drafting ? (
                    <div className="rv-draft">
                      <textarea
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        rows={3}
                        placeholder={
                          draft.status === 'rejected'
                            ? '请写明驳回理由（提交者会看到）'
                            : '审核意见（可选，会展示给提交者）'
                        }
                      />
                      {err && <p className="rv-err">{err}</p>}
                      <div className="rv-draft-actions">
                        <button type="button" className="rv-btn" onClick={() => setDraft(null)}>取消</button>
                        <button
                          type="button"
                          className={'rv-btn ' + (draft.status === 'rejected' ? 'danger' : 'primary')}
                          onClick={confirmDraft}
                        >
                          确认{draft.status === 'rejected' ? '驳回' : draft.status === 'passed' ? '核实' : '转为核对中'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rv-item-actions">
                      {c.status === 'passed' ? (
                        <>
                          <button type="button" className="rv-btn" onClick={() => backToPending(c.id)}>
                            <RotateCcw size={14} /> {c.type === 'shop' ? '撤销收录' : '撤销入库'}
                          </button>
                          <button type="button" className="rv-btn" onClick={() => openEdit(c)}>
                            <Archive size={14} /> {c.type === 'shop' ? '编辑商家信息' : '重新编辑并入库'}
                          </button>
                        </>
                      ) : (
                        <>
                          {c.status !== 'checking' && (
                            <button type="button" className="rv-btn" onClick={() => openDraft(c.id, 'checking')}>
                              <Hourglass size={14} /> 标记核对中
                            </button>
                          )}
                          {MERGEABLE.has(c.type) ? (
                            <button type="button" className="rv-btn primary" onClick={() => openEdit(c)}>
                              <CheckCircle2 size={14} /> 通过并入库
                            </button>
                          ) : (
                            <button type="button" className="rv-btn primary" onClick={() => openDraft(c.id, 'passed')}>
                              <CheckCircle2 size={14} /> {c.type === 'shop' ? '通过并收录' : '通过（核实）'}
                            </button>
                          )}
                          <button type="button" className="rv-btn danger" onClick={() => openDraft(c.id, 'rejected')}>
                            <XCircle size={14} /> 驳回
                          </button>
                        </>
                      )}
                      {c.draft && <span className="rv-item-edited">已编辑</span>}
                      {c.status === 'passed' && (
                        <span className="rv-item-done"><Archive size={13} /> {c.type === 'shop' ? '已收录进好店名录' : '已录入资源库'}</span>
                      )}
                    </div>
                  )}
                </article>
              )
            })
          )}
        </section>
      </div>
      )}
    </div>
  )
}
