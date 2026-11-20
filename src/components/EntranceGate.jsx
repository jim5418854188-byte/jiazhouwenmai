import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { Compass, User as UserIcon, ShieldCheck, Eye, EyeOff } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import './EntranceGate.css'

// 二期：登录统一走后端账号 + 口令（JWT），无演示账号（初始管理员由后端 seed 预置，UI 不展示口令）
const TITLE = ['嘉', '州', '文', '脉']

// 密码框：可切换明文，避免圆点看不出输没输对（进场门与编辑部入口共用同一交互）
export function PwField({ id, value, onChange, placeholder, show, onToggle, cls = 'eg-pw' }) {
  return (
    <div className={cls}>
      <input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete="off"
      />
      <button
        type="button"
        className={cls + '-btn'}
        onClick={onToggle}
        aria-label={show ? '隐藏密码' : '显示密码'}
        title={show ? '隐藏密码' : '显示密码'}
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  )
}

export default function EntranceGate() {
  const { entranceOpen, closeEntrance, loginWithBackend, registerWithBackend, session, logout } = useAuth()
  const navigate = useNavigate()
  const [phase, setPhase] = useState('anim') // 'anim' | 'login'
  const [mode, setMode] = useState(null) // null | 'user' | 'admin'
  const [acc, setAcc] = useState('')
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPass, setShowPass] = useState(false)
  // 自注册表单
  const [showRegister, setShowRegister] = useState(false)
  const [regUser, setRegUser] = useState('')
  const [regName, setRegName] = useState('')
  const [regPass, setRegPass] = useState('')
  const [regConfirm, setRegConfirm] = useState('')
  const [regErr, setRegErr] = useState('')
  const timer = useRef(null)

  useEffect(() => {
    if (!entranceOpen) return
    setPhase('anim')
    setMode(null)
    setErr('')
    setAcc('')
    setPass('')
    setShowPass(false)
    setShowRegister(false)
    setRegUser('')
    setRegName('')
    setRegPass('')
    setRegConfirm('')
    setRegErr('')
    timer.current = setTimeout(() => setPhase('login'), 2800)
    return () => clearTimeout(timer.current)
  }, [entranceOpen])

  if (!entranceOpen) return null

  // 游客进入必须是干净的游客态。
  // 进场门靠 sessionStorage 判断，重新打开网页会再次出现；而登录态存在 localStorage 会跨会话保留，
  // 若不清理，选「游客访问」进去顶栏仍显示上次的账号（含管理员身份）。
  // 只在这里清理，不能动 closeEntrance —— 登录/注册成功后也调用它。
  const enterVisitor = () => {
    if (session) logout()
    closeEntrance()
  }

  const submitUser = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const r = await loginWithBackend(acc.trim(), pass)
    setBusy(false)
    if (!r.ok) {
      setErr(r.error || '登录失败')
      return
    }
    setAcc('')
    setPass('')
    closeEntrance()
  }

  const submitAdmin = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const r = await loginWithBackend(acc.trim(), pass)
    setBusy(false)
    if (!r.ok) {
      setErr(r.error || '登录失败')
      return
    }
    if (r.role !== 'admin') {
      setErr('该账号不是管理员')
      return
    }
    setAcc('')
    setPass('')
    closeEntrance()
    navigate('/admin')
  }

  const skipAnim = () => {
    clearTimeout(timer.current)
    setPhase('login')
  }

  const submitRegister = async (e) => {
    e.preventDefault()
    setBusy(true)
    setRegErr('')
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(regUser.trim())) {
      setBusy(false)
      setRegErr('账号须为 3–20 位字母 / 数字 / 下划线')
      return
    }
    if (String(regPass).length < 6) {
      setBusy(false)
      setRegErr('密码至少 6 位')
      return
    }
    if (regPass !== regConfirm) {
      setBusy(false)
      setRegErr('两次输入的密码不一致')
      return
    }
    const r = await registerWithBackend(regUser.trim(), regPass, regName.trim())
    setBusy(false)
    if (!r.ok) {
      setRegErr(r.error || '注册失败')
      return
    }
    setRegUser('')
    setRegName('')
    setRegPass('')
    setRegConfirm('')
    closeEntrance()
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
                  stroke="var(--primary)"
                  strokeOpacity="0.5"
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
                  stroke="var(--water)"
                  strokeOpacity="0.4"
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
                  {/* 已登录用户重开网页时：给一个免密继续入口，避免被迫重新输密码 */}
                  {session && (
                    <button className="eg-mode" onClick={closeEntrance}>
                      <UserIcon size={18} />
                      <span className="eg-mode-text">
                        继续以「{session.name}」身份进入<small>上次已登录，免密继续浏览</small>
                      </span>
                    </button>
                  )}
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

              {mode === 'user' && !showRegister && (
                <form className="eg-form" onSubmit={submitUser}>
                  <label htmlFor="eg-u">账号</label>
                  <input
                    id="eg-u"
                    value={acc}
                    onChange={(e) => setAcc(e.target.value)}
                    placeholder="账号"
                    autoComplete="off"
                  />
                  <label htmlFor="eg-up">密码</label>
                  <PwField
                    id="eg-up"
                    value={pass}
                    onChange={(e) => setPass(e.target.value)}
                    placeholder="密码"
                    show={showPass}
                    onToggle={() => setShowPass((v) => !v)}
                  />
                  {err && <p className="eg-err">{err}</p>}
                  <button type="submit" className="eg-submit" disabled={busy}>登 录</button>
                  <p className="eg-forgot">忘记密码？联系编辑部重置；登录后可在「我的」自行修改密码。</p>
                  <button
                    type="button"
                    className="eg-back"
                    onClick={() => { setShowRegister(true); setErr('') }}
                  >
                    还没有账号？去注册 →
                  </button>
                  <button type="button" className="eg-back" onClick={() => { setMode(null); setErr('') }}>
                    ← 返回
                  </button>
                </form>
              )}

              {mode === 'user' && showRegister && (
                <form className="eg-form" onSubmit={submitRegister}>
                  <label htmlFor="eg-ru">账号</label>
                  <input
                    id="eg-ru"
                    value={regUser}
                    onChange={(e) => setRegUser(e.target.value)}
                    placeholder="3–20 位字母 / 数字 / 下划线"
                    autoComplete="off"
                  />
                  <label htmlFor="eg-rn">昵称（选填）</label>
                  <input
                    id="eg-rn"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="展示名，留空则用账号"
                    autoComplete="off"
                  />
                  <label htmlFor="eg-rp">密码</label>
                  <PwField
                    id="eg-rp"
                    value={regPass}
                    onChange={(e) => setRegPass(e.target.value)}
                    placeholder="至少 6 位"
                    show={showPass}
                    onToggle={() => setShowPass((v) => !v)}
                  />
                  <label htmlFor="eg-rc">确认密码</label>
                  <PwField
                    id="eg-rc"
                    value={regConfirm}
                    onChange={(e) => setRegConfirm(e.target.value)}
                    placeholder="再次输入密码"
                    show={showPass}
                    onToggle={() => setShowPass((v) => !v)}
                  />
                  {regErr && <p className="eg-err">{regErr}</p>}
                  <button type="submit" className="eg-submit" disabled={busy}>注 册</button>
                  <button
                    type="button"
                    className="eg-back"
                    onClick={() => { setShowRegister(false); setRegErr('') }}
                  >
                    ← 返回登录
                  </button>
                </form>
              )}

              {mode === 'admin' && (
                <form className="eg-form" onSubmit={submitAdmin}>
                  <label htmlFor="eg-aa">管理员账号</label>
                  <input
                    id="eg-aa"
                    value={acc}
                    onChange={(e) => setAcc(e.target.value)}
                    placeholder="请输入管理员账号"
                    autoComplete="off"
                  />
                  <label htmlFor="eg-ap">密码</label>
                  <PwField
                    id="eg-ap"
                    value={pass}
                    onChange={(e) => setPass(e.target.value)}
                    placeholder="请输入密码"
                    show={showPass}
                    onToggle={() => setShowPass((v) => !v)}
                  />
                  {err && <p className="eg-err">{err}</p>}
                  <button type="submit" className="eg-submit eg-submit-admin" disabled={busy}>进入管理后台</button>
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
