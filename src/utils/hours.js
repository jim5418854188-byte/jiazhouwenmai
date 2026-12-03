// ============================================================
// 点位营业时间 / 时令适配
// 数据：src/data/spot-hours.json（开门、闭馆、最后入场、季节时段、是否已核实）
//       src/data/spot-season.json（最佳季节、花期、错季提示）
//
// 设计原则：
//   1) verified:true 才允许下游（方案引擎、每日推荐）做硬性排除；
//      verified:false 只做提示，绝不因为一条估算时间把用户挡在门外。
//   2) 所有对外文案都带「以现场公示为准」，不把估算说成实测。
//   3) 不依赖网络，纯函数，离线可跑。
// ============================================================
import hoursData from '../data/spot-hours.json'
import seasonData from '../data/spot-season.json'
import { seasonByMonth, seasonMeta } from './season'

const HOURS = hoursData?.items && typeof hoursData.items === 'object' ? hoursData.items : {}
const SEASON = seasonData?.items && typeof seasonData.items === 'object' ? seasonData.items : {}

export const hoursKey = (type, id) => `${type}:${id}`

const toMin = (hhmm) => {
  if (!hhmm || hhmm === '—') return null
  const m = String(hhmm).match(/^(\d{1,2}):(\d{2})$/)
  if (!m) return null
  return Number(m[1]) * 60 + Number(m[2])
}

const fmt = (mins) => {
  if (mins == null) return '—'
  const h = Math.floor(mins / 60) % 24
  const m = mins % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

const asDate = (d) => (d instanceof Date ? d : d ? new Date(`${String(d).slice(0, 10)}T12:00:00`) : new Date())

const mmdd = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** 当前日期是否落在季节性时段内；跨年区间（如 10-08 → 03-31）也能判断 */
function inRange(today, from, to) {
  if (!from || !to) return false
  return from <= to ? today >= from && today <= to : today >= from || today <= to
}

/** 取某天的实际开放窗口：优先季节性时段，否则用默认时段 */
export function windowOf(entry, date = new Date()) {
  if (!entry) return null
  const d = asDate(date)
  const today = mmdd(d)
  const seasonal = Array.isArray(entry.seasonal) ? entry.seasonal : []
  const hit = seasonal.find((s) => inRange(today, s.from, s.to))
  const src = hit || entry
  return {
    open: src.open ?? entry.open ?? null,
    close: src.close ?? entry.close ?? null,
    lastEntry: src.lastEntry ?? entry.lastEntry ?? src.close ?? entry.close ?? null,
    seasonal: !!hit,
  }
}

export function getHours(type, id) {
  return HOURS[hoursKey(type, id)] || null
}

export function getSeasonInfo(type, id) {
  return SEASON[hoursKey(type, id)] || null
}

/** 完整的一天状态：open / before / after / closedDay / allDay / unknown */
export function statusOf(type, id, date = new Date(), now = new Date()) {
  const entry = getHours(type, id)
  if (!entry) {
    return { found: false, state: 'unknown', label: '开放时间待核实', note: '以现场公示为准', verified: false, seasonFit: seasonFitOf(type, id, date) }
  }
  const d = asDate(date)
  const w = windowOf(entry, d)
  const isAllDay = w.open === '00:00' && (w.close === '24:00' || w.close === '00:00')
  const weekday = d.getDay() === 0 ? 7 : d.getDay()
  const closedDay = Array.isArray(entry.closedDays) && entry.closedDays.includes(weekday)
  const openM = toMin(w.open)
  const closeM = w.close === '24:00' ? 24 * 60 : toMin(w.close)
  const nowM = now.getHours() * 60 + now.getMinutes()

  let state = 'unknown'
  let label = ''
  if (isAllDay) {
    state = 'allDay'
    label = '全天可走'
  } else if (closedDay) {
    state = 'closedDay'
    label = `周${'一二三四五六日'[weekday - 1]}闭馆`
  } else if (openM == null || closeM == null) {
    state = 'unknown'
    label = '开放时间待核实'
  } else if (nowM < openM) {
    state = 'before'
    label = `${fmt(openM)} 开门，现在还早`
  } else if (nowM >= closeM) {
    state = 'after'
    label = `今日已闭馆（${fmt(openM)}–${fmt(closeM)}）`
  } else {
    state = 'open'
    label = `开放中 · 至 ${fmt(closeM)}`
  }

  return {
    found: true,
    state,
    open: w.open,
    close: w.close,
    lastEntry: w.lastEntry,
    label,
    windowLabel: isAllDay ? '全天开放' : `${fmt(openM)}–${fmt(closeM)}`,
    note: entry.note || '',
    verified: !!entry.verified,
    source: entry.source || null,
    sourceName: entry.sourceName || null,
    closedDays: entry.closedDays || [],
    seasonFit: seasonFitOf(type, id, date),
  }
}

/** 时令适配：good 正当时 / off 错过花期 / ok 可去但非最佳 / unknown 无季节数据 */
export function seasonFitOf(type, id, date = new Date()) {
  const info = getSeasonInfo(type, id)
  const d = asDate(date)
  const season = seasonByMonth(d)
  if (!info) return { known: false, season, fit: 'ok', label: '', detail: '', blooming: [] }
  const month = d.getMonth() + 1
  const bloomAll = Array.isArray(info.bloom) ? info.bloom : []
  const blooming = bloomAll.filter((b) => Array.isArray(b.months) && b.months.includes(month))
  const inSeason = Array.isArray(info.bestSeasons) && info.bestSeasons.includes(season)
  const offSeasons = Array.isArray(info.offSeasons) ? info.offSeasons : []
  const monthList = [...new Set(bloomAll.flatMap((b) => b.months || []))].sort((a, b) => a - b)

  let fit = 'ok'
  let label = '可去'
  let detail = info.avoidNote || ''
  if (offSeasons.includes(season)) {
    // 明确写了「这个季节别来 / 有安全风险」：既降权也不推荐
    fit = 'off'
    label = '不适合'
    detail = info.avoidNote || `${seasonMeta(season)?.name || season}不建议前往`
  } else if (blooming.length) {
    fit = 'good'
    label = '当季'
    detail = `正当季：${blooming.map((b) => b.flower).join('、')}`
  } else if (bloomAll.length && !inSeason) {
    // 有明确花期、但当前不在花期：这才是「跑空」风险，要红字提醒
    fit = 'off'
    label = '非花期'
    detail = `当前不是花期，${[...new Set(bloomAll.map((b) => b.flower))].join('、')}约在 ${monthList.join('、')} 月`
  } else if (inSeason) {
    fit = 'good'
    label = '当季'
    detail = '当季适合前往'
  }

  return {
    known: true,
    season,
    seasonName: seasonMeta(season)?.name || season,
    fit,
    blooming,
    label,
    detail,
    avoidNote: info.avoidNote || '',
    source: info.source || null,
    sourceName: info.sourceName || null,
  }
}

/** 详情页展示用：一行窗口 + 一句备注 + 来源 */
export function hoursText(type, id, date = new Date()) {
  const entry = getHours(type, id)
  if (!entry) return null
  const w = windowOf(entry, date)
  const allDay = w.open === '00:00' && (w.close === '24:00' || w.close === '00:00')
  const head = allDay ? '全天开放' : `${w.open}–${w.close}${w.lastEntry && w.lastEntry !== w.close && w.lastEntry !== '—' ? `（${w.lastEntry} 停止入场）` : ''}`
  const closed = (entry.closedDays || []).map((n) => `周${'一二三四五六日'[n - 1]}`).join('、')
  return {
    head,
    closed,
    note: entry.note || '',
    verified: !!entry.verified,
    source: entry.source || null,
    sourceName: entry.sourceName || null,
    seasonal: w.seasonal,
  }
}
