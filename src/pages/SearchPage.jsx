import { useMemo, useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Search, X, ChevronRight, ExternalLink, Sparkles, BookOpen,
} from 'lucide-react'
import { searchAll, countyNameOf, getDocs, refreshCommunityDocs } from '../utils/knowledge'
import counties from '../data/counties.json'
import timelineLocal from '../data/timeline.json'
import { historyKey } from '../utils/historyDetail'
import './SearchPage.css'

// 八大检索类别（顺序与知识库 docs 中的类型一致）
const TYPES = [
  { id: 'relics', label: '文物古迹' },
  { id: 'heritage', label: '非遗项目' },
  { id: 'figures', label: '历史人物' },
  { id: 'customs', label: '民俗节庆' },
  { id: 'timeline', label: '历史大事' },
  { id: 'scenic', label: '景点景区' },
  { id: 'foods', label: '乐山美食' },
  { id: 'routes', label: '研学路线' },
]

const HOT_WORDS = ['竹纸', '文庙', '草龙', '大佛', '小火车', '彝族年', '号子', '年画']

// 结果卡跳转：有详情页的进详情页，其余落到对应承载页
function hrefOf(d) {
  if (d.type === 'relics' || d.type === 'heritage') return `/detail/${d.type}/${d.id}`
  if (d.type === 'routes') return '/study'
  if (d.type === 'scenic' || d.type === 'foods') return `/spot/${d.type}/${d.id}`
  // 人物落到资源库人物详情页（原名人谱已并入资源库）
  if (d.type === 'figures') return `/spot/figures/${d.id}`
  // 历史大事落到逐条解读（知识库 id 形如 tl-12，对应本地时间轴下标）
  if (d.type === 'timeline') {
    const t = timelineLocal[Number(String(d.id).slice(3))]
    return t ? `/history/${historyKey(t)}` : '/timeline'
  }
  return `/county/${d.county}`
}

function escapeReg(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// 关键词高亮
function Highlight({ text, kw }) {
  if (!kw) return <>{text}</>
  const parts = String(text).split(new RegExp(`(${escapeReg(kw)})`, 'gi'))
  return (
    <>
      {parts.map((p, i) =>
        p.toLowerCase() === kw.toLowerCase()
          ? <mark key={i} className="sc-hl">{p}</mark>
          : <span key={i}>{p}</span>
      )}
    </>
  )
}

export default function SearchPage() {
  const [params, setParams] = useSearchParams()
  const [kw, setKw] = useState(params.get('q') || '')
  const [type, setType] = useState('all')
  const [county, setCounty] = useState('all')
  const [tick, setTick] = useState(0)
  const submitted = params.get('q') || ''

  // 拉取共建入库条目，使其纳入全域检索；加载完成后刷新结果
  useEffect(() => {
    refreshCommunityDocs().then(() => setTick((t) => t + 1)).catch(() => {})
  }, [])

  const typeCounts = useMemo(() => {
    const m = {}
    getDocs().forEach((d) => { m[d.type] = (m[d.type] || 0) + 1 })
    return m
  }, [tick])

  const results = useMemo(() => {
    return searchAll(submitted, {
      types: type === 'all' ? null : [type],
      county: county === 'all' ? null : county,
      limit: 80,
    })
  }, [submitted, type, county, tick])

  const submit = (e) => {
    e?.preventDefault()
    const v = kw.trim()
    setParams(v ? { q: v } : {})
  }

  const pickHot = (w) => {
    setKw(w)
    setParams({ q: w })
  }

  const reset = () => {
    setKw('')
    setType('all')
    setCounty('all')
    setParams({})
  }

  return (
    <div className="sc-page">
      <div className="container">
        {/* 标题 */}
        <div className="sc-head">
          <p className="sc-kicker">全域检索 · 按名称 / 年代 / 区县 / 关键词</p>
          <h1 className="sc-title">检索嘉州</h1>
          <p className="sc-sub">
            共收录 <strong>{getDocs().length}</strong> 条乐山乡土文化条目，
            涵盖 {TYPES.length} 大类、{counties.length} 个区县，每条均可溯源。
          </p>
        </div>

        {/* 搜索框 */}
        <form className="sc-search" onSubmit={submit}>
          <Search size={20} className="sc-search-icon" />
          <input
            value={kw}
            onChange={(e) => setKw(e.target.value)}
            placeholder="输入地名、非遗、人物、年代……如：夹江竹纸 / 犍为 / 明代"
          />
          {kw && (
            <button type="button" className="sc-clear" onClick={() => { setKw(''); setParams({}) }}>
              <X size={16} />
            </button>
          )}
          <button type="submit" className="sc-go">检索</button>
        </form>

        {/* 筛选 */}
        <div className="sc-filters">
          <div className="sc-chips">
            <button
              className={'sc-chip' + (type === 'all' ? ' on' : '')}
              onClick={() => setType('all')}
            >
              全部 <span className="sc-chip-n">{getDocs().length}</span>
            </button>
            {TYPES.map((t) => (
              <button
                key={t.id}
                className={'sc-chip' + (type === t.id ? ' on' : '')}
                onClick={() => setType(t.id)}
              >
                {t.label} <span className="sc-chip-n">{typeCounts[t.id] || 0}</span>
              </button>
            ))}
          </div>

          <div className="sc-county">
            <label htmlFor="sc-county-sel">区县</label>
            <select
              id="sc-county-sel"
              value={county}
              onChange={(e) => setCounty(e.target.value)}
            >
              <option value="all">全部区县</option>
              {counties.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* 热词 */}
        {!submitted && (
          <div className="sc-hot">
            <span>大家都在查：</span>
            {HOT_WORDS.map((w) => (
              <button key={w} className="sc-hot-chip" onClick={() => pickHot(w)}>{w}</button>
            ))}
          </div>
        )}

        {/* 结果统计 */}
        <div className="sc-meta">
          {submitted ? (
            <>
              检索「<strong>{submitted}</strong>」，命中 <strong>{results.length}</strong> 条
              {(type !== 'all' || county !== 'all') && (
                <button className="sc-reset" onClick={reset}>清除筛选</button>
              )}
            </>
          ) : (
            <>当前展示 <strong>{results.length}</strong> 条条目，输入关键词开始检索</>
          )}
        </div>

        {/* 结果列表 */}
        {results.length > 0 ? (
          <div className="sc-list">
            {results.map(({ d, score }) => (
              <Link key={`${d.type}-${d.id}`} to={hrefOf(d)} className="sc-item">
                <div className="sc-thumb">
                  {d.image
                    ? <img src={d.image} alt={d.name} loading="lazy" />
                    : <span className="sc-thumb-txt">{d.typeName.slice(0, 2)}</span>}
                </div>
                <div className="sc-body">
                  <div className="sc-line1">
                    <span className="sc-type">{d.typeName}</span>
                    <h3 className="sc-name">
                      <Highlight text={d.name} kw={submitted} />
                    </h3>
                    {d.level && <span className="sc-level">{d.level}</span>}
                  </div>
                  <p className="sc-excerpt">
                    <Highlight text={d.text.slice(0, 110)} kw={submitted} />
                    {d.text.length > 110 ? '……' : ''}
                  </p>
                  <div className="sc-line2">
                    <span className="sc-county">{countyNameOf(d.county) || '乐山'}</span>
                    {d.source && (
                      <span
                        className="sc-src"
                        onClick={(e) => {
                          e.preventDefault()
                          if (String(d.source).startsWith('http')) {
                            window.open(d.source, '_blank', 'noopener')
                          }
                        }}
                        title={d.source}
                      >
                        <BookOpen size={12} />
                        {String(d.source).startsWith('http')
                          ? '查看出处'
                          : String(d.source).slice(0, 18)}
                        {String(d.source).startsWith('http') && <ExternalLink size={11} />}
                      </span>
                    )}
                    {score > 0 && <span className="sc-score">相关度 {Math.round(score)}</span>}
                    <span className="sc-more">查看 <ChevronRight size={13} /></span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="sc-empty">
            <p className="sc-empty-title">暂无对应地方志记载</p>
            <p className="sc-empty-desc">
              本平台只收录可溯源的地方志与官方资料，检索不到即不杜撰。
              你可以换个关键词，或让文脉智能体基于现有资料作答。
            </p>
            <div className="sc-empty-actions">
              <button className="sc-btn" onClick={reset}>返回全部条目</button>
              <Link
                className="sc-btn sc-btn-gold"
                to="/ai"
                state={{ question: submitted ? `乐山地方志里有关于「${submitted}」的记载吗？` : '' }}
              >
                <Sparkles size={15} /> 问问文脉智能体
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
