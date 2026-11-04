// 嘉州文脉二期后端入口（阶段A：统一 REST API 骨架）
// 运行：npm run dev  /  npm start
import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'
import { signToken, authMiddleware } from './middleware/auth.js'

const prisma = new PrismaClient()
const app = express()
app.use(cors())
app.use(express.json())

const PORT = process.env.PORT || 8787

// 把数据库里的 JSON 文本字段解析回数组/对象
function parseJson(v) {
  if (typeof v !== 'string') return v
  try {
    return JSON.parse(v)
  } catch {
    return v
  }
}
function withJson(row, fields = []) {
  if (!row) return row
  const o = { ...row }
  fields.forEach((f) => {
    if (f in o) o[f] = parseJson(o[f])
  })
  return o
}

// 类型 → Prisma 表键 + JSON 字段 + 可搜索字段
const TYPES = {
  relics: { key: 'relic', json: ['images'], search: ['name', 'desc'] },
  heritage: { key: 'heritage', json: ['images'], search: ['name', 'desc'] },
  figures: { key: 'figure', json: [], search: ['name', 'desc', 'story'] },
  customs: { key: 'custom', json: [], search: ['name', 'desc', 'activity'] },
  scenic: { key: 'scenic', json: [], search: ['name', 'desc', 'highlight'] },
  foods: { key: 'food', json: [], search: ['name', 'desc', 'taste'] },
  timeline: { key: 'timeline', json: [], search: ['event', 'year'] },
  routes: { key: 'route', json: ['stops', 'goals'], search: ['name', 'desc'] },
}

function buildWhere(cfg, q) {
  const where = {}
  if (q.county) where.county = q.county
  if (q.q) {
    const fields = cfg.search || []
    if (fields.length) where.OR = fields.map((f) => ({ [f]: { contains: q.q } }))
  }
  return where
}

function listRoute(type) {
  return async (req, res) => {
    const cfg = TYPES[type]
    try {
      const rows = await prisma[cfg.key].findMany({
        where: buildWhere(cfg, req.query),
        orderBy: { id: 'asc' },
      })
      res.json(rows.map((r) => withJson(r, cfg.json)))
    } catch (e) {
      res.status(500).json({ error: String(e) })
    }
  }
}

// 健康检查
app.get('/api/health', (req, res) => res.json({ ok: true, ts: Date.now() }))

// 各区县
app.get('/api/counties', async (req, res) => {
  try {
    const rows = await prisma.county.findMany({ orderBy: { id: 'asc' } })
    res.json(rows.map((r) => withJson(r, ['tags', 'notables'])))
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 七类文化数据列表
app.get('/api/relics', listRoute('relics'))
app.get('/api/heritage', listRoute('heritage'))
app.get('/api/figures', listRoute('figures'))
app.get('/api/customs', listRoute('customs'))
app.get('/api/scenic', listRoute('scenic'))
app.get('/api/foods', listRoute('foods'))
app.get('/api/timeline', listRoute('timeline'))
app.get('/api/routes', listRoute('routes'))

// 测验（可按路线过滤）
app.get('/api/quiz', async (req, res) => {
  try {
    const where = req.query.route ? { route: req.query.route } : {}
    const rows = await prisma.quiz.findMany({ where, orderBy: { id: 'asc' } })
    res.json(rows.map((r) => withJson(r, ['options'])))
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 详情：/api/detail/:type/:id
app.get('/api/detail/:type/:id', async (req, res) => {
  const { type, id } = req.params
  const cfg = TYPES[type]
  if (!cfg) return res.status(404).json({ error: '未知类型' })
  try {
    const row = await prisma[cfg.key].findUnique({ where: { id } })
    if (!row) return res.status(404).json({ error: '未找到该条目' })
    res.json(withJson(row, cfg.json))
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 跨类搜索
app.get('/api/search', async (req, res) => {
  const q = (req.query.q || '').trim()
  if (!q) return res.json({ query: q, results: [] })
  try {
    const types = ['relics', 'heritage', 'figures', 'customs', 'scenic', 'foods']
    const out = []
    for (const t of types) {
      const cfg = TYPES[t]
      const rows = await prisma[cfg.key].findMany({
        where: { OR: cfg.search.map((f) => ({ [f]: { contains: q } })) },
        take: 20,
      })
      rows.forEach((r) => out.push({ type: t, ...withJson(r, cfg.json) }))
    }
    res.json({ query: q, results: out })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 社区共建投稿列表（阶段A 建表，可返回空数组；阶段B 接审核）
app.get('/api/submissions', async (req, res) => {
  try {
    const rows = await prisma.submission.findMany({ orderBy: { createdAt: 'desc' } })
    res.json(rows)
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 登录：普通用户 / 管理员（阶段B 接微信 OAuth 后可保留作为后台账号）
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body || {}
  if (!username || !password) return res.status(400).json({ error: '缺少用户名或密码' })
  try {
    const user = await prisma.user.findUnique({ where: { username } })
    if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
      return res.status(401).json({ error: '用户名或密码错误' })
    }
    const token = signToken({ uid: user.id, role: user.role, name: user.displayName })
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        displayName: user.displayName,
      },
    })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 当前登录用户（需 Bearer token，演示受保护路由）
app.get('/api/me', authMiddleware, (req, res) => {
  res.json({ user: req.user })
})

app.listen(PORT, () => {
  console.log(`嘉州文脉 API 已启动: http://localhost:${PORT}`)
})
