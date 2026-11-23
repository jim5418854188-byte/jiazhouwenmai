// ============================================================
// 研学成长档案：打卡站点、完成路线、勋章与积分。
// 全部基于真实学习行为（走站点 / 答对题）计算，存本机 localStorage。
// 打卡数据兼容研学页原有的 jz-visit-{routeId}-{order} 存储格式，
// 保证护照能读到用户此前已有的打卡足迹，不丢历史数据。
// 所有读取做数组兜底，避免异常数据导致整页卸载。
// ============================================================

const ROUTE_KEY = 'jz-route-done'   // [routeId,...]  已完成的路线（测验达标）
const QUIZ_KEY = 'jz-quiz-best'     // { [scope]: bestScore }  最好成绩

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    const val = raw ? JSON.parse(raw) : fallback
    return val ?? fallback
  } catch {
    return fallback
  }
}

// ---------- 站点打卡（兼容原有独立 key 格式） ----------
// 返回 { [routeId]: [order,...] }
export function readVisits() {
  const result = {}
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith('jz-visit-')) continue
      if (localStorage.getItem(key) !== '1') continue
      // 形如 jz-visit-route-qianwei-3 → routeId=route-qianwei, order=3
      const rest = key.slice('jz-visit-'.length)
      const m = rest.match(/^(.*)-(\d+)$/)
      if (!m) continue
      const routeId = m[1]
      const order = Number(m[2])
      if (!Array.isArray(result[routeId])) result[routeId] = []
      result[routeId].push(order)
    }
  } catch {
    /* 隐私模式等场景下 localStorage 可能不可用，返回空 */
  }
  return result
}

export function visitedOrders(routeId) {
  const arr = readVisits()[routeId]
  return Array.isArray(arr) ? arr : []
}

// ---------- 完成路线 ----------
export function readDoneRoutes() {
  const arr = readJSON(ROUTE_KEY, [])
  return Array.isArray(arr) ? arr : []
}

export function markRouteDone(routeId) {
  const list = readDoneRoutes()
  if (list.includes(routeId)) return list
  const next = [...list, routeId]
  localStorage.setItem(ROUTE_KEY, JSON.stringify(next))
  return next
}

// ---------- 测验成绩 ----------
export function readBestScores() {
  const obj = readJSON(QUIZ_KEY, {})
  return obj && typeof obj === 'object' && !Array.isArray(obj) ? obj : {}
}

export function saveBestScore(scope, score) {
  const all = readBestScores()
  const prev = typeof all[scope] === 'number' ? all[scope] : -1
  if (score > prev) {
    all[scope] = score
    localStorage.setItem(QUIZ_KEY, JSON.stringify(all))
  }
  return all[scope]
}

// ---------- 汇总统计 ----------
export function getStats() {
  const visits = readVisits()
  const doneRoutes = readDoneRoutes()
  const scores = readBestScores()
  const visitedCount = Object.values(visits).reduce(
    (n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0
  )
  const answeredQuizzes = Object.values(scores).filter((v) => typeof v === 'number').length
  // 积分：每打卡一个站点 +10，每完成一条路线 +30，测验成绩（按答对数）×5
  const scoreDone = Object.values(scores).reduce((n, v) => n + (typeof v === 'number' ? v * 5 : 0), 0)
  const points = visitedCount * 10 + doneRoutes.length * 30 + scoreDone
  return {
    visitedCount,
    doneRoutes,
    doneCount: doneRoutes.length,
    answeredQuizzes,
    bestScores: scores,
    points,
  }
}

// ---------- 勋章 ----------
// 每枚勋章都有明确的达成条件，达成才点亮（不虚发）
const BADGES = [
  { id: 'first-step', name: '初识嘉州', icon: '①', desc: '打卡第 1 个研学站点', test: (s) => s.visitedCount >= 1 },
  { id: 'walk-10', name: '行者十里', icon: '⑩', desc: '累计打卡 10 个站点', test: (s) => s.visitedCount >= 10 },
  { id: 'walk-30', name: '踏遍嘉州', icon: '卅', desc: '累计打卡 30 个站点', test: (s) => s.visitedCount >= 30 },
  { id: 'route-1', name: '第一条路线', icon: '✦', desc: '完成 1 条研学路线', test: (s) => s.doneCount >= 1 },
  { id: 'route-5', name: '研学五线', icon: '✧', desc: '完成 5 条研学路线', test: (s) => s.doneCount >= 5 },
  { id: 'quiz-1', name: '小试牛刀', icon: '✓', desc: '完成 1 次知识测验', test: (s) => s.answeredQuizzes >= 1 },
  { id: 'quiz-100', name: '满分达人', icon: '★', desc: '任意测验拿到满分', test: (s) => Object.values(s.bestScores).some((v) => v === 100) },
  { id: 'points-500', name: '文脉学士', icon: '◆', desc: '累计积分达到 500', test: (s) => s.points >= 500 },
]

export function getBadges() {
  const stats = getStats()
  return BADGES.map((b) => ({ ...b, earned: b.test(stats) }))
}

export function getLevel(points) {
  if (points >= 800) return { name: '文脉进士', next: null }
  if (points >= 500) return { name: '文脉举人', next: 800 }
  if (points >= 250) return { name: '文脉秀才', next: 500 }
  if (points >= 80) return { name: '研学童生', next: 250 }
  return { name: '初来嘉州', next: 80 }
}
