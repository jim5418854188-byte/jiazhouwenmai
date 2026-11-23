import { ArrowRight } from 'lucide-react'
import themes from '../data/study-themes.json'
import routes from '../data/routes.json'
import './StudyThemes.css'

export default function StudyThemes({ onPickRoute }) {
  // 点击主题下的路线：交给父组件用 selectRoute 切换（含答题/笔记重置 + URL 更新 + 滚动到详情）
  const go = (routeId) => {
    if (onPickRoute) onPickRoute(routeId)
  }
  const countOf = (theme) => (Array.isArray(theme.routes) ? theme.routes.length : 0)

  return (
    <section className="sthemes">
      <div className="sthemes-head">
        <span className="sthemes-kicker">按兴趣选题</span>
        <h2>六条主题，走进乐山</h2>
        <p>同一处山水，不同的看法。挑一个你感兴趣的主题，看看能走出哪条路。</p>
      </div>
      <div className="sthemes-grid">
        {themes.map((t) => (
          <article className="stheme" key={t.id} style={{ '--theme-color': t.color }}>
            <div className="stheme-top">
              <span className="stheme-icon">{t.icon}</span>
              <span className="stheme-count">{countOf(t)} 条路线</span>
            </div>
            <span className="stheme-kicker">{t.kicker}</span>
            <h3 className="stheme-name">{t.name}</h3>
            <p className="stheme-desc">{t.desc}</p>
            <div className="stheme-routes">
              {(Array.isArray(t.routes) ? t.routes : []).map((rid) => {
                const r = routes.find((x) => x.id === rid)
                if (!r) return null
                return (
                  <button key={rid} className="stheme-route" onClick={() => go(rid)}>
                    <span>{r.countyName} · {r.name.replace(/研学线?$/, '')}</span>
                    <ArrowRight size={13} />
                  </button>
                )
              })}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
