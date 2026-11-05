import { useState } from 'react'
import { ShieldCheck, LogOut, KeyRound, AlertTriangle } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { PwField } from './EntranceGate'
import './AdminGate.css'

/**
 * 二期管理台鉴权：服务端登录（账号密码 + JWT）。
 * 登录后由 AuthContext 校验 role===admin 才放行，口令不再由前端保存。
 * 初始管理员由后端 seed 预置（角色 admin，isSuper），口令经 bcrypt 哈希落库，UI 不展示。
 */
export default function AdminGate({ children, title = '管理后台' }) {
  const { session, loginWithBackend, logout } = useAuth()
  const [acc, setAcc] = useState('')
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [showPass, setShowPass] = useState(false)

  const isAdmin = session && session.role === 'admin'

  const login = async (e) => {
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
    setPass('')
  }

  if (!isAdmin) {
    return (
      <div className="ag">
        <div className="ag-box">
          <span className="ag-kicker"><ShieldCheck size={15} /> 编辑部入口</span>
          <h1>{title}</h1>
          <p className="ag-tip">
            <AlertTriangle size={13} />
            服务端登录（账号密码 + JWT）：登录后与后端校验角色，仅管理员可进入，口令不再由前端保存。
          </p>

          <form onSubmit={login}>
            <label htmlFor="ag-acc">账号</label>
            <input
              id="ag-acc"
              value={acc}
              onChange={(e) => setAcc(e.target.value)}
              placeholder="管理员账号"
              autoComplete="off"
            />
            <label htmlFor="ag-pass">密码</label>
            <PwField
              id="ag-pass"
              cls="ag-pw"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              placeholder="密码"
              show={showPass}
              onToggle={() => setShowPass((v) => !v)}
            />
            {err && <p className="ag-err">{err}</p>}
            <button type="submit" className="ag-btn" disabled={busy}>
              <KeyRound size={14} /> 进入
            </button>
          </form>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="ag-bar">
        <span><ShieldCheck size={14} /> 已以「{session.name}」身份登录（管理员）</span>
        <button type="button" className="ag-bar-btn" onClick={logout}>
          <LogOut size={13} /> 退出
        </button>
      </div>
      {children}
    </>
  )
}
