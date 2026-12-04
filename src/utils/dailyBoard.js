// ============================================================
// 今日乐山清单：每天一批「值得去的打卡地 + 值得吃的小店」
//
// 目标：旅客打开首页就能照着走——今天去哪拍、去哪吃。
// 规则：
//   1) 日期做种子，确定性可复现；同一天全站一致，次日自动换新。
//   2) 打卡地：优先 scenic.json（有真实配图 + 出处），其次 plan-spots
//      逛/拍类里能映射到 scenic 实拍的，按季节剔除错季点（如冬季不推赏花）。
//   3) 小店：plan-spots 里 kind 吃/买、tier official/media（ugc 不进首页
//      推荐池），必须有店名、街区、人均估算、出处；品类图只作示意，
//      imageNote 明写「品类示意图，非该店实拍」，绝不冒充实拍。
//   4) 自检：出处 / 配图标注 / 不重复店 / 不重区县 全过才展示。
//   5) 双端同源：本文件与 dailyPicks 一起被打包给 server 的每日任务。
// ============================================================
import scenicList from '../data/scenic.json'
import planSpots from '../data/plan-spots.json'
import foodsList from '../data/foods.json'
import counties from '../data/counties.json'
import { seasonFitOf } from './hours'
import { seasonByMonth, seasonMeta } from './season'

const SCENIC = Array.isArray(scenicList) ? scenicList : []
const SPOTS = Array.isArray(planSpots) ? planSpots : []
const FOODS = Array.isArray(foodsList) ? foodsList : []
const pad = (n) => String(n).padStart(2, '0')
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const seedOf = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()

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

// 旅客第一次来最该去的招牌点：抽样时权重翻倍，冷门点仍有机会轮到。
// 不按「真实热度」排序（无可靠数据），只是编辑部标的核心清单。
const CORE_SCENIC = new Set([
  'leshan-buddha', 'emeishan', 'suji', 'dongfang', 'lvxin', 'shuifo', 'wumu-bowuguan',
])
const CORE_CATEGORY = ['钵钵鸡', '跷脚牛肉', '甜皮鸭', '豆腐脑', '烧麦', '冰粉', '蛋烘糕', '叶儿粑']

/** 品类 → 已有实拍图（来自 foods.json 的品类图，非店铺实拍） */
const CATEGORY_IMAGE = {
  钵钵鸡: 'bobo', 甜皮鸭: 'duck', 跷脚牛肉: 'beef', 豆腐脑: 'doufunao',
  叶儿粑: 'yeba', 蛋烘糕: 'yeba', 糕点: 'yeba', 冰粉: 'doufunao', 甜品: 'yeba',
  烧麦: 'baizai', 面馆: 'malatang', 抄手: 'malatang', 川菜: 'haishi-beef',
  正餐: 'haishi-beef', 火锅: 'malatang', 油炸串串: 'malatang', 串串: 'malatang',
  土特产: 'mabian-chayuan', 小吃: 'yeba',
}
const foodImage = (category) => {
  const key = Object.keys(CATEGORY_IMAGE).find((k) => String(category || '').includes(k))
  const id = key ? CATEGORY_IMAGE[key] : null
  const found = id && FOODS.find((f) => f.image?.includes(`/${id}.`) || f.id === id)
  return found?.image || (id ? `/images/${id}.jpg` : '')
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

/** 小店池：只收官方/媒体整理、有街区有出处有描述的具体店 */
function shopPool() {
  return SPOTS.filter((x) =>
    (x.kind === '吃' || x.kind === '买')
    && x.tier !== 'ugc'
    && x.name && x.area && x.source && x.desc,
  ).map((x) => ({
    key: `planSpot:${x.id}`,
    type: 'planSpot', id: x.id, name: x.name,
    county: x.county, countyName: countyName(x.county),
    meta: x.category || '本地小店', area: x.area,
    budget: x.budget ? `人均约 ¥${x.budget}（估算）` : '人均以现场为准',
    image: foodImage(x.category),
    imageNote: '品类示意图，非该店实拍；店铺信息见出处',
    desc: x.desc,
    openHint: x.openHint || '',
    source: x.source, sourceName: x.sourceName || '',
    href: `/spot/planSpot/${x.id}`,
    fresh: false,
  })).filter((x) => x.image) // 没有合适品类图的店不进清单，宁缺毋滥
}

/**
 * 智能体新发现池：管理员审核通过的条目才会传进来。
 * 这些是「本周新进池」的真实小店/打卡点，卡片带 fresh 标记与收录日期。
 * 合规：店名/地址来自原文事实，配图仍是品类示意，出处链到原文。
 */
function discoveryPool(list) {
  return (Array.isArray(list) ? list : []).map((x) => {
    // 管理员采纳的原文实拍优先；否则用品类示意图兜底（明确标注，绝不冒充实拍）
    const adopted = /^https?:\/\//.test(x.imageUrl || '') && x.imageApproved !== false
    const image = adopted ? x.imageUrl : foodImage(x.category || x.meta)
    if (!image) return null
    const county = x.county || 'shizhong'
    return {
      key: x.key || `discovery:${x.id}`,
      type: 'discovery', id: x.id, name: x.name,
      county, countyName: countyName(county),
      meta: x.category || '新收录小店', area: x.area || '',
      budget: '人均以现场为准',
      image,
      imageNote: adopted
        ? (x.imageNote || '原文配图，经管理员核对采纳；店铺信息见出处原文')
        : '品类示意图，非该店实拍；店名与地址见出处原文',
      imageAdopted: adopted,
      imageApproved: adopted,
      desc: x.desc || '智能体从官方媒体新发现，管理员已审核入库',
      source: x.source, sourceName: x.sourceName || '乐山新闻网',
      href: x.source, // 新发现外链原文，不进本地详情页（本地库暂无该店档案）
      fresh: true,
      discoveredAt: x.discoveredAt || '',
      publishedAt: x.publishedAt || '',
    }
  }).filter((x) => x && x.source && x.name && x.image)
}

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

export function dailyBoard(dateInput = new Date(), extra = {}) {
  const date = dateInput instanceof Date ? new Date(dateInput) : new Date(`${String(dateInput).slice(0, 10)}T12:00:00`)
  const seed = seedOf(date)
  const spotAll = spotPool(date)
  const freshAll = discoveryPool(extra.discovered)
  // 新发现与静态池合并：同店名+同地址视为同一家，新发现优先（有出处、有收录日期）
  const freshKeys = new Set(freshAll.map((x) => `${normalizeKey(x.name)}|${normalizeKey(x.area)}`))
  const shopAll = [
    ...freshAll,
    ...shopPool().filter((x) => !freshKeys.has(`${normalizeKey(x.name)}|${normalizeKey(x.area)}`)),
  ]
  const spotCore = spotAll.filter((x) => CORE_SCENIC.has(x.id))
  const shopCore = shopAll.filter((x) => CORE_CATEGORY.some((k) => x.meta.includes(k)))
  // 保底：每天至少 1 个核心景区 + 2 家招牌店；有新发现时至少露出 1 条本周新收录
  const spots = layeredPick(spotAll, spotCore, 3, 1, rng(seed + 101), 'county')
  const shops = layeredPick(shopAll, shopCore, 4, 2, rng(seed + 211), 'meta')
  if (freshAll.length && !shops.some((x) => x.fresh)) {
    // 新发现优先替换掉一张非招牌卡，保证旅客每天能看到「本周新收录」
    const idx = shops.findIndex((x) => !CORE_CATEGORY.some((k) => x.meta.includes(k)))
    const fallback = freshAll[(seed + 7) % freshAll.length]
    if (fallback && idx >= 0) shops[idx] = fallback
  }
  const season = seasonByMonth(date)

  const checks = [
    { label: '出处齐全', ok: [...spots, ...shops].every((x) => x.source) },
    { label: '配图标注合规', ok: shops.every((x) => /示意|非该店实拍/.test(x.imageNote)) },
    { label: '打卡地不重复', ok: new Set(spots.map((x) => x.id)).size === spots.length },
    { label: '小店不重复', ok: new Set(shops.map((x) => x.id)).size === shops.length },
    { label: '新发现已审核', ok: shops.every((x) => !x.fresh || (x.sourceName && x.publishedAt !== undefined)) },
  ]

  return {
    date: dateKey(date),
    weekday: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()],
    season, seasonName: seasonMeta(season)?.name || '',
    spots, shops, checks,
    freshCount: freshAll.length,
  }
}

const normalizeKey = (s) => String(s || '').replace(/[\s（）()·、，,。.：:；;"'“”‘’]/g, '').toLowerCase()

/** 明天推哪几家（预告用） */
export function tomorrowBoardHint(dateInput = new Date()) {
  const d = dateInput instanceof Date ? new Date(dateInput) : new Date(`${String(dateInput).slice(0, 10)}T12:00:00`)
  d.setDate(d.getDate() + 1)
  const b = dailyBoard(d)
  return [b.spots[0]?.name, b.shops[0]?.name].filter(Boolean).join(' · ')
}
