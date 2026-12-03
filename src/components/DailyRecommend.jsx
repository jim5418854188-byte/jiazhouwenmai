// ============================================================
// 每日推荐：景点 / 风味 / 研学路线 各一
// 数据来自 dailyPicks()：日期做种子，同一天全站一致，次日自动更换。
// 只从「有实拍图 + 有出处 + 当天开放 + 当季不冲突」的条目里选。
// ============================================================
import { Link } from 'react-router-dom'
import { CalendarDays, ArrowUpRight, ShieldCheck } from 'lucide-react'
import { dailyPicks, tomorrowHint } from '../utils/dailyPicks'
import './DailyRecommend.css'

const TYPE_LABEL = { scenic: '今日景点', food: '今日风味', route: '今日路线' }

export default function DailyRecommend({ date = new Date() }) {
  const data = dailyPicks(date)
  const items = [
    { key: 'scenic', ...data.picks.scenic },
    { key: 'food', ...data.picks.food },
    { key: 'route', ...data.picks.route },
  ].filter((x) => x && x.id && x.name)
  if (!items.length) return null

  const passCount = data.checks.filter((c) => c.ok).length
  const allPass = passCount === data.checks.length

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
          <ShieldCheck size={13} /> {allPass ? '自检通过' : `自检 ${passCount}/${data.checks.length}`}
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
        <span>每天零点自动更换 · 只从有图、有出处、当天开放的条目里选</span>
        <span className="dr-tomorrow">明日预告：{tomorrowHint(date)}</span>
      </div>
    </section>
  )
}
