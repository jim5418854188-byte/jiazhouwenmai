// ============================================================
// 每日推荐：景点 / 风味 / 研学路线 各一
// 数据来源两级：
//   1) 云端 /api/daily-picks（服务端每天 06:30 用同源算法重新生成，
//      并融合当日抓到的官方动态）——优先
//   2) 本地 dailyPicks()（同一种子算法，离线/接口异常时兜底）
// 两级数据结构完全一致；左下角标注当前来源，答辩可解释、可核验。
// ============================================================
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarDays, ArrowUpRight, ShieldCheck, CloudDownload, Laptop } from 'lucide-react'
import { dailyPicks, tomorrowHint } from '../utils/dailyPicks'
import { daily } from '../api/client'
import './DailyRecommend.css'

const TYPE_LABEL = { scenic: '今日景点', food: '今日风味', route: '今日路线' }

const EMPTY = { date: '', weekday: '', seasonName: '', picks: {}, checks: [] }

export default function DailyRecommend({ date = new Date() }) {
  // 首帧直接本地算法渲染，不闪空；云端数据到了无缝替换
  const [data, setData] = useState(() => dailyPicks(date))
  const [cloud, setCloud] = useState(false) // true = 用了服务端数据

  useEffect(() => {
    let alive = true
    daily.picks()
      .then((res) => {
        const payload = res?.payload
        // 结构兜底：缺 picks 或非对象一律不用，保持本地版
        if (!alive || !payload || typeof payload !== 'object' || !payload.picks) return
        setData(payload)
        setCloud(true)
      })
      .catch(() => { /* 静态托管/离线/接口异常 → 本地算法兜底 */ })
    return () => { alive = false }
  }, [])

  const items = [
    { key: 'scenic', ...data.picks.scenic },
    { key: 'food', ...data.picks.food },
    { key: 'route', ...data.picks.route },
  ].filter((x) => x && x.id && x.name)
  if (!items.length) return null

  const passCount = (data.checks || []).filter((c) => c.ok).length
  const allPass = passCount === (data.checks || []).length

  return (
    <section className="dr">
      <div className="dr-head">
        <div className="dr-head-txt">
          <span className="dr-kicker">
            <CalendarDays size={13} /> {data.date} {data.weekday} · {data.seasonName}
          </span>
          <h2>今日三选</h2>
          <p>景点、风味、路线各一。按当天开放时间和花季来挑，不是随机抽签。</p>
        </div>
        <span className={'dr-check' + (allPass ? ' ok' : '')}>
          <ShieldCheck size={13} /> {allPass ? '自检通过' : `自检 ${passCount}/${(data.checks || []).length}`}
        </span>
      </div>

      <div className="dr-grid">
        {items.map((it, i) => (
          <Link key={it.key} to={it.href} className={'dr-card' + (i === 0 ? ' dr-card-lead' : '')}>
            <div className="dr-media">
              {it.image
                ? <img src={it.image} alt={it.name} loading="lazy" />
                : <div className="dr-noimg">暂无实拍</div>}
              <span className="dr-tag">{TYPE_LABEL[it.key] || '今日推荐'}</span>
            </div>
            <div className="dr-body">
              <b>{it.name}</b>
              <span className="dr-meta">{it.meta}{it.countyName ? ` · ${it.countyName}` : ''}</span>
              <p>{it.reason}</p>
              <span className="dr-go">去看看 <ArrowUpRight size={13} /></span>
            </div>
          </Link>
        ))}
      </div>

      <div className="dr-foot">
        <span>
          {cloud
            ? <><CloudDownload size={12} /> 已同步云端 · 每天 06:30 服务端重新生成</>
            : <><Laptop size={12} /> 本地算法生成 · 与服务端同源可复现</>}
          {' · 只从有图、有出处、当天开放的条目里选'}
        </span>
        <span className="dr-tomorrow">明日预告：{tomorrowHint(date)}</span>
      </div>
    </section>
  )
}
