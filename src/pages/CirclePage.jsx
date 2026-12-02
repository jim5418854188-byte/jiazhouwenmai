import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Send, Heart, MessageCircle, Flag, X, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { assetUrl, social } from '../api/client'
import { BOARDS, BOARD_LABEL } from '../data/boards'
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
  const [board, setBoard] = useState('')
  const [composer, setComposer] = useState(false)
  const [openComments, setOpenComments] = useState({})
  const [comments, setComments] = useState({})
  const [commentText, setCommentText] = useState({})
  const [reportTarget, setReportTarget] = useState(null)
  const [reportReason, setReportReason] = useState('')
  const [msg, setMsg] = useState('')

  useEffect(() => { load() }, [county, board])

  const flash = (t) => {
    setMsg(t)
    setTimeout(() => setMsg(''), 3500)
  }

  const load = async () => {
    setLoading(true)
    setErr('')
    try {
      const data = await social.list({ county, board })
      // 与 /profile 同理：接口返回非数组时不让整页白屏
      setList(Array.isArray(data) ? data : [])
    } catch (e) {
      setErr(e.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  const needLogin = () => {
    flash('请先登录后再参与互动')
    openEntrance()
  }

  const toggleLike = async (m) => {
    if (!session) return needLogin()
    try {
      const r = m.likedByMe ? await social.unlike(m.id) : await social.like(m.id)
      setList((prev) => prev.map((x) => x.id === m.id ? { ...x, likedByMe: r.liked, likeCount: r.likeCount } : x))
    } catch (e) {
      flash(e.message || '操作失败')
    }
  }

  const toggleComments = async (m) => {
    const open = !openComments[m.id]
    setOpenComments((p) => ({ ...p, [m.id]: open }))
    if (open && !comments[m.id]) {
      try {
        const data = await social.comments(m.id)
        setComments((p) => ({ ...p, [m.id]: data }))
      } catch (e) {
        flash(e.message || '评论加载失败')
      }
    }
  }

  const submitComment = async (m) => {
    if (!session) return needLogin()
    const text = (commentText[m.id] || '').trim()
    if (!text) return
    try {
      const c = await social.addComment(m.id, text)
      setComments((p) => ({ ...p, [m.id]: [...(p[m.id] || []), c] }))
      setCommentText((p) => ({ ...p, [m.id]: '' }))
      setList((prev) => prev.map((x) => x.id === m.id ? { ...x, commentCount: (x.commentCount || 0) + 1 } : x))
    } catch (e) {
      flash(e.message || '评论失败')
    }
  }

  const delComment = async (m, cid) => {
    try {
      await social.delComment(cid)
      setComments((p) => ({ ...p, [m.id]: (p[m.id] || []).filter((c) => c.id !== cid) }))
      setList((prev) => prev.map((x) => x.id === m.id
        ? { ...x, commentCount: Math.max(0, (x.commentCount || 0) - 1) } : x))
    } catch (e) {
      flash(e.message || '删除失败')
    }
  }

  const openReport = (id, type) => {
    if (!session) return needLogin()
    setReportTarget({ id, type })
    setReportReason('')
  }
  const submitReport = async () => {
    if (reportReason.trim().length < 5) return flash('请写明举报理由（不少于 5 字）')
    try {
      await social.report({
        targetType: reportTarget.type,
        targetId: reportTarget.id,
        reason: reportReason.trim(),
      })
      setReportTarget(null)
      setReportReason('')
      flash('举报已提交，编辑部会在审核台核实处理')
    } catch (e) {
      flash(e.message || '举报失败')
    }
  }

  return (
    <div className="cl pv">
      <header className="cl-hero">
        <motion.div className="container" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h2 className="pv-sec">研学圈 · 真实体验分享</h2>
          <p className="pv-sub">
            按版块分享真实的研学足迹与感受，点赞、评论、互相答疑。发布动态需经编辑部审核，
            通过后公开；最多 9 图，不良内容可举报，由编辑部核实处理。
          </p>
          <div className="cl-hero-actions">
            {session ? (
              <button className="pv-btn p" onClick={() => setComposer(true)}>
                <Send size={14} /> 发动态
              </button>
            ) : (
              <button className="pv-btn g" onClick={openEntrance}>
                登录后发布
              </button>
            )}
          </div>
        </motion.div>
      </header>

      <div className="cl-body">
        <div className="pv-tabs scroll cl-boards">
          <button className={'cl-board' + (board === '' ? ' on' : '')} onClick={() => setBoard('')}>全部</button>
          {BOARDS.map((b) => (
            <button
              key={b.id}
              title={b.desc}
              className={'cl-board' + (board === b.id ? ' on' : '')}
              onClick={() => setBoard(b.id)}
            >
              {b.name}
            </button>
          ))}
        </div>

        <div className="cl-filter">
          <select value={county} onChange={(e) => setCounty(e.target.value)}>
            <option value="">全部区县</option>
            {counties.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <span className="cl-count">{list.length} 条动态</span>
        </div>

        {msg && <div className="cl-msg">{msg}</div>}

        {loading ? (
          <p className="cl-loading">加载中…</p>
        ) : err ? (
          <p className="cl-err">{err}</p>
        ) : list.length === 0 ? (
          <div className="cl-empty">
            <p>这个版块还没有公开的研学动态。</p>
            <span>登录后发布你的第一条，审核通过即会出现在这里。</span>
          </div>
        ) : (
          <ul className="cl-feed">
            {list.map((m) => (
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
                  <span className="cl-board-tag">{BOARD_LABEL[m.board] || '研学见闻'}</span>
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

                <div className="cl-actions">
                  <button
                    className={'cl-act' + (m.likedByMe ? ' on' : '')}
                    onClick={() => toggleLike(m)}
                  >
                    <Heart size={15} fill={m.likedByMe ? 'currentColor' : 'none'} />
                    {m.likeCount || 0} 赞
                  </button>
                  <button className="cl-act" onClick={() => toggleComments(m)}>
                    <MessageCircle size={15} /> {m.commentCount || 0} 评论
                  </button>
                  <button className="cl-act cl-act-report" onClick={() => openReport(m.id, 'moment')}>
                    <Flag size={14} /> 举报
                  </button>
                </div>

                {openComments[m.id] && (
                  <div className="cl-comments">
                    {(comments[m.id] || []).length === 0 ? (
                      <p className="cl-comment-empty">还没有评论，来说第一句吧。</p>
                    ) : (
                      (comments[m.id] || []).map((c) => (
                        <div className="cl-comment" key={c.id}>
                          <div className="cl-comment-head">
                            <b>{c.author?.displayName || '乐山访客'}</b>
                            <span>{fmtDate(c.createdAt)}</span>
                          </div>
                          <p>{c.content}</p>
                          <div className="cl-comment-tools">
                            {c.canDelete && (
                              <button onClick={() => delComment(m, c.id)}>
                                <Trash2 size={12} /> 删除
                              </button>
                            )}
                            <button onClick={() => openReport(c.id, 'comment')}>
                              <Flag size={12} /> 举报
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                    <div className="cl-comment-form">
                      <input
                        value={commentText[m.id] || ''}
                        onChange={(e) => setCommentText((p) => ({ ...p, [m.id]: e.target.value }))}
                        onKeyDown={(e) => { if (e.key === 'Enter') submitComment(m) }}
                        placeholder={session ? '写下你的想法…' : '登录后参与评论'}
                        maxLength={300}
                      />
                      <button
                        onClick={() => submitComment(m)}
                        disabled={!(commentText[m.id] || '').trim()}
                      >
                        发送
                      </button>
                    </div>
                  </div>
                )}
              </motion.li>
            ))}
          </ul>
        )}
      </div>

      {reportTarget && (
        <div className="cl-report-mask" onClick={() => setReportTarget(null)}>
          <div className="cl-report-box" onClick={(e) => e.stopPropagation()}>
            <div className="cl-report-head">
              <h3>举报{reportTarget.type === 'comment' ? '评论' : '动态'}</h3>
              <button onClick={() => setReportTarget(null)}><X size={16} /></button>
            </div>
            <p>请说明问题，编辑部会在审核台核实处理。恶意举报会影响你的账号状态。</p>
            <textarea
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              rows={3}
              maxLength={300}
              placeholder="举报理由（不少于 5 字）"
            />
            <div className="cl-report-actions">
              <button onClick={() => setReportTarget(null)}>取消</button>
              <button className="primary" onClick={submitReport}>提交举报</button>
            </div>
          </div>
        </div>
      )}

      {composer && <MomentComposer onClose={() => setComposer(false)} onPosted={load} />}
    </div>
  )
}
