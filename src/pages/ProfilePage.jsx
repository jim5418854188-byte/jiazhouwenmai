import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Camera, User as UserIcon, Send, LogOut, LockKeyhole } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { assetUrl, profile, social, uploadFiles } from '../api/client'
import { BOARD_LABEL } from '../data/boards'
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
  const [pw, setPw] = useState({ oldPassword: '', newPassword: '', confirm: '' })
  const [pwBusy, setPwBusy] = useState(false)
  const [pwErr, setPwErr] = useState('')
  const [pwMsg, setPwMsg] = useState('')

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
      // 后端未启动 / token 失效时可能返回 {error:...} 而非数组，
      // 直接 .map 会让整页 React 树卸载白屏，这里做类型兜底。
      setMoments(Array.isArray(data) ? data : [])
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
          <p>登录后可修改头像昵称与密码、发布研学动态、查看自己的投稿与动态。</p>
          <button className="pf-login" onClick={openEntrance}>
            登录 / 注册
          </button>
          <p className="pf-gate-tip">忘记密码？请联系编辑部重置临时口令。</p>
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

  const changePassword = async () => {
    setPwErr('')
    setPwMsg('')
    if (!pw.oldPassword || !pw.newPassword) return setPwErr('请填写原密码与新密码')
    if (pw.newPassword.length < 6) return setPwErr('新密码至少 6 位')
    if (pw.newPassword !== pw.confirm) return setPwErr('两次输入的新密码不一致')
    setPwBusy(true)
    try {
      await profile.changePassword({ oldPassword: pw.oldPassword, newPassword: pw.newPassword })
      setPw({ oldPassword: '', newPassword: '', confirm: '' })
      setPwMsg('密码已修改，请牢记新密码')
    } catch (e) {
      setPwErr(e.message || '修改失败')
    } finally {
      setPwBusy(false)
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

        <motion.div className="pf-card pf-security" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h3><LockKeyhole size={16} /> 账号安全</h3>
          <p className="pf-sec-tip">
            修改密码需验证原密码。若忘记密码，请联系编辑部由超级管理员重置临时口令，登录后在此修改。
          </p>
          <div className="pf-pw-form">
            <input
              type="password"
              value={pw.oldPassword}
              onChange={(e) => setPw((p) => ({ ...p, oldPassword: e.target.value }))}
              placeholder="原密码"
              autoComplete="off"
            />
            <input
              type="password"
              value={pw.newPassword}
              onChange={(e) => setPw((p) => ({ ...p, newPassword: e.target.value }))}
              placeholder="新密码（至少 6 位）"
              autoComplete="off"
            />
            <input
              type="password"
              value={pw.confirm}
              onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))}
              placeholder="确认新密码"
              autoComplete="off"
            />
            <button onClick={changePassword} disabled={pwBusy}>
              {pwBusy ? '提交中…' : '修改密码'}
            </button>
          </div>
          {pwErr && <p className="pf-err">{pwErr}</p>}
          {pwMsg && <p className="pf-ok">{pwMsg}</p>}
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
                      {m.board && <span className="pf-site">#{BOARD_LABEL[m.board] || m.board}</span>}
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
