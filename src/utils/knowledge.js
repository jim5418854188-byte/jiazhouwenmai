// ============================================================
// 本地文化知识库检索（RAG 检索层）
// 把文物 / 非遗 / 人物 / 节庆 / 时间轴整合成可检索文档，
// 用名称命中 + 二元字组（bigram）重叠评分，返回最相关条目。
// 所有 AI 回答必须基于这里检索到的权威资料，从源头规避杜撰。
// ============================================================

import relics from '../data/relics.json'
import heritage from '../data/heritage.json'
import figures from '../data/figures.json'
import customs from '../data/customs.json'
import timeline from '../data/timeline.json'
import counties from '../data/counties.json'
import scenic from '../data/scenic.json'
import foods from '../data/foods.json'
import foodGuides from '../data/food-guides.json'
import routes from '../data/routes.json'
import { fetchCatalog } from '../api/catalog'

const docs = []

relics.forEach((r) => docs.push({
  type: 'relics', typeName: '文物古迹',
  id: r.id, name: r.name, county: r.county,
  level: r.level,
  text: `${r.name} ${r.level} ${r.desc}`,
  source: r.source, image: r.images[0],
}))

heritage.forEach((h) => docs.push({
  type: 'heritage', typeName: '非物质文化遗产',
  id: h.id, name: h.name, county: h.county,
  level: h.level,
  text: `${h.name} ${h.level} ${h.desc} ${h.craft || ''} ${h.inheritor || ''}`,
  source: h.source, image: h.images[0],
}))

figures.forEach((f) => docs.push({
  type: 'figures', typeName: '历史人物',
  id: f.id, name: f.name, county: f.county,
  level: f.dynasty,
  text: `${f.name} ${f.dynasty} ${f.title} ${f.desc} ${f.story || ''}`,
  source: f.source, image: f.image,
}))

customs.forEach((c) => docs.push({
  type: 'customs', typeName: '民俗节庆',
  id: c.id, name: c.name, county: c.county,
  level: c.time,
  text: `${c.name} ${c.time} ${c.category} ${c.desc} ${c.activity || ''}`,
  source: c.source, image: c.image,
}))

timeline.forEach((t, i) => docs.push({
  type: 'timeline', typeName: '历史时间轴',
  id: `tl-${i}`, name: t.year, county: t.county,
  level: '',
  text: `${t.year} ${t.event}`,
  source: t.source, image: null,
}))

scenic.forEach((s) => docs.push({
  type: 'scenic', typeName: '景点景区',
  id: s.id, name: s.name, county: s.county,
  level: s.grade,
  text: `${s.name} ${s.grade} ${s.category} ${s.highlight} ${s.ticket} ${s.desc}`,
  source: s.source, image: s.image,
}))

foods.forEach((f) => docs.push({
  type: 'foods', typeName: '乐山美食',
  id: f.id, name: f.name, county: f.county,
  level: f.category,
  text: `${f.name} ${f.category} ${f.taste} ${f.desc}`,
  source: f.source, image: f.image,
}))

// 美食打卡指南：公开报道整理的小吃街、人气店与伴手礼，供智能体做"吃什么"类问答
foodGuides.forEach((g) => {
  const shopText = (g.shops || [])
    .map((s) => `${s.name}${s.area ? `（${s.area}）` : ''}${s.note ? `：${s.note}` : ''}`)
    .join(' ')
  docs.push({
    type: 'foodGuide', typeName: '美食打卡指南',
    id: g.id, name: g.name, county: g.county,
    counties: g.counties || [],
    level: g.category,
    text: `${g.name} ${g.area || ''} ${g.category} ${(g.tags || []).join(' ')} `
      + `${(g.snacks || []).join(' ')} ${g.desc} 推荐店铺：${shopText}`,
    source: g.source, image: g.image,
  })
})

routes.forEach((r) => docs.push({
  type: 'routes', typeName: '研学路线',
  id: r.id, name: r.name, county: r.county,
  level: `${r.duration} · ${r.grade}`,
  text: `${r.name} ${r.theme} ${r.grade} ${r.duration} ${r.desc} ${r.goals.join(' ')} `
    + r.stops.map((s) => `${s.order} ${s.name} ${s.task} ${s.think}`).join(' '),
  source: r.source, image: r.cover,
}))

// 停用词 / 高频虚词
const STOP = new Set([
  '的', '了', '呢', '吗', '啊', '呀', '与', '和', '及', '在', '为', '是',
  '我', '你', '他', '她', '它', '们', '这', '那', '有', '什', '么', '怎',
  '哪', '多', '少', '个', '把', '被', '让', '给', '对', '从', '到', '也',
  '都', '要', '会', '能', '可', '以', '于', '之', '其', '或', '而', '又',
  '一', '二', '三', '句', '话', '讲', '说', '问', '下', '上', '里', '吗',
  '介绍', '一下', '怎么', '什么', '为什么', '如何', '哪些', '怎样',
])

// 生成二元字组集合
function bigrams(str) {
  const s = String(str).toLowerCase().replace(/[\s，。、？?！!：；'"'""''（）()【】.,]/g, '')
  const set = new Set()
  for (let i = 0; i < s.length - 1; i++) {
    const bg = s.slice(i, i + 2)
    if (![...bg].some((ch) => STOP.has(ch))) set.add(bg)
  }
  return set
}

// 口语问法 → 资料用词的扩展：解决"用户问修建、资料写开凿"这类字面不匹配
// 只做并集扩展（不替换原词），宁可多召回，也不漏掉本该命中的资料。
const QUERY_EXPAND = [
  [/[修建造雕凿]/, '开凿 建造 修建 雕刻 营造'],
  [/谁|何人|什么人|哪个人|主持/, '人物 主持 传承人'],
  [/什么时候|何时|哪年|始于|年间|朝代|建于/, '年代 始建于 年间'],
  [/吃|好吃|美食|特产|小吃|口味|味道|早餐|夜宵|网红|打卡|店铺|伴手礼/,
    '美食 小吃 特色 风味 味道 人气 推荐 店铺 伴手礼'],
  [/怎么去|交通|门票|多少钱|开放时间|几点|去哪|哪里玩/, '路线 门票 景区 开放 游览'],
  [/故事|传说|来历|典故/, '故事 传说 历史'],
  [/怎么|如何|流程|制作/, '工序 技艺 制作 材料'],
]
function queryBigrams(q) {
  let extra = ''
  QUERY_EXPAND.forEach(([re, words]) => { if (re.test(q)) extra += ' ' + words })
  const set = bigrams(q)
  bigrams(extra).forEach((b) => set.add(b))
  return set
}

// 问法意图：用于给美食/研学类资料加权，避免"在犍为吃什么"被文物条目抢走
const FOOD_INTENT_RE =
  /吃|美食|小吃|好吃的|好吃|味道|早餐|夜宵|夜饭|网红|打卡|店铺|伴手礼|特产|馋|钵钵鸡|甜皮鸭|跷脚牛肉|豆腐脑|烧麦|蛋烘糕|冰粉|米花糖|叶儿粑|串串|油炸|鳝丝|麻辣烫|豆花|鱼头|茶叶|水果/
const TRAVEL_INTENT_RE =
  /去哪|哪里玩|怎么玩|游玩|景点|景区|路线|安排|行程|一日游|两日游|门票|研学/

// 区县别名：用于把"犍为吃什么"精确路由到犍为美食资料
const COUNTY_ALIASES = [
  { id: 'shizhong', names: ['市中区', '中心城区', '乐山城区', '上中顺', '张公桥', '嘉兴路', '东大街', '苏稽'] },
  { id: 'shawan', names: ['沙湾区', '沙湾', '郭沫若故里'] },
  { id: 'wutongqiao', names: ['五通桥区', '五通桥', '牛华', '西坝'] },
  { id: 'jinkouhe', names: ['金口河区', '金口河'] },
  { id: 'qianwei', names: ['犍为县', '犍为', '清溪古镇', '清溪'] },
  { id: 'jingyan', names: ['井研县', '井研'] },
  { id: 'jiajiang', names: ['夹江县', '夹江'] },
  { id: 'muchuan', names: ['沐川县', '沐川'] },
  { id: 'ebian', names: ['峨边彝族自治县', '峨边'] },
  { id: 'mabian', names: ['马边彝族自治县', '马边'] },
  { id: 'emeishan', names: ['峨眉山市', '峨眉山', '峨眉'] },
]

export function countyIdsInQuery(text) {
  const s = String(text || '').toLowerCase().replace(/\s+/g, '')
  return COUNTY_ALIASES.filter((c) => c.names.some((n) => s.includes(n.toLowerCase()))).map((c) => c.id)
}

// 把"吃什么呢""那里有什么好玩的"这类省略问法，结合最近两轮对话补全为可检索的问题
export function resolveQuestion(question, history = []) {
  const q = String(question || '').trim()
  if (!q) return q
  const prevUsers = (Array.isArray(history) ? history : [])
    .filter((m) => m && m.role !== 'system' && (m.text || m.content))
    .slice(-4)
    .reverse()
    .map((m) => String(m.text || m.content))

  const isEllipsis = /^(那|这|这里|这边|它|还有|再|推荐|吃什么|吃啥|好吃的|有什么|怎么安排|去哪|哪儿|怎么玩)/.test(q)
    || /^(呢|吗|呀)\s*$/.test(q)
  if (!isEllipsis) {
    // 泛问"吃什么"默认按乐山本地理解，补一个本地锚点提升召回
    if (FOOD_INTENT_RE.test(q)
      && !q.includes('乐山')
      && !COUNTY_ALIASES.some((c) => c.names.some((n) => q.includes(n)))) {
      return `乐山 ${q}`
    }
    return q
  }

  for (const prev of prevUsers) {
    const ids = countyIdsInQuery(prev)
    if (ids.length) {
      const names = ids.map((id) => COUNTY_ALIASES.find((c) => c.id === id).names[0]).join('、')
      return `${names} ${q}`
    }
  }
  return `乐山 ${q}`
}

export function questionIntent(text) {
  const q = String(text || '')
  return {
    food: FOOD_INTENT_RE.test(q),
    travel: TRAVEL_INTENT_RE.test(q),
  }
}

// ============================================================
// 领域围栏：只服务乐山市及下辖 11 区县的地方文化话题
// 依据全量实体名（含共建入库）+ 区县名 + 文化类关键词，命中任一即视为域内。
// ============================================================
const LOCAL_KEYWORDS = [
  '乐山', '嘉州', '峨眉', '峨边', '马边', '犍为', '井研', '夹江', '沐川',
  '沙湾', '五通桥', '金口河', '市中区', '大佛', '佛都', '报国寺', '伏虎寺',
  '金顶', '罗城', '嘉阳', '文庙', '古镇', '苏稽', '西坝', '非遗', '文物',
  '古迹', '史料', '地方志', '文史', '民俗', '节庆', '研学', '路线', '传承',
  '竹纸', '年画', '草龙', '美食', '跷脚', '甜皮鸭', '豆腐脑', '钵钵鸡',
  '叶儿粑', '郭沫若', '李调元', '张大千', '建制', '地名', '区县', '景点',
  '景区', '门票', '一日游', '两日游', '游江', '三江', '凌云', '乌尤',
]
const OTHER_PLACE_RE =
  /成都|重庆|北京|上海|广州|深圳|杭州|西安|武汉|长沙|昆明|贵阳|拉萨|乌鲁木齐|哈尔滨|青岛|厦门|南京|苏州|天津|日本|韩国|泰国|欧洲|美国/

export function isLocalQuestion(query, refs = [], history = []) {
  const raw = String(query || '').trim()
  if (!raw) return false
  const q = resolveQuestion(raw, history).toLowerCase().replace(/\s+/g, '')
  if (LOCAL_KEYWORDS.some((w) => q.includes(w.toLowerCase()))) return true
  // 本站就是乐山本地文化平台："吃什么/推荐店铺"这类服务性问题默认按乐山理解，
  // 不再因为没写出"乐山"二字就生硬拒答；明确提到外地且没有本地词时才拒绝。
  if (FOOD_INTENT_RE.test(q) || TRAVEL_INTENT_RE.test(q)) {
    return !OTHER_PLACE_RE.test(raw) || LOCAL_KEYWORDS.some((w) => q.includes(w.toLowerCase()))
  }
  // 全量实体名（含共建）完整命中，或检索命中的条目名被问题包含
  const pool = getDocs().length ? getDocs() : refs
  return pool.some((d) => {
    const n = String(d.name || '').toLowerCase()
    return n.length >= 2 && q.includes(n)
  })
}

// 预计算文档 bigram
docs.forEach((d) => {
  d._bg = bigrams(d.text)
  d._nameBg = bigrams(d.name)
})

// ============================================================
// 共建入库条目（cm-*）纳入检索层
// 后台审核通过并入库后，这些记录会出现在 /api/<type> 里。这里在运行时把它们
// 拉取并归一化为与静态 docs 一致的文档形状，使「全域检索」与「文脉智能体」
// 都能检索到共建内容（后端未启动时回落到本地静态库，不含共建条目）。
// ============================================================
const COMMUNITY_TYPES = ['relics', 'heritage', 'figures', 'customs', 'scenic', 'foods']
const COMMUNITY_TYPE_NAME = {
  relics: '文物古迹', heritage: '非物质文化遗产', figures: '历史人物',
  customs: '民俗节庆', scenic: '景点景区', foods: '乐山美食',
}

let communityDocs = []
let communityLoading = false
let communityReady = false

function firstImageOf(row) {
  if (Array.isArray(row.images)) return row.images[0] || null
  if (typeof row.images === 'string') {
    try { const a = JSON.parse(row.images); return Array.isArray(a) ? (a[0] || null) : null } catch { /* noop */ }
  }
  return row.image || null
}

// 把后端主表行归一化为检索文档（仅处理 cm- 前缀的共建入库记录）
function docFromRow(type, row) {
  if (!row || !row.id || !String(row.id).startsWith('cm-')) return null
  const county = row.county || ''
  let text = ''
  if (type === 'relics') text = `${row.name} ${row.level || ''} ${row.desc || ''}`
  else if (type === 'heritage') text = `${row.name} ${row.level || ''} ${row.desc || ''} ${row.craft || ''} ${row.inheritor || ''}`
  else if (type === 'figures') text = `${row.name} ${row.dynasty || ''} ${row.title || ''} ${row.desc || ''} ${row.story || ''}`
  else if (type === 'customs') text = `${row.name} ${row.time || ''} ${row.category || ''} ${row.desc || ''} ${row.activity || ''}`
  else if (type === 'scenic') text = `${row.name} ${row.grade || ''} ${row.category || ''} ${row.highlight || ''} ${row.ticket || ''} ${row.desc || ''}`
  else if (type === 'foods') text = `${row.name} ${row.category || ''} ${row.taste || ''} ${row.desc || ''}`
  else return null
  return {
    type,
    typeName: COMMUNITY_TYPE_NAME[type] || type,
    id: row.id,
    name: row.name,
    county,
    level: row.level || row.dynasty || row.grade || row.time || row.category || '',
    text: text.trim(),
    source: row.source || '',
    image: firstImageOf(row),
    community: true,
  }
}

// 拉取共建入库条目并预计算 bigram（幂等：已在加载中则直接返回）
export function refreshCommunityDocs() {
  if (communityLoading) return Promise.resolve()
  communityLoading = true
  return Promise.all(
    COMMUNITY_TYPES.map(async (t) => {
      try {
        const rows = await fetchCatalog(t)
        return (rows || []).map((r) => docFromRow(t, r)).filter(Boolean)
      } catch {
        return []
      }
    })
  )
    .then((lists) => {
      const out = []
      lists.forEach((l) => l.forEach((d) => { d._bg = bigrams(d.text); d._nameBg = bigrams(d.name); out.push(d) }))
      communityDocs = out
      communityReady = true
    })
    .finally(() => { communityLoading = false })
}

// 合并静态库 + 共建库的检索文档集合
export function getDocs() {
  return docs.concat(communityDocs)
}

export function countyNameOf(id) {
  return counties.find((c) => c.id === id)?.name || ''
}

// 主检索
export function search(query, topK = 4, history = []) {
  const resolved = resolveQuestion(query, history)
  const q = String(resolved).toLowerCase()
  const qBg = queryBigrams(q)
  const intent = questionIntent(q)
  const countyIds = countyIdsInQuery(q)

  const scored = getDocs().map((d) => {
    let score = 0

    // 名称完整命中（最高权重）
    if (d.name && q.includes(String(d.name).toLowerCase())) score += 12

    // 名称 bigram 命中
    let nameHit = 0
    d._nameBg.forEach((b) => { if (qBg.has(b)) nameHit += 1 })
    score += nameHit * 2.5

    // 正文 bigram 命中
    let bodyHit = 0
    d._bg.forEach((b) => { if (qBg.has(b)) bodyHit += 1 })
    score += bodyHit

    // 区县名命中
    const cname = countyNameOf(d.county)
    if (cname && q.includes(cname.replace('区', '').replace('县', '').replace('彝族自治', ''))) {
      score += 1.5
    }

    // 意图加权：问"吃什么"时美食指南/美食条目优先，问行程时路线景区优先
    if (intent.food && (d.type === 'foodGuide' || d.type === 'foods')) score += 7
    if (intent.travel && (d.type === 'routes' || d.type === 'scenic')) score += 4
    // 泛问"吃什么"先给能边逛边吃的街区，伴手礼放到追问里；明确问伴手礼时再置顶
    if (intent.food && d.id === 'guide-city-streets') score += 4
    if (intent.food && d.id === 'guide-souvenirs') score -= 3
    if (/伴手礼|带回家|送人|特产/.test(q) && d.id === 'guide-souvenirs') score += 12
    if (/小吃街|美食街|街区|逛吃|哪里吃|去哪吃/.test(q) && d.id === 'guide-city-streets') score += 10

    // 区县精确加权：多区县指南只要包含目标区县也加权
    if (countyIds.length && (
      countyIds.includes(d.county)
      || (Array.isArray(d.counties) && d.counties.some((id) => countyIds.includes(id)))
    )) score += 6
    if (countyIds.length && d.county === 'all') score += 2

    return { d, score }
  })

  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
    .map((x) => x.d)
}

// 取出条目的核心正文（用于喂给大模型 / 本地模板）
export function docBody(d) {
  if (d.type === 'relics') {
    const r = relics.find((x) => x.id === d.id)
    return r ? r.desc : d.text
  }
  if (d.type === 'heritage') {
    const h = heritage.find((x) => x.id === d.id)
    if (!h) return d.text
    return h.inheritor ? `${h.desc}${h.craft ? ` 技艺流程：${h.craft}` : ''} 传承人：${h.inheritor}` : `${h.desc}${h.craft ? ` 技艺流程：${h.craft}` : ''}`
  }
  if (d.type === 'figures') {
    const f = figures.find((x) => x.id === d.id)
    return f ? `${f.desc}${f.story ? ` ${f.story}` : ''}` : d.text
  }
  if (d.type === 'customs') {
    const c = customs.find((x) => x.id === d.id)
    return c ? `${c.desc}${c.activity ? ` 主要活动：${c.activity}` : ''}` : d.text
  }
  if (d.type === 'scenic') {
    const s = scenic.find((x) => x.id === d.id)
    return s ? `${s.desc} 看点：${s.highlight} 门票：${s.ticket}` : d.text
  }
  if (d.type === 'foodGuide') {
    const g = foodGuides.find((x) => x.id === d.id)
    if (!g) return d.text
    const shops = (g.shops || [])
      .map((s) => `${s.name}${s.area ? `（${s.area}）` : ''}${s.note ? `，${s.note}` : ''}`)
      .join('；')
    return `${g.desc} 涉及品类：${(g.snacks || []).join('、')}。`
      + `${shops ? `公开报道推荐店铺：${shops}。` : ''}`
      + `资料来源：${g.sourceName || g.source}${g.publishedAt ? `（${g.publishedAt}）` : ''}。`
      + `店铺经营、排队与价格可能变化，出行前请以商家最新信息为准。`
  }
  if (d.type === 'foods') {
    const f = foods.find((x) => x.id === d.id)
    return f ? `${f.desc} 口味：${f.taste}` : d.text
  }
  if (d.type === 'routes') {
    const r = routes.find((x) => x.id === d.id)
    if (!r) return d.text
    return `研学路线：${r.name}（${r.countyName}，${r.duration}，适合${r.grade}）。${r.desc} `
      + `研学目标：${r.goals.join('；')}。站点：`
      + r.stops.map((s) => `第${s.order}站 ${s.name}（${s.minutes}分钟）任务：${s.task} 思考题：${s.think}`).join(' ')
  }
  // 共建入库条目（无对应静态 JSON）：直接用归一化正文，并附入库说明
  if (d.community && d.imageNote) return `${d.text} ${d.imageNote}`
  return d.text
}

// 按类型 + id 精确取一条文档（用于详情页把当前条目绑定为 AI 上下文）
export function findDoc(type, id) {
  return docs.find((d) => d.type === type && d.id === id)
    || communityDocs.find((d) => d.type === type && d.id === id)
    || null
}

export function foodGuideById(id) {
  return foodGuides.find((g) => g.id === id) || null
}

// 全量检索（供全局检索页使用）：支持类别 / 区县筛选，关键词为空时按类别原序返回
export function searchAll(query, { types = null, county = null, limit = 80 } = {}) {
  let pool = getDocs()
  if (types && types.length) pool = pool.filter((d) => types.includes(d.type))
  if (county) pool = pool.filter((d) => d.county === county)

  const q = String(query || '').trim().toLowerCase()
  if (!q) return pool.slice(0, limit).map((d) => ({ d, score: 0 }))

  const qBg = queryBigrams(q)
  return pool
    .map((d) => {
      let score = 0
      // 名称完整命中（最高权重）
      if (d.name && q.includes(String(d.name).toLowerCase())) score += 12
      // 名称子串命中
      if (d.name && String(d.name).toLowerCase().includes(q)) score += 6
      let nameHit = 0
      d._nameBg.forEach((b) => { if (qBg.has(b)) nameHit += 1 })
      score += nameHit * 2.5
      let bodyHit = 0
      d._bg.forEach((b) => { if (qBg.has(b)) bodyHit += 1 })
      score += bodyHit
      const cname = countyNameOf(d.county)
      if (cname && q.includes(cname.replace('区', '').replace('县', '').replace('彝族自治', ''))) {
        score += 1.5
      }
      return { d, score }
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

export { docs }
