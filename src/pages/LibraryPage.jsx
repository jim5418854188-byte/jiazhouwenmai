import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Landmark, Flame, Users, CalendarDays, Clock3, Mountain, Utensils, Signpost,
  ExternalLink, ChevronRight, ArrowUpDown,
} from 'lucide-react'
import counties from '../data/counties.json'
import { useCatalog } from '../api/catalog'
import { historyKey } from '../utils/historyDetail'
import { figureImageStyle, figureImageBadge } from '../utils/figureImage'
import './LibraryPage.css'

const countyNameOf = (id) => counties.find((c) => c.id === id)?.name || '乐山'

// 八类资源库的取字段方式（各类字段名不同，这里统一成一套读法）；list 在组件内从 API/本地取
const CATS = [
  {
    id: 'relics', label: '文物古迹', icon: Landmark,
    img: (x) => x.images?.[0],
    meta: (x) => x.level,
    sub: (x) => x.desc,
    to: (x) => `/detail/relics/${x.id}`,
  },
  {
    id: 'heritage', label: '非遗项目', icon: Flame,
    img: (x) => x.images?.[0],
    meta: (x) => x.level,
    sub: (x) => x.desc,
    to: (x) => `/detail/heritage/${x.id}`,
  },
  {
    id: 'figures', label: '历史人物', icon: Users,
    img: (x) => x.image,
    meta: (x) => [x.dynasty, x.title].filter(Boolean).join(' · '),
    sub: (x) => x.desc,
    imgStyle: (x) => figureImageStyle(x.id),
    imgBadge: (x) => figureImageBadge(x.id),
    to: (x) => `/spot/figures/${x.id}`,
  },
  {
    id: 'customs', label: '民俗节庆', icon: CalendarDays,
    img: (x) => x.image,
    meta: (x) => [x.time, x.category].filter(Boolean).join(' · '),
    sub: (x) => x.desc,
    to: (x) => `/county/${x.county}`,
  },
  {
    id: 'timeline', label: '历史大事', icon: Clock3,
    // 历史大事没有配图，不显示占位缩图；点卡片进入逐条详情页
    img: () => null,
    noThumb: true,
    meta: (x) => x.year,
    sub: () => '', // 事件全文直接做标题，不再重复一遍摘要
    title: (x) => x.event,
    to: (x) => `/history/${historyKey(x)}`,
  },
  {
    id: 'scenic', label: '景点景区', icon: Mountain,
    img: (x) => x.image,
    meta: (x) => [x.grade, x.category].filter(Boolean).join(' · '),
    sub: (x) => x.highlight || x.desc,
    to: (x) => `/spot/scenic/${x.id}`,
  },
  {
    id: 'foods', label: '乐山美食', icon: Utensils,
    img: (x) => x.image,
    meta: (x) => [x.category, x.taste].filter(Boolean).join(' · '),
    sub: (x) => x.desc,
    to: (x) => `/spot/foods/${x.id}`,
  },
  {
    id: 'routes', label: '研学路线', icon: Signpost,
    img: (x) => x.cover,
    meta: (x) => [x.grade, x.duration].filter(Boolean).join(' · '),
    sub: (x) => x.desc,
    to: (x) => `/study?route=${x.id}`,
  },
]

const SORTS = [
  { id: 'default', label: '默认序' },
  { id: 'name', label: '按名称' },
  { id: 'county', label: '按区县' },
]

export default function LibraryPage() {
  const [params, setParams] = useSearchParams()
  const type = CATS.some((c) => c.id === params.get('type'))
    ? params.get('type')
    : 'relics'
  const county = params.get('county') || 'all'
  const [sort, setSort] = useState('default')

  // 八类数据：优先 API（含共建入库条目），失败回退本地 JSON
  const [relics] = useCatalog('relics')
  const [heritage] = useCatalog('heritage')
  const [figures] = useCatalog('figures')
  const [customs] = useCatalog('customs')
  const [timeline] = useCatalog('timeline')
  const [scenic] = useCatalog('scenic')
  const [foods] = useCatalog('foods')
  const [routes] = useCatalog('routes')
  const DATA = { relics, heritage, figures, customs, timeline, scenic, foods, routes }

  const cat = CATS.find((c) => c.id === type)

  // 每个分类覆盖了多少个区县
  const coverOf = useMemo(() => {
    const m = {}
    CATS.forEach((c) => {
      m[c.id] = new Set(DATA[c.id].map((x) => x.county).filter(Boolean)).size
    })
    return m
  }, [DATA])

  const list = useMemo(() => {
    let arr = (DATA[cat.id] || []).filter((x) => county === 'all' || x.county === county)
    if (sort === 'name') {
      arr = [...arr].sort((a, b) => String(a.name || a.event || '')
        .localeCompare(String(b.name || b.event || ''), 'zh-Hans-CN'))
    } else if (sort === 'county') {
      arr = [...arr].sort((a, b) => countyNameOf(a.county)
        .localeCompare(countyNameOf(b.county), 'zh-Hans-CN'))
    }
    return arr
  }, [cat, county, sort, DATA])

  const setParam = (key, value) => {
    const next = {}
    if (type && key !== 'type') next.type = type
    if (county && county !== 'all' && key !== 'county') next.county = county
    if (value && value !== 'all') next[key] = value
    setParams(next)
  }

  const reset = () => {
    setSort('default')
    setParams({ type })
  }

  const titleOf = (x) => (cat.title ? cat.title(x) : x.name)

  return (
    <div className="lb-page">
      <div className="container">
        {/* 标题 */}
        <div className="lb-head">
          <p className="lb-kicker">分类资源库 · 八类目 × 11 区县</p>
          <h1 className="lb-title">文脉资源库</h1>
          <p className="lb-sub">
            全部条目按类目归档，每一条都标注所属区县、级别与出处，可逐条溯源。
            想按关键词查找请前往 <Link to="/search">全域检索</Link>。
          </p>
        </div>

        {/* 类目卡 */}
        <div className="lb-cats">
          {CATS.map((c) => {
            const Icon = c.icon
            const on = c.id === type
            return (
              <button
                key={c.id}
                className={'lb-cat' + (on ? ' on' : '')}
                onClick={() => setParam('type', c.id)}
              >
                <Icon size={18} />
                <span className="lb-cat-name">{c.label}</span>
                <span className="lb-cat-n">{DATA[c.id].length}</span>
                <span className="lb-cat-cover">{coverOf[c.id]} 区县</span>
              </button>
            )
          })}
        </div>

        {/* 筛选条 */}
        <div className="lb-bar">
          <div className="lb-bar-left">
            <h2 className="lb-bar-title">{cat.label}</h2>
            <span className="lb-bar-n">
              共 {list.length} 条
              {county !== 'all' && ` · ${countyNameOf(county)}`}
            </span>
          </div>
          <div className="lb-bar-right">
            <label className="lb-sel">
              <span>区县</span>
              <select value={county} onChange={(e) => setParam('county', e.target.value)}>
                <option value="all">全部区县</option>
                {counties.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label className="lb-sel">
              <ArrowUpDown size={13} />
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                {SORTS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </label>
            {(county !== 'all' || sort !== 'default') && (
              <button className="lb-reset" onClick={reset}>重置</button>
            )}
          </div>
        </div>

        {/* 条目网格 */}
        {list.length > 0 ? (
          <div className="lb-grid">
            {list.map((x, i) => {
              const img = cat.img(x)
              const meta = cat.meta(x)
              const href = cat.to(x)
              const Wrapper = href.startsWith('/') ? Link : 'a'
              const wrapProps = href.startsWith('/')
                ? { to: href }
                : { href, target: '_blank', rel: 'noopener' }
              return (
                <Wrapper
                  key={x.id || historyKey(x) || `${type}-${i}`}
                  className={'lb-card' + (cat.noThumb ? ' no-thumb' : '')}
                  {...wrapProps}
                >
                  {!cat.noThumb && (
                    <div className="lb-thumb">
                      {img
                        ? (
                          <img
                            src={img}
                            alt={titleOf(x)}
                            loading="lazy"
                            style={cat.imgStyle?.(x)}
                            className={cat.imgBadge?.(x) ? 'is-scene' : ''}
                          />
                        )
                        : <span className="lb-thumb-txt">{cat.label.slice(0, 2)}</span>}
                      {cat.imgBadge?.(x) && (
                        <span className="lb-img-badge">{cat.imgBadge(x)}</span>
                      )}
                    </div>
                  )}
                  <div className="lb-body">
                    <div className="lb-line1">
                      <h3 className="lb-name">{titleOf(x)}</h3>
                      {meta && <span className="lb-meta">{meta}</span>}
                    </div>
                    {cat.sub && cat.sub(x) && (
                      <p className="lb-desc">
                        {String(cat.sub(x)).slice(0, cat.len || 78)}
                        {String(cat.sub(x)).length > (cat.len || 78) ? '……' : ''}
                      </p>
                    )}
                    <div className="lb-line2">
                      <span className="lb-county">{countyNameOf(x.county)}</span>
                      {x.source && String(x.source).startsWith('http') && (
                        <span
                          className="lb-src"
                          onClick={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            window.open(x.source, '_blank', 'noopener')
                          }}
                          title={x.source}
                        >
                          出处 <ExternalLink size={11} />
                        </span>
                      )}
                      <span className="lb-more">查看 <ChevronRight size={13} /></span>
                    </div>
                  </div>
                </Wrapper>
              )
            })}
          </div>
        ) : (
          <div className="lb-empty">
            <p className="lb-empty-title">暂无对应地方志记载</p>
            <p className="lb-empty-desc">
              本平台只收录可溯源的地方志与官方资料，暂无记载即不杜撰。
            </p>
            <button className="lb-btn" onClick={reset}>查看本类全部条目</button>
          </div>
        )}
      </div>
    </div>
  )
}
