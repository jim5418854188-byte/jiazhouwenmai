// ============================================================
// 历史大事详情：稳定 key + 详细解读 + 前后脉络
// 时间轴条目原本没有 id（后端入库后才生成 uuid），这里用「年份 + 事件原文」
// 计算稳定 key，保证本地 JSON 与 API 数据都能命中同一条解读。
// 解读文本由 scripts/gen-timeline-details.mjs 生成，基于条目自带 source 整理。
// ============================================================
import timelineLocal from '../data/timeline.json'
import details from '../data/timeline-details.json'

/** 由年份 + 事件原文生成稳定标识（与生成脚本保持一致） */
export function historyKey(item) {
  const s = `${item?.year || ''}|${item?.event || ''}`
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0
  return h.toString(36)
}

/** 在给定列表（API 优先）与本地列表中查找条目 */
function locate(id, items) {
  const inPool = (arr) => (Array.isArray(arr) ? arr.find((x) => historyKey(x) === id || String(x?.id) === id) : null)
  return inPool(items) || inPool(timelineLocal)
}

/** 取条目 + 对应解读；找不到返回 null */
export function findHistory(id, items) {
  const item = locate(id, items)
  if (!item) return null
  const key = historyKey(item)
  const detail = details[key] || ''
  return { item, key, detail }
}

/** 时间轴上前后相邻的记载（按列表原顺序），用于"脉络上下文" */
export function historyNeighbours(item, items, span = 2) {
  const pool = Array.isArray(items) && items.length ? items : timelineLocal
  const i = pool.findIndex((x) => historyKey(x) === historyKey(item))
  if (i < 0) return []
  const out = []
  for (let j = Math.max(0, i - span); j <= Math.min(pool.length - 1, i + span); j++) {
    if (j !== i) out.push(pool[j])
  }
  return out.map((x) => ({ item: x, key: historyKey(x), before: pool.indexOf(x) < i }))
}

/** 同区县的其他历史记载（最多 limit 条） */
export function historySameCounty(item, items, limit = 4) {
  const pool = Array.isArray(items) && items.length ? items : timelineLocal
  return pool
    .filter((x) => x.county === item?.county && historyKey(x) !== historyKey(item))
    .slice(0, limit)
    .map((x) => ({ item: x, key: historyKey(x) }))
}
