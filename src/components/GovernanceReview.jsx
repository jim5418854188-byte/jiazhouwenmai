import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Flag, MessageCircle, Inbox, CheckCircle2, XCircle, EyeOff, Eye } from 'lucide-react'
import { governance } from '../api/client'
import './GovernanceReview.css'

const fmtDate = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export default function GovernanceReview() {
  const [tab, setTab] = useState('reports')
  const [reports, setReports] = useState([])
  const [comments, setComments] = useState([])
  const [loading, setLoading] = useState(true)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [noteId, setNoteId] = useState(null)
  const [note, setNote] = useState('')

  useEffect(() => { load() }, [])

  const flash = (t) => {
    setMsg(t)
    setTimeout(() => setMsg(''), 3500)
  }

  const load = async () => {
    setLoading(true)
    setErr('')
    try {
      const [r, c] = await Promise.all([governance.reports(), governance.comments()])
      setReports(Array.isArray(r) ? r : [])
      setComments(Array.isArray(c) ? c : [])
    } catch (e) {
      setErr(e.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  const handleReport = async (r, status) => {
    try {
      await governance.handleReport(r.id, { status, reviewNote: noteId === r.id ? note.trim() || null : null })
      setNoteId(null)
      setNote('')
      await load()
      flash(status === 'resolved' ? '已核实：内容已下架 / 隐藏' : '已标记为不予处理')
    } catch (e) {
      setErr(e.message || '操作失败')
    }
  }

  const toggleComment = async (c) => {
    const status = c.status === 'hidden' ? 'visible' : 'hidden'
    try {
      await governance.setComment(c.id, status)
      await load()
      flash(status === 'hidden' ? '评论已隐藏，不再对外展示' : '评论已恢复展示')
    } catch (e) {
      setErr(e.message || '操作失败')
    }
  }

  const pendingCount = reports.filter((r) => r.status === 'pending').length

  return (
    <div className="gr">
      <div className="gr-body">
        {msg && <div className="gr-flash">{msg}</div>}
        <p className="gr-tip">
          社区治理：处理用户举报（核实成立会下架动态 / 隐藏评论），并可直接隐藏或恢复评论。
          待处理举报 <b>{pendingCount}</b> 条，全部评论 <b>{comments.length}</b> 条。
        </p>

        <div className="pv-tabs gr-tabs">
          <button className={'gr-tab' + (tab === 'reports' ? ' on' : '')} onClick={() => setTab('reports')}>
            <Flag size={14} /> 举报处理
          </button>
          <button className={'gr-tab' + (tab === 'comments' ? ' on' : '')} onClick={() => setTab('comments')}>
            <MessageCircle size={14} /> 评论管理
          </button>
        </div>

        {loading ? (
          <div className="gr-empty"><p>加载中…</p></div>
        ) : err ? (
          <div className="gr-empty"><p>{err}</p></div>
        ) : tab === 'reports' ? (
          reports.length === 0 ? (
            <div className="gr-empty"><Inbox size={28} /><p>暂无举报</p></div>
          ) : (
            <ul className="gr-list">
              {reports.map((r) => (
                <motion.li key={r.id} className="gr-item" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                  <div className="gr-head">
                    <span className={'gr-status s-' + r.status}>
                      {r.status === 'pending' ? '待处理' : r.status === 'resolved' ? '已核实' : '不予处理'}
                    </span>
                    <span className="gr-type">{r.targetType === 'moment' ? '动态' : '评论'}</span>
                    <span className="gr-time">{fmtDate(r.createdAt)}</span>
                  </div>
                  <p className="gr-reason"><b>举报理由：</b>{r.reason}</p>
                  <p className="gr-snippet"><b>被举报内容：</b>{r.targetSnippet || '（已删除）'}</p>
                  <p className="gr-by">举报人：{r.reporter?.displayName || '乐山访客'}</p>
                  {r.reviewNote && <p className="gr-note">处理意见：{r.reviewNote}</p>}
                  {r.status === 'pending' && (
                    <div className="gr-actions">
                      {noteId === r.id ? (
                        <>
                          <input
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                            placeholder="处理意见（可选，会同步为动态下架理由）"
                            maxLength={100}
                          />
                          <button className="primary" onClick={() => handleReport(r, 'resolved')}>确认核实</button>
                          <button onClick={() => { setNoteId(null); setNote('') }}>取消</button>
                        </>
                      ) : (
                        <>
                          <button className="primary" onClick={() => { setNoteId(r.id); setNote('') }}>
                            <CheckCircle2 size={14} /> 核实并下架
                          </button>
                          <button className="danger" onClick={() => handleReport(r, 'dismissed')}>
                            <XCircle size={14} /> 不予处理
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </motion.li>
              ))}
            </ul>
          )
        ) : comments.length === 0 ? (
          <div className="gr-empty"><Inbox size={28} /><p>暂无评论</p></div>
        ) : (
          <ul className="gr-list">
            {comments.map((c) => (
              <motion.li key={c.id} className="gr-item" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                <div className="gr-head">
                  <span className={'gr-status ' + (c.status === 'hidden' ? 's-hidden' : 's-visible')}>
                    {c.status === 'hidden' ? '已隐藏' : '展示中'}
                  </span>
                  <span className="gr-time">{fmtDate(c.createdAt)}</span>
                </div>
                <p className="gr-reason"><b>{c.author?.displayName || '乐山访客'}：</b>{c.content}</p>
                <p className="gr-snippet">所属动态：{c.momentSnippet}</p>
                <div className="gr-actions">
                  <button className={c.status === 'hidden' ? 'primary' : 'danger'} onClick={() => toggleComment(c)}>
                    {c.status === 'hidden' ? <Eye size={14} /> : <EyeOff size={14} />}
                    {c.status === 'hidden' ? '恢复展示' : '隐藏评论'}
                  </button>
                </div>
              </motion.li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
