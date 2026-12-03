/**
 * 外观：明暗模式 + 四季，两者都能手动选、也能交给时间自动切。
 *
 * - 明暗 `data-mode` = light | dark（已解析的**实际**模式），
 *   用户偏好另存 `data-mode-pref` = light | dark | auto；
 * - 季节 `data-season` = spring|summer|autumn|winter（已解析），
 *   用户偏好存 localStorage `jz-season`，值为 'auto' 或具体季节；
 * - 颜色来源：src/styles/seasons.css（四季浅色 + 暗色墨金），
 *   结构补丁：src/styles/modes.css（暗色下把写死浅色的容器拉回变量）。
 * - 同时把 `data-theme` 同步成 warm/cool，让历史 CSS/JS（地图填色、导航微调）
 *   继续有合理取值：春·秋 = warm，夏·冬 = cool。
 * - index.html 里有同款首帧脚本，避免刷新时闪色。
 */
const SEASON_KEY = 'jz-season'   // 'auto' | spring | summer | autumn | winter
const MODE_KEY = 'jz-mode'       // 'auto' | light | dark

export const SEASONS = [
  {
    id: 'spring',
    name: '春',
    title: '海棠初绽',
    hint: '落樱缓缓',
    theme: 'warm',
    // 图标一律选**左右对称**的描边图形：花朵类（Flower/Flower2）花瓣排布天然偏斜，
    // 放进圆形按钮里会显得歪，改用新芽/水波/落叶/雪花这组。
    icon: 'sprout',
  },
  {
    id: 'summer',
    name: '夏',
    title: '荷风萤火',
    hint: '萤光点点',
    theme: 'cool',
    icon: 'waves',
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

export const MODES = [
  { id: 'light', name: '明亮', hint: '四季轮换', icon: 'sun' },
  { id: 'dark', name: '暗色', hint: '夜阑墨金', icon: 'moon' },
  { id: 'auto', name: '自动', hint: '随日出日落', icon: 'auto' },
]

export const MODE_IDS = MODES.map((m) => m.id)

/** 白天窗口 6:30–18:30（本地时间）：自动模式据此在明暗之间切换 */
export const DAY_START = 6 * 60 + 30
export const DAY_END = 18 * 60 + 30
/** 给界面提示用的短文案，和上面两个常量保持同一口径 */
export const CLOCK_HINT = '6:30 转明亮 · 18:30 转暗色'

/** 按真实月份给默认季节：3-5 春 / 6-8 夏 / 9-11 秋 / 12-2 冬 */
export function seasonByMonth(date = new Date()) {
  const m = date.getMonth() + 1
  if (m >= 3 && m <= 5) return 'spring'
  if (m >= 6 && m <= 8) return 'summer'
  if (m >= 9 && m <= 11) return 'autumn'
  return 'winter'
}

/** 按真实钟点给默认明暗：6:30–18:30 明亮，其余暗色 */
export function modeByClock(date = new Date()) {
  const mins = date.getHours() * 60 + date.getMinutes()
  return mins >= DAY_START && mins < DAY_END ? 'light' : 'dark'
}

export function seasonMeta(id) {
  return SEASONS.find((s) => s.id === id) || SEASONS[0]
}

export function modeMeta(id) {
  return MODES.find((m) => m.id === id) || MODES[2]
}

/* ---------------- 明暗 ---------------- */

/** 读明暗偏好：本地存的 > 首帧脚本写的 > 默认自动 */
export function readMode() {
  try {
    const saved = localStorage.getItem(MODE_KEY)
    if (MODE_IDS.includes(saved)) return saved
  } catch { /* 隐私模式读不到就用默认 */ }
  const attr = document.documentElement.dataset.modePref
  if (MODE_IDS.includes(attr)) return attr
  return 'auto'
}

/** 偏好 → 实际模式（auto 交给钟点） */
export function resolveMode(pref, date = new Date()) {
  if (pref === 'light' || pref === 'dark') return pref
  return modeByClock(date)
}

/**
 * 切换明暗：写 data-mode（实际值）+ data-mode-pref（偏好）+ 本地存储，
 * 通过 `jz-mode-sync` 通知同页其它实例（顶栏按钮、地图填色等）。
 */
export function applyMode(pref) {
  const next = MODE_IDS.includes(pref) ? pref : 'auto'
  const resolved = resolveMode(next)
  const root = document.documentElement
  root.dataset.mode = resolved
  root.dataset.modePref = next
  try {
    localStorage.setItem(MODE_KEY, next)
  } catch { /* 存不进就只当次生效 */ }
  window.dispatchEvent(new CustomEvent('jz-mode-sync', { detail: { mode: resolved, pref: next } }))
  return resolved
}

/* ---------------- 季节 ---------------- */

/** 读季节偏好：'auto' 表示跟随月份 */
export function readSeasonPref() {
  try {
    const saved = localStorage.getItem(SEASON_KEY)
    if (saved === 'auto' || SEASON_IDS.includes(saved)) return saved
  } catch { /* 隐私模式读不到就用默认 */ }
  return 'auto'
}

/** 读当前生效的季节（已解析，飘落层/地图等只关心这个） */
export function readSeason() {
  const pref = readSeasonPref()
  if (pref !== 'auto') return pref
  const attr = document.documentElement.dataset.season
  if (attr && SEASON_IDS.includes(attr)) return attr
  return seasonByMonth()
}

/**
 * 切换季节：传 'auto' 表示跟随月份，也可传具体季节。
 * 改 data-season（颜色）、同步 data-theme（兼容旧选择器）、写本地，
 * 通过 `jz-season-sync` 通知飘落层/地图/同页另一个实例。
 */
export function applySeason(id) {
  const pref = id === 'auto' || SEASON_IDS.includes(id) ? id : 'auto'
  const next = pref === 'auto' ? seasonByMonth() : pref
  const meta = seasonMeta(next)
  const root = document.documentElement
  root.dataset.season = next
  root.dataset.theme = meta.theme
  try {
    localStorage.setItem(SEASON_KEY, pref)
    // 老键一并维护，避免历史脚本/页面读到过期值
    localStorage.setItem('jz-theme', meta.theme)
  } catch { /* 存不进就只当次生效 */ }
  window.dispatchEvent(new CustomEvent('jz-season-sync', { detail: next }))
  window.dispatchEvent(new CustomEvent('jz-theme-sync', { detail: meta.theme }))
  return next
}

/* ---------------- 自动时钟 ---------------- */

let clockOn = false

/**
 * 自动模式的心跳：每分钟（以及切回标签页时）核对一次钟点/月份，
 * 该换明暗就换、该换季就换。重复调用只装一次。
 */
export function startAppearanceClock() {
  if (clockOn) return
  clockOn = true
  const tick = () => {
    const root = document.documentElement
    if (readMode() === 'auto' && root.dataset.mode !== modeByClock()) applyMode('auto')
    if (readSeasonPref() === 'auto' && root.dataset.season !== seasonByMonth()) applySeason('auto')
  }
  window.setInterval(tick, 60 * 1000)
  document.addEventListener('visibilitychange', tick)
  window.addEventListener('focus', tick)
  tick()
}
