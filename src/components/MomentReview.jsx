import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { CheckCircle2, XCircle, Inbox } from 'lucide-react'
import { assetUrl, social } from '../api/client'
import './MomentReview.css'

const fmtDate = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export default function MomentReview() {
  const [list, setList] = useState([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [draftId, setDraftId] = useState(null)
  const [note, setNote] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => {
    load()
  }, [])

  const load = async () => {
    setLoading(true)
    setErr('')
    try {
      const data = await social.pending()
      setList(Array.isArray(data) ? data : [])
    } catch (e) {
      setErr(e.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  const approve = async (id) => {
    try {
      await social.review(id, { status: 'passed' })
      setList((prev) => prev.filter((x) => x.id !== id))
      setMsg('已通过，动态将在研学圈公开')
      setTimeout(() => setMsg(''), 3500)
    } catch (e) {
      setErr(e.message || '操作失败')
    }
  }
  const reject = async (id) => {
    if (note.trim().length < 5) {
      setErr('驳回请写明理由（不少于 5 字），发布者会看到')
      return
    }
    try {
      await social.review(id, { status: 'rejected', reviewNote: note.trim() })
      setList((prev) => prev.filter((x) => x.id !== id))
      setDraftId(null)
      setNote('')
      setMsg('已驳回，理由已通知发布者')
      setTimeout(() => setMsg(''), 3500)
    } catch (e) {
      setErr(e.message || '操作失败')
    }
  }

  return (
    <div className="mr">
      <div className="container mr-body">
        {msg && <div className="mr-flash">{msg}</div>}
        <p className="mr-tip">
          研学动态审核：通过后将公开显示在「研学圈」；驳回需写明理由，发布者可在"我的动态"看到。
        </p>

        {loading ? (
          <div className="mr-empty">
            <p>加载中…</p>
          </div>
        ) : err ? (
          <div className="mr-empty">
            <p>{err}</p>
          </div>
        ) : list.length === 0 ? (
          <div className="mr-empty">
            <Inbox size={28} />
            <p>暂无待审核的研学动态</p>
          </div>
        ) : (
          <ul className="mr-list">
            {list.map((m) => (
              <motion.li key={m.id} className="mr-item" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                <div className="mr-head">
                  <span className="mr-author">{m.author?.displayName || '乐山访客'}</span>
                  <span className="mr-time">{fmtDate(m.createdAt)}</span>
                </div>
                <p className="mr-text">{m.content}</p>
                {m.images?.length > 0 && (
                  <div className="mr-imgs">
                    {(Array.isArray(m.images) ? m.images : []).map((img, i) => (
                      <img key={i} src={assetUrl(img)} alt="" />
                    ))}
                  </div>
                )}
                {m.siteName && <p className="mr-site">关联：{m.siteName}</p>}

                {draftId === m.id ? (
                  <div className="mr-reject">
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      rows={2}
                      placeholder="驳回理由（发布者可见，不少于 5 字）"
                    />
                    {err && <p className="mr-err">{err}</p>}
                    <div className="mr-actions">
                      <button
                        onClick={() => {
                          setDraftId(null)
                          setNote('')
                          setErr('')
                        }}
                      >
                        取消
                      </button>
                      <button className="danger" onClick={() => reject(m.id)}>
                        确认驳回
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mr-actions">
                    <button className="primary" onClick={() => approve(m.id)}>
                      <CheckCircle2 size={14} /> 通过并公开
                    </button>
                    <button className="danger" onClick={() => { setErr(''); setDraftId(m.id) }}>
                      <XCircle size={14} /> 驳回
                    </button>
                  </div>
                )}
              </motion.li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
