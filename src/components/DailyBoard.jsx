// ============================================================
// 今日乐山清单：一批「去哪打卡」+ 一批「去哪吃」，每天 06:30 服务端更新
// 云优先 / 本地同源算法兜底。卡片点进去就是对应详情页。
// 配图铁律：小店用品类示意图并明确标注「非该店实拍」；打卡地用带出处的真实配图。
// ============================================================
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarDays, ArrowUpRight, ShieldCheck, MapPin, UtensilsCrossed,
  Camera, CloudDownload, Laptop, Sparkles,
} from 'lucide-react'
import { dailyBoard, tomorrowBoardHint } from '../utils/dailyBoard'
import { daily } from '../api/client'
import './DailyBoard.css'

export default function DailyBoard({ date = new Date() }) {
  // 首帧本地算法出图，云端到了无缝替换（同源算法，内容一致）
  const [data, setData] = useState(() => dailyBoard(date))
  const [cloud, setCloud] = useState(false)

  useEffect(() => {
    let alive = true
    daily.board()
      .then((res) => {
        const b = res?.payload || res?.board
        if (!alive || !b || typeof b !== 'object' || !Array.isArray(b.spots) || !Array.isArray(b.shops)) return
        setData(b)
        setCloud(true)
      })
      .catch(() => { /* 离线/静态托管 → 本地同源算法 */ })
    return () => { alive = false }
  }, [])

  if (!data.spots.length && !data.shops.length) return null
  const pass = data.checks.filter((c) => c.ok).length
  const allPass = data.checks.length > 0 && pass === data.checks.length

  return (
    <section className="db">
      <div className="db-head">
        <div>
          <span className="db-kicker"><CalendarDays size={13} /> {data.date} {data.weekday} · {data.seasonName}</span>
          <h2>今日乐山清单</h2>
          <p>今天去哪拍、去哪吃，照着走就行。每天换一批，出处全程可查。</p>
        </div>
        <div className="db-head-badges">
          <span className={'db-check' + (allPass ? ' ok' : '')}>
            <ShieldCheck size={13} /> {allPass ? '自检通过' : `自检 ${pass}/${data.checks.length}`}
          </span>
          <span className="db-source">
            {cloud ? <><CloudDownload size={12} /> 云端已更新</> : <><Laptop size={12} /> 本地同源</>}
          </span>
        </div>
      </div>

      {!!data.freshCount && (
        <div className="db-freshbar">
          <Sparkles size={13} />
          智能体本周新发现 <b>{data.freshCount}</b> 家真实小店，已由管理员审核进池；今日清单优先露出。
        </div>
      )}

      {/* 去哪打卡 */}
      <div className="db-block">
        <div className="db-block-head">
          <h3><Camera size={15} /> 今日打卡</h3>
          <span>真实配图 · 带出处</span>
        </div>
        <div className="db-spots">
          {data.spots.map((s) => (
            <Link key={s.key || s.id} to={s.href} className="db-spot">
              <div className="db-img">
                <img src={s.image} alt={s.name} loading="lazy" />
                {s.seasonNote && <span className="db-season">{s.seasonNote}</span>}
              </div>
              <div className="db-info">
                <b>{s.name}</b>
                <span className="db-place"><MapPin size={12} /> {s.countyName}{s.area ? ` · ${s.area}` : ''}</span>
                <span className="db-meta">{s.meta}</span>
                <p>{s.desc}</p>
                <span className="db-src">{s.sourceName || '出处见详情'}</span>
                <span className="db-go">看详情 <ArrowUpRight size={12} /></span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* 去哪吃 */}
      <div className="db-block">
        <div className="db-block-head">
          <h3><UtensilsCrossed size={15} /> 今日去吃</h3>
          <span>具体店名 · 人均估算 · 示意图非实拍</span>
        </div>
        <div className="db-shops">
          {data.shops.map((s) => {
            const inner = (
              <>
                <div className="db-shop-img">
                  <img src={s.image} alt="" loading="lazy" />
                  <span className="db-shop-badge">示意</span>
                </div>
                <div className="db-shop-body">
                  <b>{s.name}</b>
                  <span className="db-shop-meta">{s.meta} · {s.budget}</span>
                  <span className="db-place"><MapPin size={11} /> {s.area}</span>
                  <p>{s.desc}</p>
                  {s.openHint && <span className="db-hint">{s.openHint}</span>}
                  {s.fresh && (
                    <span className="db-fresh">
                      <Sparkles size={10} /> 本周新收录 · {s.publishedAt || '官方媒体'}
                    </span>
                  )}
                  <span className="db-note">{s.imageNote}</span>
                  <span className="db-src">{s.sourceName}</span>
                </div>
              </>
            )
            // 新发现外链原文（本地库暂无该店档案），静态池走站内详情
            return s.fresh
              ? <a key={s.key || s.id} href={s.href} target="_blank" rel="noreferrer" className="db-shop">{inner}</a>
              : <Link key={s.key || s.id} to={s.href} className="db-shop">{inner}</Link>
          })}
        </div>
      </div>

      <div className="db-foot">
        <span>每天零点换一批 · 打卡地有真实配图，小店配图为品类示意（非该店实拍）</span>
        <span>明日预告：{tomorrowBoardHint(date)}</span>
      </div>
    </section>
  )
}
