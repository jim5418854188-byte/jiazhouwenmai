import { useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import GoBack from '../components/GoBack'
import {
  ArrowLeft, MapPin, Navigation, ExternalLink, Sparkles,
  Plus, Check, BookOpen, FileSearch,
} from 'lucide-react'
import counties from '../data/counties.json'
import themes from '../data/study-themes.json'
import { findSpot, relatedSpots } from '../utils/spotDetail'
import { addToTrip, inTrip, removeFromTrip } from '../utils/trip'
import { figureImageStyle, figureImageBadge } from '../utils/figureImage'
import './SpotDetailPage.css'

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: 'easeOut' } },
}

export default function SpotDetailPage() {
  const { type, id } = useParams()
  const spot = findSpot(type, id)

  if (!spot) {
    return (
      <div className="container spd-missing">
        <h1>未找到该条目</h1>
        <p>这个点位可能已调整，返回研学页重新挑选吧。</p>
        <div className="spd-missing-ops">
          <GoBack to="/study" className="spd-back-home" />
          <Link to="/map" className="spd-back-ghost">去文化地图看看</Link>
        </div>
      </div>
    )
  }

  const county = counties.find((c) => c.id === spot.county)
  const figBadge = spot.type === 'figures' ? figureImageBadge(spot.id) : ''
  const imgStyle = spot.type === 'figures' ? figureImageStyle(spot.id) : undefined
  const related = relatedSpots(spot, 4)
  const themeNames = themes.filter((t) => (spot.themes || []).includes(t.id))
  const inTripNow = inTrip({ type: spot.type, id: spot.id })
  const toggleTrip = () => {
    const ref = { type: spot.type, id: spot.id, name: spot.name, county: spot.county }
    if (inTripNow) removeFromTrip(ref)
    else addToTrip(ref)
    window.dispatchEvent(new Event('jz-trip-change'))
  }

  return (
    <div className="spd">
      <header className="spd-hero">
        {spot.image && spot.type === 'figures' && (
          <img src={spot.image} alt="" aria-hidden="true" className="spd-hero-bg" />
        )}
        {spot.image && (
          <img
            src={spot.image}
            alt={spot.name}
            className={'spd-hero-img' + (spot.type === 'figures' ? ' portrait' : '') + (figBadge ? ' is-scene' : '')}
            style={spot.type === 'figures' ? { objectFit: 'contain', objectPosition: 'center' } : imgStyle}
          />
        )}
        <div className="spd-hero-mask" />
        <div className="container spd-hero-inner">
          <motion.div initial="hidden" animate="show" variants={fadeUp}>
            <GoBack to="/study" className="spd-crumb"><ArrowLeft size={15} /> 返回上一步</GoBack>
            <div className="spd-tags">
              <span className="spd-kind">{(spot.kind || '景点')}</span>
              {spot.category && <span className="spd-cat">{spot.category}</span>}
              {figBadge && <span className="spd-cat">配图：{figBadge}</span>}
            </div>
            <h1 className="spd-name">{spot.name}</h1>
            {county && (
              <p className="spd-loc"><MapPin size={15} /> {county.name}</p>
            )}
          </motion.div>
        </div>
      </header>

      <div className="container spd-body">
        <motion.article className="spd-main"
          initial="hidden" whileInView="show" viewport={{ once: true }} variants={fadeUp}
        >
          <h2 className="spd-h2"><BookOpen size={19} /> 详细介绍</h2>
          <p className="spd-para">{spot.desc || '暂无详细介绍，可点击下方出处查看原始资料。'}</p>
          {spot.note && <p className="spd-img-note">配图说明：{spot.note}</p>}

          <div className="spd-ops">
            <button className={'spd-trip' + (inTripNow ? ' in' : '')} onClick={toggleTrip}>
              {inTripNow ? <><Check size={15} /> 已加入行程</> : <><Plus size={15} /> 加入我的行程</>}
            </button>
            {county && (
              <Link to={`/map?county=${county.id}`} className="spd-map">
                <Navigation size={15} /> 在地图上看
              </Link>
            )}
          </div>

          <Link
            to="/ai"
            state={{
              question: `请介绍一下「${spot.name}」`,
              context: { type: spot.type, id: spot.id, name: spot.name, typeName: spot.kind || '点位' },
            }}
            className="spd-ai"
          >
            <Sparkles size={16} /> 和文脉智能体聊聊「{spot.name}」<span>›</span>
          </Link>
          <Link
            to="/ai"
            state={{
              agent: 'reviewer',
              question: `请核对下面这段关于「${spot.name}」的介绍，判断哪些与地方志记载一致、哪些有冲突或查无记载：\n${spot.desc || ''}`,
              context: { type: spot.type, id: spot.id, name: spot.name, typeName: spot.kind || '点位' },
            }}
            className="spd-ai spd-ai-ghost"
          >
            <FileSearch size={16} /> 让史料勘误助手核对此条<span>›</span>
          </Link>
        </motion.article>

        <motion.aside className="spd-aside"
          initial="hidden" whileInView="show" viewport={{ once: true }} variants={fadeUp}
        >
          <div className="spd-card">
            <h3>档案信息</h3>
            <ul>
              <li><MapPin size={15} /><span>所属区县</span><b>{county ? county.name : '乐山市'}</b></li>
              <li><BookOpen size={15} /><span>类别</span><b>{spot.category || spot.kind || '点位'}</b></li>
              {themeNames.length > 0 && (
                <li><Sparkles size={15} /><span>相关主题</span><b>{themeNames.map((t) => t.name).join(' · ')}</b></li>
              )}
            </ul>
            {spot.source && (
              <a className="spd-source" href={spot.source} target="_blank" rel="noreferrer">
                <ExternalLink size={15} /> 查看原始资料来源
              </a>
            )}
            {spot.sourceName && <p className="spd-srcname">来源：{spot.sourceName}</p>}
            <p className="spd-note">
              {spot.type === 'shop'
                ? '本站为公开报道整理的人气店铺信息，非广告、不接受付费排名。'
                : '内容依据公开资料整理，如有出入请以原始来源为准。'}
            </p>
          </div>
        </motion.aside>
      </div>

      {related.length > 0 && (
        <section className="container spd-related">
          <h2 className="spd-h2">同一主题 · 接着逛</h2>
          <div className="spd-related-grid">
            {related.map((s) => (
              <Link key={`${s.type}-${s.id}`} to={`/spot/${s.type}/${s.id}`} className="spd-related-card">
                <div className="spd-related-img">
                  {s.image ? <img src={s.image} alt={s.name} loading="lazy" /> : <span>{s.kind || '点位'}</span>}
                </div>
                <span className="spd-related-name">{s.name}</span>
                <span className="spd-related-kind">{s.kind} · {s.category}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
