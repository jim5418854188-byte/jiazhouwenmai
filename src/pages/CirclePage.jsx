import { useState, useEffect, useMemo } from 'react'
import { motion } from 'framer-motion'
import { Send } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { assetUrl, social } from '../api/client'
import counties from '../data/counties.json'
import MomentComposer from '../components/MomentComposer'
import './CirclePage.css'

const fmtDate = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export default function CirclePage() {
  const { session, openEntrance } = useAuth()
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [county, setCounty] = useState('')
  const [composer, setComposer] = useState(false)

  useEffect(() => {
    load()
  }, [])

  const load = async () => {
    setLoading(true)
    setErr('')
    try {
      const data = await social.list()
      setList(data)
    } catch (e) {
      setErr(e.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  const filtered = useMemo(
    () => (county ? list.filter((m) => m.county === county) : list),
    [list, county]
  )

  return (
    <div className="cl">
      <header className="cl-hero">
        <motion.div className="container" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <span className="cl-kicker">研学圈</span>
          <h1>乐山研学朋友圈</h1>
          <p>
            这里汇集大家真实的研学足迹与感受。发布动态需经编辑部审核，通过后在研学圈公开，
            彼此看见、互相鼓励——把一次研学，变成一段被记录的成长。
          </p>
          <div className="cl-hero-actions">
            {session ? (
              <button className="cl-btn" onClick={() => setComposer(true)}>
                <Send size={14} /> 发动态
              </button>
            ) : (
              <button className="cl-btn" onClick={openEntrance}>
                登录后发布
              </button>
            )}
          </div>
        </motion.div>
      </header>

      <div className="container cl-body">
        <div className="cl-filter">
          <select value={county} onChange={(e) => setCounty(e.target.value)}>
            <option value="">全部区县</option>
            {counties.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <span className="cl-count">{filtered.length} 条动态</span>
        </div>

        {loading ? (
          <p className="cl-loading">加载中…</p>
        ) : err ? (
          <p className="cl-err">{err}</p>
        ) : filtered.length === 0 ? (
          <div className="cl-empty">
            <p>还没有公开的研学动态。</p>
            <span>登录后发布你的第一条，审核通过即会出现在这里。</span>
          </div>
        ) : (
          <ul className="cl-feed">
            {filtered.map((m) => (
              <motion.li
                key={m.id}
                className="cl-card"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <div className="cl-author">
                  {m.author?.avatarUrl ? (
                    <img src={assetUrl(m.author.avatarUrl)} alt="" />
                  ) : (
                    <div className="cl-author-empty" />
                  )}
                  <div className="cl-author-meta">
                    <b>{m.author?.displayName || '乐山访客'}</b>
                    <span>{fmtDate(m.createdAt)}</span>
                  </div>
                  {m.siteName && <span className="cl-site">@{m.siteName}</span>}
                </div>
                <p className="cl-text">{m.content}</p>
                {m.images?.length > 0 && (
                  <div className={'cl-imgs n' + Math.min(m.images.length, 9)}>
                    {m.images.map((img, i) => (
                      <img key={i} src={assetUrl(img)} alt="" />
                    ))}
                  </div>
                )}
              </motion.li>
            ))}
          </ul>
        )}
      </div>

      {composer && <MomentComposer onClose={() => setComposer(false)} onPosted={load} />}
    </div>
  )
}
