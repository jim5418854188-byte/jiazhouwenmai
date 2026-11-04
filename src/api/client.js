// 前端统一 API 客户端：对接二期后端（server/，默认 :8787）
// 生产部署时通过 VITE_API_BASE 指向后端域名（如 https://api.jiazhouwenmai.com）
const BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8787'

const TOKEN_KEY = 'jz-token'

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || ''
  } catch {
    return ''
  }
}
export function setToken(t) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {}
}
export function clearToken() {
  setToken('')
}

async function req(method, path, body, auth) {
  const headers = { 'Content-Type': 'application/json' }
  if (auth) {
    const t = getToken()
    if (t) headers['Authorization'] = 'Bearer ' + t
  }
  let res
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    // 后端未启动 / 网络不可达：给出明确指引，而非笼统的 Failed to fetch
    throw new Error('无法连接后端服务（请先启动后端：进入 server 目录执行 npm start）')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `请求失败(${res.status})`)
  }
  return data
}

export const api = {
  get: (path, auth = false) => req('GET', path, null, auth),
  post: (path, body, auth = false) => req('POST', path, body, auth),
  patch: (path, body, auth = false) => req('PATCH', path, body, auth),
  del: (path, auth = false) => req('DELETE', path, null, auth),
}

// 后端登录：账号 + 口令 → JWT
export async function backendLogin(username, password) {
  const data = await api.post('/api/auth/login', { username, password })
  if (data.token) setToken(data.token)
  return data // { token, user: { id, username, role, displayName, isSuper } }
}

// 后端自注册：账号 + 口令 → 自动登录（返回 JWT）
export async function backendRegister(username, password, displayName) {
  const data = await api.post('/api/auth/register', { username, password, displayName })
  if (data.token) setToken(data.token)
  return data // { token, user: { id, username, role, displayName, isSuper } }
}
