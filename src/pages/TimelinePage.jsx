import { useState, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import timeline from '../data/timeline.json'
import counties from '../data/counties.json'
import { historyKey } from '../utils/historyDetail'
import './TimelinePage.css'

const countyName = (id) => counties.find((c) => c.id === id)?.name || '乐山'

export default function TimelinePage() {
  const navigate = useNavigate()
  const [filter, setFilter] = useState('all')

  const countMap = useMemo(() => {
    const m = {}
    timeline.forEach((t) => { m[t.county] = (m[t.county] || 0) + 1 })
    return m
  }, [])

  const list = filter === 'all' ? timeline : timeline.filter((t) => t.county === filter)

  return (
    <div className="pv">
      <h2 className="pv-sec">嘉州通史 · {timeline.length} 件大事</h2>
      <p className="pv-sub">
        自先秦鳖灵、秦置南安县，到北周嘉州、南宋嘉定，再到今日国家历史文化名城 ——
        一条时间轴，阅尽乐山三千年。解读文字为后人的梳理说明，明确标注非史料原文。
      </p>

      <div className="pv-tabs scroll">
        <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>
          全部 {timeline.length}
        </button>
        {counties.map((c) => {
          const n = countMap[c.id] || 0
          return (
            <button
              key={c.id}
              className={filter === c.id ? 'on' : ''}
              onClick={() => setFilter(c.id)}
              disabled={n === 0}
              title={n === 0 ? `${c.name}暂无通史条目，待资料采集补充` : `${c.name} · ${n} 条`}
              style={n === 0 ? { opacity: 0.45, cursor: 'not-allowed' } : undefined}
            >
              {c.name} {n}
            </button>
          )
        })}
      </div>

      {list.length === 0 ? (
        <div className="pv-empty">暂无对应地方志记载。本平台只收录可溯源资料，暂无记载即不杜撰。</div>
      ) : (
        <div className="pv-tl-axis">
          {list.map((item, i) => (
            <div
              key={`${item.year}-${i}`}
              className="pv-tl-item"
              onClick={() => navigate(`/history/${historyKey(item)}`)}
            >
              <span className="pv-tl-year">{item.year}</span>
              <h4>{item.event}</h4>
              <div className="tl-foot-row">
                <Link
                  to={`/county/${item.county}`}
                  className="tl-county"
                  onClick={(e) => e.stopPropagation()}
                >
                  {countyName(item.county)}
                </Link>
                <span className="tl-more">查看解读 ›</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="pv-sub" style={{ marginTop: 20, textAlign: 'center' }}>
        点击任一事件查看逐条解读 · 也可前往{' '}
        <Link to="/map" className="tl-link">嘉州舆图按图索骥</Link>
      </p>
    </div>
  )
}
