// ============================================================
// 生成「点位营业时间」与「时令/花期」两份元数据：
//   src/data/spot-hours.json   开门/闭馆/最后入场/闭馆日/季节时段
//   src/data/spot-season.json  最佳季节 / 花期月份 / 错季提示
//
// 铁律：
//   1) 只写能公开核查的时段；找不到官方公示的，一律 verified:false，
//      note 写明「常规时段，以现场公示为准」，不得当成实测数据。
//   2) 不写价格、不写电话、不写「约」以外的模糊承诺。
//   3) 本脚本只生成本地元数据，不联网、不抓平台内容。
//
// 运行：node scripts/gen-spot-meta.mjs
// ============================================================
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.join(__dirname, '..')
const SCENIC = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/scenic.json'), 'utf8'))
const PLAN_SPOTS = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/plan-spots.json'), 'utf8'))
const FOODS = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/data/foods.json'), 'utf8'))
const OUT_HOURS = path.join(ROOT, 'src/data/spot-hours.json')
const OUT_SEASON = path.join(ROOT, 'src/data/spot-season.json')

const ALL_DAYS = [1, 2, 3, 4, 5, 6, 7]

// ---------- 公开来源 ----------
const SRC = {
  dafo: {
    url: 'http://lsdf517.com/web/list/98',
    name: '乐山大佛景区官网《票务信息》',
  },
  bendibao: {
    url: 'http://m.leshan.bendibao.com/news/jingdianyuyue',
    name: '乐山本地宝《乐山景点预约》（整理景区公告）',
  },
  ly: {
    url: 'https://m.ly.com/scenery_2/',
    name: '同程旅行景区页（据景区当日公示）',
  },
  sctv: {
    url: 'https://www.sctv.com/news/2093159447004119041',
    name: '四川网络广播电视台《2026 四川城市网球联赛（乐山站）研学路线》',
  },
  jyslh: {
    url: 'http://jyslhjq.com/jingqudongtai_show/136.html',
    name: '嘉阳·桫椤湖旅游景区官网《花期预告》',
  },
}

// ---------- 已核实的重点景区（有公开来源） ----------
// 只有这里列出的条目 verified:true，引擎才会据此做硬约束。
const VERIFIED = {
  'scenic:leshan-buddha': {
    open: '07:30', close: '18:30', lastEntry: '18:30',
    seasonal: [
      { from: '04-01', to: '10-07', open: '07:30', close: '18:30', lastEntry: '18:30' },
      { from: '10-08', to: '03-31', open: '08:00', close: '17:30', lastEntry: '17:30' },
    ],
    source: SRC.dafo,
    note: '旺季 4/1–10/7、淡季 10/8–次年 3/31 两套时段；夜游凌云山另计，不含在此。',
  },
  'scenic:emeishan': {
    open: '06:00', close: '17:00', lastEntry: '—',
    seasonal: [
      { from: '05-01', to: '10-31', open: '06:00', close: '17:00', lastEntry: '—' },
      { from: '11-01', to: '04-30', open: '07:00', close: '16:00', lastEntry: '—' },
    ],
    source: SRC.bendibao,
    note: '景区大门开放时段；金顶索道、观光车另有运营时间，以景区当日公告为准。',
  },
  'scenic:wenmiao': {
    open: '09:00', close: '18:00', lastEntry: '17:00',
    source: SRC.ly,
    note: '17:00 停止入馆；节假日与夜间活动会延长，以馆方公告为准。',
  },
  'scenic:suoluo': {
    open: '09:00', close: '17:00', lastEntry: '17:00',
    source: SRC.ly,
    note: '小火车按班次发车，车票需提前预约；末班与花期加开班次以景区公告为准。',
  },
  'scenic:dongfang': {
    open: '08:00', close: '17:30', lastEntry: '17:30',
    source: SRC.ly,
    note: '与乐山大佛景区相邻，可步行接续游览。',
  },
  'scenic:guomoruo': {
    open: '09:00', close: '17:00', lastEntry: '16:30',
    source: SRC.sctv,
    note: '16:30 停止入园；故居收费、纪念馆免费。',
  },
  'scenic:luocheng': {
    open: '00:00', close: '24:00', lastEntry: '—',
    source: SRC.ly,
    note: '古镇街区全天开放；茶楼、商铺各自营业，赶场日为农历三、六、九。',
  },
  'planSpot:ps-wenmiao': {
    open: '09:00', close: '17:00', lastEntry: '17:00',
    closedDays: [1],
    source: SRC.sctv,
    note: '免费开放，周一闭馆；节庆手作活动另行公告。',
  },
}

// ---------- 场景默认规则（未核实，仅作提示） ----------
const DEFAULT_BY_SCENIC_CATEGORY = {
  世界遗产: { open: '08:00', close: '18:00', note: '常规开放时段，以景区当日公示为准。' },
  古镇古街: { open: '00:00', close: '24:00', note: '街区全天可走，店铺各自营业。' },
  自然山水: { open: '08:00', close: '18:00', note: '常规开放时段；雨雪、大雾天可能临时关闭，以景区公告为准。' },
  生态休闲: { open: '08:00', close: '18:00', note: '公园类常规开放时段，以现场公示为准。' },
  人文古迹: { open: '09:00', close: '17:00', note: '文保单位常规开放时段，午间与周一可能闭馆，以现场公示为准。' },
  主题展馆: { open: '09:00', close: '17:00', note: '展馆常规开放时段，周一常见闭馆，以馆方公告为准。' },
}

const BREAKFAST = /烧麦|豆腐脑|面馆|抄手|蛋烘糕|叶儿粑|米粉|咔饼/
const NIGHT = /夜市|夜宵|好吃街|烧烤/

function planSpotHours(spot) {
  const name = spot.name || ''
  if (BREAKFAST.test(name)) {
    return {
      open: '07:00', close: '14:00',
      note: '早餐/午市为主，售完即止；具体收档时间以门店为准。',
    }
  }
  if (NIGHT.test(name) || (spot.slots || []).includes('evening') && (spot.slots || []).length === 1 && spot.kind === '吃') {
    return { open: '16:00', close: '24:00', note: '夜间营业为主，收档时间各家不同，以门店公示为准。' }
  }
  if (spot.kind === '吃') {
    return { open: '10:00', close: '21:00', note: '餐饮常规时段，午晚市之间可能休息，以门店公示为准。' }
  }
  if (spot.kind === '夜') {
    return { open: '18:00', close: '24:00', note: '夜间场景，具体演出/亮灯时间以现场公告为准。' }
  }
  if (spot.kind === '学' && /书店|书馆/.test(name + (spot.category || ''))) {
    return { open: '10:00', close: '21:00', note: '书店常规营业时段，以门店公示为准。' }
  }
  if (spot.kind === '买') {
    return { open: '09:00', close: '21:00', note: '商铺常规营业时段，以门店公示为准。' }
  }
  if (spot.kind === '逛' && /古街|老街|古镇/.test(spot.category || '')) {
    return { open: '00:00', close: '24:00', note: '街区全天可走，店铺各自营业。' }
  }
  return { open: '08:00', close: '18:00', note: '常规时段，以现场公示为准。' }
}

function toEntry(name, kind, rule, extra = {}) {
  return {
    name,
    kind,
    openDays: ALL_DAYS,
    open: rule.open,
    close: rule.close,
    lastEntry: rule.lastEntry ?? rule.close,
    closedDays: extra.closedDays || [],
    seasonal: rule.seasonal || [],
    verified: rule.verified !== undefined ? rule.verified : !!rule.source,
    source: rule.source?.url || null,
    sourceName: rule.source?.name || null,
    note: rule.note || '',
  }
}

const hours = {}
for (const s of SCENIC) {
  const key = `scenic:${s.id}`
  const verified = VERIFIED[key]
  if (verified) {
    hours[key] = toEntry(s.name, '景区', verified)
    continue
  }
  const rule = DEFAULT_BY_SCENIC_CATEGORY[s.category] || DEFAULT_BY_SCENIC_CATEGORY['人文古迹']
  hours[key] = toEntry(s.name, '景区', { ...rule, verified: false })
}
for (const p of PLAN_SPOTS) {
  const key = `planSpot:${p.id}`
  const verified = VERIFIED[key]
  if (verified) {
    hours[key] = toEntry(p.name, p.category || p.kind, verified)
    continue
  }
  hours[key] = toEntry(p.name, p.category || p.kind, { ...planSpotHours(p), verified: false })
}

// ---------- 时令 / 花期 ----------
// months 为自然月 1–12；bestSeasons 用 spring/summer/autumn/winter。
// 花期属于通行物候常识，受当年气温影响，故都不写「精确到日」，也不写「实测」。
const SEASON = {
  'scenic:suoluo': {
    bestSeasons: ['spring', 'autumn'],
    bloom: [
      { flower: '油菜花', months: [1, 2, 3], note: '段家湾一带，1 月底起陆续开放，2–3 月最盛' },
      { flower: '红叶', months: [10, 11], note: '秋季沿线山林变色' },
    ],
    avoidNote: '夏季花海谢后主打矿井与古镇；想看花海别选夏天。',
    source: SRC.jyslh,
  },
  'scenic:emeishan': {
    bestSeasons: ['spring', 'summer', 'autumn', 'winter'],
    bloom: [
      { flower: '高山杜鹃', months: [4, 5], note: '雷洞坪—金顶一带，随海拔次第开放' },
      { flower: '红叶', months: [10, 11], note: '低山区先红，高山区更早' },
      { flower: '雪景', months: [12, 1, 2], note: '金顶冬季常见积雪与雾凇' },
    ],
    avoidNote: '四季各有看点；冬季上山注意冰雪与索道停运公告。',
    source: SRC.bendibao,
  },
  'scenic:lvxin': {
    bestSeasons: ['spring'],
    bloom: [
      { flower: '海棠', months: [2, 3, 4], note: '乐山以海棠为市花，嘉州绿心公园为市区主要观赏点之一' },
    ],
    avoidNote: '海棠花期在春季（2–4 月），夏天来只剩绿荫，别按「看海棠」安排。',
    source: null,
  },
  'scenic:taoyuan': {
    bestSeasons: ['spring'],
    bloom: [{ flower: '桃花', months: [3, 4], note: '山居桃林，盛花受当年气温影响' }],
    avoidNote: '非花季以山居休闲为主，专程赏花请避开夏秋。',
    source: null,
  },
  'scenic:shawan-meinvfeng': {
    bestSeasons: ['spring', 'autumn'],
    bloom: [{ flower: '高山杜鹃', months: [4, 5], note: '山顶杜鹃灌丛' }],
    avoidNote: '冬季山路湿滑，夏季多雨，赏花以 4–5 月为主。',
    source: null,
  },
  'scenic:zhuhai': {
    bestSeasons: ['summer'],
    avoidNote: '主打夏季避暑与竹林徒步；深秋后体感偏凉，竹色仍可看。',
    source: null,
  },
  'scenic:heizhugou': {
    bestSeasons: ['summer', 'autumn'],
    offSeasons: ['winter'],
    avoidNote: '冬季高海拔路段可能结冰封路，出行前务必看景区公告。',
    source: null,
  },
  'scenic:mabian-dafengding': {
    bestSeasons: ['summer'],
    offSeasons: ['winter'],
    avoidNote: '高山草甸以夏季最佳；冬季封山、无补给，不适合普通游客。',
    source: null,
  },
  'scenic:wutongqiao': {
    bestSeasons: ['summer'],
    bloom: [{ flower: '荷花', months: [6, 7, 8], note: '小西湖水域荷花' }],
    avoidNote: '榕树与水域景观夏季最舒服；冬季偏冷清。',
    source: null,
  },
  'scenic:jingyan-yanxi': {
    bestSeasons: ['spring', 'autumn'],
    avoidNote: '湿地春秋最宜散步；盛夏正午暴晒。',
    source: null,
  },
  'scenic:jinkou': {
    bestSeasons: ['spring', 'autumn'],
    avoidNote: '峡谷公路雨季有落石风险，出发前查路况。',
    source: null,
  },
  'scenic:jkh-dawashan': {
    bestSeasons: ['spring', 'summer'],
    offSeasons: ['winter'],
    avoidNote: '大瓦山冬季结冰、雾大，非专业徒步不建议。',
    source: null,
  },
  'scenic:suji': {
    bestSeasons: ['spring', 'summer', 'autumn', 'winter'],
    avoidNote: '古镇全年可逛，雨天石板路湿滑。',
    source: null,
  },
  'scenic:muchuan-wumaping': {
    bestSeasons: ['spring', 'summer', 'autumn'],
    offSeasons: ['winter'],
    avoidNote: '冬季山路多雾结冰、山顶风大，非专业徒步不建议；云海以春秋清晨概率高。',
    source: null,
  },
  'food:muchuan-kusun': {
    bestSeasons: ['spring', 'summer'],
    avoidNote: '苦笋当季在春夏，秋冬多为干制或腌制品。',
    source: null,
  },
  'food:muchuan-mihoutao': {
    bestSeasons: ['autumn'],
    avoidNote: '红心猕猴桃采收期集中在秋季，其他季节以冷藏果或加工品为主。',
    source: null,
  },
  'food:jingyan-ganju': {
    bestSeasons: ['autumn', 'winter'],
    avoidNote: '柑橘类晚秋至冬季采收，春夏不是当季。',
    source: null,
  },
  'food:emei-zhuyeqing': {
    bestSeasons: ['spring'],
    avoidNote: '明前、雨前春茶为一年主季，夏秋茶品质与价格不同。',
    source: null,
  },
}
delete SEASON['scenic:jiayang-train']

// 只输出真正有季节属性的条目（其余默认全年适宜，不必重复存）
const season = {}
for (const [key, v] of Object.entries(SEASON)) {
  if (!v) continue
  const [type, id] = key.split(':')
  const src = type === 'scenic'
    ? SCENIC.find((x) => x.id === id)
    : type === 'food' ? FOODS.find((x) => x.id === id) : null
  season[key] = {
    name: src?.name || key,
    bestSeasons: v.bestSeasons || ['spring', 'summer', 'autumn', 'winter'],
    offSeasons: v.offSeasons || [],
    bloom: v.bloom || [],
    avoidNote: v.avoidNote || '',
    source: v.source?.url || null,
    sourceName: v.source?.name || null,
  }
}

const noteHours = '点位开放时段元数据。verified:true 表示有公开来源、可据此做行程硬约束；verified:false 为行业常规时段的提示值，页面必须显示「以现场公示为准」。不写价格、不写实测。'
const noteSeason = '时令与花期元数据，用于「什么季节该推什么」。花期为通行物候常识，受当年气温影响，不精确到日、不称实测；未收录的点位默认全年适宜。'

fs.writeFileSync(OUT_HOURS, JSON.stringify({ note: noteHours, generatedAt: '2026-12-03', items: hours }, null, 2) + '\n')
fs.writeFileSync(OUT_SEASON, JSON.stringify({ note: noteSeason, generatedAt: '2026-12-03', items: season }, null, 2) + '\n')

const verifiedCount = Object.values(hours).filter((x) => x.verified).length
console.log(`spot-hours: ${Object.keys(hours).length} 条（已核实 ${verifiedCount}，待核实 ${Object.keys(hours).length - verifiedCount}）`)
console.log(`spot-season: ${Object.keys(season).length} 条`)

// 营业/花季数据变了，同步给 server 的每日推荐 bundle（保持双端算法同源）
try {
  execFileSync('node', [path.join(ROOT, 'scripts/sync-server-daily.mjs')], { stdio: 'inherit' })
} catch (e) {
  console.warn('sync-server-daily 失败（不影响数据文件生成）:', e.message)
}
