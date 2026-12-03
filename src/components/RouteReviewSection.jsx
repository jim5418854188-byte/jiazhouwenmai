// ============================================================
// 研学路线点评：用户评分与短评，直接进入排名（贝叶斯平均）
// - 游客可读；登录后一人一条，可改可删
// - 接口异常时静默降级成「暂无点评」，不让整页白屏
// ============================================================
import { useCallback, useEffect, useState } from 'react'
import { Star, MessageSquare, Trash2, LogIn, ShieldCheck } from 'lucide-react'
import { reviews as reviewApi } from '../api/client'
import { useAuth } from '../context/AuthContext'
import './RouteReviewSection.css'

const TAGS = ['省时', '适合带娃', '讲解好', '交通方便', '性价比', '有点累', '人多']

function Stars({ value, onChange, size = 16 }) {
  return (
    <span className={'rr-stars' + (onChange ? ' edit' : '')}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          aria-label={`${n} 星`}
          className={n <= value ? 'on' : ''}
          onClick={() => onChange && onChange(n)}
        >
          <Star size={size} strokeWidth={1.8} fill={n <= value ? 'currentColor' : 'none'} />
        </button>
      ))}
    </span>
  )
}

export default function RouteReviewSection({ routeId }) {
  const { session, openEntrance } = useAuth()
  const [data, setData] = useState({ avg: 0, count: 0, mine: null, list: [] })
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [body, setBody] = useState('')
  const [tags, setTags] = useState([])
  const [err, setErr] = useState('')
  const [saving, setSaving] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await reviewApi.list(routeId)
      const d = res?.data && typeof res.data === 'object' ? res.data : {}
      setData({
        avg: Number(d.avg) || 0,
        count: Number(d.count) || 0,
        mine: d.mine || null,
        list: Array.isArray(d.list) ? d.list : [],
      })
      if (d.mine) {
        setRating(d.mine.rating || 0)
        setBody(d.mine.body || '')
        setTags(Array.isArray(d.mine.tags) ? d.mine.tags : [])
      }
    } catch {
      // 后端未启动时保持空态，不影响路线正文
      setData({ avg: 0, count: 0, mine: null, list: [] })
    } finally {
      setLoading(false)
    }
  }, [routeId])

  useEffect(() => { load() }, [load])

  const toggleTag = (t) => {
    setTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : prev.length >= 3 ? prev : [...prev, t]))
  }

  const submit = async () => {
    if (rating < 1) { setErr('先选个星级'); return }
    setSaving(true)
    setErr('')
    try {
      await reviewApi.submit(routeId, { rating, body, tags })
      setOpen(false)
      await load()
    } catch (e) {
      setErr(e?.message || '提交失败，稍后再试')
    } finally {
      setSaving(false)
    }
  }

  const removeMine = async () => {
    setSaving(true)
    try {
      await reviewApi.remove(routeId)
      setRating(0); setBody(''); setTags([]); setOpen(false)
      await load()
    } catch (e) {
      setErr(e?.message || '删除失败')
    } finally {
      setSaving(false)
    }
  }

  // 自己的那条已在上面「我的点评」里展示，列表里不再重复
  const others = data.list.filter((r) => !r.mine)
  const shown = showAll ? others : others.slice(0, 3)

  return (
    <section className="pv-panel rr">
      <div className="rr-head">
        <h3 className="sp-sec-title"><MessageSquare size={16} /> 走过的人怎么说</h3>
        <div className="rr-score">
          {data.count > 0 ? (
            <>
              <b>{data.avg.toFixed(1)}</b>
              <Stars value={Math.round(data.avg)} size={13} />
              <span>{data.count} 人点评</span>
            </>
          ) : (
            <span className="rr-empty">还没有人点评，走完回来写一句</span>
          )}
        </div>
      </div>

      {data.mine && !open ? (
        <div className="rr-mine">
          <div className="rr-mine-top">
            <Stars value={data.mine.rating} size={14} />
            <span className="rr-mine-tag">我的点评</span>
            <button type="button" className="rr-link" onClick={() => setOpen(true)}>修改</button>
            <button type="button" className="rr-link danger" onClick={removeMine} disabled={saving}>
              <Trash2 size={12} /> 删除
            </button>
          </div>
          {data.mine.body && <p>{data.mine.body}</p>}
          {Array.isArray(data.mine.tags) && data.mine.tags.length > 0 && (
            <div className="rr-tags read">{data.mine.tags.map((t) => <span key={t}>{t}</span>)}</div>
          )}
        </div>
      ) : open ? (
        <div className="rr-form">
          <div className="rr-form-row">
            <span className="rr-label">这条路线值几星</span>
            <Stars value={rating} onChange={setRating} size={20} />
          </div>
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={400}
            rows={3}
            placeholder="哪一段最值得走？哪里容易踩坑？给后来的人一句实在话（可不写）"
          />
          <div className="rr-tags">
            {TAGS.map((t) => (
              <button key={t} type="button" className={tags.includes(t) ? 'on' : ''} onClick={() => toggleTag(t)}>{t}</button>
            ))}
          </div>
          {err && <p className="rr-err">{err}</p>}
          <div className="rr-form-ops">
            <span className="rr-count">{body.length} / 400</span>
            <button type="button" className="rr-cancel" onClick={() => setOpen(false)}>取消</button>
            <button type="button" className="rr-submit" onClick={submit} disabled={saving}>
              {saving ? '提交中…' : data.mine ? '保存修改' : '发布点评'}
            </button>
          </div>
        </div>
      ) : session ? (
        <button type="button" className="rr-write" onClick={() => { setErr(''); setOpen(true) }}>
          <Star size={15} /> 走过这条线？给它评个分
        </button>
      ) : (
        <button type="button" className="rr-write" onClick={openEntrance}>
          <LogIn size={15} /> 登录后可以点评这条路线
        </button>
      )}

      {shown.length > 0 && (
        <ul className="rr-list">
          {shown.map((r) => (
            <li key={r.id}>
              <div className="rr-item-top">
                <b>{r.author?.displayName || '研学同行'}</b>
                <Stars value={r.rating} size={12} />
              </div>
              {r.body && <p>{r.body}</p>}
              {Array.isArray(r.tags) && r.tags.length > 0 && (
                <div className="rr-tags read">{r.tags.map((t) => <span key={t}>{t}</span>)}</div>
              )}
            </li>
          ))}
        </ul>
      )}
      {others.length > 3 && (
        <button type="button" className="rr-more" onClick={() => setShowAll((v) => !v)}>
          {showAll ? '收起' : `看全部 ${others.length} 条`}
        </button>
      )}

      <p className="rr-note">
        <ShieldCheck size={12} /> 点评按贝叶斯平均计入路线排名，1 条满分不会直接登顶；排名只影响推荐顺序，不改写路线内容。
      </p>
      {loading && <p className="rr-note">正在读取点评…</p>}
    </section>
  )
}
