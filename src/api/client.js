// 前端统一 API 客户端
// 生产构建（后端 express.static 同源托管 dist）：默认走相对路径 ''，访客浏览器请求自己访问的那个域名，
//   不会再误连「访客自己电脑的 localhost:8787」。
// 本地 vite dev（import.meta.env.DEV）：仍指向本机 8787 后端，保持 dev:all 的开发体验。
// 若前后端分离部署到不同域名，构建时显式指定 VITE_API_BASE=https://api.example.com 即可覆盖（优先级最高）。
const BASE = import.meta.env.VITE_API_BASE ?? (import.meta.env.DEV ? 'http://localhost:8787' : '')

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

async function req(method, path, body, auth, signal) {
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
      signal,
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
  get: (path, auth = false, signal) => req('GET', path, null, auth, signal),
  post: (path, body, auth = false, signal) => req('POST', path, body, auth, signal),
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

// 服务端生成的文件（研学手册 / 离线包 / 分享卡片）下载地址
export function apiUrl(p) { return BASE + p }

// 研学圈动态 + 个人资料接口封装
export const social = {
  // 带可选 token：后端据此返回"我是否已点赞"；游客态自动退化为普通信息流
  list: (params = {}) => {
    const q = new URLSearchParams()
    if (params.county) q.set('county', params.county)
    if (params.board) q.set('board', params.board)
    const s = q.toString()
    return api.get('/api/moments' + (s ? '?' + s : ''), true)
  },
  mine: () => api.get('/api/moments/mine', true),
  pending: () => api.get('/api/moments/pending', true),
  create: (body) => api.post('/api/moments', body, true),
  review: (id, body) => api.patch(`/api/moments/${id}`, body, true),
  remove: (id) => api.del(`/api/moments/${id}`, true),
  boards: () => api.get('/api/boards'),
  comments: (id) => api.get(`/api/moments/${id}/comments`),
  addComment: (id, content) => api.post(`/api/moments/${id}/comments`, { content }, true),
  delComment: (id) => api.del(`/api/comments/${id}`, true),
  like: (id) => api.post(`/api/moments/${id}/like`, {}, true),
  unlike: (id) => api.del(`/api/moments/${id}/like`, true),
  report: (body) => api.post('/api/reports', body, true),
}
// 路线点评：公开可读，登录可写；一人一条，可改可删
export const reviews = {
  list: (routeId) => api.get(`/api/routes/${routeId}/reviews`, true),
  submit: (routeId, body) => api.post(`/api/routes/${routeId}/reviews`, body, true),
  remove: (routeId) => api.del(`/api/routes/${routeId}/reviews`, true),
  ranking: () => api.get('/api/routes/ranking'),
}
// 每日更新：云端每日三选 + 官方动态 + 智能体新发现（接口异常一律回退本地，不阻塞页面）
export const daily = {
  picks: (date) => api.get(`/api/daily-picks${date ? `?date=${date}` : ''}`),
  board: (date, signal, batch = 0) => {
    const params = new URLSearchParams({ batch })
    if (date) params.set('date', date)
    return api.get(`/api/daily-board?${params}`, false, signal)
  },
  news: (limit = 6) => api.get(`/api/daily-news?limit=${limit}`),
  discoveries: (limit = 12) => api.get(`/api/discoveries?limit=${limit}`),
}
// 社区治理（管理员）：评论隐藏 / 举报处理
export const governance = {
  comments: () => api.get('/api/comments', true),
  setComment: (id, status) => api.patch(`/api/comments/${id}`, { status }, true),
  reports: () => api.get('/api/reports', true),
  handleReport: (id, body) => api.patch(`/api/reports/${id}`, body, true),
}
// 后端统一返回 { user }，这里解包成裸用户对象，调用方直接取 displayName / avatarUrl
export const profile = {
  me: () => api.get('/api/me', true).then((d) => d.user || d),
  update: (body) => api.patch('/api/users/me', body, true).then((d) => d.user || d),
  changePassword: (body) => api.patch('/api/users/me/password', body, true),
}
// 超级管理员：重置普通账号口令（忘记密码兜底）
export const accounts = {
  resetPassword: (id) => api.patch(`/api/users/${id}/reset-password`, {}, true),
}
// 服务端导出文件
export const exportsApi = {
  handbook: (id) => apiUrl(`/api/export/study/${id}/handbook`),
  offline: (id) => apiUrl(`/api/export/study/${id}/offline`),
  share: (id) => apiUrl(`/api/export/share/${id}`),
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
