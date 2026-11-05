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

// 上传文件（头像 / 研学动态图片）：multipart/form-data，字段名 files（可多张）
export async function uploadFiles(files) {
  const form = new FormData()
  for (const f of files) form.append('files', f)
  const t = getToken()
  let res
  try {
    res = await fetch(BASE + '/api/upload', {
      method: 'POST',
      headers: t ? { Authorization: 'Bearer ' + t } : {},
      body: form,
    })
  } catch {
    throw new Error('无法连接后端服务（请先启动后端：进入 server 目录执行 npm start）')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error || `上传失败(${res.status})`)
  return data.urls || []
}

// 把后端返回的图片/头像路径解析为可访问的完整 URL（/uploads/* 需拼接 API 域名）
export function assetUrl(p) {
  if (!p) return ''
  if (/^https?:\/\//.test(p)) return p
  if (p.startsWith('/uploads/')) return BASE + p
  return p
}

// 研学圈动态 + 个人资料接口封装
export const social = {
  list: () => api.get('/api/moments'), // 公开信息流（仅 passed）
  mine: () => api.get('/api/moments/mine', true), // 我的动态（含各状态）
  pending: () => api.get('/api/moments/pending', true), // 待审核（管理员）
  create: (body) => api.post('/api/moments', body, true),
  review: (id, body) => api.patch(`/api/moments/${id}`, body, true),
  remove: (id) => api.del(`/api/moments/${id}`, true),
}
// 后端统一返回 { user }，这里解包成裸用户对象，调用方直接取 displayName / avatarUrl
export const profile = {
  me: () => api.get('/api/me', true).then((d) => d.user || d),
  update: (body) => api.patch('/api/users/me', body, true).then((d) => d.user || d),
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
