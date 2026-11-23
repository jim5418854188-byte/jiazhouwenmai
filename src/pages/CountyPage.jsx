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
      <h2 className="cy-h2">{icon} {title}<span className="cy-count">{count}</span></h2>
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
      <div className="container cy-missing">
        <h1>未找到该区县</h1>
        <GoBack to="/map" className="cy-back-home" />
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
    <div className="county">
      {/* Hero */}
      <header className="cy-hero">
        <img src={heroImg} alt={county.name} className="cy-hero-img" />
        <div className="cy-hero-mask" />
        <div className="container cy-hero-inner">
          <motion.div initial="hidden" animate="show" variants={fadeUp}>
            <GoBack to="/map" className="cy-crumb">
              <ArrowLeft size={15} /> 返回上一步
            </GoBack>
            <h1 className="cy-name">{county.name}</h1>
            <p className="cy-intro">{county.intro}</p>
            <div className="cy-tags">
              {county.tags.map(t => (
                <span key={t} className="cy-tag">#{t}</span>
              ))}
            </div>
          </motion.div>
        </div>
      </header>

      <div className="container cy-content">
        {/* 建置沿革 */}
        <motion.div
          className="cy-history"
          initial="hidden" whileInView="show" viewport={{ once: true }} variants={fadeUp}
        >
          <h2 className="cy-h2"><ScrollText size={20} /> 建置沿革</h2>
          <p className="cy-history-text">{county.history}</p>
          <p className="cy-coord">
            <MapPin size={14} /> 地理坐标 {county.lat}, {county.lng}
          </p>
          {county.source && (
            <a className="cy-src" href={county.source} target="_blank" rel="noreferrer">
              <ExternalLink size={12} /> 出处：{county.sourceName || county.source}
            </a>
          )}
        </motion.div>

        {/* 本县大事记 */}
        <Section icon={<Clock size={20} />} title="历史大事记" count={cTimeline.length}>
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

        {/* 统计条 */}
        <div className="cy-stats">
          <div><Landmark size={18} /><b>{cRelics.length}</b><span>文物古迹</span></div>
          <div><ScrollText size={18} /><b>{cHeritage.length}</b><span>非遗项目</span></div>
          <div><User size={18} /><b>{cFigures.length}</b><span>历史人物</span></div>
          <div><CalendarClock size={18} /><b>{cCustoms.length}</b><span>民俗节庆</span></div>
        </div>

        {/* 文物古迹 */}
        <Section icon={<Landmark size={20} />} title="文物古迹" count={cRelics.length}>
          <div className="cy-grid">
            {cRelics.map(r => (
              <Link key={r.id} to={`/detail/relics/${r.id}`} className="cy-card">
                <div className="cy-card-img"><img src={r.images[0]} alt={r.name} loading="lazy" /></div>
                <div className="cy-card-body">
                  <span className="cy-card-level">{r.level.split('（')[0]}</span>
                  <h3>{r.name}</h3>
                  <p>{r.desc}</p>
                  <span className="cy-card-more">查看档案 <ChevronRight size={13} /></span>
                </div>
              </Link>
            ))}
          </div>
        </Section>

        {/* 非物质文化遗产 */}
        <Section icon={<ScrollText size={20} />} title="非物质文化遗产" count={cHeritage.length}>
          <div className="cy-grid">
            {cHeritage.map(r => (
              <Link key={r.id} to={`/detail/heritage/${r.id}`} className="cy-card">
                <div className="cy-card-img"><img src={r.images[0]} alt={r.name} loading="lazy" /></div>
                <div className="cy-card-body">
                  <span className="cy-card-level">{r.level.split('（')[0]}</span>
                  <h3>{r.name}</h3>
                  <p>{r.desc}</p>
                  <span className="cy-card-more">查看档案 <ChevronRight size={13} /></span>
                </div>
              </Link>
            ))}
          </div>
        </Section>

        {/* 历史人物 */}
        <Section icon={<User size={20} />} title="历史人物" count={cFigures.length}>
          <div className="cy-figures">
            {cFigures.map(f => (
              <div key={f.id} className="cy-figure">
                <div className="cy-figure-img"><img src={f.image} alt={f.name} loading="lazy" /></div>
                <div className="cy-figure-body">
                  <h3>{f.name}</h3>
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
          <Link to={`/library?type=figures&county=${id}`} className="cy-more-link">
            到资源库查看{cFigures.length ? `本区县 ${cFigures.length} 位人物` : '全部人物'}
            <ChevronRight size={13} />
          </Link>
        </Section>

        {/* 民俗节庆 */}
        <Section icon={<CalendarClock size={20} />} title="民俗节庆" count={cCustoms.length}>
          <div className="cy-grid">
            {cCustoms.map(c => (
              <div key={c.id} className="cy-card cy-custom">
                <div className="cy-card-img"><img src={c.image} alt={c.name} loading="lazy" /></div>
                <div className="cy-card-body">
                  <span className="cy-card-level">{c.time}</span>
                  <h3>{c.name}</h3>
                  <p>{c.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </Section>

        {cRelics.length + cHeritage.length + cFigures.length + cCustoms.length === 0 && (
          <div className="cy-empty">
            <p>该区县的文化资源正在整理补充中。</p>
            <GoBack to="/map" className="cy-back-home">返回上一步</GoBack>
          </div>
        )}
      </div>
    </div>
  )
}
