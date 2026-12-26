// 嘉州文脉二期后端入口（阶段A：统一 REST API 骨架）
// 运行：npm run dev  /  npm start
// 必须第一个 import：加载 server/.env，供下面所有模块（含 auth.js）读取
import './load-env.js'
import express from 'express'
import cors from 'cors'
import bcrypt from 'bcryptjs'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PrismaClient } from '@prisma/client'
import { signToken, authMiddleware, optionalAuth } from './middleware/auth.js'
import multer from 'multer'
import {
  runDailyJob, ensureToday, startDailyClock, dailyStatus, buildPickPayload, genPicks,
} from './jobs/daily.mjs'
import { mountFoodBoard } from './food-routes.mjs'
import { mountStudyNavigation } from './study-navigation.mjs'
import { planStream } from './plan-stream.mjs'
import { leshanDay } from './food.mjs'
import { isDiscoveryURL, isRecentArticle, fetchDiscoveryPage, extractArticleImages } from './jobs/discovery-source.mjs'
import { refreshDirectory } from './jobs/food-directory.mjs'
import {
  runDiscoverJob, discoverStatus,
  prisma as discoverPrisma,
} from './jobs/discover.mjs'

const prisma = new PrismaClient()
const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))

// ---------- 研学圈二期：论坛版块 + 内容治理 ----------
const BOARDS = [
  { id: 'jianwen', name: '研学见闻', desc: '实地走访的感受与记录' },
  { id: 'wenda', name: '路线问答', desc: '路线、交通、预约相关提问' },
  { id: 'yingxiang', name: '影像记录', desc: '照片、速写与影像作品' },
  { id: 'zatan', name: '自由交流', desc: '其他与乐山研学有关的话题' },
]
const BOARD_IDS = BOARDS.map((b) => b.id)
// 轻量敏感词表：拦垃圾营销与明显违规内容（正式上线可外置配置或接内容安全服务）
const SENSITIVE_WORDS = ['博彩', '赌博', '代刷', '刷单', '加微信领', '免费领取', '私彩', '诈骗', '办证', '发票代开']
function findSensitive(text) {
  const s = String(text || '')
  return SENSITIVE_WORDS.find((w) => s.includes(w)) || null
}
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}
async function authorBrief(id) {
  if (!id) return null
  const u = await prisma.user.findUnique({ where: { id } })
  return u ? { id: u.id, displayName: u.displayName, avatarUrl: u.avatarUrl } : null
}
// 给动态附加评论数 / 点赞数 / 当前访客是否已赞
async function withSocialCounts(m, viewerId) {
  const [commentCount, likeCount, liked] = await Promise.all([
    prisma.comment.count({ where: { momentId: m.id, status: 'visible' } }),
    prisma.like.count({ where: { momentId: m.id } }),
    viewerId
      ? prisma.like.findUnique({ where: { momentId_userId: { momentId: m.id, userId: viewerId } } })
      : Promise.resolve(null),
  ])
  return { ...m, commentCount, likeCount, likedByMe: !!liked }
}

// ---------- 用户上传文件（头像 / 研学动态图片）----------
const UPLOADS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../uploads')
try {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
} catch {}
const IMG_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif']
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
    const ext = (file.originalname.split('.').pop() || '').toLowerCase()
    if (!/^image\//.test(file.mimetype) || !IMG_EXT.includes(ext)) {
      return cb(new Error('仅支持 jpg / png / webp / gif 图片'))
    }
    cb(null, true)
  },
})
// 文件头（magic number）校验：MIME 可伪造，内容必须符合真实图片格式
function isRealImage(filePath) {
  try {
    const buf = Buffer.alloc(12)
    const fd = fs.openSync(filePath, 'r')
    fs.readSync(fd, buf, 0, 12, 0)
    fs.closeSync(fd)
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true // JPEG
    if (buf.subarray(0, 4).toString('hex') === '89504e47') return true // PNG
    if (buf.subarray(0, 4).toString() === 'GIF8') return true // GIF
    if (buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP') return true
    return false
  } catch { return false }
}
// 上传文件通过 /uploads 静态访问（必须在 dist 兜底之前注册）
app.use('/uploads', express.static(UPLOADS_DIR))

// ---------- 前后端一体：后端直接托管前端构建产物 ----------
// 本地默认托管项目根 dist/，这样只需启动后端一条命令即可打开完整网站。
// 服务器上建议用 STATIC_DIR 指向干净发布目录（release/）；若完全交给 Nginx
// 托管静态文件，也可以不设该变量，仅打印告警，不影响 /api 接口。
// 目录不存在时不挂载，仅告警，避免进程崩溃。
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STATIC_DIR = process.env.STATIC_DIR
  ? path.resolve(process.env.STATIC_DIR)
  : path.resolve(__dirname, '../../dist')
if (fs.existsSync(STATIC_DIR)) {
  app.use(express.static(STATIC_DIR))
  // SPA 兜底：非 /api 的 GET 都回 index.html，支持 /admin/review 等前端路由直链
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      res.sendFile(path.join(STATIC_DIR, 'index.html'))
    } else {
      next()
    }
  })
  console.log('[static] 已挂载前端构建产物 ' + path.basename(STATIC_DIR) + '/，可直接访问 http://localhost:' + (process.env.PORT || 8787))
} else {
  console.warn('[static] 未找到 ' + path.basename(STATIC_DIR) + '/ 目录，前端将由 vite dev/preview 或 Nginx 单独提供；如需一体托管请先 `npm run build`。')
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

// ---------- 每日更新：每日三选（云端权威版） + 官方动态 ----------
// 前端 API 优先、本地同源算法回退；DB 无记录时现场算一份，永不 404。
app.get('/api/daily-picks', async (req, res) => {
  try {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || '')) ? String(req.query.date) : null
    // 无 date 参数时优先查今天（本地时区，不能用 toISOString 的 UTC 日期）；
    // 没有（服务停摆/首次启动）现场算一份，绝不返回旧日期
    const todayKey = date || leshanDay()
    const rec = todayKey === leshanDay() ? await ensureToday() : await prisma.dailyPickRecord.findUnique({ where: { date: todayKey } })
    if (rec) {
      return res.json({
        source: 'cloud',
        generatedBy: rec.generatedBy,
        updatedAt: rec.updatedAt,
        payload: JSON.parse(rec.payload),
      })
    }
    const payload = buildPickPayload(date ? `${date}T12:00:00` : new Date())
    return res.json({ source: 'server-live', payload })
  } catch (e) {
    console.error('[daily-picks]', e)
    res.status(500).json({ error: '每日推荐生成失败' })
  }
})

// 今日清单、匿名「想吃」、即时商户查询和探店线索。
mountFoodBoard(app, prisma)
mountStudyNavigation(app)

// 智能体新发现：公开只读「已审核通过」的条目，前端可显示「本周新收录」角标
app.get('/api/discoveries', async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 12, 1), 60)
    const rows = await discoverPrisma.discovery.findMany({
      where: { status: 'passed' },
      orderBy: { discoveredAt: 'desc' },
      take: limit,
    })
    res.json({
      ok: true,
      data: rows.map((r) => ({
        id: r.id, name: r.name, kind: r.kind, county: r.county, area: r.area,
        category: r.category, desc: r.desc, source: r.source,
        sourceName: r.sourceName, publishedAt: r.publishedAt,
        discoveredAt: r.discoveredAt,
      })),
    })
  } catch (e) {
    console.error('[discoveries]', e)
    res.json({ ok: true, data: [] }) // 不阻塞首页
  }
})

// 管理端：新发现审核队列
app.get('/api/admin/discoveries', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    const status = ['pending', 'passed', 'listed', 'rejected'].includes(req.query.status) ? req.query.status : 'pending'
    const rows = await discoverPrisma.discovery.findMany({
      where: { status },
      orderBy: { discoveredAt: 'desc' },
      take: status === 'listed' ? 600 : 100,
    })
    res.json({ ok: true, data: rows.map((row) => ({
      ...row, canSelectImage: row.status !== 'listed' && isDiscoveryURL(row.source),
    })), ...(await discoverStatus()) })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 管理端：某条发现的原文配图候选（现场解析原文，不落库存档）
app.get('/api/admin/discoveries/:id/images', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    const row = await discoverPrisma.discovery.findUnique({ where: { id: req.params.id } })
    if (!row) return res.status(404).json({ error: '条目不存在' })
    if (!isDiscoveryURL(row.source)) return res.json({ ok: true, data: [] })
    const html = await fetchDiscoveryPage(row.source)
    res.json({ ok: true, data: extractArticleImages(html, row.source) })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 管理端：为一条发现指定采纳的配图（可清空，回退品类示意图）
app.patch('/api/admin/discoveries/:id/image', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  const body = req.body || {}
  if (!body.imageUrl && body.imageUrl !== '') return res.status(400).json({ error: '缺少 imageUrl' })
  try {
    const where = { id: req.params.id }
    const existing = await discoverPrisma.discovery.findUnique({ where })
    if (!existing) return res.status(404).json({ error: '条目不存在' })
    let data = { imageUrl: '', imageAlt: '', imageFrom: 'none', imageNote: '' }
    if (body.imageUrl) {
      if (!isDiscoveryURL(existing.source)) return res.status(400).json({ error: '该来源不支持采图' })
      const html = await fetchDiscoveryPage(existing.source)
      const img = extractArticleImages(html, existing.source).find((x) => x.url === body.imageUrl && x.from === 'official')
      if (!img) return res.status(400).json({ error: '请从官方原文配图中选择' })
      data = { imageUrl: img.url, imageAlt: img.alt, imageFrom: img.from, imageNote: '官方媒体原文配图，管理员已看图核对采纳' }
    }
    const row = await discoverPrisma.discovery.update({ where, data })
    if (row.status === 'passed') await genPicks({ trigger: 'discovery' })
    res.json({ ok: true, data: row })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 管理端：通过 / 驳回一条新发现。通过时顺手刷新今日清单缓存。
app.patch('/api/admin/discoveries/:id', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  const status = String(req.body?.status || '')
  if (!['passed', 'rejected'].includes(status)) return res.status(400).json({ error: '状态只能是 passed / rejected' })
  try {
    const candidate = await discoverPrisma.discovery.findUnique({ where: { id: req.params.id } })
    if (!candidate) return res.status(404).json({ error: '线索不存在' })
    if (status === 'passed' && (candidate.kind !== '吃' || !candidate.area
      || !isRecentArticle(candidate.publishedAt || leshanDay(candidate.discoveredAt)))) {
      return res.status(400).json({ error: '请确认是近 180 天有具体地址的餐饮线索' })
    }
    if (status === candidate.status) return res.json({ ok: true, data: candidate })
    const row = await discoverPrisma.discovery.update({
      where: { id: req.params.id },
      data: {
        status,
        reviewNote: String(req.body?.reviewNote || '').slice(0, 200),
        reviewerId: req.user.uid,
        reviewedAt: new Date(),
      },
    })
    await genPicks({ trigger: 'discovery' })
    res.json({ ok: true, data: row })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 管理端：手动触发一次发现
app.post('/api/admin/discover/refresh', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    const directory = await refreshDirectory({ db: discoverPrisma, trigger: 'admin' })
    if (directory.added) await genPicks({ trigger: 'directory' })
    const result = await runDiscoverJob({ trigger: 'admin' })
    res.json({ ok: result.ok && directory.ok, result, directory })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

app.get('/api/daily-news', async (req, res) => {
  try {
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 6, 1), 20)
    const rows = await prisma.dailyNews.findMany({ orderBy: [{ createdAt: 'desc' }], take: limit })
    res.json({ ok: true, data: rows })
  } catch (e) {
    console.error('[daily-news]', e)
    res.json({ ok: true, data: [] }) // 动态抓取失败不阻塞首页
  }
})

app.get('/api/admin/daily/status', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    res.json({ ok: true, ...(await dailyStatus()) })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

app.post('/api/admin/daily/refresh', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    const result = await runDailyJob({ trigger: 'admin' })
    res.json({ ok: result.ok, result })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// ---------- 文脉智能体：服务端代理大模型 ----------
// Key 只存在 server/.env 的 DEEPSEEK_API_KEY，绝不进前端包；访客开箱即用。
// 前端另有一道基于全量知识库的细围栏，这里做服务端兜底，域外问题直接拒绝、不耗 token。
const LESHAN_TERMS = [
  '乐山', '嘉州', '峨眉', '峨边', '马边', '犍为', '井研', '夹江', '沐川', '五通桥',
  '沙湾', '金口河', '市中区', '大佛', '东方佛都', '报国寺', '伏虎寺', '金顶', '罗城',
  '嘉阳', '文庙', '古镇', '苏稽', '西坝', '非遗', '文物', '古迹', '地方志', '史料',
  '文史', '民俗', '节庆', '研学', '路线', '传承人', '竹纸', '年画', '草龙', '美食',
  '跷脚牛肉', '甜皮鸭', '豆腐脑', '钵钵鸡', '叶儿粑', '郭沫若', '李调元', '张大千',
  '建制', '古地名', '区县', '景点', '景区', '门票', '一日游', '两日游',
  '海通和尚', '海通禅师', '章仇兼琼', '韦皋', '金顶', '黑竹沟', '桫椤湖', '牛华', '张公桥',
  '夹江纸乡', '活化方案', '大瓦山', '三江汇流', '凌云寺', '凌云山', '铁道兵博物馆',
]
// 服务性问题（吃什么、去哪玩、推荐店铺）在乐山本地项目中默认按乐山理解，
// 不再要求用户每句都写出"乐山"；明确指向外地时才拒绝。
const LOCAL_SERVICE_RE =
  /吃|美食|小吃|好吃的|好吃|味道|早餐|夜宵|网红|打卡|店铺|伴手礼|特产|钵钵鸡|甜皮鸭|跷脚牛肉|豆腐脑|烧麦|蛋烘糕|冰粉|叶儿粑|串串|油炸|鳝丝|麻辣烫|豆花|去哪|哪里玩|怎么玩|游玩|景点|景区|路线|安排|行程|一日游|两日游|研学/
const OTHER_PLACE_RE =
  /成都|重庆|北京|上海|广州|深圳|杭州|西安|武汉|长沙|昆明|贵阳|拉萨|乌鲁木齐|哈尔滨|青岛|厦门|南京|苏州|天津|日本|韩国|泰国|欧洲|美国/

function isLeshanQuestion(text, messages = []) {
  const q = String(text || '').toLowerCase()
  // 先判断明确指向外地的请求，不能让“美食”“景点”等通用词抢先放行。
  if (OTHER_PLACE_RE.test(q) && !/乐山|嘉州|峨眉|峨边|马边|犍为|井研|夹江|沐川|五通桥|沙湾|金口河|嘉阳|苏稽|牛华|成都战役首战遗址/.test(q)) return false
  if (LESHAN_TERMS.some((w) => q.includes(w.toLowerCase()))) return true
  if (LOCAL_SERVICE_RE.test(q)) return true
  // 承接上一轮的省略问法（"那吃的呢""再去哪里"），用非 system 的历史判断本地语境
  const prior = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && m.role !== 'system' && typeof m.content === 'string')
    .slice(0, -1)
    .map((m) => m.content)
    .join(' ')
    .toLowerCase()
  return LESHAN_TERMS.some((w) => prior.includes(w.toLowerCase()))
}
// 轻量按 IP 限流，防止 key 被脚本刷爆（分钟级）
const aiRate = new Map()
function allowAiRequest(req) {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown'
  const now = Date.now()
  let rec = aiRate.get(ip)
  if (!rec || now - rec.t > 60_000) { rec = { n: 0, t: now }; aiRate.set(ip, rec) }
  rec.n += 1
  if (aiRate.size > 2000) aiRate.clear()
  return rec.n <= 25
}

// 供前端探测后端是否已配置模型（设置弹窗显示状态用）
app.get('/api/ai/status', (req, res) => {
  res.json({
    configured: !!process.env.DEEPSEEK_API_KEY,
    model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
  })
})

app.post('/api/ai/chat', async (req, res) => {
  const messages = Array.isArray(req.body?.messages) ? req.body.messages : []
  if (!messages.length) return res.status(400).json({ error: '缺少对话内容' })
  if (!allowAiRequest(req)) return res.status(429).json({ error: '提问太频繁，请稍后再试' })

  const lastUser = [...messages].reverse().find((m) => m && m.role === 'user')
  const question = lastUser && typeof lastUser.content === 'string' ? lastUser.content : ''
  if (question && !isLeshanQuestion(question, messages)) {
    return res.status(403).json({
      code: 'OUT_OF_DOMAIN',
      error: '这个问题超出了我的乐山本地资料范围，你可以问我乐山的历史、非遗、景点、小吃或研学路线。',
    })
  }

  const key = process.env.DEEPSEEK_API_KEY || ''
  if (!key) return res.status(503).json({ code: 'NO_API_KEY', error: '服务端尚未配置模型密钥' })

  const safeMessages = messages.slice(-12).map((m) => ({
    role: m.role === 'system' ? 'system' : m.role === 'assistant' ? 'assistant' : 'user',
    content: String(m.content || '').slice(0, 12000),
  }))
  try {
    const base = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/$/, '')
    const isChat = req.body?.purpose === 'agent-qa'
    const useStream = (isChat || req.body?.purpose === 'plan-role') && new URL(base).origin === 'https://api.siliconflow.cn'
    const closed = new AbortController()
    res.once('close', () => closed.abort())
    const upstream = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
        messages: safeMessages,
        temperature: 0.3,
        stream: useStream,
        ...(useStream ? { enable_thinking: false, max_tokens: isChat ? 1200 : 1000 } : {}),
      }),
      signal: AbortSignal.any([closed.signal, AbortSignal.timeout(120_000)]),
    })
    if (!upstream.ok) {
      await upstream.body?.cancel()
      console.error('[AI] 上游返回', upstream.status)
      if (upstream.status === 401) return res.status(502).json({ code: 'MODEL_AUTH', error: '模型服务鉴权未通过，请核对服务端模型配置' })
      return res.status(502).json({ error: `模型服务暂时不可用（${upstream.status}）` })
    }
    if (useStream && upstream.headers.get('content-type')?.includes('text/event-stream')) {
      const text = await planStream(upstream.body)
      return res.json({ text })
    }
    const data = await upstream.json()
    res.json({ text: data?.choices?.[0]?.message?.content || '' })
  } catch (e) {
    if (res.destroyed) return
    console.error('[AI] 调用失败', e.name)
    res.status(502).json({ error: '模型调用失败，请稍后再试' })
  }
})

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

// ---------- 路线点评（用户反馈影响推荐排名）----------
// 排名用贝叶斯平均：样本少时向 4.2 分收敛，避免「1 条五星就登顶」。
const REVIEW_C = 5
const REVIEW_M = 4.2
const REVIEW_TAGS = ['省时', '适合带娃', '讲解好', '交通方便', '性价比', '有点累', '人多']

function reviewScore(avg, count) {
  if (!count) return 0
  return (REVIEW_C * REVIEW_M + avg * count) / (REVIEW_C + count)
}

async function reviewStats(routeId) {
  const agg = await prisma.routeReview.aggregate({
    where: { routeId, status: 'passed' },
    _avg: { rating: true },
    _count: { _all: true },
  })
  const avg = agg._avg.rating || 0
  const count = agg._count._all || 0
  return { avg: Number(avg.toFixed(2)), count, score: Number(reviewScore(avg, count).toFixed(3)) }
}

// 全站排名：研学页与首页推荐共用
app.get('/api/routes/ranking', async (req, res) => {
  try {
    const rows = await prisma.routeReview.groupBy({
      by: ['routeId'],
      where: { status: 'passed' },
      _avg: { rating: true },
      _count: { _all: true },
    })
    const data = rows.map((r) => {
      const avg = r._avg.rating || 0
      const count = r._count._all || 0
      return { routeId: r.routeId, avg: Number(avg.toFixed(2)), count, score: Number(reviewScore(avg, count).toFixed(3)) }
    }).sort((a, b) => b.score - a.score || b.count - a.count)
    res.json({ ok: true, data })
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e?.message || e) })
  }
})

app.get('/api/routes/:id/reviews', optionalAuth, async (req, res) => {
  try {
    const routeId = String(req.params.id || '')
    if (!routeId) return res.status(400).json({ ok: false, error: '缺少路线 ID' })
    const [stats, rows, mine] = await Promise.all([
      reviewStats(routeId),
      prisma.routeReview.findMany({
        where: { routeId, status: 'passed' },
        orderBy: { updatedAt: 'desc' },
        take: 30,
      }),
      req.user
        ? prisma.routeReview.findUnique({ where: { routeId_userId: { routeId, userId: req.user.uid } } })
        : Promise.resolve(null),
    ])
    const withAuthor = await Promise.all(rows.map(async (r) => {
      const u = await prisma.user.findUnique({ where: { id: r.userId }, select: { displayName: true, avatarUrl: true } })
      return {
        id: r.id,
        rating: r.rating,
        body: r.body,
        tags: JSON.parse(r.tags || '[]'),
        author: u ? { displayName: u.displayName, avatarUrl: u.avatarUrl } : null,
        mine: !!req.user && req.user.uid === r.userId,
        updatedAt: r.updatedAt,
      }
    }))
    res.json({
      ok: true,
      data: {
        ...stats,
        mine: mine ? { rating: mine.rating, body: mine.body, tags: JSON.parse(mine.tags || '[]') } : null,
        list: withAuthor,
      },
    })
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e?.message || e) })
  }
})

app.post('/api/routes/:id/reviews', authMiddleware, async (req, res) => {
  try {
    const routeId = String(req.params.id || '')
    const rating = Number(req.body?.rating)
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ ok: false, error: '评分需为 1–5 的整数' })
    }
    const body = String(req.body?.body || '').trim().slice(0, 400)
    if (findSensitive(body)) return res.status(400).json({ ok: false, error: '内容包含不适合发布的词句' })
    const rawTags = Array.isArray(req.body?.tags) ? req.body.tags : []
    const tags = [...new Set(rawTags.filter((t) => REVIEW_TAGS.includes(t)))].slice(0, 3)

    const route = await prisma.route.findUnique({ where: { id: routeId } })
    if (!route) return res.status(404).json({ ok: false, error: '路线不存在' })

    const saved = await prisma.routeReview.upsert({
      where: { routeId_userId: { routeId, userId: req.user.uid } },
      create: { routeId, userId: req.user.uid, rating, body, tags: JSON.stringify(tags) },
      update: { rating, body, tags: JSON.stringify(tags), status: 'passed' },
    })
    const stats = await reviewStats(routeId)
    res.json({ ok: true, data: { id: saved.id, ...stats } })
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e?.message || e) })
  }
})

app.delete('/api/routes/:id/reviews', authMiddleware, async (req, res) => {
  try {
    const routeId = String(req.params.id || '')
    const mine = await prisma.routeReview.findUnique({ where: { routeId_userId: { routeId, userId: req.user.uid } } })
    if (!mine) return res.status(404).json({ ok: false, error: '还没有点评过这条路线' })
    await prisma.routeReview.delete({ where: { id: mine.id } })
    const stats = await reviewStats(routeId)
    res.json({ ok: true, data: stats })
  } catch (e) {
    res.status(500).json({ ok: false, error: String(e?.message || e) })
  }
})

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

// 账号自助：修改自己的密码（需登录 + 校验原密码）
app.patch('/api/users/me/password', authMiddleware, async (req, res) => {
  const { oldPassword, newPassword } = req.body || {}
  if (!oldPassword || !newPassword) return res.status(400).json({ error: '请填写原密码与新密码' })
  if (String(newPassword).length < 6) return res.status(400).json({ error: '新密码至少 6 位' })
  try {
    const u = await prisma.user.findUnique({ where: { id: req.user.uid } })
    if (!u) return res.status(404).json({ error: '账号不存在' })
    if (!bcrypt.compareSync(String(oldPassword), u.passwordHash)) {
      return res.status(401).json({ error: '原密码不正确' })
    }
    await prisma.user.update({
      where: { id: u.id },
      data: { passwordHash: bcrypt.hashSync(String(newPassword), 10) },
    })
    res.json({ ok: true })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 忘记密码兜底：超级管理员重置普通账号口令，返回一次性临时口令由编辑部转交本人
// （短信验证码需第三方服务商资质，未接；用户登录后可在 /profile 自行改密）
app.patch('/api/users/:id/reset-password', authMiddleware, async (req, res) => {
  if (!req.user.isSuper) return res.status(403).json({ error: '仅超级管理员可重置口令' })
  try {
    const target = await prisma.user.findUnique({ where: { id: req.params.id } })
    if (!target) return res.status(404).json({ error: '账号不存在' })
    if (target.isSuper) return res.status(400).json({ error: '超级管理员请登录后自行修改密码' })
    const temp = 'Jz' + Math.random().toString(36).slice(2, 8) + Math.floor(Math.random() * 90 + 10)
    await prisma.user.update({
      where: { id: target.id },
      data: { passwordHash: bcrypt.hashSync(temp, 10) },
    })
    res.json({ ok: true, username: target.username, tempPassword: temp })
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
  shop: '好店入驻',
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
  const {
    type, name, county, era, place, desc, source, contact,
    products, dishes, contactPublic,
  } = req.body || {}
  if (!name || !county || !desc) {
    return res.status(400).json({ error: '名称、所属区县与描述必填' })
  }
  try {
    const sub = await prisma.submission.create({
      data: {
        type,
        title: name,
        county,
        // 好店目录所需字段一并入库（草稿 JSON），联系方式是否公开由提交者勾选决定
        content: JSON.stringify({
          era: era || '', place: place || '', desc: desc || '', source: source || '',
          category: era || '', products: products || dishes || '',
          contactPublic: contactPublic === true || contactPublic === 'true',
        }),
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

// 列表（管理后台 / 审核台使用）：含投稿人联系方式与管理员草稿，必须管理员才能读
app.get('/api/submissions', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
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

// 投稿人查自己的审核状态（免登录，但只按本机保存的 id 精确查询，且严格脱敏）
// 只返回状态类字段，绝不返回 contact / draft / source / desc 等隐私与管理内容。
app.get('/api/submissions/mine', async (req, res) => {
  try {
    const raw = String(req.query.ids || '')
    const ids = raw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 50)
    if (!ids.length) return res.json([])
    const rows = await prisma.submission.findMany({ where: { id: { in: ids } } })
    res.json(rows.map((r) => ({
      id: r.id,
      name: r.title,
      status: r.status,
      reviewNote: r.reviewNote || '',
      reviewedAt: r.reviewedAt || null,
      createdAt: r.createdAt,
    })))
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 好店目录 / 活化方案候选池（公开、只读、严格脱敏）
// 只放行【审核通过】的商家共建线索；未审核 / 驳回的一律不进推荐池。
// 不返回 reviewNote（内部审核意见）、draft 原文等隐私字段。
// 联系方式仅在提交者主动勾选「同意公开」时才返回，避免把核对用电话直接公开。
app.get('/api/plan/shops', async (req, res) => {
  try {
    const rows = await prisma.submission.findMany({
      where: { status: 'passed', type: 'shop' },
      orderBy: { reviewedAt: 'desc' },
      take: 60,
    })
    const out = []
    for (const r of rows) {
      // 原始提交（含招牌、是否公开联系方式）与管理员编辑稿要合并，
      // 否则审核台一编辑 draft，招牌和联系方式就会整块丢失。
      let raw = {}
      let edited = {}
      try { raw = JSON.parse(r.content || '{}') } catch { raw = {} }
      try { edited = r.draft ? JSON.parse(r.draft) : {} } catch { edited = {} }
      const c = { ...(raw || {}), ...(edited && typeof edited === 'object' ? edited : {}) }
      const name = String(c.name || r.title || '').trim().slice(0, 40)
      if (!name) continue
      const src = String(c.source || '')
      const publicContact = c.contactPublic === true || c.contactPublic === 'true'
      out.push({
        id: r.id,
        name,
        county: String(c.county || r.county || 'shizhong'),
        area: String(c.place || c.area || '').slice(0, 60),
        category: String(c.era || c.category || '本地小店').slice(0, 20),
        desc: String(c.desc || '本地人通过文脉共建提交、经审核后收录。').slice(0, 160),
        tags: Array.isArray(c.tags) ? c.tags.slice(0, 8).map(String) : [],
        products: String(c.products || c.dishes || '').slice(0, 160),
        contact: publicContact ? String(r.contact || '').slice(0, 60) : '',
        contactPublic: publicContact,
        source: /^https?:\/\//.test(src) ? src.slice(0, 300) : '',
        sourceName: '嘉州文脉 · 本地人共建（审核通过）',
        status: 'passed',
        reviewedAt: r.reviewedAt || null,
      })
    }
    res.json(out)
  } catch (e) {
    // 方案池为空或数据库异常时返回空数组，前端自动降级到本机已核实记录，绝不影响主流程
    console.error('[方案池]', e)
    res.json([])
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
    for (const f of files) {
      if (!isRealImage(f.path)) {
        try { fs.unlinkSync(f.path) } catch {}
        return res.status(400).json({ error: '文件内容不是有效图片，已拒绝上传' })
      }
    }
    const urls = files.map((f) => '/uploads/' + f.filename)
    res.json({ urls })
  } catch (e) {
    res.status(500).json({ error: e.message || String(e) })
  }
})

// ============ 研学圈动态（个人页 + 社区信息流）============
// 发布（需登录）：文字 + 图片 URL 数组 + 可选关联区县/景点，初始 pending
app.post('/api/moments', authMiddleware, async (req, res) => {
  const { content, images, county, siteName, board } = req.body || {}
  const text = (content || '').trim()
  const imgs = Array.isArray(images) ? images.slice(0, 9).filter(Boolean) : []
  if (!text && !imgs.length) return res.status(400).json({ error: '动态内容或图片至少填一项' })
  const hit = findSensitive(text) || findSensitive(siteName)
  if (hit) return res.status(400).json({ error: `内容包含不适宜词语「${hit}」，请修改后重试` })
  try {
    const moment = await prisma.moment.create({
      data: {
        authorId: req.user.uid,
        content: text,
        images: JSON.stringify(imgs),
        county: county || null,
        siteName: siteName ? String(siteName).slice(0, 50) : null,
        board: BOARD_IDS.includes(board) ? board : 'jianwen',
        status: 'pending',
      },
    })
    res.json({ ...withJson(moment, ['images']), status: moment.status })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 研学圈公开信息流（仅 passed，任何人可看；带版块/区县筛选与评论点赞计数）
app.get('/api/moments', optionalAuth, async (req, res) => {
  try {
    const where = { status: 'passed' }
    if (req.query.county) where.county = req.query.county
    if (req.query.board && BOARD_IDS.includes(req.query.board)) where.board = req.query.board
    const rows = await prisma.moment.findMany({ where, orderBy: { createdAt: 'desc' }, take: 200 })
    const out = []
    for (const r of rows) {
      const base = { ...withJson(r, ['images']), author: await authorBrief(r.authorId) }
      out.push(await withSocialCounts(base, req.user?.uid))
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
    // 级联清理：评论 / 点赞 / 针对该动态或其中评论的举报，避免留下孤儿数据
    const id = req.params.id
    const commentIds = (await prisma.comment.findMany({ where: { momentId: id }, select: { id: true } })).map((c) => c.id)
    await prisma.like.deleteMany({ where: { momentId: id } })
    await prisma.report.deleteMany({ where: { targetType: 'moment', targetId: id } })
    if (commentIds.length) {
      await prisma.report.deleteMany({ where: { targetType: 'comment', targetId: { in: commentIds } } })
      await prisma.comment.deleteMany({ where: { momentId: id } })
    }
    await prisma.moment.delete({ where: { id } })
    res.json({ ok: true })
  } catch (e) {
    if (isPrismaNotFound(e)) return res.status(404).json({ error: '动态不存在' })
    res.status(500).json({ error: String(e) })
  }
})

// ============ 研学圈二期：论坛版块 / 评论 / 点赞 / 举报 ============
app.get('/api/boards', (req, res) => res.json(BOARDS))

// 评论列表（公开，仅可见评论；已隐藏的不对外展示）
app.get('/api/moments/:id/comments', optionalAuth, async (req, res) => {
  try {
    const m = await prisma.moment.findUnique({ where: { id: req.params.id } })
    if (!m || m.status !== 'passed') return res.status(404).json({ error: '动态不存在或未公开' })
    const rows = await prisma.comment.findMany({
      where: { momentId: m.id, status: 'visible' },
      orderBy: { createdAt: 'asc' },
      take: 200,
    })
    const out = []
    for (const c of rows) {
      out.push({
        ...c,
        author: await authorBrief(c.authorId),
        canDelete: c.authorId === req.user?.uid || req.user?.role === 'admin',
      })
    }
    res.json(out)
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 发表评论（需登录，内容治理）
app.post('/api/moments/:id/comments', authMiddleware, async (req, res) => {
  const text = String(req.body?.content || '').trim()
  if (!text) return res.status(400).json({ error: '评论内容不能为空' })
  if (text.length > 300) return res.status(400).json({ error: '评论最多 300 字' })
  const hit = findSensitive(text)
  if (hit) return res.status(400).json({ error: `内容包含不适宜词语「${hit}」，请修改后重试` })
  try {
    const m = await prisma.moment.findUnique({ where: { id: req.params.id } })
    if (!m || m.status !== 'passed') return res.status(404).json({ error: '只能评论已公开的动态' })
    const c = await prisma.comment.create({
      data: { momentId: m.id, authorId: req.user.uid, content: text },
    })
    res.json({ ...c, author: await authorBrief(c.authorId), canDelete: true })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 删除评论（作者本人或管理员）
app.delete('/api/comments/:id', authMiddleware, async (req, res) => {
  try {
    const c = await prisma.comment.findUnique({ where: { id: req.params.id } })
    if (!c) return res.status(404).json({ error: '评论不存在' })
    if (c.authorId !== req.user.uid && req.user.role !== 'admin') {
      return res.status(403).json({ error: '只能删除自己的评论' })
    }
    await prisma.report.deleteMany({ where: { targetType: 'comment', targetId: c.id } })
    await prisma.comment.delete({ where: { id: c.id } })
    res.json({ ok: true })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 点赞 / 取消点赞（幂等，一人一赞）
app.post('/api/moments/:id/like', authMiddleware, async (req, res) => {
  try {
    const m = await prisma.moment.findUnique({ where: { id: req.params.id } })
    if (!m || m.status !== 'passed') return res.status(404).json({ error: '动态不存在或未公开' })
    try {
      await prisma.like.create({ data: { momentId: m.id, userId: req.user.uid } })
    } catch (e) {
      if (e?.code !== 'P2002') throw e // 已点过赞，视为成功
    }
    res.json({ ok: true, liked: true, likeCount: await prisma.like.count({ where: { momentId: m.id } }) })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})
app.delete('/api/moments/:id/like', authMiddleware, async (req, res) => {
  try {
    await prisma.like.deleteMany({ where: { momentId: req.params.id, userId: req.user.uid } })
    res.json({ ok: true, liked: false, likeCount: await prisma.like.count({ where: { momentId: req.params.id } }) })
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// 举报动态 / 评论（需登录，同一用户对同一内容不可重复待处理举报）
app.post('/api/reports', authMiddleware, async (req, res) => {
  const { targetType, targetId } = req.body || {}
  const reason = String(req.body?.reason || '').trim()
  if (!['moment', 'comment'].includes(targetType)) return res.status(400).json({ error: '举报类型不合法' })
  if (!targetId) return res.status(400).json({ error: '缺少举报对象' })
  if (reason.length < 5) return res.status(400).json({ error: '请写明举报理由（不少于 5 字）' })
  try {
    const target = targetType === 'moment'
      ? await prisma.moment.findUnique({ where: { id: targetId } })
      : await prisma.comment.findUnique({ where: { id: targetId } })
    if (!target) return res.status(404).json({ error: '举报对象不存在' })
    const dup = await prisma.report.findFirst({
      where: { targetType, targetId, reporterId: req.user.uid, status: 'pending' },
    })
    if (dup) return res.status(400).json({ error: '你已举报过该内容，编辑部正在处理' })
    const rep = await prisma.report.create({
      data: { targetType, targetId, reporterId: req.user.uid, reason: reason.slice(0, 300) },
    })
    res.json(rep)
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// ============ 社区治理（管理员）：评论列表 / 隐藏 / 举报处理 ============
app.get('/api/comments', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    const rows = await prisma.comment.findMany({ orderBy: { createdAt: 'desc' }, take: 200 })
    const out = []
    for (const c of rows) {
      const m = await prisma.moment.findUnique({ where: { id: c.momentId } })
      out.push({
        ...c,
        author: await authorBrief(c.authorId),
        momentSnippet: m ? String(m.content || '').slice(0, 40) : '（原动态已删除）',
      })
    }
    res.json(out)
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

app.patch('/api/comments/:id', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  const status = req.body?.status
  if (!['visible', 'hidden'].includes(status)) return res.status(400).json({ error: '状态不合法' })
  try {
    const updated = await prisma.comment.update({ where: { id: req.params.id }, data: { status } })
    res.json(updated)
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

app.get('/api/reports', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  try {
    const rows = await prisma.report.findMany({ orderBy: { createdAt: 'desc' }, take: 200 })
    const out = []
    for (const r of rows) {
      const target = r.targetType === 'moment'
        ? await prisma.moment.findUnique({ where: { id: r.targetId } })
        : await prisma.comment.findUnique({ where: { id: r.targetId } })
      out.push({
        ...r,
        reporter: await authorBrief(r.reporterId),
        targetSnippet: target ? String(target.content || '').slice(0, 60) : '（内容已删除）',
        targetExists: !!target,
      })
    }
    res.json(out)
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

app.patch('/api/reports/:id', authMiddleware, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: '需要管理员权限' })
  const { status, reviewNote } = req.body || {}
  if (!['resolved', 'dismissed'].includes(status)) return res.status(400).json({ error: '状态不合法' })
  try {
    const rep = await prisma.report.findUnique({ where: { id: req.params.id } })
    if (!rep) return res.status(404).json({ error: '举报不存在' })
    // 核实成立：动态下架 / 评论隐藏，评论下架同时不留在公开信息流
    if (status === 'resolved') {
      if (rep.targetType === 'moment') {
        await prisma.moment.update({
          where: { id: rep.targetId },
          data: { status: 'rejected', reviewNote: reviewNote || '经举报核实下架', reviewerId: req.user.uid, reviewedAt: new Date() },
        }).catch(() => {})
      } else {
        await prisma.comment.update({ where: { id: rep.targetId }, data: { status: 'hidden' } }).catch(() => {})
      }
    }
    const updated = await prisma.report.update({
      where: { id: rep.id },
      data: { status, reviewNote: reviewNote || null, reviewerId: req.user.uid, reviewedAt: new Date() },
    })
    res.json(updated)
  } catch (e) {
    res.status(500).json({ error: String(e) })
  }
})

// ============ 多端导出深化（服务端生成文件，不依赖浏览器打印）============
const ROUTES_FILE = path.resolve(__dirname, '../../src/data/routes.json')
function findRoute(id) {
  try {
    const all = JSON.parse(fs.readFileSync(ROUTES_FILE, 'utf8'))
    return all.find((r) => r.id === id) || null
  } catch { return null }
}
function routeHtml(r, offline) {
  const esc = escapeHtml
  const goals = (r.goals || []).map((g) => `<li>${esc(g)}</li>`).join('')
  const stops = (r.stops || []).map((s, i) => `
    <section class="stop">
      <h3>第 ${i + 1} 站 · ${esc(s.name)}<small>建议 ${esc(s.minutes)} 分钟</small></h3>
      <p class="lbl">现场任务</p><p>${esc(s.task)}</p>
      <p class="lbl">想一想</p><p>${esc(s.think)}</p>
      <div class="write"><span>我的记录：</span></div>
    </section>`).join('')
  const badge = offline ? '离线研学包' : '可打印研学手册'
  return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(r.name)} · 嘉州文脉研学手册</title>
<style>
*{box-sizing:border-box}body{margin:0;padding:32px;background:#faf6ec;color:#2b302f;font-family:"Songti SC","SimSun",serif;line-height:1.8}
.wrap{max-width:820px;margin:0 auto;background:#fffdf7;padding:48px 56px;border:1px solid #e6dcc2}
h1{font-size:30px;margin:0 0 6px}h2{font-size:20px;color:#8c2f24;margin:0 0 18px}
.meta{color:#7a705c;font-size:14px;border-bottom:2px solid #c9a961;padding-bottom:14px;margin-bottom:24px}
.badge{display:inline-block;background:#8c2f24;color:#fff;font-size:12px;padding:3px 10px;border-radius:3px;margin-bottom:12px}
p{margin:8px 0}.lbl{font-weight:bold;color:#8c2f24;margin-top:14px}
ul{padding-left:22px}.stop{page-break-inside:avoid;border-top:1px dashed #d9cfb4;padding-top:18px;margin-top:22px}
.stop h3{font-size:17px;margin:0}.stop small{font-weight:normal;color:#8a8069;font-size:12px;margin-left:10px}
.write{margin-top:14px;border-bottom:1px solid #bbb;height:64px;color:#999;font-size:13px}
.fill{margin:22px 0;font-size:14px}.fill span{display:inline-block;width:46%;margin:6px 0}
.tip{font-size:12px;color:#8a8069;margin-top:30px;border-top:1px solid #eee;padding-top:12px}
.noprint{position:fixed;top:16px;right:16px;background:#8c2f24;color:#fff;border:0;border-radius:6px;padding:10px 18px;cursor:pointer;font-size:14px}
@media print{body{background:#fff;padding:0}.wrap{border:0;padding:0;max-width:none}.noprint{display:none}@page{margin:18mm}}
</style></head><body>
<button class="noprint" onclick="window.print()">打印 / 存为 PDF</button>
<div class="wrap"><span class="badge">${badge}</span>
<h1>嘉州文脉 · 乡土研学手册</h1><h2>${esc(r.name)}</h2>
<div class="meta">${esc(r.countyName)} · ${esc(r.theme)} · ${esc(r.grade)} · ${esc(r.duration)} · 共 ${(r.stops || []).length} 站</div>
<p>${esc(r.desc)}</p>
<div class="fill"><span>学校：____________</span><span>班级：____________</span><span>姓名：____________</span><span>日期：____________</span></div>
<h3>研学目标</h3><ul>${goals}</ul>${stops}
<p class="tip">本手册由「嘉州文脉 · 乐山乡土文化智能数字地图平台」服务端生成，内容依据地方志与本站已收录条目编写。资料出处：${esc(r.sourceName || '乐山市各区县公开文化资料')}。${offline ? '本文件为自包含离线包，无需联网即可查看与打印。' : ''}</p>
</div>${offline ? `<script type="application/json" id="route-data">${JSON.stringify(r).replace(/</g, '\\u003c')}</script>` : ''}
</body></html>`
}
function sendFile(res, filename, mime, content) {
  res.setHeader('Content-Type', mime)
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`)
  res.send(content)
}
// 研学手册（自包含 HTML，打开即可打印成 PDF；中文由浏览器字体渲染，无需嵌字体）
app.get('/api/export/study/:id/handbook', (req, res) => {
  const r = findRoute(req.params.id)
  if (!r) return res.status(404).json({ error: '路线不存在' })
  sendFile(res, `handbook-${r.id}.html`, 'text/html; charset=utf-8', routeHtml(r, false))
})
// 离线研学包（含内联 JSON 数据，无外部依赖）
app.get('/api/export/study/:id/offline', (req, res) => {
  const r = findRoute(req.params.id)
  if (!r) return res.status(404).json({ error: '路线不存在' })
  sendFile(res, `offline-${r.id}.html`, 'text/html; charset=utf-8', routeHtml(r, true))
})
// 分享卡片（SVG，可用于社群转发 / 保存到本地）
app.get('/api/export/share/:id', (req, res) => {
  const r = findRoute(req.params.id)
  if (!r) return res.status(404).json({ error: '路线不存在' })
  const esc = escapeHtml
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<rect width="1200" height="630" fill="#f7f1e3"/><rect x="36" y="36" width="1128" height="558" fill="#fffdf7" stroke="#d9c9a3" stroke-width="2"/>
<rect x="86" y="86" width="96" height="96" rx="8" fill="#9c3327"/><text x="134" y="132" text-anchor="middle" font-family="serif" font-size="34" fill="#fff">嘉</text><text x="134" y="168" text-anchor="middle" font-family="serif" font-size="34" fill="#fff">州</text>
<text x="210" y="130" font-family="serif" font-size="26" fill="#8c2f24">嘉州文脉 · 乐山乡土文化智能数字地图</text>
<text x="210" y="168" font-family="serif" font-size="17" fill="#7a705c">乡土研学路线分享卡片</text>
<line x1="86" y1="210" x2="1114" y2="210" stroke="#d9c9a3" stroke-width="2"/>
<text x="86" y="300" font-family="serif" font-size="52" fill="#2b302f">${esc(r.name)}</text>
<text x="86" y="360" font-family="serif" font-size="24" fill="#7a705c">${esc(r.countyName)} · ${esc(r.theme)}</text>
<text x="86" y="430" font-family="serif" font-size="22" fill="#4a4a42">${esc(r.grade)}　|　${esc(r.duration)}　|　共 ${(r.stops || []).length} 站</text>
<text x="86" y="540" font-family="serif" font-size="18" fill="#8a8069">扫码或访问平台，开启这条研学路线</text>
<text x="1114" y="540" text-anchor="end" font-family="serif" font-size="18" fill="#8c2f24">嘉州文脉</text></svg>`
  sendFile(res, `share-${r.id}.svg`, 'image/svg+xml; charset=utf-8', svg)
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
  // 生产环境安全闸门：绝不允许带着默认密钥 'dev-secret' 上线
  if (process.env.NODE_ENV === 'production') {
    const s = process.env.JWT_SECRET
    if (!s || s === 'dev-secret' || s.length < 32) {
      console.error('[安全] 生产环境必须在 server/.env 配置 ≥32 位强随机 JWT_SECRET，已拒绝启动')
      process.exit(1)
    }
  }
  try {
    await prisma.$connect()
    console.log('[db] SQLite 连接就绪')
  } catch (e) {
    console.error('[db] 连接失败（个别查询会在出错时返回 500，不影响其他接口）:', e.message)
  }
  // 每日更新任务：启动补跑当日推荐 + 每天 06:30 定时抓官方动态并重生成推荐
  try {
    await ensureToday()
    startDailyClock()
  } catch (e) {
    console.error('[daily] 启动任务失败（不影响其他功能）:', e.message)
  }
  // 生产环境在 Nginx 反向代理之后时，设 HOST=127.0.0.1 只监听本机，安全组无需暴露 8787；
  // 本地直接访问或不用 Nginx 时留空，Node 默认监听所有接口。
  const HOST = process.env.HOST || undefined
  const server = app.listen(PORT, HOST, () => {
    console.log(`嘉州文脉 API 已启动: http://${HOST || '0.0.0.0'}:${PORT}`)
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
