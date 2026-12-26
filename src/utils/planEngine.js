// ============================================================
// 嘉州活化方案 · 规则生成引擎（一期）
// 原则：候选点位全部来自本地已溯源数据，引擎只做「理解 → 筛选 → 编排」；
//       不联网、不编店名、不编坐标，离线也能跑，答辩可演示。
// ============================================================
import planSpots from '../data/plan-spots.json'
import optionsData from '../data/plan-options.json'
import counties from '../data/counties.json'
import scenicList from '../data/scenic.json'
import routes from '../data/routes.json'
import relics from '../data/relics.json'
import heritage from '../data/heritage.json'
import { seasonFitOf, getHours, windowOf } from './hours'

export const OPTION_GROUPS = optionsData.groups || []
export const PROMPTS = optionsData.prompts || []
export const BASE_SPOTS = Array.isArray(planSpots) ? planSpots : []

// 方案点位里有一部分是景区（名称与 scenic.json 一致），
// 用来接营业时间与花季约束；对不上就按普通点位处理。
const SCENIC_BY_NAME = new Map(
  (Array.isArray(scenicList) ? scenicList : []).map((s) => [s.name, s.id]),
)

// 研学站保留原始档案的类型、编号和课程时长。非遗是学习主题，不代表现场可预约的商家。
const studyCatalog = { relics, heritage, scenic: scenicList }
const studySpots = routes.flatMap((route) => route.stops.flatMap((stop) => {
  const doc = studyCatalog[stop.refType]?.find((item) => item.id === stop.refId)
  if (!doc?.source || doc.county !== route.county || /未对外开放|暂停开放|禁止进入/.test(doc.ticket)) return []
  if (BASE_SPOTS.some((spot) => spot.name === doc.name || spot.name === doc.name + '景区')) return []
  const craft = stop.refType === 'heritage'
  return [{
    id: doc.id, type: stop.refType, county: route.county, area: countyName(route.county), name: doc.name,
    kind: craft ? '学' : '逛', category: craft ? '非遗研学' : stop.refType === 'scenic' ? '研学景点' : '文物考察',
    tags: ['研学', '文史', craft ? '非遗' : '景点', ...(/造纸|抄纸|木版|编织|扎制/.test(stop.task) ? ['手作'] : [])],
    slots: ['morning', 'noon', 'afternoon'], minutes: stop.minutes, budget: null, tier: 'study',
    effort: /登山|登高|爬坡|峨眉山 |美女峰/.test(doc.name + ' ' + stop.task) ? '爬坡' : '体力要求待确认',
    desc: stop.task, openHint: '研学建议：' + stop.task, source: doc.source, sourceName: doc.name + '档案',
    routeId: route.id, order: stop.order,
  }]
}))

const CN = { 零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 百: 100 }

/** 中文数字 → 阿拉伯数字，支持「三 / 十五 / 二十三 / 一百 / 100」 */
function toNum(raw) {
  if (raw == null) return null
  const s = String(raw).trim()
  if (/^\d+$/.test(s)) return Number(s)
  if (!/^[\u4e00-\u9fa5]+$/.test(s)) return null
  let total = 0
  let section = 0
  let cur = 0
  for (const ch of s) {
    const v = CN[ch]
    if (v == null) return null
    if (v === 100) { section += (cur || 1) * 100; cur = 0 }
    else if (v === 10) { section += (cur || 1) * 10; cur = 0 }
    else cur = v
  }
  total = section + cur
  return total || null
}

/** 抽取时刻，返回分钟数（自 0:00 起）。识别 15:30、下午三点半、晚上八点 */
function toClock(raw, meridiem) {
  let h = null
  let m = 0
  const s = String(raw || '').trim()
  const md = s.match(/^(\d{1,2})\s*[:：]\s*(\d{2})$/)
  const cn = s.match(/^([一二三四五六七八九十两\d]{1,3})\s*[点时]\s*(半|[一二三四五六七八九十\d]{1,2}分?)?$/)
  if (md) { h = Number(md[1]); m = Number(md[2]) }
  else if (cn) {
    h = toNum(cn[1])
    const rest = (cn[2] || '').trim()
    if (rest === '半') m = 30
    else if (rest) m = toNum(rest.replace('分', '')) || 0
  }
  if (h == null || h < 0 || h > 24) return null
  const pm = /下午|傍晚|晚上|夜里|晚/.test(meridiem || '')
  const am = /上午|早上|清晨|早晨/.test(meridiem || '')
  if (pm && h < 12) h += 12
  if (am && h === 12) h = 0
  // 没有上下午但写「三点」通常指下午，按 15 点处理更符合口语
  if (!pm && !am && /[一二三四五六七八九十两]/.test(s) && h >= 1 && h <= 7) h += 12
  return h * 60 + Math.min(m, 59)
}

const hhmm = (mins) => {
  const v = Math.max(0, Math.min(24 * 60, Math.round(mins)))
  return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`
}

// 明确否定的口语 → 硬排除；其余「不想排队」类为软减分
const NEG_RULES = [
  { re: /(不|别|忌|不敢|不能|少吃|避免)[^，。；、,!？\s]{0,4}(辣|红油|麻辣|重口)/g, hard: ['辣', '红油', '火锅', '酸辣'], label: '不吃太辣' },
  { re: /(不|别|忌|不能|不吃)[^，。；、,!？\s]{0,3}(香菜|葱|蒜|牛肉|内脏|肥肠|鸭|串串|油炸|冰|甜)/g, hard: null, label: '忌口' },
  { re: /(不|别|不想|不爱|懒得|免|拒绝|受不了)[^，。；、,!？\s]{0,5}(排[^，。；、,!？\s]{0,3}队|排队|等号|人挤|人多|扎堆|拥挤)/g, soft: ['排队', '网红', '打卡', '夜市'], label: '不想排长队' },
  { re: /(不|别|不想|不能|少)[^，。；、,!？\s]{0,5}(爬坡|爬|上坡|台阶|登高)/g, soft: ['爬坡', '登高', '徒步'], label: '不想爬坡' },
  { re: /(不|别|不想|少)[^，。；、,!？\s]{0,5}(走路|步行|暴走|走太多)/g, soft: ['Citywalk', '徒步', '骑行'], label: '不想走太多路' },
  { re: /(不|别|不想|不爱|嫌)[^，。；、,!？\s]{0,5}(商业化|太商业|商场|商圈)/g, soft: ['商圈', '购物'], label: '避开商圈' },
  { re: /(不|别|不想|不爱|怕)[^，。；、,!？\s]{0,5}(晒|太阳|下雨|雨)/g, soft: ['公园', '登高', '徒步'], label: '想避开日晒雨淋' },
  { re: /(不|别|不想|早点回|太晚|熬夜|走夜路)[^，。；、,!？\s]{0,5}(晚|夜|深夜)/g, soft: ['夜游', '夜宵', '深夜', '夜景'], label: '不想太晚' },
  // 先把「不想吃东西 / 别安排饭」摘掉，避免下面把「吃」误读成想吃
  { re: /(不|别|不想|不爱|不用|少)[^，。；、,!？\s]{0,3}(吃东西|吃点东西|吃点|吃饭|吃)/g, soft: [], label: '这趟不安排吃的' },
]

// ------------------------------------------------------------
// 意图族：人说话不会按标签来。「想看景点和吃东西」是两类诉求，
// 必须分别识别、分别留站位，不能因为「吃」的点位多就全排成吃的。
// 每个意图自带可归属的点位 kind 与语义标签，供配额编排使用。
// ------------------------------------------------------------
const INTENTS = [
  {
    id: 'sight', label: '想看景点、四处逛逛', verb: '看景点', title: '看景',
    words: ['景点', '景区', '看景', '风景', '风光', '山水', '大佛', '看大佛', '逛逛', '逛一逛',
      '走走看看', '走走', '游览', '观光', '玩什么', '想玩', '去哪玩', '看看', '看古迹', '古迹',
      '名胜', '遗址', '博物馆', '转转', '溜达', '散步', '爬爬', '登高', '看江', '江边', '老街', '古镇'],
    kinds: ['逛', '拍', '学', '夜'],
    tags: ['名胜', '景点', '世界遗产', '古迹', '江景', '古镇', '文史', '公园', '登高', '老巷', 'Citywalk', '非遗', '夜游'],
  },
  {
    id: 'food', label: '想吃点当地东西', verb: '吃东西', title: '尝味',
    words: ['吃东西', '吃点东西', '吃点', '吃一点', '尝尝', '尝一尝', '尝个', '小吃', '美食',
      '好吃的', '好吃', '吃饭', '吃', '扫街', '吃货', '填肚子', '肚子饿', '当地味道',
      '特色小吃', '午餐', '晚饭', '早饭', '早餐', '夜宵'],
    kinds: ['吃'],
    tags: ['本地老味', '网红', '第一次来'],
  },
  {
    id: 'photo', label: '想拍照出片', verb: '拍照', title: '出片',
    words: ['拍照', '出片', '拍点', '拍照片', '打卡', '写真', '发朋友圈', '小红书'],
    kinds: ['拍', '逛'], tags: ['拍照', '江景'],
  },
  {
    id: 'craft', label: '想体验非遗手作', verb: '做手作', title: '手作',
    words: ['手作', '手工', '做点东西', 'DIY', '体验一下', '非遗体验', '非遗'],
    kinds: ['学'], tags: ['非遗', '文史', '手作'],
  },
  {
    id: 'buy', label: '想带点伴手礼', verb: '带伴手礼', title: '带得走',
    words: ['伴手礼', '买点', '带点', '土特产', '手信', '带回家', '购物'],
    kinds: ['买'], tags: ['伴手礼', '打包', '土特产'],
  },
]
const INTENT_TITLE = Object.fromEntries(INTENTS.map((i) => [i.id, i.title]))
const INTENT_BY_ID = Object.fromEntries(INTENTS.map((i) => [i.id, i]))

const DURATION_RULES = [
  { re: /两\s*个?\s*小时|2\s*小时|一个?多小时/, minutes: 120, label: '两小时以内' },
  { re: /半\s*[天日]|一\s*上午|一\s*下午/, minutes: 240, label: '半天' },
  { re: /一\s*整?\s*天|全\s*天|一天一夜|一日游/, minutes: 480, label: '一整天' },
  { re: /两\s*天|双休|周末两天/, minutes: 960, label: '两天' },
  { re: /慢悠悠|慢慢来|不赶|放空|悠闲/, minutes: 420, label: '慢节奏' },
  { re: /只玩晚上|晚上才|夜猫子|夜里出发/, minutes: 240, label: '只玩晚上', slots: ['evening'] },
]

const COMPANY_RULES = [
  { re: /一个人|独自|独处|自己一个人/, label: '一个人', tags: ['独处', '安静'] },
  { re: /两个人|二人|情侣|约会|对象|女朋友|男朋友|带对象/, label: '两个人', tags: ['浪漫', '拍照'] },
  { re: /带娃|带小孩|带孩子|亲子|小朋友|带父母|带爸妈|带老人|一家人/, label: '带家人', tags: ['亲子', '安静'] },
  { re: /一群|朋友|室友|同学|闺蜜|兄弟|团建/, label: '一群朋友', tags: ['朋友聚会', '热闹'] },
  { re: /学生党|学生|穷游/, label: '学生党', tags: ['省钱', '学生党'] },
]

const COUNTY_ALIAS = {
  市中区: 'shizhong', 中心城区: 'shizhong', 城区: 'shizhong', 苏稽: 'shizhong', 张公桥: 'shizhong',
  上中顺: 'shizhong', 世豪: 'shizhong', 东大街: 'shizhong', 嘉兴路: 'shizhong',
  峨眉: 'emeishan', 峨眉山: 'emeishan', 犍为: 'qianwei', 夹江: 'jiajiang',
  五通桥: 'wutongqiao', 沙湾: 'shawan', 井研: 'jingyan', 沐川: 'muchuan',
  峨边: 'ebian', 马边: 'mabian', 金口河: 'jinkouhe',
  嘉阳: 'qianwei', 罗城: 'qianwei', 清溪古镇: 'qianwei', 牛华: 'wutongqiao', 西坝: 'wutongqiao',
  黑竹沟: 'ebian', 乐山大佛: 'shizhong', 郭沫若故居: 'shawan', 东风堰: 'jiajiang',
}

const SELECTED = (groups, id, optId) => {
  const g = groups.find((x) => x.id === id)
  return (g?.options || []).find((x) => x.id === optId) || null
}

/**
 * 把「自由输入 + 可选宽维度」解析成可回显的约束。
 * 第一步不强制任何选择，全部留空也能得出一个随性方案。
 */
export function parseBrief(freeText, selections = {}, flags = {}) {
  const raw = String(freeText || '').trim()
  const exclude = Array.isArray(flags.exclude) ? flags.exclude : []
  let clean = raw
  const wantTags = []
  const softAvoid = []
  const hardAvoid = []
  const understood = []
  const selectedLabels = []
  const constraints = {
    minutes: 240,
    budget: null,
    slots: null,
    preferSlots: null,
    county: null,
    deadline: null,
    company: null,
    includeUgc: !!flags.includeUgc,
    // 出行日期：默认今天。营业时间、闭馆日、花季都按这一天判断，
    // 否则会出现「冬天给你排海棠」「周一给你排闭馆的文庙」。
    date: flags.date ? new Date(flags.date) : new Date(),
  }
  const primaryTags = []
  const intents = []
  const matchedWords = []

  // 1) 否定口语先摘掉，避免「不吃辣」被词典反向理解成想吃辣
  for (const rule of NEG_RULES) {
    if (rule.label && exclude.includes(rule.label)) continue
    const found = clean.match(rule.re)
    if (!found || !found.length) continue
    clean = clean.replace(rule.re, ' ')
    if (rule.hard) hardAvoid.push(...rule.hard)
    if (rule.soft) softAvoid.push(...rule.soft)
    if (rule.label === '忌口') {
      const food = found[0].match(/(香菜|葱|蒜|牛肉|内脏|肥肠|鸭|串串|油炸|冰|甜)/)
      if (food) hardAvoid.push(food[1])
    }
    if (rule.label && !understood.includes(rule.label)) understood.push(rule.label)
  }

  // 1.5) 意图族：先读懂「这趟到底想干几件事」。
  //      按命中词长度取最长的一条，避免「吃东西」被单字「吃」抢走；
  //      一个意图只记一次，多个意图并存时后面按配额各留站位。
  for (const it of INTENTS) {
    if (exclude.includes(it.label)) continue
    const hit = [...it.words]
      .sort((a, b) => b.length - a.length)
      .find((w) => clean.toLowerCase().includes(String(w).toLowerCase()))
    if (!hit) continue
    intents.push({ id: it.id, label: it.label, verb: it.verb, word: hit })
    // 意图标签只作软加分，不进 primary：否则「网红 / 本地老味」这类泛词
    // 会和「想吃甜口」抢权重，把甜品店挤到后面去。
    wantTags.push(...it.tags)
    matchedWords.push(hit)
    understood.push(it.label)
  }
  // 选择栏里那些明确写着「想看什么/想吃什么」的标签，也要转成意图
  for (const group of OPTION_GROUPS) {
    const picked = Array.isArray(selections[group.id]) ? selections[group.id] : []
    for (const optId of picked) {
      const opt = SELECTED(OPTION_GROUPS, group.id, optId)
      const guess = INTENTS.find((it) =>
        (opt?.label || '').includes(it.verb)
        || (opt?.tags || []).some((t) => it.tags.includes(t) && ['逛', '吃', '拍', '学', '买'].includes(String(t)))
      )
      if (guess && !exclude.includes(guess.label) && !intents.some((i) => i.id === guess.id)) {
        intents.push({ id: guess.id, label: guess.label, verb: guess.verb, word: opt.label })
        understood.push(guess.label)
      }
    }
  }

  // 2) 自由文本词典：命中即把「语义标签」和「原词」都记下，便于和点位 tags 对齐
  const lex = optionsData.lexicon || {}
  const KEY_LABEL = {
    拍照: '想拍照出片', 夜游: '想看夜景夜游', 夜宵: '想吃夜宵', 早餐: '想从早餐开局',
    甜品: '想吃甜口', 跷脚牛肉: '想喝跷脚牛肉汤', 甜皮鸭: '想吃甜皮鸭', 钵钵鸡: '想吃钵钵鸡',
    油炸: '想吃油炸串串', 叶儿粑: '想尝叶儿粑', 豆腐脑: '想吃豆腐脑', 伴手礼: '想带点伴手礼',
    非遗: '想体验非遗手作', 文史: '想补点文史', 江景: '想看江景', 古镇: '想逛古镇老街',
    Citywalk: '想 Citywalk', 老巷: '想钻老巷子', 安静: '想安静慢一点', 省钱: '想省着花',
    免费: '想尽量不花钱', 商圈: '想在商圈一带', 公园: '想去公园绿心', 亲子: '带家人',
    朋友聚会: '和朋友一起', 浪漫: '两个人', 宠物友好: '想带宠物', 避晒: '想避开日晒',
    避人潮: '想避开人潮', 辣: '想吃辣', 第一次来: '第一次来乐山',
  }
  for (const [key, words] of Object.entries(lex)) {
    if (KEY_LABEL[key] && exclude.includes(KEY_LABEL[key])) continue
    const hit = (words || []).find((w) => clean.toLowerCase().includes(String(w).toLowerCase()))
    if (!hit) continue
    wantTags.push(key, hit)
    primaryTags.push(key)
    matchedWords.push(hit)
    if (KEY_LABEL[key] && !understood.includes(KEY_LABEL[key])) understood.push(KEY_LABEL[key])
  }
  // 口语里的时段偏好（软）：只影响从几点开始排，不硬过滤点位
  if (/晚上|夜里|傍晚|入夜|夜生活|夜宵|夜游|夜景|晚饭|晚餐/.test(clean)) constraints.preferSlots = ['evening']
  else if (/下午|午后/.test(clean)) constraints.preferSlots = ['afternoon', 'evening']
  else if (/中午|午间|午饭/.test(clean)) constraints.preferSlots = ['noon', 'afternoon']
  else if (/早上|上午|清晨|一早/.test(clean)) constraints.preferSlots = ['morning', 'noon']

  // 3) 时长与时段
  for (const rule of DURATION_RULES) {
    if (!rule.re.test(clean)) continue
    constraints.minutes = rule.minutes
    if (rule.slots) constraints.slots = rule.slots
    understood.push(rule.label)
    clean = clean.replace(rule.re, ' ')
    break
  }

  // 4) 预算：「一百块」「预算 100」「50 元以内」「不花钱」
  //    数字字符集刻意排除「块/元/以」等字，避免贪婪吃进单位导致解析失败
  const NUM = '[零一二两三四五六七八九十百\\d]{1,4}'
  const budgetMatch = clean.match(new RegExp(`(?:预算|人均|花|控制在|不超过)\\s*(${NUM})\\s*(?:元|块|块钱)?`))
    || clean.match(new RegExp(`(${NUM})\\s*(?:元|块|块钱)(?:以内|左右|以下|内)?`))
  const freeWish = /(尽量免费|不花钱|零花费|免费为主)/.test(clean)
  if (freeWish) { constraints.budget = 0; understood.push('尽量不花钱') }
  else if (budgetMatch) {
    const n = toNum(budgetMatch[1])
    if (n != null && n >= 5 && n <= 5000) {
      constraints.budget = n
      understood.push(`人均约 ${n} 元`)
    }
  }

  // 5) 硬时间点：赶高铁 / 赶飞机 / 集合 / 到站
  //    刻意不认「慢一点」「差一点」这类口语：中文时刻必须带上下午、冒号或明确后缀
  const cnClock = '[一二三四五六七八九十两\\d]{1,3}\\s*[点时]\\s*(?:半|[一二三四五六七八九十\\d]{1,2}分?)?'
  const colonClock = '\\d{1,2}\\s*[:：]\\s*\\d{2}'
  const withMeridiem = clean.match(new RegExp(`(上午|下午|傍晚|晚上|早上|中午|夜里)\\s*(${cnClock}|${colonClock})`))
  const withColon = clean.match(new RegExp(`(${colonClock})`))
  const withSuffix = clean.match(new RegExp(`(${cnClock})\\s*(?:之前|前|以前|左右|出发|到|赶|集合)`))
  let clockHit = null
  if (withMeridiem) {
    const t = toClock(withMeridiem[2].replace(/\s/g, ''), withMeridiem[1])
    if (t != null) clockHit = { t, text: withMeridiem[0].replace(/\s/g, '') }
  }
  if (!clockHit && withColon) {
    const t = toClock(withColon[1].replace(/\s/g, ''), '')
    if (t != null) clockHit = { t, text: withColon[1].replace(/\s/g, '') }
  }
  if (!clockHit && withSuffix) {
    const t = toClock(withSuffix[1].replace(/\s/g, ''), '')
    if (t != null) clockHit = { t, text: withSuffix[0].replace(/\s/g, '') }
  }
  if (clockHit && /(高铁|火车|动车|车站|机场|飞机|集合|开会|上车|赶车|发车|到站|回程|大巴|客车|结束|收尾|之前|以前)/.test(clean)) {
    constraints.deadline = { minutes: clockHit.t, text: clockHit.text, note: '需要在此时前结束' }
    understood.push(`${clockHit.text} 前要收尾`)
    clean = clean.replace(clockHit.text, ' ')
  } else if (clockHit) {
    constraints.startAt = clockHit.t
    understood.push(`${clockHit.text} 出发`)
  }

  // 6) 同行人 / 身份
  for (const rule of COMPANY_RULES) {
    if (!rule.re.test(clean)) continue
    constraints.company = rule.label
    wantTags.push(...rule.tags)
    understood.push(rule.label)
    break
  }

  // 7) 区县 / 片区
  for (const [alias, id] of Object.entries(COUNTY_ALIAS)) {
    if (!raw.includes(alias) || exclude.includes(countyName(id) + '一带')) continue
    constraints.county = id
    understood.push(`${countyName(id)}一带`)
    break
  }

  // 8) 宽维度选择栏：可全跳过；选了就叠加，绝不覆盖自由输入的判断
  for (const group of OPTION_GROUPS) {
    const picked = Array.isArray(selections[group.id]) ? selections[group.id] : []
    for (const optId of picked) {
      const opt = SELECTED(OPTION_GROUPS, group.id, optId)
      if (!opt) continue
      selectedLabels.push(opt.label)
      wantTags.push(...(opt.tags || []))
      if (opt.avoid) softAvoid.push(...opt.avoid)
      if (opt.minutes != null) constraints.minutes = opt.minutes
      if (opt.slots) constraints.slots = opt.slots
      if (opt.county) constraints.county = opt.county
      if (opt.amount != null) constraints.budget = opt.amount
    }
  }

  // 9) 回显：把自由输入里读到的重点也列出来，让人能核对「我理解对了吗」
  const freeHints = []
  if (matchedWords.length) freeHints.push(`读到：${[...new Set(matchedWords)].slice(0, 6).join(' / ')}`)
  if (/第一次|头回来|初来/.test(clean)) { wantTags.push('第一次来'); freeHints.push('第一次来乐山') }
  if (/高铁|动车|车站/.test(clean)) freeHints.push('要赶车，动线不折返')
  if (!raw && !selectedLabels.length) freeHints.push('你没写需求，我按「随性半日」来排')

  return {
    raw,
    intents,
    wantTags: [...new Set(wantTags.filter(Boolean))],
    primaryTags: [...new Set(primaryTags)],
    softAvoid: [...new Set(softAvoid.filter(Boolean))],
    hardAvoid: [...new Set(hardAvoid.filter(Boolean))],
    constraints,
    understood: [...new Set(understood.filter(Boolean))].filter((x) => !exclude.includes(x)),
    freeHints,
    selectedLabels,
    hasInput: !!raw || selectedLabels.length > 0,
  }
}

export function countyName(id) {
  return counties.find((c) => c.id === id)?.name || '乐山'
}

/** 把审核通过的共建商家转成与 plan-spots 同形的候选点（三期入口） */
export function shopsAsSpots(shops = []) {
  if (!Array.isArray(shops)) return []
  return shops
    .filter((s) => s && s.name && s.status === 'passed')
    .map((s) => ({
      id: `community-${s.id}`,
      name: String(s.name).slice(0, 40),
      county: s.county || 'shizhong',
      area: s.area || s.place || countyName(s.county || 'shizhong'),
      kind: '吃',
      category: s.category || '本地小店',
      desc: String(s.desc || '由本地人通过文脉共建提交、经审核后收录。').slice(0, 160),
      tags: ['本地人', '共建已核实', '小众', ...(Array.isArray(s.tags) ? s.tags : [])],
      slots: ['noon', 'afternoon', 'evening'],
      minutes: 45,
      budget: 50,
      tier: 'community',
      heat: '本地人共建线索',
      openHint: '共建线索，出发前请自行核对营业时间',
      effort: '轻松',
      source: s.source || '',
      sourceName: s.sourceName || '嘉州文脉 · 本地人共建（审核通过）',
      type: 'planSpot',
      estimateNote: '用时与人均花费均为规划估算，非实测；实际以现场为准。',
    }))
}

const TIER_SCORE = { official: 3, media: 1.5, community: 2.5, ugc: -2, study: 3 }
const AREA_WORDS = ['世豪', '东大街', '箱箱街', '较场坝', '上中顺', '肖公嘴', '张公桥', '嘉兴路', '苏稽', '嘉定坊', '老霄顶', '文庙', '绿心', '婺嫣街']

function scoreSpot(spot, brief, maxMinutes = 0) {
  const c = brief.constraints
  const tags = Array.isArray(spot.tags) ? spot.tags : []
  const hay = [spot.name, spot.category, spot.area, spot.desc, ...tags].join(' ')

  // 硬排除：明确忌口、超时段、超预算、默认不进池的探店线索
  if (spot.tier === 'ugc' && !c.includeUgc) return null
  if (c.county && spot.county !== c.county) return null
  if (brief.understood.includes('这趟不安排吃的') && spot.kind === '吃') return null
  // 时长对不上就别硬塞：两小时的行程不该排一座要爬一整天的山，
  // 也不该把 150 分钟的大佛塞进 120 分钟的方案里（时间一致才算「人性化」）。
  if (maxMinutes > 0 && Number(spot.minutes || 45) > Math.max(90, Math.floor(maxMinutes * 0.75))) return null
  if (brief.hardAvoid.some((w) => tags.includes(w) || (spot.name && spot.name.includes(w)))) return null
  // 说了「别爬坡 / 不想走太多」，就别把登高台阶的点位塞进来
  if (brief.softAvoid.includes('爬坡') && (spot.effort === '爬坡' || tags.includes('爬坡') || tags.includes('登高'))) return null
  if (c.budget != null && c.budget < 9999) {
    const cap = Math.max(20, c.budget * 1.35)
    if (Number(spot.budget || 0) > cap) return null
  }
  if (c.slots && !c.slots.some((s) => (spot.slots || []).includes(s))) return null

  let score = TIER_SCORE[spot.tier] ?? 0
  const shortName = spot.name.split(/[（·]/)[0].replace(/制作技艺$|风景名胜区$|景区$/, '')
  if (shortName.length >= 3 && brief.raw.includes(shortName)) score += 32
  if (spot.tier === 'study') {
    if (/研学|亲子|非遗|体验|手作/.test(brief.raw)) score += 7
    if (spot.id === 'jiajiang-zhuzhi' && /造纸|竹纸|抄纸/.test(brief.raw)) score += 20
    if (spot.kind === '学' && /亲子|孩子|带娃|手作/.test(brief.raw)) score += 5
    score -= spot.order / 10
  }
  const hits = []
  const primary = brief.primaryTags || []
  for (const w of brief.wantTags) {
    if (tags.includes(w)) {
      score += primary.includes(w) ? 6.5 : 4
      hits.push(w)
    } else if (hay.includes(w)) score += primary.includes(w) ? 4 : 1.5
    // 点名了某一片（世豪 / 东大街 / 苏稽…）就优先把那一带的点位排进来
    if (AREA_WORDS.includes(w) && String(spot.area || '').includes(w)) score += 9
  }
  for (const w of brief.softAvoid) {
    if (tags.includes(w) || hay.includes(w)) score -= 3.2
  }
  // 「想安静发呆」不该配一条热闹夜市；「第一次来」则不必刻意躲开人气老店
  if (brief.wantTags.includes('安静') && tags.some((t) => ['热闹', '夜市', '朋友聚会', '排队'].includes(t))) score -= 5
  if (brief.wantTags.includes('江景') && tags.includes('江景')) score += 8
  // 明确「不吃辣」：重口品类即使没打辣标签也往后排
  if (brief.hardAvoid.includes('辣') && spot.kind === '吃' && /钵钵鸡|火锅|串串|红油|麻辣/.test(hay)) return null
  if (c.county) {
    if (spot.county === c.county) score += 5
    else score -= 7
  }
  if (c.budget != null && c.budget <= 100) {
    if (Number(spot.budget || 0) <= c.budget) score += 1.5
  }
  if (/赶车|高铁/.test(brief.freeHints.join('')) && tags.includes('高铁站近')) score += 4
  // 轻微打散，避免同分时永远按数据顺序出同一批
  score += ((spot.id || '').charCodeAt((spot.id || '').length - 1) || 0) % 7 * 0.01

  return { spot, score, hits: [...new Set(hits)] }
}

const SLOT_DEFS = [
  { id: 'morning', label: '上午', start: 9 * 60, cap: 120 },
  { id: 'noon', label: '午间', start: 11 * 60 + 30, cap: 120 },
  { id: 'afternoon', label: '午后', start: 14 * 60, cap: 180 },
  { id: 'evening', label: '夜里', start: 18 * 60, cap: 210 },
]

const TITLE_WORDS = [
  ['拍照', '出片'], ['出片', '出片'], ['甜品', '甜口'], ['甜', '甜口'], ['非遗', '手作'],
  ['古镇', '老街'], ['老街', '老街'], ['夜游', '夜色'], ['夜宵', '深夜'], ['文史', '文脉'],
  ['安静', '慢'], ['省钱', '百元'], ['商圈', '潮流'], ['Citywalk', '漫走'], ['跷脚牛肉', '一碗汤'],
  ['钵钵鸡', '串串'], ['伴手礼', '带得走'], ['亲子', '带娃'], ['江景', '临江'],
]

function makeTitle(brief, durationLabel) {
  const its = Array.isArray(brief.intents) ? brief.intents : []
  // 一句话里说了两件事，标题就要把两件都写出来，别只认第一个词
  if (its.length >= 2) {
    const words = its.slice(0, 2).map((i) => INTENT_TITLE[i.id]).filter(Boolean)
    if (words.length >= 2) return `${words.join('＋')}${durationLabel} · 乐山活化方案`
  }
  const head = brief.wantTags.find((w) => TITLE_WORDS.some(([k]) => k === w))
  const word = TITLE_WORDS.find(([k]) => k === head)?.[1]
  if (word) return `${word}${durationLabel} · 乐山活化方案`
  if (its.length === 1 && INTENT_TITLE[its[0].id]) return `${INTENT_TITLE[its[0].id]}${durationLabel} · 乐山活化方案`
  if (brief.constraints.deadline) return `赶车前的${durationLabel} · 乐山活化方案`
  if (brief.constraints.company) return `${brief.constraints.company}的${durationLabel} · 乐山活化方案`
  return `随性${durationLabel} · 乐山活化方案`
}

function durationLabel(minutes) {
  if (minutes <= 150) return '两小时'
  if (minutes <= 300) return '半日'
  if (minutes <= 600) return '一日'
  return '两日'
}

function slotReason(spot, hits, brief, prev, intentId, index) {
  const first = hits.find((h) => !['网红', '打卡', '第一次来', '辣', '本地老味'].includes(h))
  const sameArea = prev && prev.spot.area === spot.area
  const it = intentId ? INTENT_BY_ID[intentId] : null
  const stated = Array.isArray(brief.intents) && brief.intents.length > 0
  const lead = []
  if (it && stated) {
    lead.push(index === 0
      ? `你说想${it.verb}，第一站就先安排这个`
      : `这一站留给你「${it.verb}」`)
  } else if (first) {
    lead.push(`你对「${first}」有感觉，这里正对得上`)
  }
  if (sameArea && !spot.routeId && !prev.spot.routeId) lead.push('和上一站在同一片区')
  else if (prev && !it) lead.push('顺着动线往下走')
  const tail = String(spot.openHint || spot.desc || '').replace(/[。；，]\s*$/, '')
  return lead.length ? `${lead.join('；')}。${tail}。` : `${tail}。`
}

/**
 * 生成活化方案。结果里所有点位都来自候选池，AI 后续只改文案不改候选。
 */
export function buildPlan(brief, { shops = [], extraSpots = [] } = {}) {
  const c = brief.constraints
  const planDate = c.date instanceof Date && !Number.isNaN(c.date.getTime()) ? c.date : new Date()
  const localStudy = c.county ? studySpots.filter((s) => s.county === c.county) : []
  const rawPool = [...BASE_SPOTS, ...localStudy, ...shopsAsSpots(shops), ...(Array.isArray(extraSpots) ? extraSpots : [])]

  // 时令硬约束：花海型点位在非花期直接不排。
  // 例：嘉州绿心公园的海棠在 2–4 月，嘉阳的油菜花在 1–3 月——
  // 12 月来乐山却给你排「看海棠」，就是让人白跑一趟。
  const seasonBlocked = []
  const pool = rawPool.filter((s) => {
    const sid = SCENIC_BY_NAME.get(s.name)
    if (!sid) return true
    const fit = seasonFitOf('scenic', sid, planDate)
    if (fit.fit !== 'off') return true
    seasonBlocked.push({ name: s.name, detail: fit.detail })
    return false
  })

  // 已核实开放的时段才做硬约束（未核实的估算时段只展示、不拦人）
  const openWindow = (spot) => {
    const sid = SCENIC_BY_NAME.get(spot.name)
    const h = getHours(spot.type || 'planSpot', spot.id) || (sid ? getHours('scenic', sid) : null)
    if (!h || !h.verified) return null
    return windowOf(h, planDate)
  }
  const clockToMin = (t) => {
    const m = String(t || '').match(/^(\d{1,2}):(\d{2})$/)
    return m ? Number(m[1]) * 60 + Number(m[2]) : null
  }
  // 当天是否闭馆 / 这个时段来不来得及
  const closedToday = (spot) => {
    const sid = SCENIC_BY_NAME.get(spot.name)
    const h = getHours(spot.type || 'planSpot', spot.id) || (sid ? getHours('scenic', sid) : null)
    if (!h || !h.verified) return false
    const wd = planDate.getDay() === 0 ? 7 : planDate.getDay()
    return Array.isArray(h.closedDays) && h.closedDays.includes(wd)
  }
  const windowFits = (spot, start, minutes) => {
    const w = openWindow(spot)
    if (!w) return true
    const open = clockToMin(w.open)
    const close = w.close === '24:00' ? 24 * 60 : clockToMin(w.close)
    if (open == null || close == null) return true
    if (open <= 0 && close >= 24 * 60) return true
    return start >= open && start + minutes <= close
  }


  // 时间与时段：说了「下午三点半赶车」就从收尾时间往前倒推；说了「晚上」就从晚饭点起排
  const preferFirst = (c.preferSlots || [])[0]
  let dayStart = c.deadline || preferFirst === 'morning' || !preferFirst
    ? 9 * 60
    : preferFirst === 'evening' ? 18 * 60 : preferFirst === 'afternoon' ? 14 * 60 : 11 * 60 + 30
  let available = Math.max(90, Math.min(c.minutes || 240, 960))
  if (c.startAt != null) dayStart = c.startAt
  let endAt = dayStart + available
  if (c.deadline) {
    const deadline = Math.min(c.deadline.minutes, 23 * 60)
    available = Math.max(0, Math.min(available, deadline - 9 * 60))
    dayStart = Math.max(9 * 60, deadline - available)
    endAt = deadline
  }
  // 赶车是硬约束：末站必须提前 20 分钟收尾。
  // 明确说了半天、几小时就按经过时间限制，不能把午餐和晚餐都塞进上午的行程。
  const hasDeadline = !!c.deadline
  const hardEnd = Math.min(22 * 60, hasDeadline ? endAt - 20 : endAt)
  const slotCeil = hardEnd
  let slots = SLOT_DEFS.filter((s, n) => (SLOT_DEFS[n + 1]?.start ?? 1440) > dayStart && s.start < slotCeil)
  if (c.slots) slots = slots.filter((s) => c.slots.includes(s.id))

  const studyDay = /研学|亲子|孩子|带娃|老人/.test(brief.raw)
  const capacity = Math.max(2, Math.min(8, Math.round(available / (studyDay ? 105 : 70))))
  const perSlot = Math.max(1, Math.ceil(capacity / Math.max(1, slots.length))) + (available > 420 ? 1 : 0)
  const scored = pool.map((s) => scoreSpot(s, brief, available)).filter(Boolean).sort((a, b) => b.score - a.score)
  const primary = brief.primaryTags || []
  const parsedIntents = Array.isArray(brief.intents) ? brief.intents : []
  // 什么都没写时，也别默认全排成吃的：给「逛」和「吃」各留站位，像本地人的随性走法
  const intents = parsedIntents.length ? parsedIntents : [
    { id: 'sight', label: '随性逛逛', verb: '看景点' },
    { id: 'food', label: '随性尝味', verb: '吃东西' },
  ]
  const explicit = parsedIntents.length > 0
  const multi = intents.length >= 2

  // ★ 读懂几件事就按几件事分配站位：说了两类就平分，只说一类就让它占多数，
  //   没说就按「有逛有吃」排。配额优先于纯分数排序，杜绝某一类独占整张方案。
  const quota = {}
  if (multi) {
    const each = Math.max(1, Math.floor(capacity / intents.length))
    intents.forEach((i) => { quota[i.id] = each })
    let rest = Math.max(0, capacity - each * intents.length)
    for (let r = 0; rest > 0; r++, rest--) quota[intents[r % intents.length].id] += 1
  } else {
    quota[intents[0].id] = Math.max(2, Math.ceil(capacity * 0.7))
  }
  const intentOf = (spot) => {
    const byKind = intents.find((i) => (INTENT_BY_ID[i.id]?.kinds || []).includes(spot.kind))
    if (byKind) return byKind.id
    // 一家吃食店就老老实实算「吃」，别因为打了「网红 / 打卡」标签
    // 就被算成「拍照」或「看景点」，那正是之前全排成吃的原因之一。
    if (spot.kind === '吃') return intents.some((i) => i.id === 'food') ? 'food' : null
    const tags = Array.isArray(spot.tags) ? spot.tags : []
    // 景区也带「第一次来 / 网红」这类泛标签，不能凭它把大佛算成一顿饭
    const byTag = intents.find((i) => i.id !== 'food' && (INTENT_BY_ID[i.id]?.tags || []).some((t) => tags.includes(t)))
    return byTag?.id || null
  }
  const intentCount = {}

  const used = new Set()
  const catCount = {}
  const stops = []
  let prev = null
  let cursor = dayStart

  const filterCandidates = (def, catLimit) => scored.filter((x) => {
    const mins = Number(x.spot.minutes || 45)
    const arrive = Math.max(def.start, cursor)
    return !used.has(x.spot.id)
      && (x.spot.slots || []).includes(def.id)
      && (catCount[x.spot.category] || 0) < catLimit
      && (arrive + mins) <= hardEnd
      && (c.budget == null || stops.reduce((sum, s) => sum + (s.spot.budget || 0), 0) + (x.spot.budget || 0) <= c.budget)
      // 当天闭馆、或到站时还没开门 / 已经关门，就别排（仅对已核实时段生效）
      && !closedToday(x.spot)
      && windowFits(x.spot, arrive, mins)
  })

  for (const def of slots) {
    if (stops.length >= capacity) break
    for (let k = 0; k < perSlot && stops.length < capacity; k++) {
      let candidates = filterCandidates(def, 2)
      if (!candidates.length) candidates = filterCandidates(def, 3)
      if (!candidates.length) break
      let best = candidates[0]
      // 动线优先：同一片区连着排，少折返
      if (prev) {
        const same = candidates.find((x) => x.spot.area === prev.spot.area && x.spot.county === prev.spot.county)
        if (same && same.score >= best.score - 6) best = same
      }
      // 主题保底：你写下的核心诉求，至少落到两站上
      const themeShort = primary.length > 0
        && stops.filter((s) => s.hits.some((h) => primary.includes(h))).length < 2
      if (themeShort) {
        const themed = candidates.find((x) => x.hits.some((h) => primary.includes(h)))
        if (themed && themed.score >= best.score - 12) best = themed
      }
      // 先补齐还欠站位的意图；同类里仍按分数和同片区取最优。
      // 关键：只开白天的老铺、只有上午能去的体验点，如果一直排在后面，
      // 等轮到它时天已经黑了就永远补不上（会出现「带伴手礼 0 站」）。
      // 所以先照顾「一站都还没有」且「后面可选点位最少」的意图。
      const restSlotIds = slots.slice(slots.indexOf(def)).map((s) => s.id)
      const lacking = intents
        .map((i) => ({
          id: i.id,
          lack: (quota[i.id] || 0) - (intentCount[i.id] || 0),
          done: intentCount[i.id] || 0,
          rest: scored.filter((x) => !used.has(x.spot.id)
            && intentOf(x.spot) === i.id
            && (x.spot.slots || []).some((sl) => restSlotIds.includes(sl))).length,
        }))
        .filter((x) => x.lack > 0 && x.rest > 0)
        .sort((a, b) => (a.done > 0 ? 1 : 0) - (b.done > 0 ? 1 : 0) || a.rest - b.rest || b.lack - a.lack)
      let picked = null
      for (const need of lacking) {
        const group = candidates
          .filter((x) => intentOf(x.spot) === need.id)
          // 「想看景点」优先给真正的逛/拍点位，别拿体验馆凑数
          .sort((a, b) => {
            const bonus = (x) => need.id === 'sight' && ['逛', '拍'].includes(x.spot.kind) ? 3 : 0
            return (b.score + bonus(b)) - (a.score + bonus(a))
          })
        if (!group.length) continue
        const same = prev
          ? group.find((x) => x.spot.area === prev.spot.area && x.score >= group[0].score - 6)
          : null
        picked = { x: same || group[0], id: need.id }
        break
      }
      if (picked && picked.x.score >= candidates[0].score - 20) best = picked.x
      // 配额已满：剩下的按分数自由补位，前面的动线/主题判断照常生效
      if (!stops.some((s) => s.spot.kind === '吃') && def.id === 'evening' && !picked) {
        const food = candidates.find((x) => x.spot.kind === '吃')
        if (food) best = food
      }
      const start = Math.max(def.start, cursor)
      const mins = Number(best.spot.minutes || 45)
      if (start + mins > hardEnd) break
      const iid = intentOf(best.spot)
      if (iid) intentCount[iid] = (intentCount[iid] || 0) + 1
      stops.push({
        id: best.spot.id,
        slot: def.id,
        slotLabel: def.label,
        time: `${hhmm(start)}–${hhmm(start + mins)}`,
        start,
        minutes: mins,
        spot: best.spot,
        intent: iid,
        intentLabel: iid ? (INTENT_BY_ID[iid]?.verb || '') : '',
        reason: slotReason(best.spot, best.hits, brief, prev, iid, stops.length),
        hits: best.hits,
      })
      cursor = start + mins + (best.spot.routeId ? 30 : 15)
      used.add(best.spot.id)
      catCount[best.spot.category] = (catCount[best.spot.category] || 0) + 1
      prev = best
    }
  }

  const totalBudget = stops.reduce((n, s) => n + Number(s.spot.budget || 0), 0)
  const unknownCost = stops.some((s) => s.spot.budget == null)
  const budgetLabel = !stops.length || (unknownCost && !totalBudget) ? '费用待核实'
    : (unknownCost ? '已知部分人均约 ¥' : '人均估算 ¥') + totalBudget
  const areas = [...new Set(stops.map((s) => s.spot.area))]
  const tierCount = stops.reduce((m, s) => (m[s.spot.tier] = (m[s.spot.tier] || 0) + 1, m), {})

  const warnings = [
    '用时与人均花费均为规划估算，非实测；实际以现场为准。',
    '本方案为文化体验建议，非商业推荐，平台与下列店家无广告合作。',
    '网红热度来自公开报道 / 文旅部门整理，门店营业与排队情况请出发前再确认。',
  ]
  const special = stops.map((s) => s.spot.openHint).filter((h) => /排队|预约|营业|打烊|时段|限|赶|错峰|宠物|封装/.test(h || ''))
  for (const h of [...new Set(special)].slice(0, 3)) warnings.push(h)
  if (c.deadline) warnings.push(`已按「${c.deadline.text} 前收尾」压缩动线，末站预留了返程时间。`)
  if (c.includeUgc) warnings.push('已开启探店模式：标注「网友线索 · 待核实」的店来自探店内容，请自行判断。')
  if (!c.includeUgc && brief.wantTags.includes('商圈')) {
    warnings.push('你提到商圈一带：世豪等探店线索默认不进方案，打开「探店模式」才会出现（会标注待核实）。')
  }
  if (tierCount.community) warnings.push(`含 ${tierCount.community} 家本地人共建、且已通过审核的小店。`)

  const intentMix = explicit
    ? intents.map((i) => {
      const count = intentCount[i.id] || 0
      return {
        id: i.id, verb: i.verb, label: i.label,
        planned: Math.max(quota[i.id] || 0, count), count,
      }
    })
    : []
  if (seasonBlocked.length) {
    const m = planDate.getMonth() + 1
    warnings.unshift(`${m} 月不在花期，已避开「${seasonBlocked.slice(0, 3).map((x) => x.name).join('、')}」。${seasonBlocked[0]?.detail || ''}；专程看花的话，换个季节来更值。`)
  }
  if (tierCount.study) warnings.unshift('研学站为建议活动，费用未计入预算。出发前请确认场地、预约方式和实际交通时间。')
  if (!stops.length) warnings.unshift('当前区县、时段或预算下没有可排入的站点，请调整条件再生成。')
  if (intentMix.length >= 2) {
    warnings.unshift(`你一次说了 ${intentMix.length} 件事，已分别留站位：${intentMix.map((i) => `${i.verb} ${i.count} 站`).join('、')}。`)
  } else if (intentMix.length === 1) {
    warnings.unshift(`你最在意「${intentMix[0].verb}」，其中 ${intentMix[0].count} 站是围绕它安排的。`)
  } else if (brief.hasInput) {
    const known = brief.understood.slice(0, 3).join('、')
    warnings.unshift(known
      ? `你没点名想玩哪一类，已按写下的偏好（${known}）挑点位；想更贴就补一句「想看景点」或「想吃小吃」。`
      : '这版按「有逛、有吃」的随性走法排；改一句话就能立刻重排。')
  } else {
    warnings.unshift('你没写具体需求，这版按「有逛、有吃」的随性走法排；改一句话就能立刻重排。')
  }
  const missed = intentMix.filter((i) => i.count === 0)
  if (missed.length) {
    warnings.unshift(`「${missed.map((i) => i.verb).join('、')}」这次没排到合适的点位，可以把时间放宽一点、换个说法，或到「嘉州好店」直接找。`)
  }

  const label = durationLabel(available)
  const hard = brief.understood.filter((x) => /前要收尾|人均|不花钱|两小时|半天|一整天|两天|慢节奏|只玩晚上|一个人|两个人|带家人|一群朋友|学生党|不想|避开|忌口|一带/.test(x))
  const intentLabels = parsedIntents.map((i) => i.label)
  const specifics = brief.understood.filter((x) => !intentLabels.includes(x) && !hard.includes(x))
  // 说了多件事：先把这几件事摆出来；只说一件：更具体的口味/玩法优先，
  // 免得「想吃甜口」被「想吃点东西」这种泛话盖住。
  const highlights = intentLabels.length >= 2
    ? [...intentLabels, ...hard, ...specifics]
    : [...specifics, ...intentLabels, ...hard]
  const plan = {
    version: 1,
    createdAt: new Date().toISOString(),
    title: makeTitle(brief, label),
    subtitle: highlights.length
      ? `我理解到的是：${highlights.slice(0, 4).join(' · ')}`
      : '没有限定条件，按乐山本地人的随性走法排了一版',
    brief,
    stops,
    summary: {
      label,
      budgetLabel,
      available,
      endAt: stops.length ? hhmm(stops[stops.length - 1].start + stops[stops.length - 1].minutes) : '待安排',
      totalMinutes: stops.reduce((n, s) => n + s.minutes, 0),
      totalBudget,
      areas,
      tierCount,
      intentMix,
      county: c.county ? countyName(c.county) : '乐山市',
      deadline: c.deadline ? hhmm(c.deadline.minutes) : null,
    },
    warnings,
    ethics: '非遗活化 + 潮流表达 + 沉浸体验：把有出处的本地吃食、老街与手艺，连成年轻人愿意走一遍的动线。',
  }
  return plan
}

/** 方案转成「我的行程」可接收的引用 */
export function planToTripRefs(plan) {
  return (plan?.stops || []).map((s) => ({
    type: s.spot.type || 'planSpot',
    id: s.spot.id,
    name: s.spot.name,
    county: s.spot.county,
    source: s.spot.source,
  }))
}

/** 供二期 AI 使用的候选集摘要：只暴露白名单字段，杜绝模型编店名 */
export function planForAI(plan) {
  return {
    title: plan.title,
    subtitle: plan.subtitle,
    understood: plan.brief.understood,
    stops: plan.stops.map((s) => ({
      id: s.id,
      name: s.spot.name,
      time: s.time,
      area: s.spot.area,
      category: s.spot.category,
      tags: s.spot.tags.slice(0, 8),
      reason: s.reason,
    })),
  }
}
