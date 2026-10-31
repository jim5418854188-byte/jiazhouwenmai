import { useState } from 'react'
import { ShieldCheck, LogOut, KeyRound, AlertTriangle } from 'lucide-react'
import './AdminGate.css'

const SESSION_KEY = 'jz-admin-session'

/**
 * 演示口令。
 * 一期为纯前端：这里只是"角色分流"的演示鉴权，不是安全措施——
 * 没有服务端校验，任何人都能在浏览器里绕过。二期接入后端后，
 * 应替换为服务端登录（账号密码 + JWT + 角色权限），本组件只保留会话条 UI。
 */
export const DEMO_PASS = 'jiazhou2026'

function readSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY)
    if (!raw) return null
    const s = JSON.parse(raw)
    return s && s.role ? s : null
  } catch {
    return null
  }
}

export default function AdminGate({ children, title = '管理后台' }) {
  const [session, setSession] = useState(readSession)
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')

  const login = (e) => {
    e.preventDefault()
    if (pass.trim() !== DEMO_PASS) {
      setErr('口令不对，演示口令见下方提示')
      return
    }
    const s = { role: 'editor', name: '编辑部', at: new Date().toISOString() }
    localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    setSession(s)
    setErr('')
    setPass('')
  }

  const logout = () => {
    localStorage.removeItem(SESSION_KEY)
    setSession(null)
  }

  if (!session) {
    return (
      <div className="ag">
        <div className="ag-box">
          <span className="ag-kicker"><ShieldCheck size={15} /> 编辑部入口</span>
          <h1>{title}</h1>
          <p className="ag-tip">
            <AlertTriangle size={13} />
            一期为纯前端演示：这是<b>演示鉴权</b>，不是安全措施——口令只用于区分角色视图，不具防护能力。
            二期接入后端后，将替换为服务端登录（账号密码 + JWT + 角色权限）。
          </p>

          <form onSubmit={login}>
            <label htmlFor="ag-pass">演示口令</label>
            <input
              id="ag-pass"
              type="password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              placeholder="请输入演示口令"
              autoComplete="off"
            />
            {err && <p className="ag-err">{err}</p>}
            <button type="submit" className="ag-btn">
              <KeyRound size={14} /> 进入
            </button>
          </form>

          <p className="ag-hint">演示口令：{DEMO_PASS}</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="ag-bar">
        <span><ShieldCheck size={14} /> 已以「{session.name}」身份进入（演示会话，非真实鉴权）</span>
        <button type="button" className="ag-bar-btn" onClick={logout}>
          <LogOut size={13} /> 退出
        </button>
      </div>
      {children}
    </>
  )
}
