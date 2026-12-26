import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'
import { DAILY_SHOPS } from './jobs/daily-picks.bundled.mjs'
import { chinaDay as leshanDay } from './jobs/discovery-source.mjs'
export { leshanDay }

const DAY = 86_400_000
const WEEK = DAY * 7
const counties = new Set([
  'shizhong', 'shawan', 'wutongqiao', 'jinkouhe', 'qianwei', 'jingyan',
  'jiajiang', 'muchuan', 'ebian', 'mabian', 'emeishan',
])

export function validDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(value)
  return !Number.isNaN(+date) && date.toISOString().slice(0, 10) === value
}

// 从已发布的清单读最近六天，不把仅仅预览过的未来推荐记成曝光。
export async function recentBoards(db, day) {
  const start = new Date(Date.parse(day) - DAY * 6).toISOString().slice(0, 10)
  const rows = await db.dailyPickRecord.findMany({
    where: { date: { gte: start, lt: day } }, orderBy: { date: 'desc' },
    select: { board: true },
  })
  return rows.map(({ board }) => {
    try { return JSON.parse(board).shops.map((s) => s.key) } catch { return [] }
  })
}

export async function trendCounts(db, now = new Date()) {
  const counts = await db.foodInterest.groupBy({
    by: ['shopKey'], where: { createdAt: { gt: new Date(+now - WEEK), lte: now } },
    _count: { _all: true },
  })
  return Object.fromEntries(counts.map((r) => [r.shopKey, r._count._all]))
}

export function validVisitor(visitor) {
  return typeof visitor === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitor)
}

// 每店独立摘要防止跨门店串联。复点不延长窗口，复合主键处理并发点击。
export async function recordInterest(db, shopKey, visitor, now = new Date()) {
  const visitorHash = createHash('sha256').update(shopKey + ':' + visitor.toLowerCase()).digest('hex')
  const cutoff = new Date(+now - WEEK)
  return db.$transaction(async (tx) => {
    await tx.foodInterest.deleteMany({ where: { shopKey, createdAt: { lte: cutoff } } })
    await tx.foodInterest.upsert({
      where: { shopKey_visitorHash: { shopKey, visitorHash } },
      create: { shopKey, visitorHash, createdAt: now }, update: {},
    })
    return tx.foodInterest.count({ where: { shopKey, createdAt: { gt: cutoff } } })
  })
}

export const cleanExpired = (db, now = new Date()) =>
  db.foodInterest.deleteMany({ where: { createdAt: { lte: new Date(+now - WEEK) } } })

// 只接收受支持的外链路径，去掉分享跟踪参数。服务端绝不去访问这些分享链接。
const platforms = [
  ['小红书', /^(?:www\.)?xiaohongshu\.com$/, /^\/(?:explore|discovery\/item)\/[a-z0-9]+\/?$/i],
  ['小红书', /^xhslink\.com$/, /^\/(?:[a-z]\/)?[\w-]+\/?$/i],
  ['抖音', /^(?:www\.)?douyin\.com$/, /^\/(?:video|note)\/\d+\/?$/],
  ['抖音', /^v\.douyin\.com$/, /^\/[\w-]+\/?$/],
]
const norm = (s) => s.replace(/[\s（）()·、，,。.：:；;"'“”‘’]/g, '').toLowerCase()

export function foodLead(body, today = leshanDay()) {
  const field = (key) => typeof body?.[key] === 'string' ? body[key].trim() : ''
  const name = field('name')
  const county = field('county')
  const area = field('area')
  const category = field('category')
  const publishedAt = field('publishedAt')
  if (!counties.has(county) || name.length < 2 || name.length > 32 || !norm(name)
    || area.length < 3 || area.length > 60 || !norm(area) || !norm(category) || category.length > 20
    || [name, area, category].some((s) => /\d{8,}|https?:|@|[\r\n]/i.test(s))) {
    return { error: '请填乐山具体店名、区县、地址和餐饮品类' }
  }
  if (publishedAt && (!validDay(publishedAt) || publishedAt > today || Date.parse(today) - Date.parse(publishedAt) >= 180 * DAY)) {
    return { error: '请使用过去 180 天内的发布日，未知可留空' }
  }
  const raw = field('source')
  let url
  try { url = new URL(raw) } catch { return { error: '请只粘贴探店链接' } }
  const platform = platforms.find(([, host, path]) => host.test(url.hostname) && path.test(url.pathname))
  if (!platform || raw.length > 2048 || url.pathname.length > 160 || url.protocol !== 'https:' || url.port || url.username || url.password) {
    return { error: '仅支持小红书、抖音的 HTTPS 作品链接或分享短链' }
  }
  return { data: {
    name, county, area, category, kind: '吃', publishedAt, status: 'pending',
    source: url.origin + url.pathname, sourceDomain: url.hostname,
    sourceName: platform[0] + ' · 社区探店线索', fingerprint: norm(name) + '|' + norm(area),
  } }
}

export const amapEnabled = () => !!process.env.AMAP_WEB_KEY?.trim()
const clean = (s) => typeof s === 'string' ? norm(s) : ''
function positive(raw, max) {
  if (!['number', 'string'].includes(typeof raw)) return null
  const value = Number(raw)
  return value > 0 && value <= max ? value : null
}

// 检索时保留街道，去掉括号内的分店标记。门牌留到结果核对，避免连锁店挤满第一页。
const withoutBranch = (name) => name.trim().replace(/[（(][^()（）]{1,24}店[）)]$/u, '')
const locations = (shop) => String(shop.area || '').split(/[／/]/).map((area) =>
  clean(area).replace(/^(?:四川省)?(?:乐山市)?/, '').replace(shop.countyName || '', ''),
).filter((area) => area.length >= 3)

function searchTerms(shop) {
  const name = withoutBranch(shop.name)
  const street = (locations(shop)[0] || '').split(/\d+号/)[0]
  return (street && !name.includes(street) ? name + ' ' + street : name).slice(0, 80)
}

// 只有街道与门牌都能核对时才允许品牌简称。例如「某某面馆」与「某某面」。
function brand(name, category) {
  let value = clean(withoutBranch(name)).replace(/(?:乐山)?(?:老店|总店|分店)$/, '')
  if (category === '甜品') value = value.replace(/的冰$/, '')
  if (category === '面馆') return value.replace(/面馆$/, '面')
  if (category && value.endsWith(category) && value.length >= category.length + 3) {
    return value.slice(0, -category.length)
  }
  return value
}

function sameLocation(shop, poi) {
  const address = clean(poi.address).replace(/^(?:四川省)?(?:乐山市)?/, '').replace(poi.adname, '')
  const fullName = clean(shop.name) === clean(poi.name)
  const shortName = clean(withoutBranch(shop.name)) === clean(withoutBranch(poi.name))
  // 门牌一致时允许高德在完整店名后另加以间隔号分隔的宣传语。
  const baseName = clean(withoutBranch(shop.name))
  const extended = baseName.length >= 5 && baseName.endsWith(shop.meta) &&
    (withoutBranch(poi.name).split(/[·•]/).length > 1 &&
      clean(withoutBranch(poi.name).replace(/[·•][^·•]+$/, '')) === baseName)
  const localBrand = brand(shop.name, shop.meta)
  const sameBrand = localBrand.length >= 2 && localBrand === brand(poi.name, shop.meta)
  return locations(shop).some((area) => {
    const door = area.match(/^(.+?\d+号)(?:[-—－附](\d+))?$/)
    if (!door) {
      // 仅有街名时不采用简称，也不在两家同名分店之间猜测。
      return (fullName || shortName) && (address === area || address.startsWith(area) || poi.name.includes(area + '店'))
    }
    const offset = address.indexOf(door[1])
    if (offset < 0) return false
    const prefix = address.slice(0, offset)
    if (prefix && !/(街道|镇|乡|县|区)$/.test(prefix)) return false
    const unit = address.slice(offset + door[1].length).match(/^[-—－附](\d+)/)?.[1]
    if (unit && unit !== door[2]) return false
    return fullName || shortName || sameBrand || extended
  })
}

// 同区县且名称、街道门牌能唯一匹配才展示，防止同名分店串店。
export function matchBusiness(shop, pois) {
  if (!Array.isArray(pois) || !clean(shop.name)) return null
  const matches = pois.filter((p) => {
    if (p?.cityname !== '乐山市' || !p.adname || (shop.countyName !== '乐山' && p.adname !== shop.countyName)) return false
    if (!clean(p.name) || !clean(p.address)) return false
    if (p.typecode && !String(p.typecode).split('|').some((type) => type.startsWith('05'))) return false
    return sameLocation(shop, p)
  })
  if (matches.length !== 1) return null
  return businessInfo(matches[0].business)
}

export function businessInfo(data) {
  const info = data || {}
  const rating = positive(info.rating, 5)
  const cost = positive(info.cost, 100000)
  const hours = typeof info.opentime_today === 'string' ? info.opentime_today.trim().slice(0, 120) : ''
  return (rating || cost || hours) ? { rating, cost, hours } : null
}

// 高德按来源 IP 限制每秒请求量。给同一进程内的所有批次错开请求，排队时间不占网络超时。
let nextPlaceAt = 0
export async function placeRequest(url, signal, timeoutMs = 2500) {
  signal?.throwIfAborted()
  const now = Date.now()
  const start = Math.max(now, nextPlaceAt)
  nextPlaceAt = start + 400
  if (start > now) await delay(start - now, undefined, { signal })
  const timeout = AbortSignal.timeout(timeoutMs)
  return fetch(url, { redirect: 'error', signal: signal && AbortSignal.any ? AbortSignal.any([signal, timeout]) : timeout })
}

// 仅对当日清单按需查询。调用方不能控制搜索词、城市或目的地址。返回值不写入数据库。
export async function lookupBusiness(shops, key, request = placeRequest, signal) {
  if (!key) return {}
  const result = {}
  for (const shop of shops.slice(0, DAILY_SHOPS)) {
    if (signal?.aborted) break
    const url = new URL('https://restapi.amap.com/v5/place/text')
    url.search = new URLSearchParams({
      key, keywords: searchTerms(shop), region: '乐山市', city_limit: 'true',
      show_fields: 'business', page_size: '10',
    })
    try {
      const response = await request(url, signal)
      if (!response.ok) {
        if (response.status >= 500) continue
        break
      }
      const data = await response.json()
      if (String(data.status) !== '1') {
        const code = /^\d{5}$/.test(data.infocode) ? data.infocode : 'unknown'
        console.warn('[food] 高德地点查询失败，错误码', code)
        break
      }
      const match = matchBusiness(shop, data.pois)
      if (match) result[shop.key] = match
    } catch {
      // 不记录含凭据的 URL。上游失败时保留已匹配结果。
      continue
    }
  }
  return result
}

// 单进程、按来源的短时限流；不持久化网络标识。另设全局上限保护外部接口配额。
export function limiter(max, duration, globalMax = Infinity) {
  const visits = new Map()
  let total = 0
  let until = 0
  return (req, res, next) => {
    const now = Date.now()
    if (now >= until) {
      visits.clear()
      total = 0
      until = now + duration
    }
    const count = visits.get(req.ip) || 0
    if (count >= max || total >= globalMax) return res.status(429).json({ error: '操作频繁，请稍后再试' })
    visits.set(req.ip, count + 1)
    total++
    next()
  }
}
