import { useParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import GoBack from '../components/GoBack'
import AreaNavigation from '../components/AreaNavigation'
import {
  ArrowLeft, MapPin, Navigation, ExternalLink, Sparkles,
  Plus, Check, BookOpen, FileSearch, Clock, Leaf,
} from 'lucide-react'
import counties from '../data/counties.json'
import themes from '../data/study-themes.json'
import { findSpot, relatedSpots } from '../utils/spotDetail'
import { hoursText, seasonFitOf } from '../utils/hours'
import { addToTrip, inTrip, removeFromTrip } from '../utils/trip'
import { figureImageStyle, figureImageBadge } from '../utils/figureImage'
import { categoryImage, CATEGORY_IMAGE_NOTE } from '../utils/categoryImage'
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
      <div className="spd pv spd-missing">
        <h2 className="pv-sec">未找到该条目</h2>
        <p className="pv-sub">这个点位可能已调整，返回研学页重新挑选吧。</p>
        <div className="spd-missing-ops">
          <GoBack to="/study" className="pv-btn p spd-back">
            <ArrowLeft size={15} /> 返回上一步
          </GoBack>
          <Link to="/map" className="pv-btn g">去文化地图看看</Link>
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
  const hours = hoursText(spot.type, spot.id)
  const seasonFit = seasonFitOf(spot.type, spot.id)
  const toggleTrip = () => {
    const ref = { type: spot.type, id: spot.id, name: spot.name, county: spot.county }
    if (inTripNow) removeFromTrip(ref)
    else addToTrip(ref)
    window.dispatchEvent(new Event('jz-trip-change'))
  }

  return (
    <div className="spd pv">
      <GoBack to="/study" className="pv-back spd-back">
        <ArrowLeft size={15} /> 返回上一步
      </GoBack>

      <h2 className="pv-sec">{spot.name}</h2>
      <p className="pv-sub">
        {county ? county.name : '乐山市'} · {spot.kind || '点位'}
        {spot.category ? ` · ${spot.category}` : ''}
        {figBadge ? `　配图：${figBadge}` : ''}
      </p>

      <div className="spd-hero">
        <motion.div
          className="spd-hero-fig"
          initial="hidden"
          animate="show"
          variants={fadeUp}
        >
          {spot.image && spot.type === 'figures' && (
            <img src={spot.image} alt="" aria-hidden="true" className="spd-hero-bg" />
          )}
          {spot.image ? (
            <img
              src={spot.image}
              alt={spot.name}
              className={'spd-hero-img' + (spot.type === 'figures' ? ' portrait' : '')}
              style={spot.type === 'figures' ? { objectFit: 'contain', objectPosition: 'center' } : imgStyle}
            />
          ) : (() => {
            // 没有实拍：用品类示意图兜底并明确标注，绝不留白、绝不冒充实拍
            const fallback = categoryImage(spot.category || spot.kind || '')
            return fallback ? (
              <>
                <img src={fallback} alt={`${spot.category || spot.kind}品类示意`} className="spd-hero-img spd-hero-fallback" />
                <span className="spd-hero-note">{CATEGORY_IMAGE_NOTE}</span>
              </>
            ) : (
              <div className="spd-hero-noimg">{spot.kind || '点位'} · 暂无实拍</div>
            )
          })()}
          <div className="spd-tags">
            <span className="spd-kind">{spot.kind || '景点'}</span>
            {spot.category && <span className="spd-cat">{spot.category}</span>}
            {figBadge && <span className="spd-cat">配图：{figBadge}</span>}
          </div>
        </motion.div>

        <motion.aside className="pv-panel spd-card" initial="hidden" animate="show" variants={fadeUp}>
          <h3>档案信息</h3>
          <ul>
            <li><MapPin size={15} /><span>所属区县</span><b>{county ? county.name : '乐山市'}</b></li>
            <li><BookOpen size={15} /><span>类别</span><b>{spot.category || spot.kind || '点位'}</b></li>
            {themeNames.length > 0 && (
              <li><Sparkles size={15} /><span>相关主题</span><b>{themeNames.map((t) => t.name).join(' · ')}</b></li>
            )}
            {hours && (
              <li>
                <Clock size={15} /><span>开放时间</span>
                <b>{hours.head}{hours.closed ? ` · ${hours.closed}闭馆` : ''}</b>
              </li>
            )}
            {seasonFit.known && seasonFit.fit === 'off' && (
              <li className="spd-season-off">
                <Leaf size={15} /><span>当季提示</span>
                <b>{seasonFit.detail}</b>
              </li>
            )}
          </ul>
          {spot.type !== 'figures' && <AreaNavigation key={spot.id} item={spot} county={county} />}
          {hours && (
            <p className={'spd-hours-note' + (hours.verified ? '' : ' unverified')}>
              {hours.note || '时段以现场公示为准'}
              {hours.verified
                ? '　时段据公开来源整理。'
                : '　该时段为常规参考，未经官方核实。'}
            </p>
          )}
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

          <button className={'pv-btn p spd-trip' + (inTripNow ? ' in' : '')} onClick={toggleTrip}>
            {inTripNow ? <><Check size={15} /> 已加入行程</> : <><Plus size={15} /> 加入我的行程</>}
          </button>
          {county && (
            <Link to={`/map?county=${county.id}`} className="pv-btn g spd-map">
              <Navigation size={15} /> 在地图上看
            </Link>
          )}
        </motion.aside>
      </div>

      <motion.article
        className="pv-panel spd-main"
        initial="hidden"
        whileInView="show"
        viewport={{ once: true }}
        variants={fadeUp}
      >
        <h3><BookOpen size={17} /> 详细介绍</h3>
        <p className="spd-para">{spot.desc || '暂无详细介绍，可点击右栏出处查看原始资料。'}</p>
        {spot.note && <p className="spd-img-note">配图说明：{spot.note}</p>}

        {seasonFit.known && (seasonFit.blooming?.length > 0 || seasonFit.avoidNote) && (
          <div className={'spd-season-box' + (seasonFit.fit === 'good' ? ' on' : seasonFit.fit === 'off' ? ' off' : '')}>
            <b>
              <Leaf size={15} />
              {seasonFit.fit === 'good' ? `当季看点 · ${seasonFit.blooming.map((b) => b.flower).join('、')}` : seasonFit.fit === 'off' ? '时令提醒' : '时令说明'}
            </b>
            {seasonFit.blooming.map((b) => (
              <p key={b.flower}>{b.flower}：{b.note}{b.months?.length ? `（约 ${b.months.join('、')} 月）` : ''}</p>
            ))}
            {seasonFit.fit === 'off' && <p className="spd-season-avoid">{seasonFit.detail}</p>}
            {seasonFit.avoidNote && <p>{seasonFit.avoidNote}</p>}
            <small>花期与最佳季节为通行物候，受当年气温影响，不精确到日；出行前请再确认。</small>
          </div>
        )}

        <div className="spd-ai-row">
          <Link
            to="/ai"
            state={{
              question: `请介绍一下「${spot.name}」`,
              context: { type: spot.type, id: spot.id, name: spot.name, typeName: spot.kind || '点位' },
            }}
            className="pv-btn p spd-ai"
          >
            <Sparkles size={15} /> 和文脉智能体聊聊「{spot.name}」
          </Link>
          <Link
            to="/ai"
            state={{
              agent: 'reviewer',
              question: `请核对下面这段关于「${spot.name}」的介绍，判断哪些与地方志记载一致、哪些有冲突或查无记载：\n${spot.desc || ''}`,
              context: { type: spot.type, id: spot.id, name: spot.name, typeName: spot.kind || '点位' },
            }}
            className="pv-btn g spd-ai spd-ai-ghost"
          >
            <FileSearch size={15} /> 让史料勘误助手核对此条
          </Link>
        </div>
      </motion.article>

      {related.length > 0 && (
        <section className="spd-related">
          <h3 className="spd-related-title">同一主题 · 接着逛</h3>
          <div className="pv-cards spd-related-grid">
            {related.map((s) => (
              <Link key={`${s.type}-${s.id}`} to={`/spot/${s.type}/${s.id}`} className="pv-card spd-related-card">
                {s.image ? (
                  <img className="pv-card-img" src={s.image} alt={s.name} loading="lazy" />
                ) : (
                  <div className="pv-card-noimg">{s.kind || '点位'}</div>
                )}
                <div className="pv-card-body">
                  <span className="pv-card-label">{s.kind}{s.category ? ` · ${s.category}` : ''}</span>
                  <h4>{s.name}</h4>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
