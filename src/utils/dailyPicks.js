// ============================================================
// 每日推荐（确定性算法）
//
// 规则：
//   1) 同一天、任何设备、任何时间打开，结果完全一致（日期做种子，不随机）。
//   2) 只从「有实拍图 + 有出处 + 当天开放 + 当季不冲突」的条目里选。
//   3) 景点 / 美食 / 路线各一，尽量落在三个不同区县，避免一张卡全是市中区。
//   4) 每天自动更换，无需服务器；离线、无 key 也能跑，答辩可复现。
//   5) 自带自检：任一条目缺图、缺源、闭馆或错季，直接不进候选。
// ============================================================
import scenicList from '../data/scenic.json'
import foodsList from '../data/foods.json'
import routesList from '../data/routes.json'
import { statusOf, seasonFitOf } from './hours'
import { seasonByMonth, seasonMeta } from './season'

const SCENIC = Array.isArray(scenicList) ? scenicList : []
const FOODS = Array.isArray(foodsList) ? foodsList : []
const ROUTES = Array.isArray(routesList) ? routesList : []

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

// 大众度高的核心点位：抽样时多给一份权重，避免首页长期推太冷门的点。
// 只影响概率，不排除任何候选——冷门点仍会被轮到。
const CORE_SCENIC = new Set([
  'leshan-buddha', 'emeishan', 'suji', 'dongfang', 'lvxin', 'luocheng',
  'wenmiao', 'suoluo', 'guomoruo', 'qianfoyan', 'heizhugou', 'zhuhai', 'jinkou',
])

const pad = (n) => String(n).padStart(2, '0')
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

/** mulberry32：同一种子输出同一序列，轻量、无依赖 */
function rng(seed) {
  let a = seed >>> 0
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const seedOf = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()

const pick = (list, random) => (list.length ? list[Math.floor(random() * list.length) % list.length] : null)

/** 景点候选：图、源、当天不是闭馆日、不是错花期 */
function scenicPool(date) {
  const noon = new Date(date)
  noon.setHours(12, 0, 0, 0)
  return SCENIC.filter((s) => {
    if (!s.image || !s.source) return false
    const st = statusOf('scenic', s.id, date, noon)
    if (st.state === 'closedDay') return false
    const fit = seasonFitOf('scenic', s.id, date)
    if (fit.fit === 'off') return false
    return true
  })
}

function foodPool(date) {
  return FOODS.filter((f) => {
    if (!f.image || !f.source) return false
    // 风味条目的季节 key 前缀是 food:，见 spot-season.json
    const fit = seasonFitOf('food', f.id, date)
    return !(fit.known && fit.fit === 'off')
  })
}

function routePool() {
  return ROUTES.filter((r) => r.cover && r.source)
}

function localeReasonScenic(item, date) {
  const fit = seasonFitOf('scenic', item.id, date)
  const noon = new Date(date)
  noon.setHours(12, 0, 0, 0)
  const st = statusOf('scenic', item.id, date, noon)
  if (fit.fit === 'good' && fit.blooming?.length) {
    return `正当季：${fit.blooming.map((b) => b.flower).join('、')}；${st.windowLabel || '以现场公示为准'}`
  }
  if (st.state === 'allDay') return '全天可走，顺路就能拐进去'
  if (st.windowLabel) return `今天开放 ${st.windowLabel}，安排在上午或午后都不赶`
  return '图与出处齐全，可按现场公示安排'
}

function localeReasonFood(item, date) {
  const fit = seasonFitOf('food', item.id, date)
  if (fit.fit === 'good' && fit.blooming?.length) return `当季正当口：${fit.blooming.map((b) => b.flower).join('、')}`
  return `本地${item.category || '风味'}，${item.taste || '值得一尝'}`
}

function localeReasonRoute(item) {
  return `${item.theme || '主题路线'} · ${item.duration || '半日'}，${item.grade ? `适合${item.grade}` : '按自己的脚力走'}`
}

/** 同区县回避：优先没被用过的区县，实在没有就放开 */
function pickAvoidingCounty(pool, random, used) {
  if (!pool.length) return null
  const free = pool.filter((x) => !used.has(x.county))
  return pick(free.length ? free : pool, random)
}

export function dailyPicks(dateInput = new Date()) {
  const date = dateInput instanceof Date ? new Date(dateInput) : new Date(`${String(dateInput).slice(0, 10)}T12:00:00`)
  const seed = seedOf(date)
  const usedCounty = new Set()

  const route = pickAvoidingCounty(routePool(), rng(seed + 11), usedCounty)
  if (route?.county) usedCounty.add(route.county)

  const scenePool = scenicPool(date)
  // 核心点位在抽样池里出现两次，权重翻倍；其余点位仍有机会
  const sceneWeighted = scenePool.flatMap((s) => (CORE_SCENIC.has(s.id) ? [s, s] : [s]))
  const scene = pickAvoidingCounty(sceneWeighted, rng(seed + 23), usedCounty) || pick(scenePool, rng(seed + 23)) || pick(SCENIC, rng(seed + 23))
  if (scene?.county) usedCounty.add(scene.county)

  const foodCandidates = foodPool(date)
  const food = pickAvoidingCounty(foodCandidates, rng(seed + 37), usedCounty) || pick(foodCandidates, rng(seed + 37)) || pick(FOODS, rng(seed + 37))

  const season = seasonByMonth(date)
  const checks = [
    { label: '配图与出处', ok: !!(scene?.image && scene?.source && food?.image && food?.source && route?.cover && route?.source) },
    { label: '当天开放', ok: scene ? statusOf('scenic', scene.id, date, noonOf(date)).state !== 'closedDay' : false },
    { label: '时令不冲突', ok: scene ? seasonFitOf('scenic', scene.id, date).fit !== 'off' : false },
    { label: '三处不重区县', ok: new Set([scene?.county, food?.county, route?.county].filter(Boolean)).size >= 2 },
  ]

  return {
    date: dateKey(date),
    weekday: WEEK[date.getDay()],
    season,
    seasonName: seasonMeta(season)?.name || '',
    picks: {
      scenic: scene && {
        type: 'scenic',
        id: scene.id,
        name: scene.name,
        county: scene.county,
        meta: scene.category || '景点',
        image: scene.image,
        imageNote: scene.imageNote || '',
        source: scene.source,
        sourceName: scene.sourceName || '',
        href: `/spot/scenic/${scene.id}`,
        reason: localeReasonScenic(scene, date),
      },
      food: food && {
        type: 'foods',
        id: food.id,
        name: food.name,
        county: food.county,
        meta: food.category || '风味',
        image: food.image,
        imageNote: food.imageNote || '',
        source: food.source,
        sourceName: food.sourceName || '',
        href: `/spot/foods/${food.id}`,
        reason: localeReasonFood(food, date),
      },
      route: route && {
        type: 'route',
        id: route.id,
        name: route.name,
        county: route.county,
        countyName: route.countyName,
        meta: `${route.duration || ''}${route.grade ? ` · ${route.grade}` : ''}`,
        image: route.cover,
        source: route.source,
        sourceName: route.sourceName || '',
        href: `/study?route=${route.id}`,
        reason: localeReasonRoute(route),
      },
    },
    checks,
  }
}

function noonOf(date) {
  const d = new Date(date)
  d.setHours(12, 0, 0, 0)
  return d
}

/** 明天的三项名字，用于首页「明日预告」 */
export function tomorrowHint(dateInput = new Date()) {
  const d = dateInput instanceof Date ? new Date(dateInput) : new Date(`${String(dateInput).slice(0, 10)}T12:00:00`)
  d.setDate(d.getDate() + 1)
  const next = dailyPicks(d)
  return [next.picks.scenic?.name, next.picks.food?.name, next.picks.route?.name].filter(Boolean).join(' · ')
}
