// 官方新闻与社区探店线索共用审核队列。
import { useEffect, useState } from 'react'
import {
  Sparkles, ShieldCheck, CheckCircle2, XCircle, RefreshCw,
  ExternalLink, Clock, MapPin, AlertTriangle, Image as ImageIcon, X,
} from 'lucide-react'
import { api } from '../api/client'
import FoodLeadForm from '../components/FoodLeadForm'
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
  { id: 'listed', label: '自动收录' },
  { id: 'rejected', label: '已驳回' },
]

export default function DiscoveryReviewPage() {
  const [tab, setTab] = useState('pending')
  const [rows, setRows] = useState([])
  const [stats, setStats] = useState({ pending: 0, passed: 0, listed: 0, rejected: 0 })
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [lastRun, setLastRun] = useState(null)
  const [directory, setDirectory] = useState(null)
  const [version, setVersion] = useState(0)

  const load = (target = tab) => {
    setLoading(true)
    setErr('')
    setTab(target)
    setVersion((v) => v + 1)
  }
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    api.get(`/api/admin/discoveries?status=${tab}`, true, signal)
      .then((d) => {
        if (signal.aborted) return
        if (!Array.isArray(d.data)) throw new Error('数据格式异常')
        setRows(d.data)
        setLastRun(d.runs?.[0] || null)
        setDirectory(d.directory || null)
        setStats({ pending: d.pending || 0, passed: d.passed || 0, listed: d.listed || 0, rejected: d.rejected || 0 })
      })
      .catch((e) => {
        if (!signal.aborted) { setRows([]); setErr(e.message || '加载失败') }
      })
      .finally(() => { if (!signal.aborted) setLoading(false) })
    return () => controller.abort()
  }, [tab, version])

  const [imagePicker, setImagePicker] = useState(null) // { id, images, loading }

  const openImages = async (row) => {
    setImagePicker({ id: row.id, images: [], loading: true, name: row.name })
    try {
      const d = await api.get(`/api/admin/discoveries/${row.id}/images`, true)
      setImagePicker({ id: row.id, images: (d.data || []).filter((x) => x.from === 'official'), loading: false, name: row.name })
    } catch (e) {
      setImagePicker({ id: row.id, images: [], loading: false, name: row.name, err: e.message })
    }
  }

  const adoptImage = async (img) => {
    setBusy('img-' + imagePicker.id)
    try {
      await api.patch(`/api/admin/discoveries/${imagePicker.id}/image`, { imageUrl: img.url }, true)
      setImagePicker(null)
      load()
    } catch (e) {
      setErr(e.message || '配图操作失败')
    } finally {
      setBusy('')
    }
  }

  const clearImage = async () => {
    try {
      await api.patch(`/api/admin/discoveries/${imagePicker.id}/image`, { imageUrl: '', imageNote: '' }, true)
      setImagePicker(null)
      load()
    } catch (e) { setErr(e.message || '清除失败') }
  }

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
      const response = await api.post('/api/admin/discover/refresh', {}, true)
      const target = response.directory?.added ? 'listed' : 'pending'
      load(target)
      if (!response.ok) setErr('本次采集未完成，请查看来源状态。已有推荐不受影响。')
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
          <span className="dvr-kicker"><Sparkles size={13} /> 今日去吃 · 每日发现</span>
          <h1>新发现审核</h1>
          <p>每天 06:00 查找本地报道，06:30 同步公开美食名录。普通报道和社区投稿须核实后通过。名录中的门店可在「自动收录」中核对和撤下。</p>
        </div>
        <button className="dvr-refresh" onClick={refresh} disabled={busy === 'refresh'}>
          <RefreshCw size={14} className={busy === 'refresh' ? 'spin' : ''} />
          立即发现一次
        </button>
      </div>

      <div className="dvr-stats">
        <span><b>{stats.pending}</b> 待审核</span>
        <span><b>{stats.passed}</b> 已通过</span>
        <span><b>{stats.listed}</b> 自动收录</span>
        <span><b>{stats.rejected}</b> 已驳回</span>
      </div>

      {lastRun && (
        <details className="dvr-run">
          <summary>上次采集 {fmt(lastRun.startedAt)} · {lastRun.finishedAt ? lastRun.ok ? '已完成' : '未完成' : '采集中'}
            {lastRun.finishedAt && ` · ${lastRun.detail?.articles || 0} 篇候选报道 · 新增 ${lastRun.detail?.added || 0} 条待审`}
          </summary>
          {Array.isArray(lastRun.detail?.sources) && lastRun.detail.sources.map((s) => (
            <span key={s.source}>{s.source} · {s.ok ? (s.found || 0) + ' 篇' : '暂不可用'}</span>
          ))}
        </details>
      )}
      {directory && (
        <details className="dvr-run">
          <summary>名录同步 {fmt(directory.startedAt)} · {directory.finishedAt ? directory.ok ? '已完成' : '部分来源不可用' : '同步中'}
            {directory.finishedAt && ` · 找到 ${directory.detail?.found || 0} 条 · 跳过重复 ${directory.detail?.duplicates || 0} 条 · 新增 ${directory.detail?.added || 0} 家`}
          </summary>
          {Array.isArray(directory.detail?.sources) && directory.detail.sources.map((item) => (
            <span key={item.url}>
              <a href={item.url} target="_blank" rel="noreferrer">
                {item.url.includes('rmt.leshan.cn') ? '沙湾发布' : '恒旅网'} · {item.failed ? '暂不可用' : item.count + ' 条'} ↗
              </a>
            </span>
          ))}
        </details>
      )}
      <FoodLeadForm onSubmitted={() => load('pending')} />
      <div className="dvr-tabs">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => load(t.id)}>{t.label}</button>
        ))}
      </div>

      {err && <div className="dvr-err"><AlertTriangle size={14} /> {err}</div>}
      {loading ? <div className="dvr-loading">加载中…</div> : null}

      {!loading && rows.length === 0 && (
        <div className="dvr-empty">
          <InboxIcon />
          <p>这一栏暂时没有条目</p>
          <span>可以手动发现，也可以添加一条探店线索。</span>
        </div>
      )}

      <div className="dvr-list">
        {!loading && rows.map((r) => (
          <article key={r.id} className="dvr-card">
            <div className="dvr-main">
              <div className="dvr-title">
                <b>{r.name}</b>
                <span className="dvr-kind">{r.kind}</span>
                {r.category && <span className="dvr-cat">{r.category}</span>}
                <span className={'dvr-status ' + r.status}>
                  {TABS.find((t) => t.id === r.status)?.label}
                </span>
              </div>
              <div className="dvr-meta">
                <span><MapPin size={12} /> {countyName(r.county)} · {r.area}</span>
                <span><Clock size={12} /> 原文 {r.publishedAt || '未标注'} · 发现 {fmt(r.discoveredAt)}</span>
              </div>
              {r.desc && <p className="dvr-desc">{r.desc}</p>}
              {r.canSelectImage && <div className="dvr-img-status">
                {r.imageNote?.includes('管理员已看图核对采纳') ? (
                  <span className="dvr-img-on">
                    <ImageIcon size={12} /> 已采纳原文配图（{r.imageFrom === 'platform-repost' ? '平台转载图' : '官方配图'}）
                    <button onClick={() => openImages(r)}>更换</button>
                  </span>
                ) : (
                  <span className="dvr-img-off">
                    <ImageIcon size={12} /> 尚未采纳原文配图
                    <button onClick={() => openImages(r)}>从原文选图</button>
                  </span>
                )}
              </div>}
              <a className="dvr-source" href={r.source} target="_blank" rel="noreferrer">
                {r.sourceName} · 查看原文 <ExternalLink size={11} />
              </a>
            </div>
            {r.status !== 'rejected' && (
              <div className="dvr-actions">
                {r.status === 'pending' && <button className="dvr-pass" onClick={() => review(r.id, 'passed')} disabled={!!busy || r.kind !== '吃' || !r.area} title={r.kind !== '吃' ? '今日去吃仅收录餐饮店' : '核实店名和地址后通过'}>
                  <CheckCircle2 size={14} /> {busy === r.id + 'passed' ? '处理中' : '通过'}
                </button>}
                <button className="dvr-reject" onClick={() => review(r.id, 'rejected')} disabled={!!busy}>
                  <XCircle size={14} /> {r.status === 'pending' ? '驳回' : '撤下'}
                </button>
              </div>
            )}
          </article>
        ))}
      </div>

      {imagePicker && (
        <div className="dvr-modal" onClick={() => setImagePicker(null)}>
          <div className="dvr-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="dvr-modal-head">
              <b>为「{imagePicker.name}」选配图</b>
              <button onClick={() => setImagePicker(null)}><X size={16} /></button>
            </div>
            <p className="dvr-modal-tip">
              请点开大图核对门店，仅采纳有权使用的原文配图。采纳的图片链接保留在门店资料中，
              首页「今日去吃」统一显示品类简笔画。
            </p>
            {imagePicker.loading ? <div className="dvr-loading">正在读取原文图片…</div> : null}
            {imagePicker.err && <div className="dvr-err"><AlertTriangle size={14} /> {imagePicker.err}</div>}
            {!imagePicker.loading && !imagePicker.images.length && (
              <p className="dvr-modal-empty">这篇原文没有可用的正文配图。</p>
            )}
            <div className="dvr-img-grid">
              {imagePicker.images.map((img) => (
                <div key={img.url} className="dvr-img-cell">
                  <a href={img.url} target="_blank" rel="noreferrer" title="点开看大图">
                    <img src={img.url} alt={img.alt || '原文配图'} loading="lazy" />
                  </a>
                  <span className={img.from === 'platform-repost' ? 'repost' : 'official'}>
                    {img.from === 'platform-repost' ? '平台转载' : '官方配图'}
                  </span>
                  <button disabled={!!busy} onClick={() => adoptImage(img)}>采纳这张</button>
                </div>
              ))}
            </div>
            <div className="dvr-modal-foot">
              <button className="dvr-clear" onClick={clearImage}>清空原文配图</button>
            </div>
          </div>
        </div>
      )}

      <p className="dvr-foot"><ShieldCheck size={12} /> 仅保存门店信息、原文链接和管理员采纳的图片直链。首页「今日去吃」统一使用品类简笔画。</p>
    </div>
  )
}

function InboxIcon() {
  return <Sparkles size={26} strokeWidth={1.4} />
}
