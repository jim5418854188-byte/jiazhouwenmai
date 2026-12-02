import { useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import GoBack from '../components/GoBack'
import {
  ArrowLeft, MapPin, Landmark, User, CalendarClock,
  ChevronRight, ScrollText, Clock, ExternalLink,
} from 'lucide-react'
import counties from '../data/counties.json'
import timeline from '../data/timeline.json'
import { useCatalog } from '../api/catalog'
import './CountyPage.css'

const fadeUp = {
  hidden: { opacity: 0, y: 26 },
  show: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } },
}

function Section({ icon, title, count, children }) {
  if (count === 0) return null
  return (
    <motion.section
      className="cy-section"
      initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}
      variants={fadeUp}
    >
      <h3 className="cy-h2">{icon} {title}<span className="cy-count">{count}</span></h3>
      {children}
    </motion.section>
  )
}

export default function CountyPage() {
  const { id } = useParams()
  const [relics] = useCatalog('relics')
  const [heritage] = useCatalog('heritage')
  const [figures] = useCatalog('figures')
  const [customs] = useCatalog('customs')
  const county = counties.find(c => c.id === id)

  if (!county) {
    return (
      <div className="county pv cy-missing">
        <h2 className="pv-sec">未找到该区县</h2>
        <p className="pv-sub">乐山共 11 个区县，回地图再选一次。</p>
        <GoBack to="/map" className="pv-btn p cy-back">
          <ArrowLeft size={15} /> 返回上一步
        </GoBack>
      </div>
    )
  }

  const cRelics = relics.filter(x => x.county === id)
  const cHeritage = heritage.filter(x => x.county === id)
  const cFigures = figures.filter(x => x.county === id)
  const cCustoms = customs.filter(x => x.county === id)
  const cTimeline = timeline.filter(x => x.county === id)

  const heroImg =
    (cRelics[0]?.images[0]) ||
    (cHeritage[0]?.images[0]) ||
    '/images/buddha2.jpg'

  return (
    <div className="county pv">
      <GoBack to="/map" className="pv-back cy-back">
        <ArrowLeft size={15} /> 返回上一步
      </GoBack>

      <h2 className="pv-sec">{county.name}</h2>
      <p className="pv-sub">{county.intro}</p>
      <div className="cy-tags">
        {county.tags.map(t => (
          <span key={t} className="cy-tag">#{t}</span>
        ))}
      </div>

      {/* 左图右沿革 */}
      <div className="cy-hero">
        <motion.div className="cy-hero-fig" initial="hidden" animate="show" variants={fadeUp}>
          <img src={heroImg} alt={county.name} className="cy-hero-img" />
        </motion.div>

        <motion.div
          className="pv-panel cy-history"
          initial="hidden" animate="show" variants={fadeUp}
        >
          <h3><ScrollText size={17} /> 建置沿革</h3>
          <p className="cy-history-text">{county.history}</p>
          <p className="cy-coord">
            <MapPin size={13} /> 地理坐标 {county.lat}, {county.lng}
          </p>
          {county.source && (
            <a className="cy-src" href={county.source} target="_blank" rel="noreferrer">
              <ExternalLink size={12} /> 出处：{county.sourceName || county.source}
            </a>
          )}
        </motion.div>
      </div>

      {/* 统计条 */}
      <div className="pv-stats cy-stats">
        <div className="pv-stat"><div className="n">{cRelics.length}</div><div className="l">文物古迹</div></div>
        <div className="pv-stat"><div className="n">{cHeritage.length}</div><div className="l">非遗项目</div></div>
        <div className="pv-stat"><div className="n">{cFigures.length}</div><div className="l">历史人物</div></div>
        <div className="pv-stat"><div className="n">{cCustoms.length}</div><div className="l">民俗节庆</div></div>
        <div className="pv-stat"><div className="n">{cTimeline.length}</div><div className="l">历史大事</div></div>
      </div>

      {/* 本县大事记 */}
      <Section icon={<Clock size={17} />} title="历史大事记" count={cTimeline.length}>
        <div className="cy-timeline">
          {cTimeline.map((t, i) => (
            <div key={i} className="cy-tl-item">
              <span className="cy-tl-year">{t.year}</span>
              <div className="cy-tl-body">
                <p className="cy-tl-event">{t.event}</p>
                {t.source && (
                  <a className="cy-tl-src" href={t.source} target="_blank" rel="noreferrer">
                    <ExternalLink size={11} /> 查看出处
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* 文物古迹 */}
      <Section icon={<Landmark size={17} />} title="文物古迹" count={cRelics.length}>
        <div className="pv-cards cy-grid">
          {cRelics.map(r => (
            <Link key={r.id} to={`/detail/relics/${r.id}`} className="pv-card cy-card">
              <img className="pv-card-img" src={r.images[0]} alt={r.name} loading="lazy" />
              <div className="pv-card-body">
                <span className="pv-card-label">{r.level.split('（')[0]}</span>
                <h4>{r.name}</h4>
                <p>{r.desc}</p>
                <span className="cy-card-more">查看档案 <ChevronRight size={13} /></span>
              </div>
            </Link>
          ))}
        </div>
      </Section>

      {/* 非物质文化遗产 */}
      <Section icon={<ScrollText size={17} />} title="非物质文化遗产" count={cHeritage.length}>
        <div className="pv-cards cy-grid">
          {cHeritage.map(r => (
            <Link key={r.id} to={`/detail/heritage/${r.id}`} className="pv-card cy-card">
              <img className="pv-card-img" src={r.images[0]} alt={r.name} loading="lazy" />
              <div className="pv-card-body">
                <span className="pv-card-label">{r.level.split('（')[0]}</span>
                <h4>{r.name}</h4>
                <p>{r.desc}</p>
                <span className="cy-card-more">查看档案 <ChevronRight size={13} /></span>
              </div>
            </Link>
          ))}
        </div>
      </Section>

      {/* 历史人物 */}
      <Section icon={<User size={17} />} title="历史人物" count={cFigures.length}>
        <div className="cy-figures">
          {cFigures.map(f => (
            <div key={f.id} className="pv-panel cy-figure">
              <div className="cy-figure-img"><img src={f.image} alt={f.name} loading="lazy" /></div>
              <div className="cy-figure-body">
                <h4>{f.name}</h4>
                <span className="cy-figure-dy">{f.dynasty} · {f.title}</span>
                <p>{f.desc}</p>
                {f.story && <p className="cy-figure-story">{f.story}</p>}
                {f.source && (
                  <a className="cy-figure-src" href={f.source} target="_blank" rel="noreferrer">
                    <ExternalLink size={11} /> 查看出处
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
        <Link to={`/library?type=figures&county=${id}`} className="pv-btn g cy-more-link">
          到资源库查看{cFigures.length ? `本区县 ${cFigures.length} 位人物` : '全部人物'}
          <ChevronRight size={13} />
        </Link>
      </Section>

      {/* 民俗节庆 */}
      <Section icon={<CalendarClock size={17} />} title="民俗节庆" count={cCustoms.length}>
        <div className="pv-cards cy-grid">
          {cCustoms.map(c => (
            <div key={c.id} className="pv-card cy-card cy-custom">
              <img className="pv-card-img" src={c.image} alt={c.name} loading="lazy" />
              <div className="pv-card-body">
                <span className="pv-card-label">{c.time}</span>
                <h4>{c.name}</h4>
                <p>{c.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {cRelics.length + cHeritage.length + cFigures.length + cCustoms.length === 0 && (
        <div className="pv-empty cy-empty">
          <p>该区县的文化资源正在整理补充中。</p>
          <GoBack to="/map" className="pv-btn p cy-back">
            <ArrowLeft size={15} /> 返回上一步
          </GoBack>
        </div>
      )}
    </div>
  )
}
