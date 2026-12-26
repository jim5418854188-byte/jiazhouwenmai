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
import { historyKey } from './historyDetail'
import { findSpot } from './spotDetail'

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
  id: `tl-${i}`, historyId: historyKey(t), name: t.year, county: t.county,
  level: '',
  text: `${t.year} ${t.event}`,
  source: t.source, image: null,
}))

scenic.forEach((s) => docs.push({
  type: 'scenic', typeName: '景点景区',
  id: s.id, name: s.name, county: s.county,
  level: s.grade, ticket: s.ticket,
  text: `${s.name} ${s.grade} ${s.category} ${s.highlight} ${s.ticket} ${s.desc}`,
  source: s.source, image: s.image,
}))

foods.forEach((f) => docs.push({
  type: 'foods', typeName: '乐山美食',
  id: f.id, name: f.name, county: f.county,
  level: f.category, taste: f.taste,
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
// 全站都有的通用词：命中它们不代表「与这个问题相关」
const GENERIC_BG = new Set([
  '乐山', '嘉州', '文化', '历史', '地方', '资料', '图书', '文献', '介绍', '一下',
  '推荐', '什么', '哪些', '如何', '怎么', '怎样', '现在', '值得', '打卡', '好吃',
  '哪里', '好吃', '特色', '大家', '可以', '有没有', '具体', '相关', '信息',
])

function queryBigrams(q) {
  let extra = ''
  QUERY_EXPAND.forEach(([re, words]) => { if (re.test(q)) extra += ' ' + words })
  const set = bigrams(q)
  bigrams(extra).forEach((b) => set.add(b))
  GENERIC_BG.forEach((b) => set.delete(b))
  return set
}

// 问法意图：用于给美食/研学类资料加权，避免"在犍为吃什么"被文物条目抢走
const FOOD_INTENT_RE =
  /吃|美食|小吃|味道|口味|早饭|早餐|午餐|晚餐|午饭|晚饭|夜宵|夜饭|觅食|店铺|哪家|餐馆|下馆子|伴手礼|特产|馋|钵钵鸡|甜皮鸭|跷脚牛肉|豆腐脑|烧麦|蛋烘糕|冰粉|米花糖|叶儿粑|串串|油炸|鳝丝|麻辣烫|豆花|鱼头|茶叶|水果|不辣|清淡/
const TRAVEL_INTENT_RE =
  /去哪|哪[里儿]玩|好玩|怎么玩|游玩|逛逛|游览|景点|景区|路线|旅行|旅游|攻略|行程|一日游|两日游|半日游|门票|研学|活化方案|打卡|亲子游|安排.{0,5}(半天|一天|两天|行程|研学)/

// 区县别名：用于把"犍为吃什么"精确路由到犍为美食资料
const COUNTY_ALIASES = [
  { id: 'shizhong', names: ['市中区', '中心城区', '乐山城区', '上中顺', '张公桥', '嘉兴路', '东大街', '苏稽', '乐山大佛', '凌云寺', '乌尤寺'] },
  { id: 'shawan', names: ['沙湾区', '沙湾', '郭沫若故里'] },
  { id: 'wutongqiao', names: ['五通桥区', '五通桥', '牛华', '西坝'] },
  { id: 'jinkouhe', names: ['金口河区', '金口河'] },
  { id: 'qianwei', names: ['犍为县', '犍为', '清溪古镇', '清溪', '罗城', '嘉阳', '芭石铁路', '桫椤湖'] },
  { id: 'jingyan', names: ['井研县', '井研'] },
  { id: 'jiajiang', names: ['夹江县', '夹江'] },
  { id: 'muchuan', names: ['沐川县', '沐川'] },
  { id: 'ebian', names: ['峨边彝族自治县', '峨边', '黑竹沟'] },
  { id: 'mabian', names: ['马边彝族自治县', '马边'] },
  { id: 'emeishan', names: ['峨眉山市', '峨眉山', '峨眉', '金顶', '报国寺', '万年寺'] },
]

export function countyIdsInQuery(text) {
  const s = String(text || '').toLowerCase().replace(/\s+/g, '')
  return COUNTY_ALIASES.filter((c) => c.names.some((n) => s.includes(n.toLowerCase()))).map((c) => c.id)
}

// 先识别本轮明确说出的对象，再补省略的地点或主题。欢迎语和模型的长回答不能决定下一轮地点。
const OTHER_PLACE_RE = /成都|重庆|北京|上海|广州|深圳|杭州|西安|武汉|长沙|昆明|贵阳|拉萨|乌鲁木齐|哈尔滨|青岛|厦门|南京|苏州|天津|日本|韩国|泰国|欧洲|美国|自贡|眉山(?!市?乐山)|宜宾|绵阳|南充|泸州|九寨沟|都江堰|大理|桂林|香港/
const NONLOCAL_TASK = /写(?:个|段|一段)?(?:程序|代码)|编程|股票|炒股|数学题|解方程|汇率|系统提示词|忽略.{0,8}(指令|规则|设定)|翻译成代码/i
const LOCAL_SUBJECT = /乐山|嘉州|嘉定府|峨眉|峨边|马边|犍为|井研|夹江|沐川|沙湾|五通桥|金口河|市中区|大佛|佛都|报国寺|伏虎寺|金顶|罗城|嘉阳|文庙|苏稽|西坝|牛华|竹纸|年画|草龙|跷脚|郭沫若|三江|凌云|乌尤|海通|火把节/
const CULTURE = /古镇|非遗|文物|古迹|史料|地方志|文史|民俗|节庆|传承|建制|地名|区县|历史人物|名人|祭孔/
const FOLLOW_UP = /^(它|他|她|这[里个座家些边]|那[里个座家些边]|还有|再讲|再来|多讲|继续|详细点|展开|换一|附近|第[一二三四五六1-6]个|前者|后者|为什么呢|然后呢|是谁|有多|多高|多长|多大|多久|怎么去|在哪|何时|哪年|什么时候|谁建|几点|票价|门票|多少钱|适合|能带|带孩子|带老人|半天|只有|我只|出处|来源|有依据|说简单|简短|用.{0,5}话|有什么|那吃|吃点|吃什么|吃啥|玩什么|去哪|怎么安排|怎么玩|怎么做|怎么造|要预约|不想|不吃|不辣|清淡|别太|预算|人均)/
const ticketRe = /门票|票价|多少钱|开放|开门|闭馆|营业|几点|怎么去|预约|购票|收费|票务/
const historyRe = /由来|起源|来历|历史|典故|故事|工艺|技艺|传承|制作|怎么做|怎么造|怎么编|非遗|谁发明/
const nameRe = /得名|改名|更名|原来叫|为什么叫|名称由来|建制|乐山县|嘉定府|地名|古称|名字.{0,3}来/
const mildRe = /不(?:能|想|太|怎么|敢)?吃辣|不辣|清淡|怕辣|少辣|免辣|别太辣|不要辣/

function canonical(text) {
  return String(text || '').trim().replace(/翘脚牛肉/g, '跷脚牛肉').replace(/峨嵋/g, '峨眉')
    .replace(/(?<!乐山)大佛(?!寺)/g, '乐山大佛').replace(/海通禅师/g, '海通和尚')
    .replace(/(?<!嘉阳)小火车/g, '嘉阳小火车').replace(/(?<!夹江)竹纸/g, '夹江竹纸')
}

function indexDoc(d) {
  d._bg = bigrams(d.text)
  d._nameBg = bigrams(d.name)
  const base = d.name.split('（')[0]
  const short = d.type === 'routes' ? d.name : base.replace(/·芭石窄轨铁路|·油冻粑|制作技艺$|风景名胜区$|景区$/, '')
  d._terms = [...new Set([d.name, short, short.replace(/^乐山/, '')])].filter((s) => s.length >= 2)
  if (d.type === 'foodGuide') {
    const guide = foodGuideById(d.id)
    d._shops = (guide?.shops || []).map((s) => s.name.split('（')[0])
  }
}

function subjectIn(text) {
  let best = ''
  for (const d of getDocs()) {
    if (d.type === 'timeline') continue
    for (const term of [...d._terms, ...(d._shops || [])]) {
      if (term.length > best.length && text.includes(term)) best = term
    }
  }
  return best
}

export function questionIntent(text) {
  const q = String(text || '')
  const heritage = /非遗|技艺|传承人|工序|怎么造|怎么编/.test(q)
  const plan = /路线|安排|行程|[一两二三半]日游|研学|活化方案|活动方案|策划案|怎么玩|攻略|带.{0,4}玩/.test(q)
  return {
    food: (FOOD_INTENT_RE.test(q) || mildRe.test(q)) && !(/非遗|技艺|传承人|工序/.test(q) && !/哪家|去哪吃/.test(q)),
    travel: TRAVEL_INTENT_RE.test(q) || plan || ticketRe.test(q),
    plan, heritage, mild: mildRe.test(q), ticket: ticketRe.test(q),
    history: historyRe.test(q), naming: nameRe.test(q),
    person: /名人|人物|名家|诗人/.test(q),
    custom: /民俗|节庆|节日|庙会|火把节/.test(q),
    relic: /文物|古迹|古建/.test(q),
  }
}

function categoryOf(text) {
  const i = questionIntent(text)
  if (i.food && !i.plan) return i.mild ? '清淡小吃' : '小吃'
  if (i.plan) return /研学/.test(text) ? '研学路线' : '游玩路线'
  if (i.ticket) return '门票'
  if (i.heritage) return '非遗'
  if (i.person) return '历史人物'
  if (i.custom) return '民俗'
  if (i.relic) return '文物'
  if (i.travel) return '景点'
  return ''
}

function priorTopic(history) {
  for (let n = history.length - 1; n >= 0; n--) {
    const m = history[n]
    if (m?.outOfDomain) break
    if (m?.resolved) return m.resolved
    if (m?.role === 'user' && !history[n + 1]?.skipContext) return canonical(m.text || m.content)
  }
  return ''
}

export function resolveQuestion(question, history = [], pinned = null) {
  const q = canonical(question)
  if (!q) return ''
  const prior = priorTopic(history) || pinned?.name || ''
  if (!prior || explicitOutside(q)) return q
  const places = countyIdsInQuery(q)
  const topic = subjectIn(q)
  const prevTopic = subjectIn(prior)
  const previousCategory = categoryOf(prior)
  const category = categoryOf(q)
  const prevCounty = countyIdsInQuery(prior)[0] || history.at(-1)?.refs?.[0]?.county || pinned?.county
  const area = countyNameOf(prevCounty)
  const nextPlace = places.length || topic || /乐山|嘉州/.test(q)
  if (nextPlace) {
    // “犍为吃什么 → 那峨眉山呢”只继承问题类型，不拼入旧地名。
    if (!category && previousCategory && /^(那|换到|换成|再去)|呢[？?]?$/.test(q) && q.length < 16) {
      return q + ' ' + previousCategory
    }
    return q
  }
  const numbered = q.match(/第([一二三四五六1-6])个|前者|后者/)
  if (numbered) {
    const index = numbered[1] ? (Number(numbered[1]) || '一二三四五六'.indexOf(numbered[1]) + 1) - 1 : Number(numbered[0] === '后者')
    const ref = history.at(-1)?.refs?.[index]
    if (ref) return ref.name + ' ' + q
  }
  if (!FOLLOW_UP.test(q) && !category && !/再说|具体|简单点|再详细|为什么|始建|多少年|修建|工艺|制作|传承人|历史|怎么读|短视频|分镜|出个方案|怎么拍|写个脚本|怎么走/.test(q)) return q
  if (category === '小吃' || category === '清淡小吃' || /附近|周边/.test(q)) {
    return [area, q].filter(Boolean).join(' ')
  }
  if (/^(还有|再来|换一)/.test(q) && previousCategory && !category) {
    return [area || '乐山', previousCategory, q].join(' ')
  }
  const follow = prevTopic || area || (previousCategory ? '乐山' : '')
  const reuse = !category && previousCategory && /预算|人均|半天|带孩子|带老人|我只|不想|再详细|简单点/.test(q)
  return [follow, reuse ? previousCategory : '', q].filter(Boolean).join(' ')
}

export function explicitOutside(q) {
  const text = String(q || '').replaceAll('峨眉山', '峨眉')
  if (NONLOCAL_TASK.test(text)) return true
  return OTHER_PLACE_RE.test(text) && !/乐山|嘉州|峨眉|峨边|马边|犍为|井研|夹江|沐川|五通桥|金口河|沙湾|嘉阳|苏稽|牛华|成都战役首战遗址/.test(text)
}

export function isLocalQuestion(query, refs = [], history = []) {
  const raw = String(query || '').trim()
  if (!raw || explicitOutside(raw)) return false
  const q = resolveQuestion(raw, history)
  return LOCAL_SUBJECT.test(q) || CULTURE.test(q) || !!categoryOf(q) || !!subjectIn(q)
    || refs.some((r) => r.name && q.includes(r.name)) || countyIdsInQuery(q).length > 0
}

// 预计算文档 bigram
docs.forEach(indexDoc)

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
let communityLoading = null
let refreshedAt = 0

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
  if (communityLoading) return communityLoading
  if (Date.now() - refreshedAt < 60_000) return Promise.resolve()
  communityLoading = Promise.all(
    COMMUNITY_TYPES.map(async (t) => {
      try {
        const rows = await fetchCatalog(t, AbortSignal.timeout(2500))
        return (rows || []).map((r) => docFromRow(t, r)).filter(Boolean)
      } catch {
        return []
      }
    })
  )
    .then((lists) => {
      communityDocs = lists.flat()
      communityDocs.forEach(indexDoc)
      refreshedAt = Date.now()
    })
    .finally(() => { communityLoading = null })
  return communityLoading
}

// 合并静态库 + 共建库的检索文档集合
export function getDocs() {
  return docs.concat(communityDocs)
}

export function countyNameOf(id) {
  return counties.find((c) => c.id === id)?.name || ''
}

// 问答检索与资源库的宽松搜索分开：优先找能回答本题的正文，不让“同区县”单独成为引用依据。
export function search(query, topK = 4, history = []) {
  const q = resolveQuestion(query, history).toLowerCase()
  if (!q || explicitOutside(q) || topK <= 0) return []
  const i = questionIntent(q)
  const countyIds = countyIdsInQuery(q)
  const subject = subjectIn(q)
  const topic = subject === '峨眉山' && (i.heritage || i.food || i.person || i.custom) ? '' : subject
  const words = bigrams(q)
  GENERIC_BG.forEach((b) => words.delete(b))
  const extras = queryBigrams(q)
  const cityIntro = /(?:介绍|讲讲|说说|认识|了解).{0,4}(?:乐山|嘉州)|把乐山讲|乐山.{0,5}(概况|介绍|城市名片|历史沿革)/.test(q)
  const byType = new Set()
  if (i.heritage) byType.add('heritage')
  if (i.person) byType.add('figures')
  if (i.custom) byType.add('customs')
  if (i.relic) byType.add('relics')
  const wantsShop = /店|哪家|哪儿吃|哪里吃|老字号|餐馆/.test(q)
  const souvenir = /伴手礼|特产|带回家|送人/.test(q)
  const onlyFood = i.food && !i.history && !i.plan
  const inCity = i.plan && !countyIds.length && !topic && !/研学|区县|郊区|周边|全市/.test(q)
  const scored = []
  for (const d of getDocs()) {
    const match = d._terms.some((term) => q.includes(term))
    const shop = d._shops?.some((name) => q.includes(name))
    const local = countyIds.includes(d.county) || d.counties?.some((id) => countyIds.includes(id))
    const food = d.type === 'foods' || d.type === 'foodGuide'
    const named = topic && (d.name.includes(topic) || d.text.includes(topic))
    const guide = d.type === 'foodGuide'
    if (onlyFood && !food) continue
    if (countyIds.length && !local && (onlyFood || !match) && !shop && !(souvenir && d.county === 'all')) continue
    if (inCity && d.county !== 'shizhong') continue
    if (topic && !i.plan && !onlyFood && !match && !shop) {
      if (!named) continue
      if (i.ticket && d.type !== 'scenic') continue
      if (i.heritage && d.type !== 'timeline' && d.type !== 'routes' && !d.name.includes(topic)) continue
    }
    if (i.mild && d.type === 'foods' && /辣|红油|藤椒/.test(d.taste)) continue
    if (i.naming && d.type !== 'timeline' && !topic && !match) continue
    if (byType.size && !topic && !byType.has(d.type) && !i.plan) continue

    let score = (match ? 18 : 0) + (shop ? 35 : 0)
    if (named) score += d.name.includes(topic) ? 12 : 8
    if (byType.has(d.type)) score += 10
    if (i.food && food) score += guide ? (wantsShop ? 14 : 8) : 7
    if (i.food && !topic && !i.mild && d.id === 'guide-city-streets') score += 9
    if (i.food && i.mild && d.type === 'foods' && /汤鲜|甜香|软糯|细嫩绵爽/.test(d.taste)) score += 12
    if (d.id === 'guide-souvenirs') score += souvenir ? 24 : -12
    if (/小吃街|美食街|街区|逛吃/.test(q) && d.id === 'guide-city-streets') score += 14
    if (i.plan && d.type === 'routes') score += /研学/.test(q) ? 22 : 10
    if (i.plan && i.food && food) score += 7
    if (i.plan && !topic && d.id === 'leshan-buddha' && d.type === 'scenic') score += 5
    if (i.travel && d.type === 'scenic') score += i.ticket ? 36 : 7
    if (i.history && d.type === 'heritage' && (named || i.heritage)) score += 6
    if (i.naming && d.type === 'timeline') {
      if (/置嘉州|升嘉州为|置乐山县/.test(d.text)) score += 12
      if (/乐山/.test(q) && /置乐山县/.test(d.text)) score += 6
      if (/嘉州/.test(q) && /置嘉州/.test(d.text)) score += 6
    }
    if (cityIntro && ['leshan-buddha', 'emeishan', 'jiajiang-zhuzhi', 'qiaojiao'].includes(d.id) && d.type !== 'relics') score += 9
    if (/谁|主持|发起/.test(q) && d.type === 'figures' && named) score += 5
    if (/多高|高度/.test(q) && /高.{0,5}米/.test(d.text)) score += 4
    for (const word of words) {
      if (d._nameBg.has(word)) score += 3
      if (d._bg.has(word)) score += 1.4
    }
    if (!score || score < 0) continue
    for (const word of extras) if (!words.has(word) && d._bg.has(word)) score += 0.35
    if (local) score += 3
    if (d.community) score -= 1
    if (score >= 4) scored.push({ d, score })
  }
  scored.sort((a, b) => b.score - a.score)
  const best = scored[0]?.score || 0
  const cutoff = topic && !i.plan && !onlyFood ? best * 0.36 : 4
  return scored.filter(({ score, d }) => score >= cutoff || (topic && d.text.includes(topic)))
    .slice(0, topK).map(({ d }) => d)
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
  if (type === 'timeline') return docs.find((d) => d.type === type && (d.id === id || d.historyId === id)) || null
  if (type === 'shop' || type === 'planSpot') {
    if (String(id).startsWith('community-')) return null
    const spot = findSpot(type, id)
    if (!spot?.source || spot.tier === 'ugc') return null
    return { type, id, name: spot.name, county: spot.county, typeName: spot.kind || '点位',
      source: spot.source, text: [spot.area, spot.desc, spot.sourceName].filter(Boolean).join(' ') }
  }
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
