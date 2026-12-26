// 嘉州文脉数据层：优先从后端 API 取（含社区共建已入库条目），
// 失败（后端未启动）则回退本地 JSON 镜像，保证"不跑后端也能看基础内容"。
// 后端 listRoute 已返回主表的全部记录（种子数据 + 共建入库记录混在一起），
// 因此只要前端改成读 API，审核通过的线索就会实时出现在地图/区县页/详情/搜索里。
import { useState, useEffect } from 'react'
import { api } from './client'

import counties from '../data/counties.json'
import relics from '../data/relics.json'
import heritage from '../data/heritage.json'
import figures from '../data/figures.json'
import customs from '../data/customs.json'
import scenic from '../data/scenic.json'
import foods from '../data/foods.json'
import timeline from '../data/timeline.json'
import routes from '../data/routes.json'

const LOCAL = {
  counties,
  relics,
  heritage,
  figures,
  customs,
  scenic,
  foods,
  timeline,
  routes,
}

// 同步兜底：首屏/无后端时直接用本地镜像，避免白屏
export function localCatalog(type) {
  return LOCAL[type] || []
}

// 异步取数：后端优先，失败回退本地 JSON
export async function fetchCatalog(type, signal) {
  try {
    const data = await api.get('/api/' + type, false, signal)
    if (Array.isArray(data) && data.length) return data
    return localCatalog(type)
  } catch {
    return localCatalog(type)
  }
}

// 便捷 Hook：返回 [items, loading]，首屏先用本地 JSON，随后被 API 数据覆盖
export function useCatalog(type) {
  const [items, setItems] = useState(() => localCatalog(type))
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let alive = true
    fetchCatalog(type)
      .then((d) => {
        if (alive) {
          setItems(d)
          setLoading(false)
        }
      })
      .catch(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [type])
  return [items, loading]
}

export { counties, relics, heritage, figures, customs, scenic, foods, timeline, routes }
