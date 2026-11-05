// 嘉州文脉二期后端入口（阶段A：统一 REST API 骨架）
// 运行：npm run dev  /  npm start
import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PrismaClient } from '@prisma/client'
import { signToken, authMiddleware } from './middleware/auth.js'
import multer from 'multer'

const prisma = new PrismaClient()
const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))

// ---------- 用户上传文件（头像 / 研学动态图片）----------
const UPLOADS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads')
try {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
} catch {}
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOADS_DIR),
    filename: (req, file, cb) => {
      const ext = (file.originalname.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
      cb(null, Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext)
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 9 }, // 单文件 5MB，最多 9 张
  fileFilter: (req, file, cb) => {
    if (/^image\//.test(file.mimetype)) cb(null, true)
    else cb(new Error('仅支持图片文件'))
  },
})
// 上传文件通过 /uploads 静态访问（必须在 dist 兜底之前注册）
app.use('/uploads', express.static(UPLOADS_DIR))

// ---------- 前后端一体：后端直接托管前端构建产物（dist）----------
// 这样只需启动后端一条命令，打开 http://localhost:8787 即为完整网站（前端+后端同进程）。
// dist 不存在（如尚未构建）时不挂载，仅告警，避免进程崩溃。
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DIST = path.resolve(__dirname, '../../dist')
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST))
  // SPA 兜底：非 /api 的 GET 都回 index.html，支持 /admin/review 等前端路由直链
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      res.sendFile(path.join(DIST, 'index.html'))
    } else {
      next()
    }
  })
  console.log('[static] 已挂载前端构建产物 dist/，可直接访问 http://localhost:' + (process.env.PORT || 8787))
} else {
  console.warn('[static] 未找到 dist/ 目录，前端将由 vite dev/preview 单独提供；如需一体托管请先 `npm run build`。')
}

const PORT = process.env.PORT || 8787

// ---------- 进程级兜底：未捕获异常/拒绝只记录，不让进程退出（不易崩） ----------
process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason)
})
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err)
})

// Prisma 记录不存在错误码
function isPrismaNotFound(e) {
  return e && (e.code === 'P2025' || (e.meta && e.meta.code === 'P2025'))
}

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

// 登录：普通用户 / 管理员（阶段B 接微信 OAuth 后可保留作为后台账号）
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body || {}
  if (!username || !password) return res.status(400).json({ error: '缺少用户名或密码' })
  try {
    const user = await prisma.user.findUnique({ where: { username } })
    if (!user || !bcrypt.compareSync(password, user.passwordHash)) {
      return res.status(401).json({ error: '用户名或密码错误' })
    }
    if (user.status === 'banned') {
      return res.status(401).json({ error: '该账号已被拉黑，无法登录' })
    }
    const token = signToken({
      uid: user.id,
      role: user.role,
      name: user.displayName,
      isSuper: user.isSuper,
    })
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        displayName: user.displayName,
        isSuper: user.isSuper,
        avatarUrl: user.avatarUrl,
      },
    })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 自注册（公开）：注册即普通用户（role=user），状态 active，非超级管理员
app.post('/api/auth/register', async (req, res) => {
  const { username, password, displayName } = req.body || {}
  if (!username || !password) return res.status(400).json({ error: '账号和密码必填' })
  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    return res.status(400).json({ error: '账号须为 3–20 位字母/数字/下划线' })
  }
  if (String(password).length < 6) {
    return res.status(400).json({ error: '密码至少 6 位' })
  }
  try {
    const exist = await prisma.user.findUnique({ where: { username } })
    if (exist) return res.status(409).json({ error: '该账号已被注册' })
    const user = await prisma.user.create({
      data: {
        username,
        passwordHash: bcrypt.hashSync(password, 10),
        displayName: displayName?.trim() || username,
        role: 'user',
        status: 'active',
        isSuper: false,
      },
    })
    const token = signToken({
      uid: user.id,
      role: user.role,
      name: user.displayName,
      isSuper: false,
    })
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        displayName: user.displayName,
        isSuper: false,
        avatarUrl: user.avatarUrl,
      },
    })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 用户脱敏输出
function publicUser(u) {
  return {
    id: u.id,
    username: u.username,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
    role: u.role,
    status: u.status,
    isSuper: u.isSuper,
    createdAt: u.createdAt,
  }
}

// 当前登录用户（需 Bearer token，返回完整档案含头像）
app.get('/api/me', authMiddleware, async (req, res) => {
  try {
    const u = await prisma.user.findUnique({ where: { id: req.user.uid } })
    if (!u) return res.status(404).json({ error: '账号不存在' })
    res.json({ user: publicUser(u) })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 修改个人资料（需登录）：昵称 displayName + 头像 avatarUrl
app.patch('/api/users/me', authMiddleware, async (req, res) => {
  const { displayName, avatarUrl } = req.body || {}
  try {
    const data = {}
    if (displayName !== undefined) {
      const v = String(displayName).trim()
      if (v.length > 20) return res.status(400).json({ error: '昵称最多 20 字' })
      data.displayName = v
    }
    if (avatarUrl !== undefined) data.avatarUrl = avatarUrl || null
    if (!Object.keys(data).length) return res.status(400).json({ error: '没有可更新的字段' })
    const updated = await prisma.user.update({ where: { id: req.user.uid }, data })
    res.json({ user: publicUser(updated) })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// ============ 社区共建投稿（二期模块3 闭环）============
const SUB_TYPE_LABEL = {
  relics: '文物古迹',
  heritage: '非遗民俗',
  figures: '乡土人物',
  foods: '风味物产',
  correction: '史料纠错',
}

// 把数据库行展开为前端直接可用的扁平字段（解析 content JSON + 补区县名/类型名）
function expandSubmission(row) {
  let extra = {}
  try {
    extra = JSON.parse(row.content || '{}')
  } catch {
    extra = {}
  }
  let draft = null
  try {
    draft = row.draft ? JSON.parse(row.draft) : null
  } catch {
    draft = null
  }
  return {
    id: row.id,
    type: row.type,
    name: row.title,
    county: row.county,
    countyName: row.countyName || '',
    era: extra.era || '',
    place: extra.place || '',
    desc: extra.desc || '',
    source: extra.source || '',
    contact: row.contact || '',
    status: row.status,
    reviewNote: row.reviewNote || '',
    reviewedAt: row.reviewedAt || null,
    createdAt: row.createdAt,
    draft,
    typeLabel: SUB_TYPE_LABEL[row.type] || row.type,
  }
}

// 提交（匿名，无需登录：用户端 /contribute 免登录提交）
app.post('/api/submissions', async (req, res) => {
  const { type, name, county, era, place, desc, source, contact } = req.body || {}
  if (!name || !county || !desc) {
    return res.status(400).json({ error: '名称、所属区县与描述必填' })
  }
  try {
    const sub = await prisma.submission.create({
      data: {
        type,
        title: name,
        county,
        content: JSON.stringify({ era: era || '', place: place || '', desc: desc || '', source: source || '' }),
        authorName: name,
        contact: contact || null,
        status: 'pending',
      },
    })
    const countyRow = await prisma.county.findUnique({ where: { id: county } })
    res.json(expandSubmission({ ...sub, countyName: countyRow?.name || '' }))
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 列表（管理后台 / 审核台使用）
app.get('/api/submissions', async (req, res) => {
  try {
    const rows = await prisma.submission.findMany({ orderBy: { createdAt: 'desc' } })
    const out = []
    for (const r of rows) {
      const c = await prisma.county.findUnique({ where: { id: r.county } })
      out.push(expandSubmission({ ...r, countyName: c?.name || '' }))
    }
    res.json(out)
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 投稿类型 → 主资源模型键（与 prisma 模型对应，用于"通过并入库"）
const MERGE_MODEL = {
  relics: 'relic',
  heritage: 'heritage',
  figures: 'figure',
  customs: 'custom',
  scenic: 'scenic',
  foods: 'food',
}

// 把一条投稿转为主资源库记录的字段（按类型映射）。返回 null 表示该类型不建新条目（如纠错）。
// edit 为管理员在审核台编辑后的字段覆盖（优先于原始内容）。
function buildMergedRow(sub, edit) {
  let content = {}
  try {
    content = JSON.parse(sub.content || '{}')
  } catch {
    content = {}
  }
  // 管理员编辑优先：用 edit 覆盖原始 content 的同名字段
  const eff = edit && typeof edit === 'object' ? { ...content, ...edit } : content
  // 共建署名：在出处栏标注提供者，兑现"入库并署名"的承诺
  const who = sub.contact ? `（线索提供者：${sub.contact}）` : '（文脉共建用户提交）'
  const source = `${eff.source ? eff.source + ' ' : ''}${who}经编辑部核实入库`
  const note = sub.contact
    ? `本条目由用户（${sub.contact}）通过文脉共建提交，经编辑部核实后入库；坐标为区县中心，待精确复核。`
    : '本条目由文脉共建用户提交，经编辑部核实后入库；坐标为区县中心，待精确复核。'
  const base = {
    name: eff.name || sub.title,
    county: eff.county || sub.county || '',
    desc: eff.desc || '',
    source,
    imageNote: note,
  }
  let row = null
  switch (sub.type) {
    case 'relics':
      row = { ...base, level: null, images: '[]', lat: null, lng: null }
      break
    case 'heritage':
      row = { ...base, level: null, inheritor: null, craft: null, images: '[]', lat: null, lng: null }
      break
    case 'figures':
      row = { ...base, dynasty: eff.era || null, years: null, title: null, story: null, image: null }
      break
    case 'foods':
      row = { ...base, category: null, taste: null, image: null }
      break
    case 'customs':
      row = { ...base, time: eff.era || null, category: null, activity: null, image: null }
      break
    case 'scenic':
      row = { ...base, grade: null, category: null, ticket: null, highlight: null, lat: null, lng: null, image: null }
      break
    default:
      return null // correction 等不建新条目
  }
  // 应用管理员在审核台针对"入库字段"的编辑（级别/年代/类别/口味/坐标等）
  return applyEdit(row, edit)
}

// 把审核台编辑的字段映射到对应主资源模型的列（仅覆盖管理员实际填写的键）
function applyEdit(row, edit) {
  if (!edit || typeof edit !== 'object') return row
  const num = (v) => (v === '' || v === null || v === undefined ? null : Number(v))
  if ('name' in edit && edit.name != null && String(edit.name).trim()) row.name = String(edit.name).trim()
  if ('county' in edit && edit.county != null && String(edit.county).trim()) row.county = String(edit.county).trim()
  if ('desc' in edit && edit.desc != null) row.desc = String(edit.desc)
  if ('level' in edit) row.level = edit.level || null
  if ('dynasty' in edit) row.dynasty = edit.dynasty || null
  if ('category' in edit) row.category = edit.category || null
  if ('taste' in edit) row.taste = edit.taste || null
  if ('time' in edit) row.time = edit.time || null
  if ('grade' in edit) row.grade = edit.grade || null
  if ('lat' in edit) row.lat = num(edit.lat)
  if ('lng' in edit) row.lng = num(edit.lng)
  return row
}

// 审核（需管理员 token）
// body: { status?, reviewNote?, edit? }
//  - edit：管理员在审核台编辑后的入库字段（JSON 对象），会被持久化到 draft，并通过入库时优先于原始内容
//  - status 省略时仅保存编辑（草稿），不改变审核状态
app.patch('/api/submissions/:id', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  const { status, reviewNote, edit } = req.body || {}
  // status 与 edit 至少要有一个，否则无意义
  if (!status && edit === undefined) return res.status(400).json({ error: '缺少状态或编辑内容' })
  try {
    const sub = await prisma.submission.findUnique({ where: { id: req.params.id } })
    if (!sub) return res.status(404).json({ error: '线索不存在' })

    // 取"生效的编辑"：本次提交的 edit 优先，否则沿用已保存的 draft
    let activeEdit = edit
    if (activeEdit === undefined) {
      try { activeEdit = sub.draft ? JSON.parse(sub.draft) : null } catch { activeEdit = null }
    }

    const data = {
      reviewedAt: new Date(),
      reviewerId: req.user.uid,
    }
    if (status) data.status = status
    if (reviewNote !== undefined) data.reviewNote = reviewNote || null
    // 持久化管理员编辑（编辑优先于原始内容，可被后续"通过并入库"复用）
    if (edit !== undefined) data.draft = JSON.stringify(edit || {})

    // —— 共建闭环：通过则真正写入主资源库；撤销通过则同步移出，保持"资源库 == 已通过线索" ——
    const modelKey = MERGE_MODEL[sub.type]
    const mergedId = `cm-${sub.id}` // 以投稿 id 派生，唯一且不与原数据冲突，无需额外字段
    let merged = false
    if (modelKey) {
      if (status === 'passed') {
        const row = buildMergedRow(sub, activeEdit)
        if (row) {
          // 用区县中心补全坐标，避免入库后地图缺位（明确标注待精确复核）
          if (row.lat === null || row.lng === null) {
            const c = await prisma.county.findUnique({ where: { id: row.county || sub.county } })
            if (c && c.lat != null && c.lng != null) {
              row.lat = c.lat
              row.lng = c.lng
            }
          }
          try {
            await prisma[modelKey].create({ data: { id: mergedId, ...row } })
            merged = true
          } catch (e) {
            if (e && e.code === 'P2002') {
              // 已入库（幂等）：用最新编辑覆盖一次，保证"编辑后入库"生效
              await prisma[modelKey].update({ where: { id: mergedId }, data: row })
              merged = true
            } else {
              throw e
            }
          }
        }
      } else if (sub.status === 'passed' && status && status !== 'passed') {
        // 撤销入库：把之前写入主库的记录删掉
        try {
          await prisma[modelKey].delete({ where: { id: mergedId } })
        } catch (e) {
          if (!isPrismaNotFound(e)) throw e
        }
        merged = false
      }
    }

    const updated = await prisma.submission.update({ where: { id: sub.id }, data })
    const c = await prisma.county.findUnique({ where: { id: updated.county } })
    res.json({
      ...expandSubmission({ ...updated, countyName: c?.name || '' }),
      merged,
      mergedId: modelKey ? mergedId : null,
    })
  } catch (e) {
    if (isPrismaNotFound(e)) return res.status(404).json({ error: '线索不存在' })
    console.error('[审核入库]', e)
    res.status(500).json({ error: String(e) })
  }
})

// 删除线索（需管理员 token）—— 编辑部清退垃圾/重复线索
app.delete('/api/submissions/:id', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    await prisma.submission.delete({ where: { id: req.params.id } })
    res.json({ ok: true })
  } catch (e) {
    if (isPrismaNotFound(e)) return res.status(404).json({ error: '线索不存在' })
    res.status(500).json({ error: String(e) })
  }
})

// 管理后台数据看板统计（需管理员 token）
app.get('/api/admin/stats', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    const [relics, heritage, figures, customs, scenic, foods, timeline, routes, quiz, counties, subs] =
      await Promise.all([
        prisma.relic.findMany({ select: { county: true } }),
        prisma.heritage.findMany({ select: { county: true } }),
        prisma.figure.findMany({ select: { county: true } }),
        prisma.custom.findMany({ select: { county: true } }),
        prisma.scenic.findMany({ select: { county: true } }),
        prisma.food.findMany({ select: { county: true } }),
        prisma.timeline.findMany({ select: { county: true } }),
        prisma.route.findMany({ select: { county: true } }),
        prisma.quiz.count(),
        prisma.county.findMany(),
        prisma.submission.findMany({ select: { status: true } }),
      ])
    const byType = [
      { key: 'relics', label: '文物古迹', n: relics.length },
      { key: 'heritage', label: '非遗民俗', n: heritage.length },
      { key: 'figures', label: '乡土人物', n: figures.length },
      { key: 'customs', label: '民俗节庆', n: customs.length },
      { key: 'timeline', label: '历史大事', n: timeline.length },
      { key: 'scenic', label: '自然人文景点', n: scenic.length },
      { key: 'foods', label: '风味物产', n: foods.length },
    ]
    const total = byType.reduce((a, t) => a + t.n, 0)
    const countyCounts = {}
    ;[...relics, ...heritage, ...figures, ...customs, ...scenic, ...foods, ...timeline, ...routes].forEach(
      (x) => {
        if (x.county) countyCounts[x.county] = (countyCounts[x.county] || 0) + 1
      }
    )
    const byCounty = counties.map((c) => ({ id: c.id, name: c.name, n: countyCounts[c.id] || 0 }))
    const byStatus = { all: subs.length, pending: 0, checking: 0, passed: 0, rejected: 0 }
    subs.forEach((s) => {
      if (byStatus[s.status] !== undefined) byStatus[s.status] += 1
    })
    res.json({
      total,
      byType,
      byCounty,
      counts: { routes: routes.length, quiz, counties: counties.length },
      submissions: byStatus,
    })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 账号管理（仅管理员可见列表；设为管理号 / 拉黑 / 删除 仅超级管理员）
app.get('/api/users', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    const rows = await prisma.user.findMany({ orderBy: { createdAt: 'asc' } })
    res.json(rows.map(publicUser))
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 修改角色 / 状态（仅超级管理员）
app.patch('/api/users/:id', authMiddleware, async (req, res) => {
  if (!req.user.isSuper) return res.status(403).json({ error: '仅超级管理员可管理账号' })
  const { role, status } = req.body || {}
  if (!role && !status) return res.status(400).json({ error: '缺少 role 或 status' })
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } })
    if (!target) return res.status(404).json({ error: '账号不存在' })
    if (target.isSuper) {
      return res.status(400).json({ error: '超级管理员不可被修改' })
    }
    const data = {}
    if (role) {
      if (!['visitor', 'user', 'editor', 'admin'].includes(role)) {
        return res.status(400).json({ error: '非法角色' })
      }
      data.role = role
    }
    if (status) {
      if (!['active', 'banned'].includes(status)) {
        return res.status(400).json({ error: '非法状态' })
      }
      data.status = status
    }
    const updated = await prisma.user.update({ where: { id: target.id }, data })
    res.json(publicUser(updated))
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 删除账号（仅超级管理员，不可删自己 / 超级管理员）
app.delete('/api/users/:id', authMiddleware, async (req, res) => {
  if (!req.user.isSuper) return res.status(403).json({ error: '仅超级管理员可管理账号' })
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } })
    if (!target) return res.status(404).json({ error: '账号不存在' })
    if (target.isSuper) return res.status(400).json({ error: '超级管理员不可删除' })
    if (target.id === req.user.uid) return res.status(400).json({ error: '不可删除当前登录账号' })
    await prisma.user.delete({ where: { id: target.id } })
    res.json({ ok: true })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// ============ 用户上传（头像 / 研学动态图片，需登录）============
app.post('/api/upload', authMiddleware, upload.array('files', 9), (req, res) => {
  try {
    const files = req.files || []
    if (!files.length) return res.status(400).json({ error: '未收到文件' })
    const urls = files.map((f) => '/uploads/' + f.filename)
    res.json({ urls })
  } catch (e) {
    res.status(500).json({ error: e.message || String(e) })
  }
})

// ============ 研学圈动态（个人页 + 社区信息流）============
// 发布（需登录）：文字 + 图片 URL 数组 + 可选关联区县/景点，初始 pending
app.post('/api/moments', authMiddleware, async (req, res) => {
  const { content, images, county, siteName } = req.body || {}
  const text = (content || '').trim()
  const imgs = Array.isArray(images) ? images.slice(0, 9).filter(Boolean) : []
  if (!text && !imgs.length) return res.status(400).json({ error: '动态内容或图片至少填一项' })
  try {
    const moment = await prisma.moment.create({
      data: {
        authorId: req.user.uid,
        content: text,
        images: JSON.stringify(imgs),
        county: county || null,
        siteName: siteName ? String(siteName).slice(0, 50) : null,
        status: 'pending',
      },
    })
    res.json({ ...withJson(moment, ['images']), status: moment.status })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 研学圈公开信息流（仅 passed，任何人可看，含作者脱敏信息）
app.get('/api/moments', async (req, res) => {
  try {
    const where = { status: 'passed' }
    if (req.query.county) where.county = req.query.county
    const rows = await prisma.moment.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 })
    const out = []
    for (const r of rows) {
      const author = await prisma.user.findUnique({ where: { id: r.authorId } })
      out.push({
        ...withJson(r, ['images']),
        author: author
          ? { id: author.id, displayName: author.displayName, avatarUrl: author.avatarUrl }
          : null,
      })
    }
    res.json(out)
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 我的动态（需登录，含各状态）
app.get('/api/moments/mine', authMiddleware, async (req, res) => {
  try {
    const rows = await prisma.moment.findMany({
      where: { authorId: req.user.uid },
      orderBy: { createdAt: 'desc' },
    })
    res.json(rows.map((r) => withJson(r, ['images'])))
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 待审核动态（需管理员）
app.get('/api/moments/pending', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    const rows = await prisma.moment.findMany({ where: { status: 'pending' }, orderBy: { createdAt: 'desc' } })
    const out = []
    for (const r of rows) {
      const author = await prisma.user.findUnique({ where: { id: r.authorId } })
      out.push({
        ...withJson(r, ['images']),
        author: author
          ? { id: author.id, displayName: author.displayName, avatarUrl: author.avatarUrl }
          : null,
      })
    }
    res.json(out)
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 审核（需管理员）：通过(passed)后公开，驳回(rejected)可附 reviewNote；提交者可在"我的动态"看到意见
app.patch('/api/moments/:id', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  const { status, reviewNote } = req.body || {}
  if (!status || !['passed', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'status 须为 passed 或 rejected' })
  }
  try {
    const moment = await prisma.moment.findUnique({ where: { id: req.params.id } })
    if (!moment) return res.status(404).json({ error: '动态不存在' })
    const data = { status, reviewedAt: new Date(), reviewerId: req.user.uid }
    if (reviewNote !== undefined) data.reviewNote = reviewNote || null
    const updated = await prisma.moment.update({ where: { id: moment.id }, data })
    res.json(withJson(updated, ['images']))
  } catch (e) {
    if (isPrismaNotFound(e)) return res.status(404).json({ error: '动态不存在' })
    res.status(500).json({ error: String(e) })
  }
})

// 删除动态（需管理员）
app.delete('/api/moments/:id', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    await prisma.moment.delete({ where: { id: req.params.id } })
    res.json({ ok: true })
  } catch (e) {
    if (isPrismaNotFound(e)) return res.status(404).json({ error: '动态不存在' })
    res.status(500).json({ error: String(e) })
  }
})

// 未知 API 路由 → 404（前端路由由前端处理，这里只兜底 /api/*）
app.use('/api', (req, res) => {
  res.status(404).json({ error: '接口不存在' })
})

// 全局错误兜底：任何未被 try/catch 捕获的同步/异步错误都走这里，返回 500 而非让进程崩
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: '请求体过大（上限 1MB）' })
  }
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: '请求体不是合法 JSON' })
  }
  console.error('[未捕获错误]', err)
  res.status(500).json({ error: '服务器内部错误' })
})

// 启动：先尝试连接数据库（失败仅告警，查询仍有各自 try/catch 兜底），再监听端口
async function start() {
  try {
    await prisma.$connect()
    console.log('[db] SQLite 连接就绪')
  } catch (e) {
    console.error('[db] 连接失败（个别查询会在出错时返回 500，不影响其他接口）:', e.message)
  }
  const server = app.listen(PORT, () => {
    console.log(`嘉州文脉 API 已启动: http://localhost:${PORT}`)
  })
  server.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.error(`端口 ${PORT} 已被占用，请先关闭占用进程或设置 PORT 环境变量后重试`)
    } else {
      console.error('[listen error]', e)
    }
    process.exit(1)
  })
}

start()
