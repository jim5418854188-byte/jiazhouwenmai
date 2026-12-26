// 今日乐山清单。服务端通过 scripts/sync-server-daily.mjs 与前端共用同一份算法。
// 景点按季节选取，餐饮按乐山自然日轮换。外部发现、意向和历史展示记录均为可选输入。
import scenicList from '../data/scenic.json'
import planSpots from '../data/plan-spots.json'
import foodsList from '../data/foods.json'
import counties from '../data/counties.json'
import { getHours, windowOf, seasonFitOf } from './hours'
import { seasonByMonth, seasonMeta } from './season'

const SCENIC = Array.isArray(scenicList) ? scenicList : []
const SPOTS = Array.isArray(planSpots) ? planSpots : []
const FOODS = Array.isArray(foodsList) ? foodsList : []
const pad = (n) => String(n).padStart(2, '0')
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const seedOf = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()

const DAY = 86400000
// Date / 带时区的时间戳是瞬时值；无时区的日期和时间来自乐山本地日历。
function leshanDay(value) {
  if (typeof value === 'string' && /^\d{4}-\d\d-\d\d(?:$|T)/.test(value) && !/(Z|[+-]\d\d:?\d\d)$/i.test(value)) {
    const day = value.slice(0, 10)
    const time = Date.parse(day)
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === day ? day : ''
  }
  const time = value ? new Date(value).getTime() : NaN
  return Number.isFinite(time) ? new Date(time + 8 * 3600000).toISOString().slice(0, 10) : ''
}

const normalizeKey = (s) => String(s || '').normalize('NFKC').replace(/[\s\p{P}]/gu, '').toLowerCase()
const identity = (x) => `${normalizeKey(x.name)}|${normalizeKey(x.area)}`
function isWebLink(url) {
  try { return /^https?:$/.test(new URL(url).protocol) } catch { return false }
}

/** mulberry32：同种子同序列 */
function rng(seed) {
  let a = seed >>> 0
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const countyName = (id) => counties.find((c) => c.id === id)?.name || '乐山'
export const restaurantCounties = Object.fromEntries(counties.map((c) => [c.name, c.id]))

// 站内编辑整理的地域代表品类，独立于用户意向统计。
const CORE_SCENIC = new Set([
  'leshan-buddha', 'emeishan', 'suji', 'dongfang', 'lvxin', 'shuifo', 'wumu-bowuguan',
])
const CORE_CATEGORY = ['钵钵鸡', '跷脚牛肉', '甜皮鸭', '豆腐脑', '烧麦', '冰粉', '蛋烘糕', '叶儿粑']

const isCore = (x) => CORE_CATEGORY.some((k) => x.meta.includes(k))

// 仅使用能对应到同一品类的配图。没有匹配时，用餐具插画，避免误配其他菜品。
const FOOD_IDS = {
  钵钵鸡: 'bobo', 甜皮鸭: 'tianpi', 跷脚牛肉: 'qiaojiao', 豆腐脑: 'doufunao',
  叶儿粑: 'yeba', 抄手: 'mabian-chaoshou', 麻辣烫: 'niuhua', 西坝豆腐: 'xiba',
}
export function illustration(category) {
  const item = FOODS.find((f) => f.id === FOOD_IDS[category])
  return {
    image: item?.image || '/images/food-placeholder.svg',
    imageNote: item?.image ? '品类示意图，非该店实拍' : '餐饮示意图，非该店实拍',
    imageAdopted: false,
  }
}

// 菜名须在具体店铺的名称或带出处的介绍中出现，不能从同类店推断。
const DISHES = [
  '三牛蛋烘糕', '三鲜冰粉', '纸皮纯肉烧麦', '肥肠豆腐脑', '泡椒蹄花面', '红汤面',
  '脆臊血旺', '桂下雪花冰', '黑豆花', '藿香味软烧鱼', '手工粗粮凉糕', '原汤抄手',
  '翻砂红糖凉糕', '花式冰粉', '红糖饼', '豆腐干', '泡粑', '油炸串串', ...CORE_CATEGORY,
]
const dishOf = (x) => DISHES.find((dish) => x.name.includes(dish) || x.desc?.includes(dish)) || ''

function verifiedHours(id, date) {
  const entry = getHours('planSpot', id)
  if (!entry?.verified) return ''
  if (entry.closedDays?.includes(date.getDay() || 7)) return '今日休息'
  const { open, close } = windowOf(entry, date)
  return open && close ? `${open}–${close}` : ''
}

/** 打卡池：scenic 真实图 + 逛/拍里能映射到 scenic 的点位 */
function spotPool(date) {
  const out = []
  for (const s of SCENIC) {
    if (!s.image || !s.source) continue
    const fit = seasonFitOf('scenic', s.id, date)
    if (fit.fit === 'off') continue // 错季不推（冬季不推赏花点）
    out.push({
      key: `scenic:${s.id}`,
      type: 'scenic', id: s.id, name: s.name,
      county: s.county, countyName: countyName(s.county),
      meta: s.category || '景区', area: s.area || '',
      image: s.image, imageNote: s.imageNote || '',
      desc: s.highlight || s.desc || '',
      source: s.source, sourceName: s.sourceName || '',
      href: `/spot/scenic/${s.id}`,
      seasonNote: fit.fit === 'good' && fit.blooming?.length
        ? `当季：${fit.blooming.map((b) => b.flower).join('、')}` : '',
    })
  }
  return out
}

function shopPool(date) {
  return SPOTS.filter((x) =>
    x.kind === '吃' && ['official', 'media'].includes(x.tier)
    && x.name && x.area && isWebLink(x.source) && x.desc,
  ).map((x) => ({
    key: `planSpot:${x.id}`,
    type: 'planSpot', id: x.id, name: x.name,
    county: x.county, countyName: countyName(x.county),
    meta: x.category || '本地餐饮', area: x.area,
    budget: x.budget ? `人均约 ¥${x.budget}（估算）` : '人均以现场为准',
    ...illustration(x.category),
    desc: x.desc, dish: dishOf(x), hours: verifiedHours(x.id, date),
    openHint: x.openHint || '',
    source: x.source, sourceName: x.sourceName || '',
    href: `/spot/planSpot/${x.id}`, fresh: false,
  })).filter((x) => x.hours !== '今日休息')
}

// 调用方只传已通过审核的记录。如包含状态，仍须逐条校验。
// 收录日按审核时间计算，旧记录回退到发现时间；报道有效期另算，重新审核不能延长旧报道。
function discoveryPool(list, today) {
  const age = (value) => (today - Date.parse(leshanDay(value))) / DAY
  const out = []
  for (const x of Array.isArray(list) ? list : []) {
    if (!x?.id || x.kind !== '吃' || (x.status && x.status !== 'passed')) continue
    if (!normalizeKey(x.name) || !normalizeKey(x.area) || !isWebLink(x.source)) continue
    const days = age(x.reviewedAt || x.discoveredAt)
    const articleAge = age(x.publishedAt || x.discoveredAt || x.reviewedAt)
    if (!(days >= 0 && days < 180 && articleAge >= 0 && articleAge < 180)) continue
    if (x.discoveredAt && !(age(x.discoveredAt) >= 0)) continue
    const adopted = x.imageApproved === true && isWebLink(x.imageUrl) && !!x.imageNote?.trim()
    out.push({
      key: `discovery:${x.id}`, type: 'discovery', id: x.id, name: x.name,
      county: x.county || '', countyName: countyName(x.county),
      meta: x.category || '本地餐饮', area: x.area, budget: '人均以现场为准',
      ...(adopted
        ? { image: x.imageUrl, imageNote: x.imageNote, imageAdopted: true }
        : illustration(x.category)),
      desc: x.desc || '', dish: dishOf(x), hours: '', openHint: '',
      source: x.source, sourceName: x.sourceName || new URL(x.source).hostname,
      href: x.source, fresh: days < 7, reviewedAt: x.reviewedAt || '',
      discoveredAt: x.discoveredAt || '', publishedAt: x.publishedAt || '',
    })
  }
  return out.sort((a, b) => age(a.reviewedAt || a.discoveredAt) - age(b.reviewedAt || b.discoveredAt)
    || a.key.localeCompare(b.key, 'en'))
}

// 公开餐饮指南是地址名录，与按审核日计算的新闻线索分开。保留原年份，不标成新开业。
function directoryPool(list, date) {
  const items = []
  for (const row of Array.isArray(list) ? list : []) {
    if (row?.status !== 'listed' || row.kind !== '吃' || !row.name || !row.area || !row.id) continue
    if (!/^https:\/\/(?:www\.henglvwang\.cn\/information\/zuixinyaowen\/20\d\d\/\d{4}\/\d+\.html|rmt\.leshan\.cn\/html\/a1100\/2025\/11\/14\/1989155856939991042_share\.html)$/.test(row.source)) continue
    const day = leshanDay(row.publishedAt)
    if (!day || day > date || !row.county || !Object.values(restaurantCounties).includes(row.county)) continue
    const category = row.category || '本地餐饮'
    items.push({
      key: 'discovery:' + row.id, type: 'directory', id: row.id, name: row.name, area: row.area,
      county: row.county, countyName: countyName(row.county), meta: category, ...illustration(category),
      budget: '', hours: '', dish: dishOf(row), fresh: false,
      desc: day.slice(0, 4) + ' 年' + row.sourceName + '美食指南收录，出发前请确认营业情况。',
      source: row.source, sourceName: row.sourceName, href: row.source, publishedAt: day,
    })
  }
  return items
}

// 同名同地址仅保留一张卡。沿用站内详情和店铺标识，合并最新审核出处、采纳配图和历史别名。
function mergeShops(base, discoveries, trends) {
  const byShop = new Map(base.map((x) => [identity(x), x]))
  for (const item of discoveries) {
    const key = identity(item)
    const shop = byShop.get(key)
    if (!shop) {
      byShop.set(key, item)
      continue
    }
    shop.aliases ??= []
    shop.aliases.push(item.key)
    if (item.type === 'directory' || shop.type === 'discovery' || shop.aliases.length > 1) continue
    for (const field of ['source', 'sourceName', 'fresh', 'reviewedAt', 'discoveredAt', 'publishedAt']) {
      shop[field] = item[field]
    }
    if (item.imageAdopted) {
      shop.image = item.image
      shop.imageNote = item.imageNote
      shop.imageAdopted = true
    }
  }
  return [...byShop.values()].map((shop) => ({ ...shop, trendCount: interestCount(shop, trends) }))
}
const shopKeys = (shop) => [shop.key, ...(shop.aliases || [])]
// 多个旧标识的用户可能重合，避免把同一人的意向相加。
const interestCount = (shop, trends) => Math.max(0, ...shopKeys(shop).map((key) =>
  Number.isSafeInteger(trends?.[key]) ? trends[key] : 0))

const shuffled = (list, random) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** 尽量挑不同区县、不同品类，避免一天全推市中区同一条街 */
function diversify(pool, n, random, field) {
  const sorted = shuffled(pool, random)
  const out = []
  const used = new Set()
  for (const x of sorted) {
    const k = x[field]
    if (used.has(k)) continue
    out.push(x)
    used.add(k)
    if (out.length >= n) break
  }
  if (out.length < n) {
    for (const x of sorted) {
      if (out.some((y) => y.key === x.key)) continue
      out.push(x)
      if (out.length >= n) break
    }
  }
  return out
}

/** 分层抽保底：核心池先取 guaranteed 个（字段不重复），再从全池补足到 n */
function layeredPick(pool, corePool, n, guaranteed, random, field) {
  const picked = diversify(corePool, guaranteed, random, field)
  const usedKey = new Set(picked.map((x) => x.key))
  const usedField = new Set(picked.map((x) => x[field]))
  for (const x of shuffled(pool, random)) {
    if (picked.length >= n) break
    if (usedKey.has(x.key) || usedField.has(x[field])) continue
    picked.push(x)
    usedKey.add(x.key)
    usedField.add(x[field])
  }
  return picked
}

export const DAILY_SHOPS = 8
// 36 家常设小店按品类分成 4 组，每组取相距半圈的两家。
// 每天向前走一格，同店间隔 4 或 5 天；按绝对日数轮换，跨月跨年不重置。
function rotation(pool, day) {
  const grouped = new Map()
  for (const x of pool) {
    if (!grouped.has(x.meta)) grouped.set(x.meta, [])
    grouped.get(x.meta).push(x)
  }
  const groups = [...grouped.values()].sort((a, b) =>
    Number(isCore(b[0])) - Number(isCore(a[0])) || b.length - a.length)
  const lanes = Array.from({ length: DAILY_SHOPS / 2 }, () => [])
  const size = Math.ceil(pool.length / lanes.length)
  for (const [i, group] of groups.entries()) {
    const lane = lanes.find((a) => a.length + group.length <= size)
    // 同品类连续放置，让相隔半圈的两家尽量是不同口味。
    const items = shuffled(group, rng(1301 + i))
    if (lane) lane.push(...items)
    else for (const item of items) lanes.find((a) => a.length < size).push(item)
  }
  const first = [], second = []
  for (const [i, lane] of lanes.entries()) {
    if (lane.length === 0) continue
    const index = ((day + i) % lane.length + lane.length) % lane.length
    first.push(lane[index])
    if (lane.length > 1) second.push(lane[(index + Math.floor(lane.length / 2)) % lane.length])
  }
  const lineup = [...first, ...second]
  const backup = shuffled(pool.filter((x) => !lineup.includes(x)), rng(day))
  return [...lineup, ...backup]
}

const TREND_THRESHOLD = 3
function selectShops(pool, day, recent) {
  const history = new Map()
  if (Array.isArray(recent)) {
    recent.slice(0, 6).forEach((keys, i) => {
      if (Array.isArray(keys)) for (const key of keys) if (!history.has(key)) history.set(key, i + 1)
    })
  }
  const age = (x) => Math.min(...shopKeys(x).map((key) => history.get(key) || 7))
  const order = rotation(pool, day).sort((a, b) => age(b) - age(a))
  const picks = []
  const unused = (x) => age(x) === 7 && !picks.includes(x)
  const popular = order.filter((x) => unused(x) && x.trendCount >= TREND_THRESHOLD)
    .sort((a, b) => b.trendCount - a.trendCount)[0]
  if (popular) picks.push(popular)
  const fresh = order.find((x) => unused(x) && x.fresh)
  if (fresh) picks.push(fresh)

  // 首批仍按历史曝光、人气与审核时间选取，其余店保留下来供换批。
  const queue = [...picks, ...order.filter((x) => !picks.includes(x))]
  const first = queue.splice(0, DAILY_SHOPS)
  const rest = []
  while (queue.length) {
    const types = new Set()
    for (let i = 0; i < DAILY_SHOPS && queue.length; i++) {
      const index = queue.findIndex((s) => !types.has(s.meta))
      const [shop] = queue.splice(Math.max(0, index), 1)
      types.add(shop.meta)
      rest.push(shop)
    }
  }
  return [...first, ...rest]
}

function explain(shops) {
  const mark = (badge, test) => {
    const shop = shops.find((s) => !s.badge && test(s))
    if (shop) shop.badge = badge
  }
  const peak = Math.max(TREND_THRESHOLD, ...shops.map((s) => s.trendCount))
  mark('站内人气', (s) => s.trendCount === peak)
  mark('本周新收录', (s) => s.fresh)
  mark('嘉州老味', (s) => /老字号|百年老店|[二三四五六七八九]十多?年|1[89]\d\d\s*年/.test(s.name + s.desc))
  mark('地方招牌', isCore)
  mark('实惠之选', (s) => /¥(?:[1-9]|1\d|20)（估算）/.test(s.budget))
  for (const shop of shops) {
    shop.badge ||= shop.meta
    const text = shop.desc.trim().split(/[。！？]/)[0]
    shop.reason = text.length > 38 ? text.slice(0, 37) + '…' : text || `${shop.area}的${shop.meta}`
  }
}

export function dailyBoard(dateInput = new Date(), extra = {}) {
  const key = leshanDay(dateInput)
  if (!key) throw new RangeError('清单日期无效')
  const date = new Date(`${key}T12:00:00`)
  const seed = seedOf(date)
  const spotAll = spotPool(date)
  const spotCore = spotAll.filter((x) => CORE_SCENIC.has(x.id))
  const spots = layeredPick(spotAll, spotCore, 3, 1, rng(seed + 101), 'county')
  const today = Date.parse(key)
  const discoveries = discoveryPool(extra.discovered, today)
  const pool = mergeShops(shopPool(date), [...discoveries, ...directoryPool(extra.directory, key)], extra.trends)
  const queue = selectShops(pool, today / DAY, extra.recent)
  const season = seasonByMonth(date)
  const base = {
    date: dateKey(date),
    weekday: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()],
    season, seasonName: seasonMeta(season)?.name || '',
    spots, shops: queue.slice(0, DAILY_SHOPS), reserve: queue.slice(DAILY_SHOPS),
    freshCount: pool.filter((x) => x.fresh).length,
    directoryCount: pool.filter((x) => x.type === 'directory').length,
  }
  // 服务端只在生成当天快照时保留候选队列，访客接口只返回当前批。
  if (extra.keepReserve) return base
  return boardBatch(base, extra.batch)
}

// 从同一份当日快照连续取店。36 家时，前 4 批 32 家不重复，第 5 批先取剩下的 4 家。
// 每轮看完后只在相邻的 5 个位置内重新组合，同一店最少相隔 36 - 4 = 32 个位置。
function batchShops(queue, batch, date) {
  const size = queue.length
  if (size <= DAILY_SHOPS) return queue
  const start = batch * DAILY_SHOPS
  const width = Math.max(1, Math.min(5, size - 2 * DAILY_SHOPS + 1))
  const result = []
  for (let pos = start; pos < start + DAILY_SHOPS;) {
    const round = Math.floor(pos / size)
    const offset = pos % size
    const from = offset - offset % width
    const group = queue.slice(from, from + width)
    const order = round ? shuffled(group, rng(Date.parse(date) / DAY + round * 997 + from)) : group
    const part = order.slice(offset - from, offset - from + DAILY_SHOPS - result.length)
    result.push(...part)
    pos += part.length
  }
  return result
}

export function boardBatch({ reserve = [], ...base }, batch = 0, trends) {
  if (!Number.isSafeInteger(batch) || batch < 0 || batch > 999999) throw new RangeError('清单批次无效')
  const { spots } = base
  const pool = [...base.shops, ...reserve]
  const selected = batchShops(pool, batch, base.date)
  if (batch > 0 && pool.length > DAILY_SHOPS) {
    // 优先把上一批没出现的口味放在前面。跨轮换批时，先展示本轮剩下的店。
    const previous = new Set(batchShops(pool, batch - 1, base.date).map((s) => s.meta))
    const left = pool.length - (batch * DAILY_SHOPS) % pool.length
    const current = selected.splice(0, left)
    current.sort((a, b) => Number(previous.has(a.meta)) - Number(previous.has(b.meta)))
    selected.unshift(...current)
  }
  const shops = selected.map((shop) => ({
    ...shop, badge: '', trendCount: trends ? interestCount(shop, trends) : shop.trendCount,
  }))
  explain(shops)
  const checks = [
    { label: '出处齐全', ok: [...spots, ...shops].every((x) => isWebLink(x.source)) },
    { label: '配图标注合规', ok: shops.every((x) => x.imageAdopted
      ? isWebLink(x.image) && !!x.imageNote : /示意|非该店实拍/.test(x.imageNote)) },
    { label: '打卡地不重复', ok: new Set(spots.map((x) => x.id)).size === spots.length },
    { label: '小店不重复', ok: new Set(shops.map(identity)).size === shops.length },
    { label: '新发现已审核', ok: shops.every((x) => !x.fresh || !!(x.sourceName && (x.reviewedAt || x.discoveredAt))) },
  ]

  return { ...base, shops, checks, batch, poolSize: pool.length }
}

/** 明日预告仅用于本地清单，实时意向和审核结果以明天的服务端数据为准。 */
export function tomorrowBoardHint(dateInput = new Date()) {
  const tomorrow = new Date(Date.parse(leshanDay(dateInput)) + DAY).toISOString().slice(0, 10)
  const b = dailyBoard(tomorrow)
  return [b.spots[0]?.name, b.shops[0]?.name].filter(Boolean).join(' · ')
}
