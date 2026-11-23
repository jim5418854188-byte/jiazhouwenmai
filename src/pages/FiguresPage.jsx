import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Users, ScrollText, Search, Landmark, ExternalLink,
  Sparkles, X, ChevronLeft, ChevronRight, ChevronDown, ChevronUp,
} from 'lucide-react'
import counties from '../data/counties.json'
import { useCatalog } from '../api/catalog'
import { figureImageStyle, figureImageBadge } from '../utils/figureImage'
import './FiguresPage.css'

// 朝代先后：用于给「名人谱」排序与分组，未知朝代排在最后
const ERA_ORDER = [
  '先秦', '战国', '秦', '西汉', '东汉', '三国', '两晋', '南北朝',
  '隋', '唐代', '五代十国', '宋代', '元代', '明代', '清代', '近现代', '当代',
]
const eraRank = (d) => {
  const i = ERA_ORDER.indexOf(d)
  return i === -1 ? 99 : i
}

const countyName = (id) => counties.find((c) => c.id === id)?.name || '乐山'

// 折叠阈值：名录首屏只展示一屏示例，其余靠「查看更多」翻页；朝代谱每组同理
const PAGE = 12
const ERA_PREVIEW = 6

export default function FiguresPage() {
  const [params, setParams] = useSearchParams()
  const p = params.get('p') || ''
  const countyFilter = params.get('county') || ''
  const [kw, setKw] = useState('')
  const [view, setView] = useState('grid') // grid | era
  const [gridLimit, setGridLimit] = useState(PAGE)
  const [openEras, setOpenEras] = useState(() => new Set())
  const gridRef = useRef(null)

  // 人物：优先 API（含共建入库条目），失败回退本地 JSON
  const [figures] = useCatalog('figures')

  // 按朝代先后 + 生年排序，作为全页统一的人物顺序
  const sortedAll = useMemo(() => [...figures].sort(
    (a, b) => eraRank(a.dynasty) - eraRank(b.dynasty) || String(a.years).localeCompare(String(b.years), 'zh'),
  ), [figures])

  const list = useMemo(() => {
    const q = kw.trim().toLowerCase()
    return sortedAll.filter((f) => {
      if (countyFilter && f.county !== countyFilter) return false
      if (!q) return true
      return [f.name, f.title, f.desc, f.story, f.dynasty, countyName(f.county)]
        .filter(Boolean).join(' ').toLowerCase().includes(q)
    })
  }, [kw, countyFilter, sortedAll])

  const eras = useMemo(() => {
    const map = new Map()
    list.forEach((f) => {
      if (!map.has(f.dynasty)) map.set(f.dynasty, [])
      map.get(f.dynasty).push(f)
    })
    return [...map.entries()].sort((a, b) => eraRank(a[0]) - eraRank(b[0]))
  }, [list])

  // 深链打开的人物若还在折叠区里，渲染时直接把它所在的一页算进来（不在 effect 里改 state）
  const deepIdx = p ? list.findIndex((f) => f.id === p) : -1
  const effLimit = deepIdx >= gridLimit ? Math.ceil((deepIdx + 1) / PAGE) * PAGE : gridLimit

  // 换关键词或换区县时由事件直接重置，避免停留在上一次的展开页数
  const resetFold = () => {
    setGridLimit(PAGE)
    setOpenEras(new Set())
  }

  const toggleEra = (era) => {
    setOpenEras((prev) => {
      const next = new Set(prev)
      if (next.has(era)) next.delete(era)
      else next.add(era)
      return next
    })
  }

  const collapseGrid = () => {
    setGridLimit(PAGE)
    gridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const shownList = list.slice(0, effLimit)
  const restCount = list.length - shownList.length

  const active = p ? sortedAll.find((f) => f.id === p) || null : null

  const setParam = (key, val) => {
    const next = new URLSearchParams(params)
    if (val) next.set(key, val)
    else next.delete(key)
    setParams(next, { replace: true })
  }

  const open = useCallback((id) => {
    const next = new URLSearchParams(params)
    next.set('p', id)
    setParams(next)
  }, [params, setParams])

  const close = useCallback(() => {
    const next = new URLSearchParams(params)
    next.delete('p')
    setParams(next, { replace: true })
  }, [params, setParams])

  const step = (delta) => {
    if (!list.length) return
    const i = list.findIndex((f) => f.id === p)
    const next = list[(i + delta + list.length) % list.length]
    open(next.id)
  }

  // 弹窗时锁定整页滚动 + Esc 关闭。
  // 手机浏览器（尤其 iOS/微信）只锁 body 无效，html 也要一起锁；
  // 依赖只取布尔开关，切换上/下一位时不会反复解锁导致背景跳动。
  const isOpen = Boolean(active)
  const closeRef = useRef(close)
  closeRef.current = close
  const modalMainRef = useRef(null)
  // 切换上/下一位时正文回到开头，避免停在上一人的半截文字处
  useEffect(() => {
    if (modalMainRef.current) modalMainRef.current.scrollTop = 0
  }, [p])
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => { if (e.key === 'Escape') closeRef.current() }
    document.addEventListener('keydown', onKey)
    const html = document.documentElement
    const body = document.body
    const prevHtml = html.style.overflow
    const prevBody = body.style.overflow
    html.style.overflow = 'hidden'
    body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      html.style.overflow = prevHtml
      body.style.overflow = prevBody
    }
  }, [isOpen])

  const totalEras = new Set(figures.map((f) => f.dynasty)).size
  const totalCounties = new Set(figures.map((f) => f.county)).size

  return (
    <div className="fg">
      <header className="fg-hero">
        <motion.div
          className="container fg-hero-inner"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        >
          <span className="fg-kicker"><Users size={15} /> 人物 · 乐山</span>
          <h1 className="fg-title">乡土名人谱</h1>
          <p className="fg-sub">
            自战国蜀郡守李冰疏导沫水，至当代彝绣传承人把针线带上全国两会——
            一方水土养一方人，这些人构成了乐山三千年的人文骨架。
          </p>
          <div className="fg-stats">
            <div className="fg-stat"><b>{figures.length}</b><span>位人物</span></div>
            <div className="fg-stat"><b>{totalEras}</b><span>个朝代</span></div>
            <div className="fg-stat"><b>{totalCounties}</b><span>个区县</span></div>
          </div>
        </motion.div>
      </header>

      <div className="container fg-body">
        {/* 筛选条 */}
        <div className="fg-filter">
          <div className="fg-search">
            <Search size={16} />
            <input
              value={kw}
              onChange={(e) => { setKw(e.target.value); resetFold() }}
              placeholder="按姓名、身份或事迹检索，如「大佛」「状元」「彝绣」"
            />
            {kw && <button className="fg-search-clear" onClick={() => { setKw(''); resetFold() }} aria-label="清空">×</button>}
          </div>
          <select
            className="fg-select"
            value={countyFilter}
            onChange={(e) => { setParam('county', e.target.value); resetFold() }}
          >
            <option value="">全部区县</option>
            {counties.filter((c) => figures.some((f) => f.county === c.id)).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}（{figures.filter((f) => f.county === c.id).length}）
              </option>
            ))}
          </select>
          <div className="fg-view">
            <button
              className={'fg-view-btn' + (view === 'grid' ? ' on' : '')}
              onClick={() => setView('grid')}
            >
              <Users size={15} /> 名录
            </button>
            <button
              className={'fg-view-btn' + (view === 'era' ? ' on' : '')}
              onClick={() => setView('era')}
            >
              <ScrollText size={15} /> 朝代
            </button>
          </div>
        </div>

        <div className="fg-era-chips">
          {eras.map(([era, items]) => (
            <span key={era} className="fg-era-chip">
              {era} <b>{items.length}</b>
            </span>
          ))}
        </div>

        {countyFilter && (
          <div className="fg-filtered-note">
            正在查看 <b>{countyName(countyFilter)}</b> 的人物
            <button onClick={() => { setParam('county', ''); resetFold() }}>取消区县筛选</button>
          </div>
        )}

        {list.length === 0 ? (
          <div className="fg-empty">
            <Landmark size={30} />
            <p>暂无对应人物记载</p>
            <span>换个关键词，或问问文脉智能体</span>
            <Link to="/ai" state={{ question: '乐山历史上有哪些名人？' }} className="fg-empty-btn">
              <Sparkles size={15} /> 问问文脉智能体
            </Link>
          </div>
        ) : view === 'grid' ? (
          <>
          <div className="fg-grid" ref={gridRef}>
            {shownList.map((f, i) => (
              <motion.button
                key={f.id}
                className={'fg-card' + (f.id === p ? ' is-open' : '')}
                onClick={() => open(f.id)}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.45, delay: Math.min(i, 8) * 0.04 }}
              >
                <div className="fg-card-img">
                  <img
                    src={f.image}
                    alt={f.name}
                    loading="lazy"
                    style={figureImageStyle(f.id)}
                    className={figureImageBadge(f.id) ? 'is-scene' : ''}
                  />
                  {figureImageBadge(f.id) && (
                    <span className="fg-img-badge">{figureImageBadge(f.id)}</span>
                  )}
                  <span className="fg-card-era">{f.dynasty}</span>
                </div>
                <div className="fg-card-body">
                  <h3 className="fg-card-name">{f.name}</h3>
                  <p className="fg-card-years">{f.years}</p>
                  <p className="fg-card-title">{f.title}</p>
                  <p className="fg-card-county">{countyName(f.county)}</p>
                </div>
              </motion.button>
            ))}
          </div>
          {list.length > PAGE && (
            <div className="fg-more">
              {restCount > 0 ? (
                <button className="fg-more-btn" onClick={() => setGridLimit(effLimit + PAGE)}>
                  查看更多 <ChevronDown size={16} />
                  <span className="fg-more-num">还有 {restCount} 位</span>
                </button>
              ) : (
                <button className="fg-more-btn" onClick={collapseGrid}>
                  收起名录 <ChevronUp size={16} />
                </button>
              )}
              <span className="fg-more-hint">
                已展示 {shownList.length} / {list.length} 位
              </span>
            </div>
          )}
          </>
        ) : (
          <div className="fg-era-list">
            {eras.map(([era, items]) => {
              // 深链打开的人物所在朝代自动全展开
              const isOpen = openEras.has(era) || items.some((f) => f.id === p)
              const eraShown = isOpen ? items : items.slice(0, ERA_PREVIEW)
              return (
              <section key={era} className="fg-era-group">
                <div className="fg-era-head">
                  <h2>{era}</h2>
                  <i />
                  <span>{items.length} 人</span>
                </div>
                <div className="fg-era-rows">
                  {eraShown.map((f) => (
                    <button
                      key={f.id}
                      className={'fg-era-row' + (f.id === p ? ' is-open' : '')}
                      onClick={() => open(f.id)}
                    >
                      <span className="fg-era-row-name">{f.name}</span>
                      <span className="fg-era-row-years">{f.years}</span>
                      <span className="fg-era-row-title">{f.title}</span>
                      <span className="fg-era-row-county">{countyName(f.county)}</span>
                    </button>
                  ))}
                </div>
                {items.length > ERA_PREVIEW && (
                  <button
                    className={'fg-era-more' + (isOpen ? ' is-open' : '')}
                    onClick={() => toggleEra(era)}
                  >
                    {isOpen
                      ? <>收起 <ChevronUp size={15} /></>
                      : <>展开本朝全部 {items.length} 人 <ChevronDown size={15} /></>}
                  </button>
                )}
              </section>
              )
            })}
          </div>
        )}
      </div>

      {/* 人物详情弹窗 */}
      <AnimatePresence>
        {active && (
          <motion.div
            className="fg-mask"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={close}
          >
            <motion.article
              className="fg-modal"
              initial={{ opacity: 0, y: 30, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
            >
              <button className="fg-modal-close" onClick={close} aria-label="关闭">
                <X size={20} />
              </button>

              <div className="fg-modal-media">
                <img
                  src={active.image}
                  alt={active.name}
                  style={figureImageStyle(active.id)}
                  className={figureImageBadge(active.id) ? 'is-scene' : ''}
                />
                {figureImageBadge(active.id) && (
                  <span className="fg-modal-badge">{figureImageBadge(active.id)}</span>
                )}
                <span className="fg-modal-era">{active.dynasty}</span>
              </div>

              <div className="fg-modal-main" ref={modalMainRef}>
                <h2 className="fg-modal-name">{active.name}</h2>
                <p className="fg-modal-meta">
                  <span>{active.years}</span>
                  <Link to={`/county/${active.county}`} className="fg-modal-county">
                    {countyName(active.county)}
                  </Link>
                </p>
                <p className="fg-modal-title">{active.title}</p>

                <p className="fg-modal-para">{active.desc}</p>
                {active.story && (
                  <>
                    <h4 className="fg-modal-h4">事迹与掌故</h4>
                    <p className="fg-modal-para">{active.story}</p>
                  </>
                )}
                {active.imageNote && <p className="fg-modal-note">配图说明：{active.imageNote}</p>}

                <div className="fg-modal-actions">
                  <Link
                    to="/ai"
                    state={{
                      agent: 'scholar',
                      question: `请讲讲「${active.name}」与乐山的关系`,
                      context: {
                        type: 'figures', id: active.id, name: active.name, typeName: '历史人物',
                      },
                    }}
                    className="fg-btn primary"
                  >
                    <Sparkles size={15} /> 问史官细说
                  </Link>
                  <Link to={`/county/${active.county}`} className="fg-btn">
                    <Landmark size={15} /> 查看所属区县
                  </Link>
                  {active.source && (
                    <a href={active.source} target="_blank" rel="noreferrer" className="fg-btn ghost">
                      <ExternalLink size={15} /> 资料出处
                    </a>
                  )}
                </div>

                <div className="fg-modal-nav">
                  <button onClick={() => step(-1)}><ChevronLeft size={16} /> 上一位</button>
                  <span>{list.findIndex((f) => f.id === active.id) + 1} / {list.length}</span>
                  <button onClick={() => step(1)}>下一位 <ChevronRight size={16} /></button>
                </div>
              </div>
            </motion.article>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
