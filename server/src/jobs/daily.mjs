// ============================================================
// 每日更新任务（服务端）
//
// 每日工作：
//   1) fetchNews  —— 从官方白名单站点抓公告/动态（只存标题+链接+来源，
//                     不镜像正文，前端外链跳转原文，规避版权与失真）
//   2) refreshDirectory —— 同步指定乐山美食指南中的门店名称与地址
//   3) genPicks   —— 用与前端完全同源的算法（dailyPicks bundle）生成
//                     当日「每日三选」，存入 DailyPickRecord 供前端取用
//
// 合规铁律（与项目约定一致）：
//   - 只抓白名单域名（官方政府/景区官网），抖音/小红书等平台不抓
//   - 抓不到/解析失败不影响旧数据，JobRun 留痕
//   - 文案不编造：标题原样保留，日期取页面标注
//
// 调度：startDailyClock 每天 06:30 触发一次；服务启动时若当日推荐缺失
//       会补跑（ensureToday）；管理员可通过接口手动触发。
// ============================================================
import { PrismaClient } from '@prisma/client'
import { dailyPicks, dailyBoard, boardBatch } from './daily-picks.bundled.mjs'
import { boardWithDiscoveries, startDiscoverClock } from './discover.mjs'
import { refreshDirectory } from './food-directory.mjs'
import { cleanExpired, leshanDay as ymd } from '../food.mjs'

const FOOD_VERSION = 5
const prisma = new PrismaClient()

// ---------- 源白名单 ----------
export const SOURCES = [
  {
    url: 'http://www.emsfj.com/news.html',
    sourceName: '峨眉山景区官网·动态',
    domain: 'www.emsfj.com',
  },
  {
    url: 'https://www.leshan.gov.cn/',
    sourceName: '乐山市人民政府门户·公示公告',
    domain: 'www.leshan.gov.cn',
  },
]

// 允许收录的链接域名（含子域前缀匹配）
const DOMAIN_WHITELIST = ['emsfj.com', 'leshan.gov.cn', 'leshan.cn', 'scsqw.cn']

// 标题须命中关键词才收录——过滤掉与本平台无关的公文/转载
const KEYWORD = /(景区|文旅|文化|博物馆|图书馆|非遗|研学|门票|免票|开放|闭园|闭馆|活动|节|假期|展会|博览会|展演|旅游|古镇|遗产)/

// 栏目入口页的「标题」就是机构名（如「市文化广电旅游局」「峨眉山景区管委会」），
// 点进去是列表不是公告——这种不收录
const NAV_TITLE = /^[\w\u4e00-\u9fa5（）()·、]{2,16}(局|管委会|办公室|委员会|办事处|中心|大厅)$/

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36 JiazhouWenmai/1.0 (+data-compliance: whitelist-only)'

// ---------- 通用解析 ----------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const decode = (s) => s
  .replace(/&([a-zA-Z]+);/g, (m, k) => ENT[k.toLowerCase()] ?? m)
  .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))

const abs = (base, u) => {
  try { return new URL(u, base).href } catch { return null }
}

const allowedDomain = (url) => {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return DOMAIN_WHITELIST.some((d) => host === d || host.endsWith(`.${d}`))
  } catch { return false }
}

/** 从 HTML 里提取公告条目：a 内文本 / a title 属性两种模式都支持 */
export function extractItems(html, base) {
  const rows = new Map()
  const put = (title, url, tail) => {
    title = decode(title).trim().replace(/\s+/g, ' ')
    if (!title || title.length < 8 || title.length > 60) return
    if (NAV_TITLE.test(title)) return
    if (!KEYWORD.test(title)) return
    if (!url || !/^https?:/i.test(url)) return
    const dm = (tail || '').match(/20\d{2}[-/.年]\d{1,2}[-/.月]\d{1,2}/)
    rows.set(url, { title, url, publishedAt: dm ? dm[0] : '' })
  }
  const reA = /<a\b[^>]*>/gi
  let tag
  while ((tag = reA.exec(html))) {
    const open = tag[0]
    const href = open.match(/href=["']([^"'#]+)["']/i)?.[1]
    const titleAttr = open.match(/title=["']([^"']{8,80})["']/i)?.[1]
    // 文本模式：a 内部纯文本（不含再嵌套 a 的场景足够）
    const rest = html.slice(reA.lastIndex)
    const closeIdx = rest.search(/<\/a>/i)
    const inner = closeIdx >= 0 ? rest.slice(0, closeIdx) : ''
    const text = inner.replace(/<[^>]*>/g, '')
    const tail = rest.slice(closeIdx >= 0 ? closeIdx : 0, (closeIdx >= 0 ? closeIdx : 0) + 120)
    const url = href ? abs(base, decode(href)) : null
    if (text.trim()) put(text, url, tail)
    else if (titleAttr) put(titleAttr, url, tail)
  }
  return [...rows.values()]
}

async function fetchPage(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'zh-CN,zh;q=0.9' },
    signal: AbortSignal.timeout(15000),
    redirect: 'follow',
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  // 站点编码：utf-8 为主，出现乱码特征时退 gbk（Node 原生无 gbk，只做 utf-8；乱码条目会被关键词过滤自然挡掉）
  let html = buf.toString('utf8')
  if (html.includes('\uFFFD') && !buf.includes(Buffer.from('<html', 'utf8'))) {
    html = buf.toString('latin1')
  }
  return html
}

// ---------- 任务 1：抓官方动态 ----------
export async function fetchNews({ trigger = 'job' } = {}) {
  const today = ymd(new Date())
  const perSource = []
  let added = 0
  for (const src of SOURCES) {
    try {
      const html = await fetchPage(src.url)
      const items = extractItems(html, src.url)
      let srcAdded = 0
      for (const it of items) {
        if (!allowedDomain(it.url)) continue
        const exists = await prisma.dailyNews.findUnique({ where: { url: it.url } })
        if (exists) continue
        await prisma.dailyNews.create({
          data: {
            date: today,
            title: it.title,
            url: it.url,
            sourceName: src.sourceName,
            sourceDomain: src.domain,
            publishedAt: it.publishedAt || '',
          },
        })
        srcAdded++
      }
      perSource.push({ source: src.sourceName, ok: true, found: items.length, added: srcAdded })
      added += srcAdded
    } catch (e) {
      perSource.push({ source: src.sourceName, ok: false, error: String(e.message || e) })
    }
  }
  console.log(`[daily] fetchNews(${trigger}): +${added} 条`)
  return { today, perSource, added, trigger }
}

// ---------- 任务 2：生成每日三选 ----------
export function buildPickPayload(dateInput) {
  const day = typeof dateInput === 'string' ? dateInput.slice(0, 10) : ymd(dateInput)
  const d = new Date(day + 'T12:00:00')
  // dailyPicks / dailyBoard 与前端同源算法，输出结构完全一致
  return { ...dailyPicks(d), board: dailyBoard(d) }
}

export async function genPicks({ trigger = 'job', dateInput } = {}) {
  const payload = buildPickPayload(dateInput)
  // 候选队列只保留在服务端快照中，公开的每日三选和任务记录只带首批。
  let board
  try {
    board = await boardWithDiscoveries(payload.date, { keepReserve: true })
    board.foodVersion = FOOD_VERSION
  } catch (e) {
    console.error('[daily] 新发现注入失败，回退静态清单:', e.message)
    board = dailyBoard(payload.date, { keepReserve: true })
  }
  payload.board = boardBatch(board)
  const date = payload.date
  // 防护：日期非法（如上游时钟异常）绝不能污染推荐表
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new Error(`genPicks 得到非法日期: ${date}`)
  }
  const data = {
    date,
    payload: JSON.stringify(payload),
    board: JSON.stringify(board),
    checks: JSON.stringify(payload.checks || []),
    generatedBy: trigger,
  }
  await prisma.dailyPickRecord.upsert({
    where: { date },
    update: { ...data, updatedAt: new Date() },
    create: data,
  })
  console.log(`[daily] genPicks(${trigger}): ${date} → ${payload.picks.scenic?.name} / ${payload.picks.food?.name} / ${payload.picks.route?.name}`)
  return payload
}

// ---------- 总任务与调度 ----------

export async function runDailyJob({ trigger = 'job' } = {}) {
  await cleanExpired(prisma)
  const run = await prisma.jobRun.create({
    data: { name: 'daily-refresh', ok: false, detail: JSON.stringify({ trigger, sources: SOURCES.length }) },
  })
  const steps = {}
  let ok = true
  if (process.env.DISCOVERY_AUTO !== '0' || trigger === 'admin') {
    try {
      steps.directory = await refreshDirectory({ db: prisma, trigger })
      if (steps.directory.ok === false) ok = false
    } catch {
      steps.directory = { error: '公开餐饮名录暂时无法同步' }
      ok = false
    }
  }
  try {
    steps.news = await fetchNews({ trigger })
  } catch (e) {
    ok = false
    steps.news = { error: String(e.message || e) }
  }
  try {
    steps.picks = await genPicks({ trigger })
  } catch (e) {
    ok = false
    steps.picks = { error: String(e.message || e) }
  }
  await prisma.jobRun.update({
    where: { id: run.id },
    data: { ok, finishedAt: new Date(), detail: JSON.stringify({ trigger, ...steps }) },
  })
  return { ok, steps }
}

/** 启动兜底：当日推荐缺失时立即生成（离线/抓取失败也照样有推荐） */
let generating
export async function ensureToday() {
  const today = ymd()
  const record = await prisma.dailyPickRecord.findUnique({ where: { date: today } })
  if (record?.board) {
    try { if (JSON.parse(record.board).foodVersion === FOOD_VERSION) return record } catch { /* 重建旧版清单 */ }
  }
  if (!generating) {
    generating = genPicks({ trigger: 'boot', dateInput: today }).finally(() => { generating = null })
  }
  await generating
  return prisma.dailyPickRecord.findUnique({ where: { date: today } })
}

let clockStarted = false
let lastDay = ''

function pastRefreshTime(now) {
  const local = new Date(+now + 8 * 3600000)
  return local.getUTCHours() * 60 + local.getUTCMinutes() >= 390
}

// 新安装无需等到第二天。同步在后台进行，外部来源不可用时首页仍可打开。
export async function seedDirectory({ now = new Date(), read } = {}) {
  if (process.env.DISCOVERY_AUTO === '0') return
  const previous = await prisma.jobRun.findFirst({ where: { name: 'food-directory', ok: true }, select: { id: true } })
  if (previous) return
  const trigger = pastRefreshTime(now) ? 'clock' : 'initial'
  const report = await refreshDirectory({ db: prisma, trigger, read, today: ymd(now) })
  if (report.added) await genPicks({ trigger: 'directory' })
  return report
}

/** 每天 06:30 触发当日任务；每分钟看表，当天只触发一次 */
export function startDailyClock() {
  if (clockStarted) return
  clockStarted = true
  startDiscoverClock()
  seedDirectory().catch(() => console.error('[daily] 首次同步餐饮名录失败，保留现有清单'))
  setInterval(() => {
    const now = new Date()
    const day = ymd(now)
    if (pastRefreshTime(now) && lastDay !== day) {
      lastDay = day
      runDailyJob({ trigger: 'clock' }).catch((e) => console.error('[daily] clock job failed:', e))
    }
  }, 60 * 1000)
}

/** 管理端状态：最近任务 + 今日推荐 + 最新动态数 */
export async function dailyStatus() {
  const [runs, today, newsCount] = await Promise.all([
    prisma.jobRun.findMany({ where: { name: 'daily-refresh' }, orderBy: { startedAt: 'desc' }, take: 5 }),
    prisma.dailyPickRecord.findUnique({ where: { date: ymd(new Date()) } }),
    prisma.dailyNews.count(),
  ])
  return {
    sources: SOURCES.map((s) => ({ name: s.sourceName, url: s.url, domain: s.domain })),
    runs: runs.map((r) => ({
      id: r.id, ok: r.ok, startedAt: r.startedAt, finishedAt: r.finishedAt,
      detail: (() => { try { return JSON.parse(r.detail) } catch { return r.detail } })(),
    })),
    todayPick: today ? { date: today.date, generatedBy: today.generatedBy, updatedAt: today.updatedAt } : null,
    newsCount,
  }
}

export { prisma }
