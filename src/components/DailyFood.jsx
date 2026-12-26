import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight, Bean, Beef, CakeSlice, ChefHat, Clock3, Coffee, CookingPot, CupSoda, Drumstick,
  EggFried, Fish, Flame, HandPlatter, Heart, IceCreamBowl, Leaf, MapPin, Navigation, RefreshCw,
  Sandwich, Shrimp, Soup, Star, UtensilsCrossed, Wheat, createLucideIcon,
} from 'lucide-react'
import { api } from '../api/client'
import { watchBusiness, SYNC_MINUTES } from '../utils/boardRefresh'
import FoodLeadForm from './FoodLeadForm'

const WEEK = 7 * 86_400_000

const SkewerBowl = createLucideIcon('SkewerBowl', [
  ['path', { d: 'M2 13h20c-1 4.5-4.5 7-10 7S3 17.5 2 13ZM8 22h8', key: 'bowl' }],
  ['path', { d: 'm3 4 1.3 3m1.4 3.5 1 2.5M12 2v4m0 4v3m9-9-1.3 3m-1.4 3.5-1 2.5', key: 'sticks' }],
  ['circle', { cx: 5, cy: 8.75, r: 1.9, key: 'left' }],
  ['rect', { x: 10, y: 6, width: 4, height: 4, rx: 1, key: 'middle' }],
  ['circle', { cx: 19, cy: 8.75, r: 1.9, key: 'right' }],
])

// 站内、名录和高德的餐饮卡共用一套线稿，配图不随照片是否可用而改变。
const SKETCHES = [
  [/钵钵鸡|串串/, 'grill', SkewerBowl],
  [/麻辣烫|火锅|砂锅|汤锅|冒菜/, 'grill', CookingPot],
  [/叶儿粑|叶儿耙|粽子/, 'pot', Leaf],
  [/冰粉|甜品|凉糕|冰淇淋|绵绵冰|雪花冰/, 'cool', IceCreamBowl],
  [/奶茶|茶饮|饮品|果汁/, 'cool', CupSoda],
  [/咖啡|茶馆|茶楼/, 'tea', Coffee],
  [/虾|海鲜/, 'grill', Shrimp],
  [/鱼|鳝/, 'river', Fish],
  [/烧烤|把把烧|火盆/, 'grill', Flame],
  [/蛋烘糕|糕点|甜点/, 'cake', CakeSlice],
  [/咔饼|牛肉饼|红糖饼|汉堡|三明治/, 'wheat', Sandwich],
  [/面馆|面食|面条|拉面|米线|抄手|馄饨|米粉|粉丝|粥|面$/, 'river', Soup],
  [/牛肉|羊肉|卤肉|烤肉/, 'grill', Beef],
  [/鸡|鸭|鹅/, 'cake', Drumstick],
  [/油炸|炒饭|炒面/, 'wheat', EggFried],
  [/豆花|豆腐|素食/, 'pot', Bean],
  [/烧麦|馒头|泡粑|包子|饺子|面点/, 'wheat', Wheat],
  [/汤/, 'river', Soup],
  [/川菜|正餐|饭店|饭馆|中餐|家常菜|农家乐/, 'pot', ChefHat],
  [/小吃|快餐|餐饮|夜宵|自助餐/, 'tea', HandPlatter],
]

function FoodIllustration({ dish, category }) {
  const sketch = (dish && SKETCHES.find(([match]) => match.test(dish)))
    || SKETCHES.find(([match]) => match.test(category))
  const [, tone, Icon] = sketch || [null, 'tea', UtensilsCrossed]
  return <div className={'db-sketch ' + tone} aria-hidden="true"><Icon /></div>
}

function mapLink(shop) {
  const keyword = ['乐山市', shop.countyName, shop.name, shop.area].filter(Boolean).join(' ')
  return 'https://uri.amap.com/search?' + new URLSearchParams({ keyword, city: '乐山市', src: 'jiazhou-wenmai' })
}

// 仅在用户主动点「想吃」时生成本浏览器的匿名标识，不读取账号或设备信息。
let sessionId
function visitorId() {
  const key = 'jz-food-visitor'
  try { sessionId ||= localStorage.getItem(key) } catch { /* 禁用存储时只在本页保留 */ }
  if (!sessionId) {
    sessionId = crypto.randomUUID?.() || 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const n = crypto.getRandomValues(new Uint8Array(1))[0] & 15
      return (c === 'x' ? n : (n & 3) | 8).toString(16)
    })
    try { localStorage.setItem(key, sessionId) } catch { /* 同上 */ }
  }
  return sessionId
}

function Interest({ shop, online, batch }) {
  const storageKey = 'jz-food-interest:' + shop.key
  const [marked, setMarked] = useState(() => {
    try { return Number(localStorage.getItem(storageKey)) + WEEK > Date.now() } catch { return false }
  })
  const [count, setCount] = useState(0)
  const [status, setStatus] = useState('')
  const people = Math.max(shop.trendCount || 0, count)
  async function mark() {
    if (marked || !online || status === 'pending') return
    setStatus('pending')
    try {
      const res = await api.post(`/api/daily-board/interest?batch=${batch}`, { key: shop.key, visitor: visitorId() })
      if (!res.ok) throw new Error()
      try { localStorage.setItem(storageKey, String(Date.now())) } catch { /* 本页保留已点状态 */ }
      setCount(res.count)
      setMarked(true)
      setStatus('')
    } catch {
      setStatus('error')
    }
  }
  return (
    <>
      <button type="button" className="db-want" aria-pressed={marked}
        disabled={marked || !online || status === 'pending'} onClick={mark}
        title={online ? '计入近 7 天站内人气，同一浏览器每店只计一次' : '联网后可点想吃'}>
        <Heart size={14} fill={marked ? 'currentColor' : 'none'} />
        {marked ? '已想吃' : status === 'pending' ? '记录中' : '想吃'}
        {people >= 3 && <span>{people}</span>}
      </button>
      {status === 'error' && <span role="alert" className="db-want-error">未能记录，请重试</span>}
    </>
  )
}

// 切批时废弃上一批的请求和结果，商户资料始终按门店标识展示。
function useBusiness(section, date, shops, enabled, batch) {
  const [result, setResult] = useState(null)
  const [explored, setExplored] = useState(null)
  const list = enabled ? date + '/' + batch + '/' + shops.map((s) => s.key).join(',') : ''
  useEffect(() => {
    if (!list) return
    return watchBusiness(section.current, date, (signal) => {
      async function load(path, update) {
        try {
          const res = await api.get(`/api/daily-board/${path}?batch=${batch}`, false, signal)
          if (!signal.aborted && res.date === date && res.batch === batch) update({ ...res, list })
        } catch {
          if (!signal.aborted) update({ list, failed: true })
        }
      }
      load('explore', setExplored)
      load('business', setResult)
    })
  }, [batch, list, date, section])
  return {
    result: result?.list === list ? result : null,
    explored: explored?.list === list ? explored : null,
  }
}

function FoodCard({ shop, online, info, batch }) {
  const live = shop.type === 'amap'
  const directory = shop.type === 'directory'
  const external = live || directory || shop.type === 'discovery'
  const validPrice = info?.cost > 0
  const hours = info?.hours || shop.hours
  const hasBusiness = !!(info?.rating > 0 || validPrice || info?.hours)
  const title = <>{shop.name}<ArrowUpRight size={15} /></>
  const address = [shop.countyName && !shop.area?.includes(shop.countyName) && shop.countyName, shop.area].filter(Boolean).join(' · ')
  return (
    <article className={live ? 'db-shop db-shop-amap' : 'db-shop'}>
      <div className="db-shop-img">
        <FoodIllustration dish={shop.dish} category={shop.meta} />
        {shop.badge && <span className="db-shop-badge">{shop.badge}</span>}
        <span className="db-shop-caption" title="品类示意图，非该店实拍">示意图</span>
      </div>
      <div className="db-shop-body">
        <h4>
          {external
            ? <a href={shop.source} target="_blank" rel="noreferrer" title={live ? '在高德地图查看店铺' : '查看原文'}>{title}</a>
            : <Link to={shop.href} title="查看店铺详情">{title}</Link>}
        </h4>
        <div className="db-shop-meta">
          {info?.rating > 0 && <strong><Star size={12} fill="currentColor" /> {info.rating}</strong>}
          <span>{shop.dish || shop.meta}</span>
          {(validPrice || shop.budget) && <span>{validPrice ? `人均 ¥${info.cost}` : shop.budget}</span>}
        </div>
        <span className="db-place"><MapPin size={13} />{address}</span>
        {hours && <span className="db-place"><Clock3 size={13} />{hours}</span>}
      </div>
      <p className="db-food-reason">{!directory && (shop.reason || shop.desc)}</p>
      <div className="db-shop-source">
        <a href={shop.source} target="_blank" rel="noreferrer" title={shop.sourceName}>
          <span>{directory ? shop.publishedAt.slice(0, 4) + ' 年名录' : '出处'} · {shop.sourceName?.split('《')[0] || '原文'}</span><ArrowUpRight size={11} />
        </a>
        {hasBusiness && !live && <span>商户信息来自高德</span>}
      </div>
      <div className="db-shop-actions">
        <a href={live ? shop.source : mapLink(shop)} target="_blank" rel="noreferrer" title={`在高德地图中查找${shop.name}`}>
          <Navigation size={14} /> {live ? '在高德地图查看详情' : '高德地图'}
        </a>
        {!live && <Interest shop={shop} online={online} batch={batch} />}
      </div>
    </article>
  )
}

export default function DailyFood({ shops, date, online, amapEnabled, gridRef, batch, poolSize, directoryCount, pending, onRefresh }) {
  const { result, explored } = useBusiness(gridRef, date, shops, online && amapEnabled, batch)
  const extra = Array.isArray(explored?.shops) ? explored.shops : []
  const cards = [...shops.slice(0, 4), ...extra, ...shops.slice(4)]
  const queriedAt = Object.keys(result?.business || {}).length ? result.queriedAt : extra.length ? explored.queriedAt : null
  return (
    <div className="db-block db-food">
      <div className="db-block-head">
        <div className="db-food-title">
          <h3><UtensilsCrossed size={16} /> 今日去吃</h3>
          <span title={directoryCount ? `含公开名录自动收录的 ${directoryCount} 家` : undefined}>站内 {poolSize} 家 · 本批 {cards.length} 家</span>
          {online && amapEnabled && (extra.length
            ? <button className="db-live-count" type="button"
                onClick={() => gridRef.current?.querySelector('.db-shop-amap')?.scrollIntoView({ block: 'center' })}>
                高德发现 {extra.length} 家 ↓
              </button>
            : <small>{!explored ? '高德查找中…' : explored.failed ? '高德暂不可用' : '本批暂无高德补充'}</small>)}
        </div>
        <div className="db-refresh">
          <span>每 {SYNC_MINUTES} 分钟自动换一批</span>
          <button type="button" onClick={onRefresh} disabled={pending || (!amapEnabled && poolSize <= shops.length)}
            title="优先推荐这轮还没看过的店">
            <RefreshCw size={13} /> {pending ? '换店中' : '换一批'}
          </button>
        </div>
      </div>
      <div className="db-shops" ref={gridRef}>
        {cards.map((shop) => (
          <FoodCard key={date + shop.key} shop={shop} online={online} batch={batch} info={shop.business || result?.business?.[shop.key]} />
        ))}
      </div>
      <div className="db-foot">
        <span>「想吃」计入近 7 天站内人气。名录按原文年份标注，出发前请确认门店地址、价格和营业时间。</span>
        {queriedAt && (
          <span>高德地图 · {new Date(queriedAt).toLocaleTimeString('zh-CN', {
            timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false,
          })} 查询</span>
        )}
      </div>
      <FoodLeadForm />
    </div>
  )
}
