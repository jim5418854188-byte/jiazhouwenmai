// 智能体新发现审核台：每周任务从官方媒体抓到的新店候选，审核通过才进首页清单
import { useEffect, useState } from 'react'
import {
  Sparkles, ShieldCheck, CheckCircle2, XCircle, RefreshCw,
  ExternalLink, Clock, MapPin, AlertTriangle, Image as ImageIcon, X,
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

  const [imagePicker, setImagePicker] = useState(null) // { id, images, loading }

  const openImages = async (row) => {
    setImagePicker({ id: row.id, images: [], loading: true, name: row.name })
    try {
      const d = await api.get(`/api/admin/discoveries/${row.id}/images`, true)
      setImagePicker({ id: row.id, images: Array.isArray(d.data) ? d.data : [], loading: false, name: row.name })
    } catch (e) {
      setImagePicker({ id: row.id, images: [], loading: false, name: row.name, err: e.message })
    }
  }

  const adoptImage = async (img) => {
    setBusy('img-' + imagePicker.id)
    try {
      await api.patch(`/api/admin/discoveries/${imagePicker.id}/image`, {
        imageUrl: img.url,
        imageAlt: img.alt,
        imageFrom: img.from,
        imageNote: img.from === 'platform-repost'
          ? '原文为平台用户转载图，管理员已看图核对采纳；非本平台拍摄'
          : '官方媒体原文配图，管理员已看图核对采纳',
      }, true)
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
              <div className="dvr-img-status">
                {r.imageNote ? (
                  <span className="dvr-img-on">
                    <ImageIcon size={12} /> 已采纳原文配图（{r.imageFrom === 'platform-repost' ? '平台转载图' : '官方配图'}）
                    <button onClick={() => openImages(r)}>更换</button>
                  </span>
                ) : (
                  <span className="dvr-img-off">
                    <ImageIcon size={12} /> 暂无实拍 · 前台用品类示意图
                    <button onClick={() => openImages(r)}>从原文选图</button>
                  </span>
                )}
              </div>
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

      {imagePicker && (
        <div className="dvr-modal" onClick={() => setImagePicker(null)}>
          <div className="dvr-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="dvr-modal-head">
              <b>为「{imagePicker.name}」选配图</b>
              <button onClick={() => setImagePicker(null)}><X size={16} /></button>
            </div>
            <p className="dvr-modal-tip">
              这些是原文里的图片直链。请点开大图确认拍的是不是这家店——只有你点「采纳」的图才会进前台；
              平台用户转载图需自行判断授权风险，拿不准就留空用示意图。
            </p>
            {imagePicker.loading ? <div className="dvr-loading">正在读取原文图片…</div> : null}
            {imagePicker.err && <div className="dvr-err"><AlertTriangle size={14} /> {imagePicker.err}</div>}
            {!imagePicker.loading && !imagePicker.images.length && (
              <p className="dvr-modal-empty">这篇原文没有可用的正文配图，保存后将使用品类示意图并明确标注。</p>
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
              <button className="dvr-clear" onClick={clearImage}>清空配图（用示意图）</button>
            </div>
          </div>
        </div>
      )}

      <p className="dvr-foot"><ShieldCheck size={12} /> 合规：只存事实字段、原文链接与管理员采纳的图片直链，不镜像正文或图片文件；未采纳配图一律用品类示意图标明「非该店实拍」。</p>
    </div>
  )
}

function InboxIcon() {
  return <Sparkles size={26} strokeWidth={1.4} />
}
