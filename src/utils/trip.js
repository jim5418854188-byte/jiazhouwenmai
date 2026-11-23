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
const BOOKABLE = new Set(['relics', 'heritage', 'scenic', 'foods', 'foodGuide', 'figures', 'shop'])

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
