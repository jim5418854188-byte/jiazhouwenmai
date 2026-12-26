import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ExternalLink, ArrowUpDown, Library, BookOpen } from 'lucide-react'
import counties from '../data/counties.json'
import { useCatalog } from '../api/catalog'
import { historyKey } from '../utils/historyDetail'
import { figureImageStyle, figureImageBadge } from '../utils/figureImage'
import SectionHeader from '../components/SectionHeader'
import Fengwu, { FengwuShelf } from './Fengwu'
import './LibraryPage.css'

const countyNameOf = (id) => counties.find((c) => c.id === id)?.name || '乐山'

// 八类资源库的取字段方式（各类字段名不同，这里统一成一套读法）
const CATS = [
  {
    id: 'relics', label: '文保',
    img: (x) => x.images?.[0],
    meta: (x) => x.level,
    sub: (x) => x.desc,
    to: (x) => `/detail/relics/${x.id}`,
  },
  {
    id: 'heritage', label: '非遗',
    img: (x) => x.images?.[0],
    meta: (x) => x.level,
    sub: (x) => x.desc,
    to: (x) => `/detail/heritage/${x.id}`,
  },
  {
    id: 'figures', label: '人物',
    img: (x) => x.image,
    meta: (x) => [x.dynasty, x.title].filter(Boolean).join(' · '),
    sub: (x) => x.desc,
    imgStyle: (x) => figureImageStyle(x.id),
    imgBadge: (x) => figureImageBadge(x.id),
    to: (x) => `/spot/figures/${x.id}`,
  },
  {
    id: 'customs', label: '民俗',
    img: (x) => x.image,
    meta: (x) => [x.time, x.category].filter(Boolean).join(' · '),
    sub: (x) => x.desc,
    to: (x) => `/county/${x.county}`,
  },
  {
    id: 'timeline', label: '历史大事',
    // 历史大事没有配图，按项目规则完全不渲染图片区
    img: () => null,
    noThumb: true,
    meta: (x) => x.year,
    sub: () => '',
    title: (x) => x.event,
    to: (x) => `/history/${historyKey(x)}`,
  },
  {
    id: 'scenic', label: '景区',
    img: (x) => x.image,
    meta: (x) => [x.grade, x.category].filter(Boolean).join(' · '),
    sub: (x) => x.highlight || x.desc,
    to: (x) => `/spot/scenic/${x.id}`,
  },
  {
    id: 'foods', label: '美食',
    img: (x) => x.image,
    meta: (x) => [x.category, x.taste].filter(Boolean).join(' · '),
    sub: (x) => x.desc,
    to: (x) => `/spot/foods/${x.id}`,
  },
  {
    id: 'routes', label: '研学路线',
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
  const type = CATS.some((c) => c.id === params.get('type')) ? params.get('type') : 'relics'
  const county = params.get('county') || 'all'
  const [sort, setSort] = useState('default')

  const [relics] = useCatalog('relics')
  const [heritage] = useCatalog('heritage')
  const [figures] = useCatalog('figures')
  const [customs] = useCatalog('customs')
  const [timeline] = useCatalog('timeline')
  const [scenic] = useCatalog('scenic')
  const [foods] = useCatalog('foods')
  const [routes] = useCatalog('routes')
  const DATA = useMemo(() => ({ relics, heritage, figures, customs, timeline, scenic, foods, routes }),
    [relics, heritage, figures, customs, timeline, scenic, foods, routes])

  const cat = CATS.find((c) => c.id === type)
  const total = CATS.reduce((sum, c) => sum + DATA[c.id].length, 0)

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
  const srcOf = (x) => (x.source && String(x.source).startsWith('http') ? x.source : '')

  const reading = params.get('view') === 'fengwu'
  const filters = new URLSearchParams(params)
  filters.delete('view')
  const catalogUrl = '/library' + (filters.size ? '?' + filters : '')
  filters.set('view', 'fengwu')
  const readerUrl = '/library?' + filters
  const header = <SectionHeader title="资源库" count={total} views={[
    { to: catalogUrl, label: '分类资源', icon: Library, active: !reading },
    { to: readerUrl, label: '风物志', icon: BookOpen, active: reading },
  ]} />

  if (reading) return (
    <div className="pv">
      {header}
      <Fengwu catalogUrl={catalogUrl} />
    </div>
  )

  return (
    <div className="pv">
      {header}
      <FengwuShelf readerUrl={readerUrl} />
      <p className="pv-sub">
        每条都带公开出处链接与真实配图；无实拍的用带出处示意图并明确标注，绝不把插画称作史料照片。
        想按关键词查请用 <Link to="/search" className="lb-inline-link">全域检索</Link>。
      </p>

      <div className="pv-tabs scroll">
        {CATS.map((c) => (
          <button
            key={c.id}
            className={c.id === type ? 'on' : ''}
            onClick={() => setParam('type', c.id)}
          >
            {c.label} {DATA[c.id].length}
          </button>
        ))}
      </div>

      <div className="lb-filter">
        <span className="lb-count">
          {cat.label} · 共 {list.length} 条
          {county !== 'all' && ` · ${countyNameOf(county)}`}
        </span>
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
          <button className="pv-btn g xs" onClick={reset}>重置</button>
        )}
      </div>

      {list.length > 0 ? (
        <div className="pv-cards">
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
                className={'pv-card' + (cat.noThumb ? ' no-thumb' : '')}
                {...wrapProps}
              >
                {!cat.noThumb && (
                  img
                    ? (
                      <div className="lb-thumb">
                        <img
                          className="pv-card-img"
                          src={img}
                          alt={titleOf(x)}
                          loading="lazy"
                          style={cat.imgStyle?.(x)}
                        />
                        {cat.imgBadge?.(x) && <span className="lb-img-badge">{cat.imgBadge(x)}</span>}
                      </div>
                    )
                    : <div className="pv-card-noimg">{cat.label}条目 · 暂无实拍</div>
                )}
                <div className="pv-card-body">
                  {meta && <div className="pv-card-label">{meta}</div>}
                  <h4>{titleOf(x)}</h4>
                  {cat.sub && cat.sub(x) && (
                    <p>{String(cat.sub(x)).slice(0, 88)}{String(cat.sub(x)).length > 88 ? '……' : ''}</p>
                  )}
                  <div className="pv-card-src">
                    {countyNameOf(x.county)} · 出处 {srcOf(x) ? '见链接' : '见条目'}
                  </div>
                  {srcOf(x) && (
                    <span
                      className="lb-src"
                      onClick={(e) => {
                        e.preventDefault()
                        e.stopPropagation()
                        window.open(srcOf(x), '_blank', 'noopener')
                      }}
                      title={srcOf(x)}
                    >
                      打开公开出处 <ExternalLink size={11} />
                    </span>
                  )}
                </div>
              </Wrapper>
            )
          })}
        </div>
      ) : (
        <div className="pv-empty">
          暂无对应地方志记载。<br />
          本平台只收录可溯源的地方志与官方资料，暂无记载即不杜撰。
          <div style={{ marginTop: 16 }}>
            <button className="pv-btn g sm" onClick={reset}>查看本类全部条目</button>
          </div>
        </div>
      )}
    </div>
  )
}
