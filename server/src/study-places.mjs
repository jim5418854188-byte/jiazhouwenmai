import { readFileSync } from 'node:fs'
import { adcodeMap, restaurantCounties } from './jobs/daily-picks.bundled.mjs'

// 路线中的经纬度仅用于教学示意。导航使用现场查询的高德入口，不复用示意坐标。
const read = (name) => JSON.parse(readFileSync(new URL('../../src/data/' + name + '.json', import.meta.url), 'utf8'))
const routes = read('routes')
const themes = read('theme-spots')
const districts = new Map(Object.entries(restaurantCounties).map(([name, id]) => [id, name]))
const venue = (query, ...aliases) => ({ query, aliases })
const meeting = (query) => ({ query, confirm: true })
const temple = venue('犍为文庙', '文庙景区', '犍为文庙景区')
const paperTown = venue('东风堰千佛岩景区', '东风堰·千佛岩景区')
const emei = venue('峨眉山报国寺客运中心', '峨眉山旅游客运中心(报国车站)', '峨眉山旅游客运中心')
const train = venue('嘉阳小火车跃进站')
const canyon = venue('大渡河金口大峡谷', '大渡河金口大峡谷旅游景区')
const reserve = { ...meeting('四川马边大风顶国家级自然保护区服务中心'), note: '请先向管理方确认可到访的集合点，勿进入保护区内部。' }
const formerGuo = venue('郭沫若故居', '乐山郭沫若故居')

// 只维护课程的检索词与别名。没有固定场所的非遗、人物和风味须由使用者确认。
const destinations = {
  'qianwei-wenmiao': temple, 'qianwei-jikong': temple, wenmiao: temple,
  'qingxi-town': venue('清溪古镇'), 'qianwei-moli': venue('清溪古镇'),
  'luocheng-town': venue('罗城古镇'), 'luocheng-qilin': venue('罗城古镇'),
  'jiayang-train': train, suoluo: train,
  dongfengyan: paperTown, qianfoyan: paperTown,
  'jiajiang-zhuzhi': meeting('夹江手工造纸博物馆'), 'jiajiang-nianhua': meeting('夹江年画'),
  'jiajiang-furu': meeting('夹江豆腐乳'),
  'jkh-guancunba': venue('关村坝站'), 'jinkou-canyon': canyon, jinkou: canyon,
  'jkh-sanxiongduokui': meeting('金口河区文化馆'),
  'leshan-buddha': venue('乐山大佛文化广场游客中心'),
  laoxiaoding: venue('老霄顶'), 'song-brush': meeting('宋笔'),
  'qiaojiao-beef': meeting('苏稽古镇'), 'tianpi-duck': meeting('甜皮鸭'),
  'guomruo-former': formerGuo, guomoruo: formerGuo,
  'shawan-meinvfeng': venue('美女峰国家森林公园', '沙湾美女峰森林公园'),
  'shawan-tonghe': meeting('沙湾区文化馆'), 'shawan-xuwenke': venue('徐文科烈士纪念碑'),
  'emei-mountain': emei, emeishan: emei, 'emei-wushu': meeting('峨眉武术'),
  'baia-wax': meeting('峨眉山市文化馆'),
  'mabian-dafengding': reserve, 'mabian-bimo': meeting('马边彝族自治县文化馆'),
  'mabian-yizunian': meeting('马边彝族自治县文化馆'),
  'mabian-yanfeng': venue('烟峰彝家新寨', '乐山市烟峰彝家新寨'), 'mabian-mingwangsi': venue('马边明王寺'),
  zhuhai: venue('沐川竹海景区'), 'muchuan-caolong': meeting('沐川县文化馆'), 'muchuan-wumu': meeting('乌木雕刻'),
  'jianban-town': meeting('箭板古镇'), 'xiba-town': meeting('西坝老街'), 'xiba-tofu': meeting('西坝豆腐'),
  'niuhua-malatang': meeting('牛华麻辣烫'), 'wutongqiao': venue('五通桥小西湖', '小西湖'),
  'jingyan-sanjiangbaita': venue('三江白塔', '三江宋塔'), 'leichang-residence': venue('雷畅故居', '雷氏民居'),
  'jingyan-xiongkewu-guju': venue('熊克武故居', '熊克武先生故居'),
  'jingyan-zhuyuan': venue('竹园烈士纪念园', '竹园烈士陵园', '乐山竹园烈士纪念园'),
  heizhugou: venue('黑竹沟景区游客中心'),
  'ebian-ganmoaniuniu': venue('甘嫫阿妞文化馆'), 'ebian-hunshu': meeting('古井村'),
  'ebian-yixiu': meeting('彝绣'), 'ebian-maopingshange': meeting('毛坪镇'),
}

export class StudyError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

// 档案可能只对应某项习俗，没有唯一的门牌。所有地点均需在本区县内手选。
export function areaGroup(input) {
  const county = input?.county
  if (!districts.has(county)) throw new StudyError('请选择乐山市内的区县')
  return [{ keys: [], county, district: districts.get(county), adcode: String(adcodeMap[county]), confirm: true }]
}

export function studyGroups(input) {
  const { routeId, themeId, stops } = input || {}
  const route = routes.find((r) => r.id === routeId)
  if ((routeId === undefined ? typeof themeId !== 'string' || !themeId : !route || themeId !== undefined)
    || !Array.isArray(stops)
    || !stops.length || stops.length > 10 || new Set(stops).size !== stops.length) {
    throw new StudyError('请选择有效的研学路线和站点')
  }
  const groups = []
  for (const key of stops) {
    const item = route ? route.stops.find((s) => s.order === key)
      : themes.find((s) => s.type + ':' + s.id === key && s.themes.includes(themeId))
    const county = route?.county || item?.county
    if (!item || !districts.has(county)) throw new StudyError('找不到这条路线的站点')
    const ref = item.refId || item.id
    const target = item.type === 'figures' ? meeting(item.name + '故居')
      : item.type === 'foods' ? meeting(item.name.split('·')[0])
        : destinations[ref] || venue(item.name)
    const last = groups.at(-1)
    if (last && !target.confirm && !last.confirm && last.county === county && last.query === target.query) {
      last.keys.push(key)
      continue
    }
    groups.push({ keys: [key], county, district: districts.get(county), adcode: String(adcodeMap[county]), ...target })
  }
  return groups
}

export const cleanName = (value) => typeof value === 'string' && value.length <= 90
  && !/[\p{Cc}<>]|\d{8}|https?:/iu.test(value) ? value.trim() : ''
export function validPoint(value) {
  if (typeof value !== 'string' || !/^\d{2,3}(?:\.\d{1,6})?,\d{2}(?:\.\d{1,6})?$/.test(value)) return false
  const [lng, lat] = value.split(',').map(Number)
  return lng >= 102 && lng <= 105 && lat >= 28 && lat <= 30.5
}
const normalize = (s) => s.normalize('NFKC').toLowerCase().replace(/[\s·•]/g, '')
const closed = /不对外开放|暂停(?:开放|营业|服务)|暂未开放|停业|已关闭|歇业|永久关闭|暂时关闭|施工中/

// 少数高德地点的入口精度超过算路接口允许的 6 位小数。
function locationOf(raw) {
  if (typeof raw !== 'string' || !/^\d{2,3}(?:\.\d{1,16})?,\d{2}(?:\.\d{1,16})?$/.test(raw)) return ''
  const point = raw.split(',').map((v) => Number(v).toFixed(6)).join(',')
  return validPoint(point) ? point : ''
}

export function matchingPlaces(group, rows) {
  const places = []
  const exact = [group.query, ...(group.aliases || [])].map(normalize)
  let unavailable = false
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || row.cityname !== '乐山市' || String(row.adcode) !== group.adcode) continue
    if (typeof row.id !== 'string' || !/^[a-z0-9]{6,32}$/i.test(row.id) || places.some((p) => p.id === row.id)) continue
    const name = cleanName(row.name)
    if (!name || /公交站|出站口|公共厕所/.test(name)) continue
    if (closed.test(name)) {
      if (exact.includes(normalize(name).split('(')[0])) unavailable = true
      continue
    }
    const entry = locationOf(row.navi?.entr_location)
    const entrance = !!entry
    const location = entry || locationOf(row.location)
    if (!location) continue
    const address = cleanName(row.address)
    places.push({ id: row.id, name, address, location, entrance })
  }
  if (unavailable) return { selected: null, options: [], unavailable: true }
  const matches = places.filter((p) => exact.includes(normalize(p.name)))
  const chosen = !group.confirm && matches.length === 1 ? matches[0] : null
  if (chosen) places.splice(places.indexOf(chosen), 1)
  return { selected: chosen ? 0 : null, options: (chosen ? [chosen, ...places] : places).slice(0, 5) }
}
