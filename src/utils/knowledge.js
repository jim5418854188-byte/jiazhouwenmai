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
import routes from '../data/routes.json'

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

// 预计算文档 bigram
docs.forEach((d) => {
  d._bg = bigrams(d.text)
  d._nameBg = bigrams(d.name)
})

export function countyNameOf(id) {
  return counties.find((c) => c.id === id)?.name || ''
}

// 主检索
export function search(query, topK = 4) {
  const q = String(query).toLowerCase()
  const qBg = bigrams(q)

  const scored = docs.map((d) => {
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
  return d.text
}

// 按类型 + id 精确取一条文档（用于详情页把当前条目绑定为 AI 上下文）
export function findDoc(type, id) {
  return docs.find((d) => d.type === type && d.id === id) || null
}

// 全量检索（供全局检索页使用）：支持类别 / 区县筛选，关键词为空时按类别原序返回
export function searchAll(query, { types = null, county = null, limit = 80 } = {}) {
  let pool = docs
  if (types && types.length) pool = pool.filter((d) => types.includes(d.type))
  if (county) pool = pool.filter((d) => d.county === county)

  const q = String(query || '').trim().toLowerCase()
  if (!q) return pool.slice(0, limit).map((d) => ({ d, score: 0 }))

  const qBg = bigrams(q)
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
