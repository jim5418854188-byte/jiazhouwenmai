import { useState, useMemo } from 'react'
import { motion } from 'framer-motion'
import { Link } from 'react-router-dom'
import timeline from '../data/timeline.json'
import counties from '../data/counties.json'
import { historyKey } from '../utils/historyDetail'
import './TimelinePage.css'

const countyName = (id) => counties.find((c) => c.id === id)?.name || '乐山'

export default function TimelinePage() {
  const [filter, setFilter] = useState('all')

  // 各区县条目数：11 个区县全部列出，0 条的置灰避免点了空白
  const countMap = useMemo(() => {
    const m = {}
    timeline.forEach((t) => { m[t.county] = (m[t.county] || 0) + 1 })
    return m
  }, [])

  const list = filter === 'all'
    ? timeline
    : timeline.filter((t) => t.county === filter)

  return (
    <div className="tl-page">
      <div className="tl-hero">
        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
        >
          嘉州通史
        </motion.h1>
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.7, delay: 0.2 }}
        >
          自先秦鳖灵、秦置南安县，到北周嘉州、南宋嘉定，再到今日国家历史文化名城——
          一条时间轴，阅尽乐山三千年。
        </motion.p>
      </div>

      <div className="tl-filter">
        <button
          className={filter === 'all' ? 'active' : ''}
          onClick={() => setFilter('all')}
        >
          全部 <em>{timeline.length}</em>
        </button>
        {counties.map((c) => {
          const n = countMap[c.id] || 0
          return (
            <button
              key={c.id}
              className={filter === c.id ? 'active' : ''}
              onClick={() => setFilter(c.id)}
              disabled={n === 0}
              title={n === 0 ? `${c.name}暂无通史条目，待资料采集补充` : `${c.name} · ${n} 条`}
            >
              {c.name} <em>{n}</em>
            </button>
          )
        })}
      </div>

      <div className="tl-track">
        <div className="tl-line" />
        {list.length === 0 && (
          <p className="tl-empty">暂无对应地方志记载</p>
        )}
        {list.map((item, i) => {
          const left = i % 2 === 0
          return (
            <motion.div
              key={i}
              className={`tl-item ${left ? 'tl-left' : 'tl-right'}`}
              initial={{ opacity: 0, x: left ? -40 : 40 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, margin: '-60px' }}
              transition={{ duration: 0.55 }}
            >
              <div className="tl-dot" />
              <div className="tl-card">
                <span className="tl-year">{item.year}</span>
                <p className="tl-event">{item.event}</p>
                <span className="tl-card-foot">
                  <Link to={`/county/${item.county}`} className="tl-county">
                    {countyName(item.county)}
                  </Link>
                  <Link to={`/history/${historyKey(item)}`} className="tl-detail">
                    查看解读 ›
                  </Link>
                </span>
              </div>
            </motion.div>
          )
        })}
      </div>

      <div className="tl-foot">
        <Link to="/map" className="tl-cta">
          进入嘉州舆图，按图索骥
        </Link>
      </div>
    </div>
  )
}
