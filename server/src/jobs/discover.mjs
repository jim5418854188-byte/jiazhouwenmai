// ============================================================
// 智能体每周「新发现」任务
//
// 目标：让推荐池每周长大，而不是永远拿首批 36 家老店糊弄旅客。
// 做法：每周一 07:00 从乐山官方媒体白名单源抓最近文章 → 模型只做
//       「从这篇原文里抽出具体店名/地址」的结构化抽取 → 服务端硬校验
//       → 入 pending → 管理员审核通过才进首页清单。
//
// 合规铁律：
//   1) 只抓白名单域名（乐山新闻网系 / 政府 / 景区官网），不抓抖音、小红书原帖；
//   2) 不镜像正文，只存「店名+地址+品类+一句原文事实」这类事实字段 + 原文链接；
//   3) 防编造：店名与地址必须能在原文逐字找到，否则整条丢弃；
//   4) 时效：原文发布日期超过 MAX_AGE_DAYS 的不收，宁缺毋滥；
//   5) 无模型密钥 / 抓取失败 → 跳过本周，不动已有数据，JobRun 留痕。
// ============================================================
import '../load-env.js'
import { PrismaClient } from '@prisma/client'
import { dailyBoard } from './daily-picks.bundled.mjs'

const prisma = new PrismaClient()

// ---------- 白名单 ----------
// leshan.cn 后缀同时覆盖 rmt. / sx23. / szq. 等官方子站
export const DISCOVERY_DOMAINS = [
  'leshan.cn', 'emsfj.com', 'leshan.gov.cn', 'lsswhg.org.cn', 'scsqw.cn',
]
const DISCOVERY_SOURCES = [
  { url: 'https://www.leshan.cn/', sourceName: '乐山新闻网' },
  { url: 'https://rmt.leshan.cn/', sourceName: '乐山新闻网·融媒' },
  { url: 'https://sx23.leshan.cn/', sourceName: '乐山新闻网·市中区' },
]
const MAX_AGE_DAYS = 180
const MAX_ARTICLES_PER_RUN = 12
const MAX_TEXT_CHARS = 9000

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36 JiazhouWenmai/1.0 (+data-compliance: whitelist-only)'

const allowedDomain = (url) => {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return DISCOVERY_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))
  } catch { return false }
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const decode = (s) => s
  .replace(/&([a-zA-Z]+);/g, (m, k) => ENT[k.toLowerCase()] ?? m)
  .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))

const abs = (base, u) => {
  try { return new URL(u, base).href } catch { return null }
}

/** 文章标题里出现这些词才值得调用模型（省 token、避免公文噪音） */
const ARTICLE_HINT = /店|小吃|美食|打卡|抄手|豆腐脑|钵钵鸡|跷脚牛肉|米线|茶饮|奶茶|火锅|烧烤|早餐|夜宵|集市|烟火|新街|开业|逛吃|探店|风味|味道|好吃|餐厅|小院|鱼庄|甜皮鸭|叶儿粑|烧麦|蛋烘糕|油炸|串串|鳝丝|推荐|攻略|消费|餐饮/

/** 栏目入口 / 机构名不是文章 */
const NAV_TITLE = /^[\w\u4e00-\u9fa5（）()·、]{2,16}(局|管委会|办公室|委员会|办事处|中心|大厅|频道|网)$/

export function extractArticleLinks(html, base) {
  const out = new Map()
  const reA = /<a\b[^>]*>/gi
  let tag
  while ((tag = reA.exec(html))) {
    const href = tag[0].match(/href=["']([^"'#]+)["']/i)?.[1]
    if (!href) continue
    const url = abs(base, decode(href))
    if (!url || !allowedDomain(url) || !/\/view_|\/article\/|\/html\/\w+\/\d{4}\//.test(url)) continue
    const rest = html.slice(reA.lastIndex)
    const closeIdx = rest.search(/<\/a>/i)
    const title = closeIdx >= 0 ? decode(rest.slice(0, closeIdx)).replace(/<[^>]*>/g, '') : ''
    const clean = title.trim().replace(/\s+/g, ' ')
    if (!clean || clean.length < 8 || clean.length > 80 || NAV_TITLE.test(clean)) continue
    if (!ARTICLE_HINT.test(clean)) continue
    // 日期优先取 URL 里的 /YYYY/MM/DD/
    const dm = url.match(/\/(20\d{2})\/(\d{1,2})\/(\d{1,2})\//)
    const publishedAt = dm
      ? `${dm[1]}-${String(dm[2]).padStart(2, '0')}-${String(dm[3]).padStart(2, '0')}`
      : ''
    out.set(url, { url, title: clean, publishedAt })
  }
  return [...out.values()]
}

/** HTML → 纯文本（去掉脚本样式与标签），供模型只读、不入库存档 */
export function htmlToText(html) {
  return decode(html
    .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>|<\/div>|<\/h[1-6]>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n'))
    .trim()
    .slice(0, MAX_TEXT_CHARS)
}

async function fetchText(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' },
    signal: AbortSignal.timeout(15000),
    redirect: 'follow',
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  return buf.toString('utf8')
}

/** 通用品类词不能当店名（「豆腐脑」「钵钵鸡」不是一家店） */
const GENERIC = new Set([
  '豆腐脑', '钵钵鸡', '跷脚牛肉', '甜皮鸭', '抄手', '米线', '烧烤', '火锅', '麻辣烫',
  '油炸串串', '叶儿粑', '烧麦', '蛋烘糕', '茶饮', '奶茶', '小吃', '美食', '早餐',
  '夜宵', '西坝豆腐', '临江鳝丝', '豆腐', '鳝丝', '钵钵', '牛肉', '鸭', '鱼',
])
const ADDRESS_HINT = /路|街|巷|号|段|村|镇|组|广场|广场|小区|东|西|南|北|段|坝|街子/

/** 从地址原文推断区县（模型常漏填 county，地址里往往自带） */
const COUNTY_BY_NAME = [
  ['shizhong', /市中区|乐山市区|中心城区|嘉州/],
  ['shawan', /沙湾/],
  ['wutongqiao', /五通桥/],
  ['jinkouhe', /金口河/],
  ['qianwei', /犍为/],
  ['jingyan', /井研/],
  ['jiajiang', /夹江/],
  ['muchuan', /沐川/],
  ['ebian', /峨边/],
  ['mabian', /马边/],
  ['emeishan', /峨眉山|峨眉/],
]
function inferCounty(...parts) {
  const s = parts.join(' ')
  for (const [id, re] of COUNTY_BY_NAME) if (re.test(s)) return id
  return ''
}

const normalize = (s) => String(s || '').replace(/[\s（）()·、，,。.：:；;"'“”‘’]/g, '').toLowerCase()

/** 硬校验：模型输出必须能在原文逐字落地，否则丢 */
function validate(items, text, article) {
  const out = []
  for (const x of (Array.isArray(items) ? items : [])) {
    if (!x || typeof x !== 'object') continue
    const name = String(x.name || '').trim().replace(/^《|》$/g, '')
    const area = String(x.area || '').trim()
    if (name.length < 3 || name.length > 32) continue
    if (GENERIC.has(name) || [...GENERIC].some((g) => name === g)) continue
    // 店名必须逐字出现在原文（防编造的第一道闸）
    if (!text.includes(name)) continue
    // 有地址时也必须逐字出现；没有地址就不收（旅客要能照着走）
    if (!area || area.length > 60 || !text.includes(area)) continue
    if (!ADDRESS_HINT.test(area)) continue
    const category = String(x.category || '').trim().slice(0, 20)
    const desc = String(x.desc || '').trim().slice(0, 60)
    // desc 不是原文逐字片段就留空，宁可少说也不编
    const safeDesc = desc && text.includes(desc) ? desc : ''
    const kind = ['吃', '买', '逛', '拍'].includes(x.kind) ? x.kind : '吃'
    const county = inferCounty(String(x.county || '').trim(), area, article.title)
    out.push({
      name, area, category, desc: safeDesc, kind, county,
      source: article.url, sourceName: article.sourceName || '乐山新闻网',
      sourceDomain: new URL(article.url).hostname,
      publishedAt: article.publishedAt || '',
      fingerprint: `${normalize(name)}|${normalize(area)}`,
    })
  }
  return out
}

function parseModelJson(raw) {
  let s = String(raw || '').trim()
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '')
  const start = s.indexOf('[')
  const end = s.lastIndexOf(']')
  if (start < 0 || end <= start) return []
  try { return JSON.parse(s.slice(start, end + 1)) } catch { return [] }
}

async function extractWithModel(text, article) {
  const key = process.env.DEEPSEEK_API_KEY || ''
  if (!key) throw new Error('未配置模型密钥，本周跳过发现')
  const base = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/$/, '')
  const prompt = [
    '你是乐山本地生活资料的整理员。下面是一篇乐山官方媒体文章的正文。',
    '请只从中抽取【有具体店名的店铺或打卡点】，每条输出：',
    'name（原文店名，逐字照抄，不得改写）、area（原文给出的具体地址或位置，逐字照抄）、',
    'category（品类，如 抄手/豆腐脑/茶饮/庭院餐）、kind（只能 吃/买/逛/拍 四选一）、',
    'desc（原文中关于这家店的一句事实，必须逐字照抄原文，20 字内；找不到就留空）。',
    '严格规则：① 不得输出原文没有的店名；② 不收记者名、摄影、图源署名、平台账号名（如小红书/抖音用户）；',
    '③ 「豆腐脑」「钵钵鸡」这类通用品类不是店名，不要收；④ 没有具体店名和地址就返回空数组 []；',
    '⑤ 只输出 JSON 数组，不要任何解释文字。',
    '',
    '文章标题：' + article.title,
    '发布日期：' + (article.publishedAt || '未标注'),
    '正文：' + text,
  ].join('\n')
  const res = await fetch(base + '/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      stream: false,
    }),
    signal: AbortSignal.timeout(60_000),
  })
  if (!res.ok) throw new Error(`模型 HTTP ${res.status}`)
  const data = await res.json()
  return parseModelJson(data?.choices?.[0]?.message?.content)
}

const tooOld = (publishedAt) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedAt)) return true
  const t = new Date(publishedAt + 'T12:00:00').getTime()
  return !Number.isFinite(t) || Date.now() - t > MAX_AGE_DAYS * 86400000
}

/** 单次发现：返回统计，失败不抛给调用方（由 JobRun 记录） */
export async function runDiscoverJob({ trigger = 'weekly' } = {}) {
  const run = await prisma.jobRun.create({
    data: { name: 'weekly-discover', ok: false, detail: JSON.stringify({ trigger }) },
  })
  const stats = { sources: [], articles: 0, candidates: 0, added: 0, skippedOld: 0, errors: [] }

  // 先取文章列表（只读首页，不铺开全站，控制负载）
  const articles = []
  for (const src of DISCOVERY_SOURCES) {
    try {
      const html = await fetchText(src.url)
      const links = extractArticleLinks(html, src.url)
        .filter((a) => !tooOld(a.publishedAt)) // 没日期的也先留，正文里再找
      for (const a of links.slice(0, MAX_ARTICLES_PER_RUN)) {
        articles.push({ ...a, sourceName: src.sourceName })
      }
      stats.sources.push({ source: src.sourceName, ok: true, found: links.length })
    } catch (e) {
      stats.sources.push({ source: src.sourceName, ok: false, error: String(e.message || e) })
    }
  }

  // 按链接去重、限量
  const seenUrl = new Set()
  const queue = articles.filter((a) => {
    if (seenUrl.has(a.url)) return false
    seenUrl.add(a.url)
    return !tooOld(a.publishedAt)
  }).slice(0, MAX_ARTICLES_PER_RUN)
  stats.articles = queue.length

  for (const article of queue) {
    // 这篇原文已经发现过就不再调用模型（避免每周重复消耗 token）
    const exists = await prisma.discovery.findFirst({ where: { source: article.url } })
    if (exists) continue
    try {
      const text = htmlToText(await fetchText(article.url))
      if (text.length < 200) continue
      const raw = await extractWithModel(text, article)
      const candidates = validate(raw, text, article)
      stats.candidates += candidates.length
      for (const c of candidates) {
        const dup = await prisma.discovery.findUnique({ where: { fingerprint: c.fingerprint } })
        if (dup) continue
        await prisma.discovery.create({ data: c })
        stats.added++
      }
      // 这篇没有落地任何一条也留个痕迹，避免下周重复抓
      if (!candidates.length) {
        await prisma.discovery.create({
          data: {
            name: '（无符合条目）', kind: '吃', source: article.url,
            sourceName: article.sourceName, sourceDomain: new URL(article.url).hostname,
            publishedAt: article.publishedAt, status: 'rejected',
            reviewNote: '自动发现：原文未检出具体店名+地址', fingerprint: `none|${article.url}`,
          },
        })
      }
    } catch (e) {
      stats.errors.push({ url: article.url, error: String(e.message || e) })
    }
  }

  const ok = stats.sources.some((s) => s.ok) && stats.errors.length < queue.length
  await prisma.jobRun.update({
    where: { id: run.id },
    data: { ok, finishedAt: new Date(), detail: JSON.stringify({ trigger, ...stats }) },
  })
  console.log(`[discover] ${trigger}: 文章 ${stats.articles} → 候选 ${stats.candidates} → 新增 ${stats.added} 条待审`)
  return { ok, ...stats }
}

/** 每周一 07:00 触发；服务重启当天若已过 07:00 也补跑一次 */
let lastWeek = ''
export function startDiscoverClock() {
  setInterval(() => {
    const now = new Date()
    if (now.getDay() !== 1 || now.getHours() < 7) return
    // 以本周一日期做 key，一周只跑一次
    const monday = new Date(now)
    monday.setDate(now.getDate() - (now.getDay() + 6) % 7)
    const key = `${monday.getFullYear()}-${monday.getMonth() + 1}-${monday.getDate()}`
    if (lastWeek === key) return
    lastWeek = key
    runDiscoverJob({ trigger: 'clock' }).catch((e) => console.error('[discover] 每周任务失败:', e))
  }, 60 * 1000)
}

/** 管理端状态：待审 / 已通过 / 最近发现任务 */
export async function discoverStatus() {
  const [pending, passed, rejected, runs] = await Promise.all([
    prisma.discovery.count({ where: { status: 'pending' } }),
    prisma.discovery.count({ where: { status: 'passed' } }),
    prisma.discovery.count({ where: { status: 'rejected' } }),
    prisma.jobRun.findMany({ where: { name: 'weekly-discover' }, orderBy: { startedAt: 'desc' }, take: 5 }),
  ])
  return {
    pending, passed, rejected,
    runs: runs.map((r) => ({
      id: r.id, ok: r.ok, startedAt: r.startedAt, finishedAt: r.finishedAt,
      detail: (() => { try { return JSON.parse(r.detail) } catch { return r.detail } })(),
    })),
  }
}

/** 把已审核通过的发现注入「今日清单」推荐池 */
export async function boardWithDiscoveries(dateInput) {
  const rows = await prisma.discovery.findMany({
    where: { status: 'passed' },
    orderBy: { discoveredAt: 'desc' },
    take: 60,
  })
  const discovered = rows.map((r) => ({
    key: `discovery:${r.id}`, id: r.id, name: r.name,
    kind: r.kind, county: r.county, area: r.area, category: r.category,
    desc: r.desc, source: r.source, sourceName: r.sourceName,
    discoveredAt: r.discoveredAt.toISOString(), publishedAt: r.publishedAt,
  }))
  return dailyBoard(dateInput, { discovered })
}

export { prisma }
