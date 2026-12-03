// ============================================================
// 乐山文旅动态：来自服务端每日抓取的官方公告（政府门户/景区官网）
// 只存标题 + 链接 + 来源，点击外链跳原文——不镜像正文，规避失真。
// 无数据（静态托管/接口异常）整条不渲染，不占版面。
// ============================================================
import { useEffect, useState } from 'react'
import { Megaphone, ArrowUpRight, ShieldCheck } from 'lucide-react'
import { daily } from '../api/client'
import './DailyNews.css'

export default function DailyNews({ limit = 3 }) {
  const [rows, setRows] = useState([])

  useEffect(() => {
    let alive = true
    daily.news(limit)
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : []
        if (alive) setRows(list.filter((x) => x?.title && x?.url).slice(0, limit))
      })
      .catch(() => { /* 不渲染 */ })
    return () => { alive = false }
  }, [limit])

  if (!rows.length) return null

  return (
    <section className="dn">
      <div className="dn-head">
        <b><Megaphone size={14} /> 乐山文旅动态</b>
        <span className="dn-src"><ShieldCheck size={12} /> 每日抓取官方公示 · 点击查看原文</span>
      </div>
      <ul className="dn-list">
        {rows.map((n) => (
          <li key={n.id || n.url}>
            <a href={n.url} target="_blank" rel="noopener noreferrer">
              <span className="dn-title">{n.title}</span>
              <span className="dn-meta">
                {n.publishedAt ? `${n.publishedAt} · ` : ''}{n.sourceName}
                <ArrowUpRight size={12} />
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
