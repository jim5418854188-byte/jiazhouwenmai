import { useState, useMemo, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ShieldCheck, ArrowLeft, Download, Inbox, CheckCircle2, XCircle,
  Hourglass, Archive, RotateCcw, AlertTriangle,
} from 'lucide-react'
import counties from '../data/counties.json'
import { api } from '../api/client'
import './ReviewPage.css'

const TYPE_LABEL = {
  relics: '文物古迹',
  heritage: '非遗民俗',
  figures: '乡土人物',
  foods: '风味物产',
  correction: '史料纠错',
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

  useEffect(() => {
    let alive = true
    setLoading(true)
    api
      .get('/api/submissions', true)
      .then((data) => { if (alive) { setList(data); setFetchErr('') } })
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
      if (status === 'passed') {
        setFlash(updated.merged
          ? '已录入主资源库，可在对应区县页 / 分类资源库 / 地图查看，且署名了提供者'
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
            <Link to="/admin" className="rv-btn">
              <ArrowLeft size={15} /> 返回管理后台
            </Link>
            <Link to="/contribute" className="rv-btn ghost">
              文脉共建
            </Link>
            <button type="button" className="rv-btn ghost" onClick={exportJson}>
              <Download size={15} /> 导出线索 JSON
            </button>
          </div>
        </motion.div>
      </header>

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

                  {drafting ? (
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
                          确认{draft.status === 'rejected' ? '驳回' : draft.status === 'passed' ? '入库' : '转为核对中'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="rv-item-actions">
                      {c.status === 'passed' ? (
                        <button type="button" className="rv-btn" onClick={() => backToPending(c.id)}>
                          <RotateCcw size={14} /> 撤销入库
                        </button>
                      ) : (
                        <>
                          {c.status !== 'checking' && (
                            <button type="button" className="rv-btn" onClick={() => openDraft(c.id, 'checking')}>
                              <Hourglass size={14} /> 标记核对中
                            </button>
                          )}
                          <button type="button" className="rv-btn primary" onClick={() => openDraft(c.id, 'passed')}>
                            <CheckCircle2 size={14} /> 通过并入库
                          </button>
                          <button type="button" className="rv-btn danger" onClick={() => openDraft(c.id, 'rejected')}>
                            <XCircle size={14} /> 驳回
                          </button>
                        </>
                      )}
                      {c.status === 'passed' && (
                        <span className="rv-item-done"><Archive size={13} /> 已录入资源库</span>
                      )}
                    </div>
                  )}
                </article>
              )
            })
          )}
        </section>
      </div>
    </div>
  )
}
