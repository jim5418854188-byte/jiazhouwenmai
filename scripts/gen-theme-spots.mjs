// 生成「主题点位索引」：把现有 景点/美食/美食指南店铺 按 6 大主题归类。
// 所有条目来自已有带 source 的数据，不编造任何点位或坐标。
// 一条点位可同时属于多个主题；归类依据=所属区县 + 名称/类别/亮点关键词。
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const read = (f) => JSON.parse(fs.readFileSync(path.join(root, 'src/data', f), 'utf8'))
const scenic = read('scenic.json')
const foods = read('foods.json')
const guides = read('food-guides.json')
const figures = read('figures.json')

// 主题 → 命中规则：county 列表 + 关键词（名称/类别/亮点/描述中任一命中）
// 一条数据可归多个主题
const THEMES = {
  feiyi: {
    counties: ['jiajiang', 'muchuan'],
    keywords: ['乌木', '年画', '竹', '草龙', '武术', '非遗', '豆腐乳', '造纸', '纸'],
  },
  honglv: {
    counties: ['jinkouhe', 'jingyan'],
    keywords: ['铁道兵', '红色', '首战', '三线', '成昆', '铁路', '大渡河', '峡谷', '博物馆'],
  },
  shijie: {
    counties: [],
    // 严格：只看类别或名称，避免正文里偶然提到佛字就被归进来
    keywords: ['世界遗产', '大佛', '峨眉山', '睡佛', '佛都'],
    strictFields: true,
  },
  guzhen: {
    counties: ['qianwei', 'wutongqiao', 'shawan'],
    keywords: ['古镇', '古街', '盐', '茶马', '码头', '小西湖', '苏稽', '罗城', '清溪'],
  },
  mingren: {
    counties: [],
    keywords: ['郭沫若', '才子', '故居', '名人'],
  },
  minzu: {
    counties: ['mabian', 'ebian'],
    keywords: ['彝', '黑竹沟', '大风顶', '小凉山', '坨坨肉', '绿茶', '贡茶', '阿妞'],
  },
}

function themesFor(item, text, strictText) {
  const hit = []
  for (const [id, rule] of Object.entries(THEMES)) {
    const byCounty = (rule.counties || []).includes(item.county)
    const target = rule.strictFields ? (strictText || text) : text
    const byWord = (rule.keywords || []).some((w) => target.includes(w))
    if (rule.strictFields ? byWord : (byCounty || byWord)) hit.push(id)
  }
  return hit
}

const spots = []

// 景点
for (const s of scenic) {
  const text = `${s.name} ${s.category || ''} ${s.highlight || ''} ${s.desc || ''}`
  const strictText = `${s.name} ${s.category || ''}`
  const ts = themesFor(s, text, strictText)
  if (!ts.length) continue
  spots.push({
    type: 'scenic', id: s.id, name: s.name, county: s.county,
    category: s.category || '景点', kind: '景点',
    desc: (s.highlight || s.desc || '').slice(0, 90),
    image: s.image || '', source: s.source || '', sourceName: s.sourceName || '',
    themes: ts,
  })
}

// 美食（作为可品尝的"风味"商家/特产条目）
for (const f of foods) {
  const text = `${f.name} ${f.category || ''} ${f.taste || ''} ${f.desc || ''}`
  const ts = themesFor(f, text)
  if (!ts.length) continue
  spots.push({
    type: 'foods', id: f.id, name: f.name, county: f.county,
    category: f.category || '美食', kind: '风味',
    desc: (f.desc || '').slice(0, 90),
    image: f.image || '', source: f.source || '', sourceName: f.sourceName || '',
    themes: ts,
  })
}

// 美食指南里的具体店铺（真实店名 + 出处，不编造）
let shopSeq = 0
for (const g of guides) {
  for (const shop of (g.shops || [])) {
    shopSeq++
    const text = `${shop.name} ${shop.area || ''} ${shop.note || ''} ${g.name} ${(g.snacks || []).join(' ')}`
    // 店铺主题按其所属美食指南的区县 + 店名关键词
    const proxy = { county: g.county }
    const ts = themesFor(proxy, text)
    if (!ts.length) continue
    spots.push({
      type: 'shop', id: `shop-${String(shopSeq).padStart(3, '0')}`, name: shop.name, county: g.county,
      category: g.category || '人气店', kind: '商家',
      desc: `${shop.area ? shop.area + ' · ' : ''}${shop.note || '本地人气店铺'}`,
      image: g.image || '', source: g.source || '', sourceName: g.sourceName || '',
      themes: ts, guideId: g.id,
    })
  }
}

// 历史人物（名人故里主题）：沙湾/井研/犍为三县的代表人物
const FIGURE_COUNTIES = ['shawan', 'jingyan', 'qianwei']
for (const p of figures) {
  if (!FIGURE_COUNTIES.includes(p.county)) continue
  spots.push({
    type: 'figures', id: p.id, name: p.name, county: p.county,
    category: `${p.dynasty || ''}${p.title ? ' · ' + p.title : ''}`.trim() || '历史人物', kind: '人物',
    desc: (p.desc || '').slice(0, 90),
    image: p.image || '', source: p.source || '', sourceName: p.sourceName || '',
    themes: ['mingren'],
  })
}

// 统计
const counts = {}
for (const s of spots) for (const t of s.themes) counts[t] = (counts[t] || 0) + 1
console.log('点位总数', spots.length, '商家数', spots.filter((s) => s.type === 'shop').length)
console.log('各主题点位', JSON.stringify(counts))

fs.writeFileSync(
  path.join(root, 'src/data/theme-spots.json'),
  JSON.stringify(spots, null, 2) + '\n', 'utf8'
)
console.log('已写出 src/data/theme-spots.json')
