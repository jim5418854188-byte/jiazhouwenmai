import { businessInfo, placeRequest } from './food.mjs'
import { restaurantCounties, adcodeMap, illustration } from './jobs/daily-picks.bundled.mjs'
import { DISH } from './jobs/discovery-source.mjs'
import { sameShop } from './jobs/food-directory.mjs'

const dishes = [
  '跷脚牛肉', '冰粉', '钵钵鸡', '烧烤', '豆腐脑', '甜皮鸭', '麻辣烫', '烧麦',
  '川菜', '串串香', '蛋烘糕', '面馆', '鱼庄', '叶儿粑', '火锅', '豆花饭',
  '油炸串串', '抄手', '米线', '羊肉汤', '凉糕', '砂锅', '烤鱼', '牛肉面',
]
const districts = Object.keys(adcodeMap)
const restaurantTypes = /^(?:中餐厅|餐饮服务|餐饮相关场所|餐饮相关|其它|其他|经济型)$/
const closed = /暂停营业|停业|歇业|已关闭|闭店|搬迁|装修中|尚未开业|暂未开业|待开业|筹备中/
const field = (value, limit) => typeof value === 'string' && value.length <= limit
  && !/\p{Cc}|[<>@]|\d{7}|https?:|电话|微信/iu.test(value) ? value.trim() : ''

// 请求方只传批次，不接受任意地点或关键词。两条搜索线各自轮遍后继续翻页。
export function explorePlan(date, batch) {
  const day = Math.floor(Date.parse(date) / 86400000)
  const county = districts[(day + batch) % districts.length]
  return [
    { region: '乐山市', keywords: dishes[(day + batch) % dishes.length], page_num: 1 + Math.floor(batch / dishes.length) % 4 },
    { region: String(adcodeMap[county]), page_num: 1 + Math.floor(batch / districts.length) % 5 },
  ]
}

function asRestaurant(poi, region) {
  if (poi?.cityname !== '乐山市' || typeof poi.adname !== 'string' || !Object.hasOwn(restaurantCounties, poi.adname)) return null
  const county = restaurantCounties[poi.adname]
  if (region !== '乐山市' && String(adcodeMap[county]) !== region) return null
  if (typeof poi.id !== 'string' || !/^[A-Z0-9]{6,32}$/i.test(poi.id)) return null
  if (!String(poi.typecode).split('|').some((type) => /^05\d{4}$/.test(type))) return null
  const name = field(poi.name, 54)
  const area = field(poi.address, 90).replace(/^(?:四川省)?(?:乐山市)?/, '').replace(new RegExp('^' + poi.adname), '')
  if (name.length < 2 || area.length < 3 || !/[\u4e00-\u9fff]/.test(area)) return null
  if (restaurantTypes.test(name) || /^(?:餐厅|小吃|快餐店|饭店|面馆|火锅店|食堂)$/.test(name)) return null
  if (closed.test(name + area + field(poi.business?.opentime_today, 120) + field(poi.business?.keytag, 25))) return null
  const type = field(poi.type, 100).split('|')[0].split(';').pop()
  const tags = [name.match(DISH)?.[0], field(poi.business?.keytag, 18), type]
  const meta = tags.find((tag) => tag && !restaurantTypes.test(tag)) || '餐饮'
  const zone = field(poi.business?.business_area, 22)
  const reason = [zone, type && type !== meta && !restaurantTypes.test(type) ? type : ''].filter(Boolean).join(' · ')
  const source = 'https://uri.amap.com/poidetail?' + new URLSearchParams({ poiid: poi.id, src: 'jiazhou-wenmai' })
  const business = businessInfo(poi.business)
  if (business) business.hours = field(business.hours, 120)
  return {
    type: 'amap', key: 'amap:' + poi.id, name, area, county, countyName: poi.adname,
    source, sourceName: '高德地图', meta, badge: '高德发现', reason, business, ...illustration(meta),
  }
}

// 仅供正在查看该批次的用户使用，不保存地图搜索结果或返回原始 POI、电话、密钥。
export async function exploreRestaurants({ date, batch, known, signal }, key, request = placeRequest) {
  if (!key || signal?.aborted) return []
  const lists = await Promise.all(explorePlan(date, batch).map(async (params) => {
    const url = new URL('https://restapi.amap.com/v5/place/text')
    url.search = new URLSearchParams({
      key, city_limit: 'true', types: '050000', show_fields: 'business', page_size: '15', ...params,
    })
    try {
      const res = await request(url, signal)
      if (!res.ok) return []
      const data = await res.json()
      if (String(data.status) !== '1' || !Array.isArray(data.pois)) return []
      return data.pois.slice(0, 15).map((p) => asRestaurant(p, params.region)).filter(Boolean)
    } catch { return [] }
  }))
  const result = []
  // 交错选择，单路超时或结果不足时由另一路补位。
  while (lists.some((list) => list.length)) {
    for (const list of lists) {
      const shop = list.shift()
      if (!shop || known.some((s) => sameShop(s, shop))) continue
      if (result.some((s) => s.key === shop.key || sameShop(s, shop))) continue
      result.push(shop)
      if (result.length === 4) return result
    }
  }
  return result
}
