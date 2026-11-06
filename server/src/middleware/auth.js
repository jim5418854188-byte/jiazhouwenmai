// JWT 鉴权中间件 + token 工具（阶段A 铺垫，阶段B 用于真 RBAC）
import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret'

export function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' })
}

export function authMiddleware(req, res, next) {
  const h = req.headers.authorization || ''
  const m = h.match(/^Bearer\s+(.+)$/i)
  if (!m) return res.status(401).json({ error: '未登录' })
  try {
    req.user = jwt.verify(m[1], JWT_SECRET)
    next()
  } catch {
    return res.status(401).json({ error: '登录已失效，请重新登录' })
  }
}

// 可选鉴权：公开接口也能识别登录态（如信息流里的"我是否已点赞"），无 token 时静默放行
export function optionalAuth(req, res, next) {
  const h = req.headers.authorization || ''
  const m = h.match(/^Bearer\s+(.+)$/i)
  if (m) {
    try { req.user = jwt.verify(m[1], JWT_SECRET) } catch { /* 游客态 */ }
  }
  next()
}
