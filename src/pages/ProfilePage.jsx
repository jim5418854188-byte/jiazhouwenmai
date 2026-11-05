import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Camera, User as UserIcon, Send, LogOut } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { assetUrl, profile, social, uploadFiles } from '../api/client'
import MomentComposer from '../components/MomentComposer'
import './ProfilePage.css'

const STATUS = {
  pending: { label: '待审核', cls: 'pending' },
  passed: { label: '已公开', cls: 'passed' },
  rejected: { label: '已驳回', cls: 'rejected' },
}

export default function ProfilePage() {
  const { session, openEntrance, updateProfile, logout } = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [editingName, setEditingName] = useState(false)
  const [nameErr, setNameErr] = useState('')
  const [nameSaving, setNameSaving] = useState(false)
  const [moments, setMoments] = useState([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [composer, setComposer] = useState(false)

  useEffect(() => {
    if (session) {
      setDisplayName(session.name || '')
      loadMoments()
    }
  }, [session])

  const loadMoments = async () => {
    setLoading(true)
    setErr('')
    try {
      const data = await social.mine()
      setMoments(data)
    } catch (e) {
      setErr(e.message || '加载失败')
    } finally {
      setLoading(false)
    }
  }

  if (!session) {
    return (
      <div className="pf">
        <div className="container pf-gate">
          <UserIcon size={40} />
          <h2>我的</h2>
          <p>登录后可修改头像昵称、发布研学动态、查看自己的投稿与动态。</p>
          <button className="pf-login" onClick={openEntrance}>
            登录 / 注册
          </button>
        </div>
      </div>
    )
  }

  const saveName = async () => {
    const v = displayName.trim()
    if (!v) {
      setNameErr('昵称不能为空')
      return
    }
    setNameSaving(true)
    setNameErr('')
    try {
      const u = await profile.update({ displayName: v })
      updateProfile(u)
      setEditingName(false)
    } catch (e) {
      setNameErr(e.message || '保存失败')
    } finally {
      setNameSaving(false)
    }
  }

  const onAvatar = async (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    try {
      const urls = await uploadFiles([f])
      if (urls[0]) {
        const u = await profile.update({ avatarUrl: urls[0] })
        updateProfile(u)
      }
    } catch (er) {
      setErr(er.message || '头像上传失败')
    }
    e.target.value = ''
  }

  return (
    <div className="pf">
      <div className="container pf-wrap">
        <motion.div className="pf-card" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="pf-avatar-box">
            {session.avatarUrl ? (
              <img className="pf-avatar" src={assetUrl(session.avatarUrl)} alt="" />
            ) : (
              <div className="pf-avatar pf-avatar-empty">
                <UserIcon size={48} />
              </div>
            )}
            <label className="pf-avatar-edit" title="更换头像">
              <Camera size={14} />
              <input type="file" accept="image/*" hidden onChange={onAvatar} />
            </label>
          </div>

          <div className="pf-id">
            {editingName ? (
              <div className="pf-name-edit">
                <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={20} />
                <button onClick={saveName} disabled={nameSaving}>
                  保存
                </button>
                <button
                  onClick={() => {
                    setEditingName(false)
                    setDisplayName(session.name || '')
                  }}
                >
                  取消
                </button>
              </div>
            ) : (
              <div className="pf-name-row">
                <h2>{session.name}</h2>
                <button className="pf-edit-btn" onClick={() => setEditingName(true)}>
                  修改昵称
                </button>
              </div>
            )}
            {session.username && <p className="pf-username">账号：{session.username}</p>}
            {nameErr && <p className="pf-err">{nameErr}</p>}
          </div>

          <button className="pf-logout" onClick={logout}>
            <LogOut size={14} /> 退出登录
          </button>
        </motion.div>

        <div className="pf-moments">
          <div className="pf-moments-head">
            <h3>我的动态</h3>
            <button className="pf-post-btn" onClick={() => setComposer(true)}>
              <Send size={14} /> 发动态
            </button>
          </div>

          {loading ? (
            <p className="pf-loading">加载中…</p>
          ) : err ? (
            <p className="pf-err">{err}</p>
          ) : moments.length === 0 ? (
            <div className="pf-empty">
              <p>还没有动态，记录你的第一次研学吧。</p>
            </div>
          ) : (
            <ul className="pf-moment-list">
              {moments.map((m) => {
                const st = STATUS[m.status] || STATUS.pending
                return (
                  <li key={m.id} className="pf-moment">
                    <div className="pf-moment-top">
                      <span className={'pf-badge ' + st.cls}>{st.label}</span>
                      {m.siteName && <span className="pf-site">@{m.siteName}</span>}
                    </div>
                    <p className="pf-moment-text">{m.content}</p>
                    {m.images?.length > 0 && (
                      <div className="pf-moment-imgs">
                        {m.images.map((img, i) => (
                          <img key={i} src={assetUrl(img)} alt="" />
                        ))}
                      </div>
                    )}
                    {m.status === 'rejected' && m.reviewNote && (
                      <div className="pf-reject-note">
                        <b>驳回理由：</b>
                        {m.reviewNote}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      </div>

      {composer && <MomentComposer onClose={() => setComposer(false)} onPosted={loadMoments} />}
    </div>
  )
}
