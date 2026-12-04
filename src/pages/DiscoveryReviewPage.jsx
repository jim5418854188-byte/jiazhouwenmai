// 智能体新发现审核台：每周任务从官方媒体抓到的新店候选，审核通过才进首页清单
import { useEffect, useState } from 'react'
import {
  Sparkles, ShieldCheck, CheckCircle2, XCircle, RefreshCw,
  ExternalLink, Clock, MapPin, AlertTriangle,
} from 'lucide-react'
import { api } from '../api/client'
import counties from '../data/counties.json'
import './DiscoveryReviewPage.css'

const countyName = (id) => counties.find((c) => c.id === id)?.name || id || '乐山'
const fmt = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

const TABS = [
  { id: 'pending', label: '待审核' },
  { id: 'passed', label: '已通过' },
  { id: 'rejected', label: '已驳回' },
]

export default function DiscoveryReviewPage() {
  const [tab, setTab] = useState('pending')
  const [rows, setRows] = useState([])
  const [stats, setStats] = useState({ pending: 0, passed: 0, rejected: 0 })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')

  const load = () => {
    setLoading(true)
    setErr('')
    api.get(`/api/admin/discoveries?status=${tab}`, true)
      .then((d) => {
        if (!Array.isArray(d.data)) throw new Error('数据格式异常')
        setRows(d.data)
        setStats({ pending: d.pending || 0, passed: d.passed || 0, rejected: d.rejected || 0 })
      })
      .catch((e) => setErr(e.message || '加载失败'))
      .finally(() => setLoading(false))
  }
  useEffect(load, [tab])

  const review = async (id, status) => {
    setBusy(id + status)
    try {
      await api.patch(`/api/admin/discoveries/${id}`, {
        status,
        reviewNote: status === 'passed' ? '审核通过，进入今日清单推荐池' : '与原文不符或重复，驳回',
      }, true)
      load()
    } catch (e) {
      setErr(e.message || '操作失败')
    } finally {
      setBusy('')
    }
  }

  const refresh = async () => {
    setBusy('refresh')
    try {
      await api.post('/api/admin/discover/refresh', {}, true)
      setTab('pending')
      load()
    } catch (e) {
      setErr(e.message || '触发失败')
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="dvr">
      <div className="dvr-head">
        <div>
          <span className="dvr-kicker"><Sparkles size={13} /> 智能体每周自动发现</span>
          <h1>新发现审核</h1>
          <p>每周一从乐山官方媒体抓取最新报道，只提取原文里逐字出现的店名与地址；通过审核后才会进入首页「今日乐山清单」。</p>
        </div>
        <button className="dvr-refresh" onClick={refresh} disabled={busy === 'refresh'}>
          <RefreshCw size={14} className={busy === 'refresh' ? 'spin' : ''} />
          立即发现一次
        </button>
      </div>

      <div className="dvr-stats">
        <span><b>{stats.pending}</b> 待审核</span>
        <span><b>{stats.passed}</b> 已进推荐池</span>
        <span><b>{stats.rejected}</b> 已驳回</span>
      </div>

      <div className="dvr-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>{t.label}</button>
        ))}
      </div>

      {err && <div className="dvr-err"><AlertTriangle size={14} /> {err}</div>}
      {loading ? <div className="dvr-loading">加载中…</div> : null}

      {!loading && rows.length === 0 && (
        <div className="dvr-empty">
          <InboxIcon />
          <p>这一栏暂时没有条目</p>
          <span>每周一自动运行；也可以点上方「立即发现一次」手动触发。</span>
        </div>
      )}

      <div className="dvr-list">
        {rows.map((r) => (
          <article key={r.id} className="dvr-card">
            <div className="dvr-main">
              <div className="dvr-title">
                <b>{r.name}</b>
                <span className="dvr-kind">{r.kind}</span>
                {r.category && <span className="dvr-cat">{r.category}</span>}
                <span className={'dvr-status ' + r.status}>
                  {r.status === 'passed' ? '已通过' : r.status === 'rejected' ? '已驳回' : '待审核'}
                </span>
              </div>
              <div className="dvr-meta">
                <span><MapPin size={12} /> {countyName(r.county)} · {r.area}</span>
                <span><Clock size={12} /> 原文 {r.publishedAt || '未标注'} · 发现 {fmt(r.discoveredAt)}</span>
              </div>
              {r.desc && <p className="dvr-desc">{r.desc}</p>}
              <a className="dvr-source" href={r.source} target="_blank" rel="noreferrer">
                查看原文出处 <ExternalLink size={11} />
              </a>
            </div>
            {r.status === 'pending' && (
              <div className="dvr-actions">
                <button className="dvr-pass" onClick={() => review(r.id, 'passed')} disabled={!!busy}>
                  <CheckCircle2 size={14} /> {busy === r.id + 'passed' ? '处理中' : '通过'}
                </button>
                <button className="dvr-reject" onClick={() => review(r.id, 'rejected')} disabled={!!busy}>
                  <XCircle size={14} /> 驳回
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      <p className="dvr-foot"><ShieldCheck size={12} /> 合规：只存事实字段与原文链接，不镜像正文；配图为品类示意并在前台标明，绝不冒充店铺实拍。</p>
    </div>
  )
}

function InboxIcon() {
  return <Sparkles size={26} strokeWidth={1.4} />
}
