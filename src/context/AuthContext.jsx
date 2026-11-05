import { createContext, useContext, useState, useCallback } from 'react'
import { backendLogin, backendRegister } from '../api/client'

/**
 * 统一会话上下文。
 * 二期：登录改为后端账号 + JWT（见 api/client.js 的 backendLogin / backendRegister）。
 * - session: { role:'user'|'admin', name, isSuper, at } | null
 * - token: 后端下发的 JWT（存 localStorage 'jz-token'），受保护接口携带。
 * - 管理员登录会与后端校验 role===admin 才放行（无前端演示口令，口令仅存于后端）。
 */
const SESSION_KEY = 'jz-session'
const ADMIN_KEY = 'jz-admin-session'
const TOKEN_KEY = 'jz-token'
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

function readToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readSession)
  const [token, setTokenState] = useState(readToken)
  const [entranceOpen, setEntranceOpen] = useState(() => {
    try {
      return !sessionStorage.getItem(ENTRANCE_KEY)
    } catch {
      return true
    }
  })

  // 写会话：统一处理 localStorage 与内存态（role 为 admin 时同步管理态）
  const writeSession = useCallback(({ role, name, isSuper = false, avatarUrl = null, username = '' }) => {
    const s = { role, name, isSuper, avatarUrl, username, at: new Date().toISOString() }
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(s))
      if (role === 'admin') localStorage.setItem(ADMIN_KEY, JSON.stringify(s))
    } catch {}
    setSession(s)
    return s
  }, [])

  // 改资料后局部刷新会话（昵称 / 头像），保持本地态与后端一致
  const updateProfile = useCallback((user) => {
    setSession((prev) => {
      if (!prev) return prev
      const s = {
        ...prev,
        name: user.displayName != null ? user.displayName : prev.name,
        avatarUrl: user.avatarUrl != null ? user.avatarUrl : prev.avatarUrl,
      }
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify(s))
        if (s.role === 'admin') localStorage.setItem(ADMIN_KEY, JSON.stringify(s))
      } catch {}
      return s
    })
  }, [])

  // 二期：后端账号 + 口令登录，返回 { ok, role, error }
  const loginWithBackend = useCallback(async (username, password) => {
    try {
      const data = await backendLogin(username, password)
      if (!data.token) return { ok: false, error: '登录失败' }
      const role = data.user?.role
      const name = data.user?.displayName || username
      const isSuper = !!data.user?.isSuper
      const avatarUrl = data.user?.avatarUrl || null
      writeSession({ role, name, isSuper, avatarUrl, username: data.user?.username || username })
      setTokenState(data.token)
      return { ok: true, role }
    } catch (e) {
      return { ok: false, error: e.message || '登录失败' }
    }
  }, [writeSession])

  // 二期：自注册（后端账号 + 口令 → 自动以普通用户登录）
  const registerWithBackend = useCallback(async (username, password, displayName) => {
    try {
      const data = await backendRegister(username, password, displayName)
      if (!data.token) return { ok: false, error: '注册失败' }
      const name = data.user?.displayName || username
      const avatarUrl = data.user?.avatarUrl || null
      writeSession({ role: 'user', name, isSuper: false, avatarUrl, username: data.user?.username || username })
      setTokenState(data.token)
      return { ok: true, role: 'user' }
    } catch (e) {
      return { ok: false, error: e.message || '注册失败' }
    }
  }, [writeSession])

  const logout = useCallback(() => {
    try {
      localStorage.removeItem(SESSION_KEY)
      localStorage.removeItem(ADMIN_KEY)
      localStorage.removeItem(TOKEN_KEY)
    } catch {}
    setSession(null)
    setTokenState('')
  }, [])

  const openEntrance = useCallback(() => setEntranceOpen(true), [])
  const closeEntrance = useCallback(() => {
    try { sessionStorage.setItem(ENTRANCE_KEY, '1') } catch {}
    setEntranceOpen(false)
  }, [])

  return (
    <AuthContext.Provider
      value={{ session, token, loginWithBackend, registerWithBackend, updateProfile, logout, entranceOpen, openEntrance, closeEntrance }}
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
