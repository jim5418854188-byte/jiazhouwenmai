// JWT 鉴权中间件 + token 工具（阶段A 铺垫，阶段B 用于真 RBAC）
import jwt from 'jsonwebtoken'

// 动态读取：模块顶层常量会在 import 时缓存，若 dotenv 尚未加载就会锁死成默认值。
// 生产环境强制要求 ≥32 位强随机密钥，绝不允许回退到开发默认值。
function secret() {
  const s = process.env.JWT_SECRET || 'dev-secret'
  if (process.env.NODE_ENV === 'production' && (s === 'dev-secret' || s.length < 32)) {
    throw new Error('生产环境必须配置 ≥32 位强随机 JWT_SECRET')
  }
  return s
}

export function signToken(payload) {
  return jwt.sign(payload, secret(), { expiresIn: '7d' })
}

export function authMiddleware(req, res, next) {
  const h = req.headers.authorization || ''
  const m = h.match(/^Bearer\s+(.+)$/i)
  if (!m) return res.status(401).json({ error: '未登录' })
  try {
    req.user = jwt.verify(m[1], secret())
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
    try { req.user = jwt.verify(m[1], secret()) } catch { /* 游客态 */ }
  }
  next()
}
