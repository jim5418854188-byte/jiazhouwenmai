import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Compass, User as UserIcon, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { DEMO_PASS } from './AdminGate' // 复用管理台口令，保证一致
import './EntranceGate.css'

// 一期演示账号（前端存储，非真实鉴权，二期接后端替换为真实账号体系）
const DEMO_USERS = [
  { account: 'wenmai', pass: 'jiazhou2026', name: '文脉访客' },
  { account: 'student', pass: 'xuesheng', name: '研学学员' },
]

const TITLE = ['嘉', '州', '文', '脉']

export default function EntranceGate() {
  const { entranceOpen, closeEntrance, loginUser, loginAdmin } = useAuth()
  const navigate = useNavigate()
  const [phase, setPhase] = useState('anim') // 'anim' | 'login'
  const [mode, setMode] = useState(null) // null | 'user' | 'admin'
  const [userAcc, setUserAcc] = useState('')
  const [userPass, setUserPass] = useState('')
  const [adminPass, setAdminPass] = useState('')
  const [err, setErr] = useState('')
  const timer = useRef(null)

  useEffect(() => {
    if (!entranceOpen) return
    setPhase('anim')
    setMode(null)
    setErr('')
    timer.current = setTimeout(() => setPhase('login'), 2800)
    return () => clearTimeout(timer.current)
  }, [entranceOpen])

  if (!entranceOpen) return null

  const enterVisitor = () => closeEntrance()

  const submitUser = (e) => {
    e.preventDefault()
    const hit = DEMO_USERS.find(
      (u) => u.account === userAcc.trim() && u.pass === userPass
    )
    if (!hit) {
      setErr('账号或密码不对（见下方演示账号）')
      return
    }
    loginUser(hit.name)
    closeEntrance()
  }

  const submitAdmin = (e) => {
    e.preventDefault()
    if (adminPass.trim() !== DEMO_PASS) {
      setErr('管理口令不正确')
      return
    }
    loginAdmin('编辑部')
    closeEntrance()
    navigate('/admin')
  }

  const skipAnim = () => {
    clearTimeout(timer.current)
    setPhase('login')
  }

  return (
    <motion.div className="eg" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <AnimatePresence mode="wait">
        {phase === 'anim' ? (
          <motion.div
            className="eg-anim"
            key="anim"
            exit={{ opacity: 0, scale: 1.06 }}
          >
            <div className="eg-emblem">
              <svg className="eg-ink" viewBox="0 0 200 200">
                <motion.circle
                  cx="100"
                  cy="100"
                  r="93"
                  fill="none"
                  stroke="rgba(201,169,97,0.55)"
                  strokeWidth="1.1"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 2, ease: 'easeInOut' }}
                />
                <motion.circle
                  cx="100"
                  cy="100"
                  r="80"
                  fill="none"
                  stroke="rgba(111,160,166,0.25)"
                  strokeWidth="0.8"
                  initial={{ pathLength: 0 }}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 2.2, ease: 'easeInOut' }}
                />
              </svg>
              <motion.div
                className="eg-logo"
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.5, duration: 0.9, ease: 'easeOut' }}
              >
                <img src="/images/brand-logo.jpg" alt="嘉州文脉" />
              </motion.div>
            </div>

            <div className="eg-title">
              {TITLE.map((c, i) => (
                <motion.span
                  key={c + i}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 1 + i * 0.12, duration: 0.6, ease: 'easeOut' }}
                >
                  {c}
                </motion.span>
              ))}
            </div>

            <motion.div
              className="eg-sub"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 1.7, duration: 0.6 }}
            >
              乐山乡土文化智能数字地图平台
            </motion.div>

            <motion.div
              className="eg-seal"
              initial={{ opacity: 0, scale: 2.4, rotate: -12 }}
              animate={{ opacity: 1, scale: 1, rotate: 0 }}
              transition={{ delay: 2.1, type: 'spring', stiffness: 220, damping: 12 }}
            >
              印
            </motion.div>
          </motion.div>
        ) : (
          <motion.div
            className="eg-login"
            key="login"
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            <div className="eg-login-card">
              <div className="eg-login-head">
                <img className="eg-login-logo" src="/images/brand-logo.jpg" alt="嘉州文脉" />
                <div>
                  <h2>嘉州文脉</h2>
                  <p>请选择进入方式</p>
                </div>
              </div>

              {!mode && (
                <div className="eg-modes">
                  <button className="eg-mode eg-mode-visitor" onClick={enterVisitor}>
                    <Compass size={18} />
                    <span className="eg-mode-text">
                      游客访问<small>免登录，直接进入主页浏览</small>
                    </span>
                  </button>
                  <button className="eg-mode" onClick={() => { setMode('user'); setErr('') }}>
                    <UserIcon size={18} />
                    <span className="eg-mode-text">
                      用户登录<small>已有账号的注册访客</small>
                    </span>
                  </button>
                  <button className="eg-mode eg-mode-admin" onClick={() => { setMode('admin'); setErr('') }}>
                    <ShieldCheck size={18} />
                    <span className="eg-mode-text">
                      管理员登录<small>进入编辑部管理后台</small>
                    </span>
                  </button>
                </div>
              )}

              {mode === 'user' && (
                <form className="eg-form" onSubmit={submitUser}>
                  <label htmlFor="eg-u">账号</label>
                  <input
                    id="eg-u"
                    value={userAcc}
                    onChange={(e) => setUserAcc(e.target.value)}
                    placeholder="演示账号：wenmai"
                    autoComplete="off"
                  />
                  <label htmlFor="eg-up">密码</label>
                  <input
                    id="eg-up"
                    type="password"
                    value={userPass}
                    onChange={(e) => setUserPass(e.target.value)}
                    placeholder="演示密码：jiazhou2026"
                    autoComplete="off"
                  />
                  {err && <p className="eg-err">{err}</p>}
                  <button type="submit" className="eg-submit">登 录</button>
                  <p className="eg-demo">
                    演示账号：wenmai / jiazhou2026　｜　student / xuesheng
                    <br />（一期前端演示，非真实鉴权）
                  </p>
                  <button type="button" className="eg-back" onClick={() => { setMode(null); setErr('') }}>
                    ← 返回
                  </button>
                </form>
              )}

              {mode === 'admin' && (
                <form className="eg-form" onSubmit={submitAdmin}>
                  <label htmlFor="eg-ap">管理口令</label>
                  <input
                    id="eg-ap"
                    type="password"
                    value={adminPass}
                    onChange={(e) => setAdminPass(e.target.value)}
                    placeholder="请输入管理口令"
                    autoComplete="off"
                  />
                  {err && <p className="eg-err">{err}</p>}
                  <button type="submit" className="eg-submit eg-submit-admin">进入管理后台</button>
                  <button type="button" className="eg-back" onClick={() => { setMode(null); setErr('') }}>
                    ← 返回
                  </button>
                </form>
              )}
            </div>

            <button className="eg-skip" onClick={enterVisitor}>游客直接进入 →</button>
          </motion.div>
        )}
      </AnimatePresence>

      {phase === 'anim' && (
        <button className="eg-skip-top" onClick={skipAnim}>跳过 ▸</button>
      )}
    </motion.div>
  )
}
