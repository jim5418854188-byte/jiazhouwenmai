/**
 * 四季主题：颜色 + 飘落物。
 * - 唯一用户可见入口是「季节」（春/夏/秋/冬），不再有单独的冷暖开关；
 * - 颜色的真正来源是 `data-season`（见 src/styles/seasons.css）；
 * - 同时把 `data-theme` 同步成 warm/cool，让历史 CSS/JS（地图填色、导航深色微调）
 *   继续有合理取值：春·秋 = warm，夏·冬 = cool。
 * - 选择存 localStorage `jz-season`；index.html 里有同款首帧脚本防闪色。
 */
const KEY = 'jz-season'

export const SEASONS = [
  {
    id: 'spring',
    name: '春',
    title: '海棠初绽',
    hint: '落樱缓缓',
    theme: 'warm',
    icon: 'flower',
  },
  {
    id: 'summer',
    name: '夏',
    title: '荷风萤火',
    hint: '萤光点点',
    theme: 'cool',
    icon: 'sun',
  },
  {
    id: 'autumn',
    name: '秋',
    title: '金桂满城',
    hint: '落叶纷飞',
    theme: 'warm',
    icon: 'leaf',
  },
  {
    id: 'winter',
    name: '冬',
    title: '雪落嘉州',
    hint: '细雪无声',
    theme: 'cool',
    icon: 'snow',
  },
]

export const SEASON_IDS = SEASONS.map((s) => s.id)

/** 按真实月份给默认季节：3-5 春 / 6-8 夏 / 9-11 秋 / 12-2 冬 */
export function seasonByMonth(date = new Date()) {
  const m = date.getMonth() + 1
  if (m >= 3 && m <= 5) return 'spring'
  if (m >= 6 && m <= 8) return 'summer'
  if (m >= 9 && m <= 11) return 'autumn'
  return 'winter'
}

export function seasonMeta(id) {
  return SEASONS.find((s) => s.id === id) || SEASONS[0]
}

/** 读当前季节：优先本地存的选择，其次页面已标记的，最后按月算 */
export function readSeason() {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved && SEASON_IDS.includes(saved)) return saved
  } catch { /* 隐私模式读不到就按月算 */ }
  const attr = document.documentElement.dataset.season
  if (attr && SEASON_IDS.includes(attr)) return attr
  return seasonByMonth()
}

/**
 * 切换季节：改 data-season（颜色）、同步 data-theme（兼容旧选择器）、写本地。
 * 通过 `jz-season-sync` 通知同页其它实例（桌面/手机外壳、飘落层、地图）。
 */
export function applySeason(id) {
  const next = SEASON_IDS.includes(id) ? id : seasonByMonth()
  const meta = seasonMeta(next)
  const root = document.documentElement
  root.dataset.season = next
  root.dataset.theme = meta.theme
  try {
    localStorage.setItem(KEY, next)
    // 老键一并维护，避免历史脚本/页面读到过期值
    localStorage.setItem('jz-theme', meta.theme)
  } catch { /* 存不进就只当次生效 */ }
  window.dispatchEvent(new CustomEvent('jz-season-sync', { detail: next }))
  window.dispatchEvent(new CustomEvent('jz-theme-sync', { detail: meta.theme }))
  return next
}
