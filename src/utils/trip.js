// ============================================================
// 我的行程：把智能体回答里引用的点位一键收进本地清单。
// 只存 id/name/type/county 等索引信息，不复制资料正文；
// 数据留在浏览器本机（localStorage），不上传，随时可清空。
// ============================================================

const KEY = 'jz-trip'

export function readTrip() {
  try {
    const raw = localStorage.getItem(KEY)
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

function persist(list) {
  localStorage.setItem(KEY, JSON.stringify(list))
  return list
}

// 只有能落到详情页的点位类型才允许加入行程
// figures/shop 走通用点位页 /spot，同样可加入（此前白名单遗漏导致点击无反应）
// planSpot 是活化方案点位（findSpot 已支持），漏掉会让「加入行程」静默失败
const BOOKABLE = new Set(['relics', 'heritage', 'scenic', 'foods', 'foodGuide', 'figures', 'shop', 'planSpot'])

export function canAddToTrip(ref) {
  return !!ref && BOOKABLE.has(ref.type) && !!ref.id
}

export function addToTrip(ref) {
  if (!canAddToTrip(ref)) return readTrip()
  const list = readTrip()
  if (list.some((x) => x.type === ref.type && x.id === ref.id)) return list
  return persist([...list, {
    type: ref.type,
    id: ref.id,
    name: ref.name,
    county: ref.county || '',
    typeName: ref.typeName || '',
    addedAt: Date.now(),
  }])
}

export function removeFromTrip(ref) {
  const list = readTrip().filter((x) => !(x.type === ref.type && x.id === ref.id))
  return persist(list)
}

export function inTrip(ref) {
  return readTrip().some((x) => x.type === ref.type && x.id === ref.id)
}

export function clearTrip() {
  localStorage.removeItem(KEY)
  return []
}

// ============================================================
// 出发提醒：只存本机浏览器，不上传、不推送。
// 「我的」主页按出发日期给出提醒；没设日期时提示补一个。
// ============================================================
const REMIND_KEY = 'jz-trip-remind'

/** 本地日期 YYYY-MM-DD（不用 toISOString，避免 UTC 时差把今天算成昨天） */
export function todayKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function readTripReminder() {
  try {
    const o = JSON.parse(localStorage.getItem(REMIND_KEY) || '{}') || {}
    return {
      date: /^\d{4}-\d{2}-\d{2}$/.test(o.date || '') ? o.date : '',
      dismissedOn: /^\d{4}-\d{2}-\d{2}$/.test(o.dismissedOn || '') ? o.dismissedOn : '',
    }
  } catch {
    return { date: '', dismissedOn: '' }
  }
}

export function saveTripReminder(patch) {
  const next = { ...readTripReminder(), ...patch }
  localStorage.setItem(REMIND_KEY, JSON.stringify(next))
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('jz-trip-change'))
  return next
}

/** 依据清单 + 出发日算出主页提醒文案；level=none 表示没有行程 */
export function tripReminderState(list, reminder) {
  const items = Array.isArray(list) ? list : []
  const count = items.length
  const date = reminder?.date || ''
  const fresh = items.filter((x) => {
    const t = Number(x?.addedAt || 0)
    return t > 0 && Date.now() - t < 30 * 60 * 1000
  }).length
  if (!count) return { level: 'none', title: '', text: '', count: 0, days: 0, date: '', fresh: 0 }

  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date)
  const target = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
  const now = new Date()
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const days = target && !Number.isNaN(target.getTime())
    ? Math.round((target.getTime() - base.getTime()) / 86400000)
    : null

  if (days == null) {
    return {
      level: 'unset', count, days: null, date: '', fresh,
      title: `已收好 ${count} 站，还没定出发日`,
      text: '在下面选个日期，我会在「我的」主页提醒你；清单只存在本机，不会上传。',
    }
  }
  if (days === 0) {
    return {
      level: 'today', count, days, date, fresh,
      title: `今天出发 · ${count} 站`,
      text: '出门前记得核对开放时间、交通和天气；方案里的用时与花费都是规划估算，以现场为准。',
    }
  }
  if (days === 1) {
    return {
      level: 'tomorrow', count, days, date, fresh,
      title: `明天出发 · ${count} 站`,
      text: '今晚可以先把动线和店家营业时间过一遍，别赶在饭点排队。',
    }
  }
  if (days > 1) {
    return {
      level: 'soon', count, days, date, fresh,
      title: `距出发还有 ${days} 天 · ${count} 站`,
      text: '临近出发我会在这里提醒你；出发前一天再来核对一次更稳妥。',
    }
  }
  return {
    level: 'past', count, days, date, fresh,
    title: `出发日已过 ${-days} 天`,
    text: '要不要换个新日期，或者清空清单重新规划一版？',
  }
}
