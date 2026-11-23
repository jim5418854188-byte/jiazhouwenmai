// ============================================================
// 三期：审核通过的共建商家，才允许进入好店目录与活化方案候选池
// 链路：/shops 提交 → /admin/review 审核 → status=passed → 本模块 → 目录 / buildPlan
//
// 三级降级（线上旧后端未部署新接口也能跑）：
//  1. 新接口 GET /api/plan/shops（公开、脱敏、只返回 passed）
//  2. 旧接口 GET /api/submissions/mine 刷新本机记录的审核状态
//  3. 完全离线时用本机 jz-shops 里已标记 passed 的记录
// 所有列表一律 Array.isArray 兜底，绝不因为返回 {error} 而白屏。
// ============================================================
import { api } from './client'

const STORE_KEY = 'jz-shops'
const MAX = 60

function normalize(x) {
  if (!x || typeof x !== 'object') return null
  const id = String(x.id || '')
  if (!id) return null
  const src = String(x.source || '')
  return {
    id,
    name: String(x.name || x.title || '').trim().slice(0, 40),
    county: String(x.county || 'shizhong'),
    area: String(x.place || x.area || '').slice(0, 60),
    category: String(x.category || x.era || '本地小店').slice(0, 20),
    desc: String(x.desc || '本地人通过文脉共建提交、经审核后收录。').slice(0, 160),
    tags: Array.isArray(x.tags) ? x.tags.slice(0, 8).map(String) : [],
    products: String(x.products || x.dishes || '').slice(0, 160),
    contactPublic: x.contactPublic === true || x.contactPublic === 'true',
    contact: (x.contactPublic === true || x.contactPublic === 'true') ? String(x.contact || '').slice(0, 60) : '',
    source: /^https?:\/\//.test(src) ? src.slice(0, 300) : '',
    sourceName: String(x.sourceName || '嘉州文脉 · 本地人共建（审核通过）'),
    status: String(x.status || 'pending'),
    reviewedAt: x.reviewedAt || null,
  }
}

function readLocal() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '[]')
    return Array.isArray(raw) ? raw : []
  } catch {
    return []
  }
}

/** 返回 { shops, source, localTotal }；shops 均为已审核通过的商家 */
export async function fetchApprovedShops() {
  const localRaw = readLocal()
  let local = localRaw.map(normalize).filter(Boolean)

  // 审核状态以服务端为准：本机只存了提交时的快照，靠 mine 接口刷新
  const ids = local.map((x) => x.id).filter(Boolean).slice(-MAX)
  if (ids.length) {
    try {
      const remote = await api.get('/api/submissions/mine?ids=' + encodeURIComponent(ids.join(',')))
      if (Array.isArray(remote) && remote.length) {
        const map = Object.fromEntries(remote.filter((r) => r && r.id).map((r) => [String(r.id), r]))
        local = local.map((x) => map[x.id] ? {
          ...x,
          name: map[x.id].name || x.name,
          status: map[x.id].status || x.status,
          reviewedAt: map[x.id].reviewedAt || x.reviewedAt,
        } : x)
      }
    } catch { /* 后端离线时以本机状态为准 */ }
  }

  let server = []
  let serverOk = false
  try {
    const data = await api.get('/api/plan/shops')
    // 接口连通但暂时没有通过审核的店，也算「服务端实时」，别误标成本机数据
    if (Array.isArray(data)) {
      server = data.map(normalize).filter((x) => x && x.status === 'passed')
      serverOk = true
    }
  } catch { /* 旧版后端没有这个接口，走本机降级 */ }

  const byId = new Map()
  for (const x of [...local, ...server]) {
    if (x.status === 'passed' && x.name) byId.set(x.id, x)
  }
  return {
    shops: [...byId.values()].slice(0, MAX),
    source: serverOk ? 'server' : 'local',
    localTotal: localRaw.length,
  }
}
