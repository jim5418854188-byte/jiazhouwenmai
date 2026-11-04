import { createContext, useContext, useState, useCallback } from 'react'

/**
 * 一期统一会话上下文（纯前端演示，非真实鉴权）。
 * - session: { role: 'user' | 'admin', name, at } | null
 * - 管理员登录会同步写入 AdminGate 的 jz-admin-session 键，使其直接放行。
 * - 进场门用 sessionStorage 控制「每浏览器标签会话仅播放一次」，刷新同标签不再重播。
 *   二期接入后端后，loginUser/loginAdmin 改为服务端登录（账号密码 + JWT + 角色权限）。
 */
const SESSION_KEY = 'jz-session'
const ADMIN_KEY = 'jz-admin-session' // 与管理台 AdminGate 共用，避免重复登录
const ENTRANCE_KEY = 'jz-entrance-done'

const AuthContext = createContext(null)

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

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readSession)
  const [entranceOpen, setEntranceOpen] = useState(() => {
    try {
      return !sessionStorage.getItem(ENTRANCE_KEY)
    } catch {
      return true
    }
  })

  const loginUser = useCallback((name) => {
    const s = { role: 'user', name, at: new Date().toISOString() }
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)) } catch {}
    setSession(s)
  }, [])

  const loginAdmin = useCallback((name = '编辑部') => {
    const s = { role: 'admin', name, at: new Date().toISOString() }
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(s))
      localStorage.setItem(ADMIN_KEY, JSON.stringify(s))
    } catch {}
    setSession(s)
  }, [])

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(SESSION_KEY)
      localStorage.removeItem(ADMIN_KEY)
    } catch {}
    setSession(null)
  }, [])

  const openEntrance = useCallback(() => setEntranceOpen(true), [])
  const closeEntrance = useCallback(() => {
    try { sessionStorage.setItem(ENTRANCE_KEY, '1') } catch {}
    setEntranceOpen(false)
  }, [])

  return (
    <AuthContext.Provider
      value={{ session, loginUser, loginAdmin, logout, entranceOpen, openEntrance, closeEntrance }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth 必须在 AuthProvider 内使用')
  return ctx
}
