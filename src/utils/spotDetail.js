// ============================================================
// 通用点位详情查询：景点 / 风味 / 人物 / 人气商家 / 美食指南
// DetailPage 只支持 relics、heritage；其余类型统一走这里。
// 主题索引 theme-spots.json 的 desc 为 90 字摘要，这里从原始数据源补全正文。
// 所有数据均来自本站已有带 source 的资料，不编造。
// ============================================================
import themeSpots from '../data/theme-spots.json'
import planSpots from '../data/plan-spots.json'
import scenicList from '../data/scenic.json'
import foodsList from '../data/foods.json'
import figuresList from '../data/figures.json'
import guides from '../data/food-guides.json'

const byId = (list, id) => (Array.isArray(list) ? list.find((x) => x.id === id) : null)
// 拼接前去掉各段末尾的句号，避免出现「……爆满。。饭点排队」这类双标点
const text = (...parts) => {
  const arr = parts.map((p) => String(p || '').trim().replace(/[。；;]+$/, '')).filter(Boolean)
  return arr.length ? arr.join('。') + '。' : ''
}

/** 统一详情链接：文物/非遗用原档案页，其余（景点/风味/人物/商家/指南）用通用点位页 */
export const detailPath = (type, id) =>
  (type === 'relics' || type === 'heritage')
    ? `/detail/${type}/${id}`
    : `/spot/${type}/${id}`

/** 按 type + id 找到点位，返回可渲染的统一结构；找不到返回 null */
export function findSpot(type, id) {
  if (!type || !id) return null
  const base = themeSpots.find((x) => x.type === type && x.id === id) || null

  if (type === 'scenic') {
    const raw = byId(scenicList, id)
    if (!raw) return base
    return {
      ...base,
      type: 'scenic', id: raw.id, name: raw.name, county: raw.county,
      category: raw.category || base?.category || '景点', kind: '景点',
      desc: text(raw.highlight, raw.desc) || base?.desc || '',
      image: raw.image || base?.image || '',
      source: raw.source || base?.source || '',
      sourceName: raw.sourceName || base?.sourceName || '',
      themes: base?.themes || [],
    }
  }

  if (type === 'foods') {
    const raw = byId(foodsList, id)
    if (!raw) return base
    return {
      ...base,
      type: 'foods', id: raw.id, name: raw.name, county: raw.county,
      category: raw.category || base?.category || '风味', kind: '风味',
      desc: raw.desc || base?.desc || '',
      image: raw.image || base?.image || '',
      source: raw.source || base?.source || '',
      sourceName: raw.sourceName || base?.sourceName || '',
      themes: base?.themes || [],
    }
  }

  if (type === 'figures') {
    const raw = byId(figuresList, id)
    if (!raw) return base
    return {
      ...base,
      type: 'figures', id: raw.id, name: raw.name, county: raw.county,
      category: [raw.dynasty, raw.title].filter(Boolean).join(' · ') || base?.category || '历史人物',
      kind: '人物',
      desc: text(raw.desc, raw.story) || base?.desc || '',
      note: raw.imageNote || '',
      image: raw.image || base?.image || '',
      source: raw.source || base?.source || '',
      sourceName: raw.sourceName || base?.sourceName || '',
      themes: base?.themes || [],
    }
  }

  if (type === 'shop') {
    if (!base) return null
    const guide = byId(guides, base.guideId)
    const shop = guide?.shops?.find((s) => s.name === base.name)
    const snacks = Array.isArray(guide?.snacks) ? guide.snacks.slice(0, 6).join('、') : ''
    return {
      ...base,
      desc: text(
        base.desc,
        shop?.note && `店家：${shop.note}`,
        snacks && `当地风味：${snacks}`,
      ),
      source: guide?.source || base.source || '',
      sourceName: guide?.sourceName || base.sourceName || '',
      guideId: base.guideId,
    }
  }

  // 活化方案点位（含审核通过的共建商家）：数据本身即完整正文，附估算声明与出处
  if (type === 'planSpot') {
    const raw = byId(planSpots, id)
    if (raw) {
      return {
        ...raw,
        kind: raw.kind === '吃' ? '风味' : raw.kind === '学' ? '非遗体验' : '点位',
        desc: text(raw.desc, raw.openHint, raw.heat && `热度线索：${raw.heat}`, raw.estimateNote),
        note: '',
        image: raw.image || '',
        imageNote: raw.imageNote || '',
        themes: [],
      }
    }
    // 共建商家的详情不在静态 JSON 里，从本机已提交记录读取（服务端接口只用于入池）
    if (String(id).startsWith('community-')) {
      const rawId = String(id).slice('community-'.length)
      try {
        const arr = JSON.parse(localStorage.getItem('jz-shops') || '[]')
        const r = Array.isArray(arr) ? arr.find((x) => String(x.id) === rawId) : null
        if (r) {
          return {
            type: 'planSpot', id, name: String(r.name || r.title || ''),
            county: r.county || 'shizhong', area: r.place || r.area || '',
            category: String(r.category || r.era || '本地小店'), kind: '风味',
            desc: text(r.desc, '本地人通过文脉共建提交、经审核后收录；出发前请自行核对营业时间。'),
            note: '共建线索 · 审核通过', image: '',
            source: /^https?:\/\//.test(String(r.source || '')) ? r.source : '',
            sourceName: '嘉州文脉 · 本地人共建（审核通过）',
            tags: ['本地人', '共建已核实'], themes: [],
          }
        }
      } catch { /* 本机无记录 */ }
    }
    return null
  }

  if (type === 'foodGuide') {
    const g = byId(guides, id)
    if (!g) return null
    return {
      type: 'foodGuide', id: g.id, name: g.name, county: g.county,
      category: g.category || '美食指南', kind: '风味',
      desc: text(g.desc, Array.isArray(g.snacks) ? g.snacks.join('、') : ''),
      image: g.image || '', source: g.source || '', sourceName: g.sourceName || '',
      themes: [],
    }
  }

  return base
}

/** 同一主题下的其他点位（用于详情页底部推荐） */
export function relatedSpots(spot, limit = 4) {
  if (!spot || !Array.isArray(spot.themes) || !spot.themes.length) return []
  return themeSpots
    .filter((s) => s.themes.some((t) => spot.themes.includes(t)) && !(s.type === spot.type && s.id === spot.id))
    .slice(0, limit)
}
