import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { MapContainer, GeoJSON, Marker, Popup, useMap } from 'react-leaflet'
import L from 'leaflet'
import { motion } from 'framer-motion'
import {
  MapPin, Clock, Users, Printer, ChevronRight,
  CheckCircle2, XCircle, RotateCcw, Target, Lightbulb, PenLine,
  Route as RouteIcon, BookOpen, ExternalLink, Layers, Navigation,
  Share2, Award, Circle, QrCode, Shuffle, Trophy, X, Download, ClipboardList, Sparkles, Star,
} from 'lucide-react'
import QRCode from 'qrcode'
import { exportsApi, reviews as reviewApi } from '../api/client'
import { detailPath } from '../utils/spotDetail'
import routes from '../data/routes.json'
import quiz from '../data/quiz.json'
import geojson from '../data/leshan-bound.json'
import counties from '../data/counties.json'
import StudyPoster from '../components/StudyPoster'
import StudyPassport from '../components/StudyPassport'
import StudyThemes from '../components/StudyThemes'
import StudyPlanner from '../components/StudyPlanner'
import StudyNavigation from '../components/StudyNavigation'
import StudyCourseKit from '../components/StudyCourseKit'
import RouteReviewSection from '../components/RouteReviewSection'
import { markRouteDone, saveBestScore } from '../utils/studyProgress'
import 'leaflet/dist/leaflet.css'
import './StudyPage.css'

// 站点编号圆标
function makePin(n) {
  return L.divIcon({
    className: 'study-pin',
    html: `<span>${n}</span>`,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14],
  })
}

// 选中路线 → 自动缩放到该路线所有站点
function FitBounds({ stops }) {
  const map = useMap()
  useEffect(() => {
    if (!stops || stops.length === 0) return
    const b = L.latLngBounds(stops.map((s) => [s.lat, s.lng]))
    map.fitBounds(b, { padding: [60, 60], animate: true, duration: 0.9 })
  }, [stops, map])
  return null
}

// Fisher-Yates 洗牌（纯函数，不在渲染期调用）
function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const noteKey = (rid, order) => `jz-note-${rid}-${order}`
const visitKey = (rid, order) => `jz-visit-${rid}-${order}`

// 直线距离估算（Haversine，单位 km）——仅作"远近"参考，非实测路程
function straightKm(a, b) {
  if (!a || !b) return null
  const R = 6371
  const rad = (d) => (d * Math.PI) / 180
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(h)))
}
// 路线起点（第一站）中心点，用于估算距市区的远近
const routeStart = (r) => (r.stops?.[0] ? { lat: r.stops[0].lat, lng: r.stops[0].lng } : null)

// 读取某条路线已保存在本机的研学笔记
function readNotes(rid) {
  const saved = {}
  const r = routes.find((x) => x.id === rid)
  if (r) {
    r.stops.forEach((s) => {
      const v = localStorage.getItem(noteKey(rid, s.order))
      if (v) saved[s.order] = v
    })
  }
  return saved
}

// 读取某条路线已打卡到访的站点
function readVisits(rid) {
  const set = new Set()
  const r = routes.find((x) => x.id === rid)
  if (r) {
    r.stops.forEach((s) => {
      if (localStorage.getItem(visitKey(rid, s.order)) === '1') set.add(s.order)
    })
  }
  return set
}

export default function StudyPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  // 支持 ?route=xxx 深链直接进入某条路线，便于分享与扫码
  const fromUrl = params.get('route')
  const initialRoute = routes.some((r) => r.id === fromUrl) ? fromUrl : routes[0].id

  const [routeId, setRouteId] = useState(initialRoute)
  const [countyFilter, setCountyFilter] = useState('')       // 区县筛选：''=全部
  const [sortByDistance, setSortByDistance] = useState(false) // 按距市中心由近到远
  const [sortByRating, setSortByRating] = useState(false)     // 按用户点评口碑
  const [ratingById, setRatingById] = useState({})            // routeId → {avg,count,score}
  const [answers, setAnswers] = useState({})
  const [submitted, setSubmitted] = useState(false)
  const [activeStop, setActiveStop] = useState(null)
  const [notes, setNotes] = useState(() => readNotes(initialRoute))
  const [visits, setVisits] = useState(() => readVisits(initialRoute))
  const [noteDraft, setNoteDraft] = useState('')
  const [showPoster, setShowPoster] = useState(false)
  const [copied, setCopied] = useState('')
  const [quizMode, setQuizMode] = useState('route') // 'route' | 'all'
  const [allQuestions, setAllQuestions] = useState(() => shuffle(quiz)) // 综合闯关的洗牌结果
  const [showQR, setShowQR] = useState(false)
  const [showPassport, setShowPassport] = useState(false)
  const [showPlanner, setShowPlanner] = useState(false)
  const [showCourseKit, setShowCourseKit] = useState(false)
  const qrRef = useRef(null)
  const navRef = useRef(null)

  const route = useMemo(() => routes.find((r) => r.id === routeId), [routeId])
  const navigationStops = useMemo(() => route.stops.map((s) => ({
    key: s.order, name: s.name, minutes: s.minutes,
  })), [route])

  // 市中心（市中区）坐标，作为"离家多远"的参照点
  const cityCenter = useMemo(() => {
    const c = counties.find((x) => x.id === 'shizhong')
    return c ? { lat: c.lat, lng: c.lng } : null
  }, [])
  // 每条路线到市中心的直线距离（估算），供筛选排序与卡片展示
  const distanceById = useMemo(() => {
    const m = {}
    routes.forEach((r) => { m[r.id] = straightKm(routeStart(r), cityCenter) })
    return m
  }, [cityCenter])
  // 路线口碑：点评接口异常时静默为空，不影响列表
  useEffect(() => {
    let alive = true
    reviewApi.ranking()
      .then((res) => {
        if (!alive) return
        const rows = Array.isArray(res?.data) ? res.data : []
        const m = {}
        rows.forEach((x) => { if (x?.routeId) m[x.routeId] = x })
        setRatingById(m)
      })
      .catch(() => { if (alive) setRatingById({}) })
    return () => { alive = false }
  }, [])

  // 侧栏可见路线：先按区县过滤，再按距离或口碑排序
  const visibleRoutes = useMemo(() => {
    const list = countyFilter ? routes.filter((r) => r.county === countyFilter) : [...routes]
    if (sortByRating) {
      list.sort((a, b) => (ratingById[b.id]?.score ?? 0) - (ratingById[a.id]?.score ?? 0))
    } else if (sortByDistance) {
      list.sort((a, b) => (distanceById[a.id] ?? 9999) - (distanceById[b.id] ?? 9999))
    }
    return list
  }, [countyFilter, sortByDistance, sortByRating, distanceById, ratingById])
  // 侧栏出现的可选区县（去重，按路线数）
  const routeCounties = useMemo(() => {
    const m = {}
    routes.forEach((r) => {
      const cn = counties.find((c) => c.id === r.county)?.name || r.countyName
      m[r.county] = m[r.county] || { id: r.county, name: cn, count: 0 }
      m[r.county].count += 1
    })
    return Object.values(m)
  }, [])

  // 路线 → 区县/名称 映射，用于综合闯关的题卡角标与薄弱项建议
  const routeLabel = useMemo(() => {
    const m = {}
    routes.forEach((r) => {
      m[r.id] = {
        id: r.id,
        name: r.name,
        county: counties.find((c) => c.id === r.county)?.name || r.countyName,
      }
    })
    return m
  }, [])
  // 综合闯关：用已洗牌的 allQuestions；单路线：只取当前路线
  const questions = quizMode === 'all' ? allQuestions : quiz.filter((q) => q.route === routeId)
  const countyName = counties.find((c) => c.id === route.county)?.name || route.countyName
  const shareUrl = `${window.location.origin}/study?route=${routeId}`

  // 切换路线：清空答题与笔记草稿，并读入该路线已存的笔记与打卡记录
  const selectRoute = useCallback((id) => {
    setRouteId(id)
    setAnswers({})
    setSubmitted(false)
    setActiveStop(null)
    setNoteDraft('')
    setNotes(readNotes(id))
    setVisits(readVisits(id))
    const next = new URLSearchParams(params)
    next.set('route', id)
    next.delete('nav')
    setParams(next, { replace: true })
  }, [params, setParams])

  // 切换测验模式（本条路线 / 综合闯关）
  const changeQuizMode = (m) => {
    if (m === quizMode) return
    setQuizMode(m)
    setAnswers({})
    setSubmitted(false)
    if (m === 'all') setAllQuestions(shuffle(quiz))
  }
  // 综合闯关：重新洗牌
  const reshuffle = () => {
    setAllQuestions(shuffle(quiz))
    setAnswers({})
    setSubmitted(false)
  }

  // 到访打卡
  const toggleVisit = (order) => {
    setVisits((prev) => {
      const n = new Set(prev)
      if (n.has(order)) {
        n.delete(order)
        localStorage.removeItem(visitKey(routeId, order))
      } else {
        n.add(order)
        localStorage.setItem(visitKey(routeId, order), '1')
      }
      return n
    })
  }

  const shareLink = () => {
    const done = () => { setCopied(shareUrl); setTimeout(() => setCopied(''), 2400) }
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).then(done).catch(() => { setCopied(shareUrl) })
    } else {
      setCopied(shareUrl)
    }
  }

  // 二维码分享弹窗：打开时把当前路线分享链接渲染成二维码
  useEffect(() => {
    if (showQR && qrRef.current) {
      QRCode.toCanvas(qrRef.current, shareUrl, {
        width: 220,
        margin: 1,
        color: { dark: '#222d31', light: '#ffffff' },
      }, (err) => { if (err) console.error('QR 生成失败', err) })
    }
  }, [showQR, shareUrl])

  const totalMin = route.stops.reduce((a, s) => a + (s.minutes || 0), 0)
  const correct = questions.filter((q) => answers[q.id] === q.answer).length
  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length

  // 综合闯关称号：按正确率授予
  const rate = questions.length ? correct / questions.length : 0
  const honor =
    rate >= 0.9 ? '研学状元' : rate >= 0.7 ? '研学进士' : rate >= 0.5 ? '研学秀才' : '研学童生'

  // 综合闯关薄弱路线：提交后统计各路线正确率，列出未满分的路线供回看
  const weakRoutes = useMemo(() => {
    if (quizMode !== 'all' || !submitted) return []
    const map = {}
    questions.forEach((q) => {
      const k = q.route
      if (!map[k]) map[k] = { id: k, total: 0, right: 0, label: routeLabel[k] }
      map[k].total += 1
      if (answers[q.id] === q.answer) map[k].right += 1
    })
    return Object.values(map)
      .filter((g) => g.right < g.total)
      .sort((a, b) => a.right / a.total - b.right / b.total)
  }, [quizMode, submitted, questions, answers, routeLabel])

  const pickAnswer = (qid, idx) => {
    if (submitted) return
    setAnswers((p) => ({ ...p, [qid]: idx }))
  }

  const saveNote = (order) => {
    const text = noteDraft.trim()
    if (text) localStorage.setItem(noteKey(routeId, order), text)
    else localStorage.removeItem(noteKey(routeId, order))
    setNotes((p) => {
      const n = { ...p }
      if (text) n[order] = text
      else delete n[order]
      return n
    })
    setActiveStop(null)
    setNoteDraft('')
  }

  const openNote = (order) => {
    setActiveStop(order)
    setNoteDraft(notes[order] || '')
  }

  return (
    <div className="pv study-page">
      {/* 页头 */}
      <header className="sp-head">
        <h2 className="pv-sec">乡土研学 · {routes.length} 条路线</h2>
        <p className="pv-sub">
          面向乐山本地中小学的乡土历史研学路线，覆盖全部 11 区县。每条路线串联真实点位，
          配可打印任务卡与知识小测验，答案均出自已收录的地方志与非遗资料。
        </p>
        <div className="sp-head-meta">
          <span><RouteIcon size={14} /> {routes.length} 条研学路线</span>
          <span><MapPin size={14} /> {routes.reduce((a, r) => a + r.stops.length, 0)} 个研学点位</span>
          <span><BookOpen size={14} /> {quiz.length} 道知识测验</span>
        </div>
        {/* 研学深化工具入口 */}
        <div className="sp-tools">
          <button className="pv-btn p xs" onClick={() => navRef.current?.focus()}>
            <Navigation size={15} /> 高德导航
          </button>
          <button className="pv-btn g xs" onClick={() => setShowPassport(true)}>
            <Award size={15} /> 研学护照
          </button>
          <button className="pv-btn g xs" onClick={() => setShowPlanner(true)}>
            <RouteIcon size={15} /> 行程规划
          </button>
          <button className="pv-btn p xs" onClick={() => navigate('/ai?view=plan')}>
            <Sparkles size={15} /> 活化方案
          </button>
          <button className="pv-btn g xs" onClick={() => setShowCourseKit(true)}>
            <ClipboardList size={15} /> 课程包
          </button>
        </div>
      </header>

      <div>
        {/* 主题探索：按兴趣聚合路线（切换后滚动到详情区，让用户看到变化） */}
        <StudyThemes onPickRoute={(id) => {
          selectRoute(id)
          requestAnimationFrame(() => {
            document.querySelector('.sp-layout')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
          })
        }} />

        <div className="sp-layout">
          {/* 左栏：路线列表 */}
          <aside className="sp-side">
            <h3 className="sp-side-title">研学路线</h3>
            <p className="sp-side-hint">从市中心出发的直线距离，帮你先按远近挑一条（估算值，非实际路程）</p>
            <div className="pv-tabs scroll sp-county-chips">
              <button
                className={countyFilter === '' ? 'on' : ''}
                onClick={() => setCountyFilter('')}
              >全部 {routes.length}</button>
              {routeCounties.map((c) => (
                <button
                  key={c.id}
                  className={countyFilter === c.id ? 'on' : ''}
                  onClick={() => setCountyFilter(c.id)}
                >{c.name}</button>
              ))}
            </div>
            <button
              className={'sp-distance-toggle' + (sortByDistance ? ' on' : '')}
              onClick={() => { setSortByDistance((v) => !v); setSortByRating(false) }}
            >
              <RouteIcon size={13} /> {sortByDistance ? '已按距离：近 → 远' : '按距市中心远近排序'}
            </button>
            <button
              className={'sp-distance-toggle' + (sortByRating ? ' on' : '')}
              onClick={() => { setSortByRating((v) => !v); setSortByDistance(false) }}
            >
              <Star size={13} /> {sortByRating ? '已按口碑：好评优先' : '按点评口碑排序'}
            </button>
            {visibleRoutes.length === 0 && (
              <p className="pv-empty" style={{ padding: '24px 14px', marginTop: 12 }}>
                该区县暂无收录路线，点「全部」查看其余 {routes.length} 条。
              </p>
            )}
            <div className="sp-route-list">
              {visibleRoutes.map((r) => {
                const cn = counties.find((c) => c.id === r.county)?.name || r.countyName
                const km = distanceById[r.id]
                return (
                  <button
                    key={r.id}
                    className={'sp-route' + (r.id === routeId ? ' on' : '')}
                    onClick={() => selectRoute(r.id)}
                  >
                    <div className="sp-route-thumb">
                      <img src={r.cover} alt={r.name} />
                      <span className="sp-route-county">{cn}</span>
                    </div>
                    <div className="sp-route-body">
                      <h3>{r.name}</h3>
                      <p className="sp-route-theme">{r.theme}</p>
                      <div className="sp-route-tags">
                        <span><Clock size={12} /> {r.duration}</span>
                        <span><MapPin size={12} /> {r.stops.length} 站</span>
                        {km != null && <span title="距市中心直线距离（估算，非实测）">≈{km} km</span>}
                        {ratingById[r.id]?.count > 0 && (
                          <span className="sp-route-rating" title="来自真实用户点评，按贝叶斯平均计算">
                            ★ {ratingById[r.id].avg.toFixed(1)}（{ratingById[r.id].count}）
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                )
              })}
            </div>
          </aside>

          {/* 右栏：详情 */}
          <div className="sp-main">
            {/* 路线概览 */}
            <section className="pv-panel sp-hero">
              <div className="sp-hero-imgwrap">
                <img src={route.cover} alt={route.name} />
                <span className="sp-hero-county">{countyName}</span>
              </div>
              <div className="sp-hero-text">
                <h2 className="pv-sec pv-sec-sm">{route.name}</h2>
                <p className="pv-sub pv-sub-tight">{route.desc}</p>
                <div className="sp-hero-tags">
                  <span><Clock size={13} /> {route.duration} · 停留约 {totalMin} 分钟</span>
                  <span><Users size={13} /> {route.grade}</span>
                  <span><MapPin size={13} /> {route.stops.length} 个站点</span>
                  <span><Layers size={13} /> {route.theme}</span>
                </div>
                <p className="sp-hero-source">
                  <BookOpen size={13} /> 路线依据：
                  <a href={route.source} target="_blank" rel="noreferrer">
                    {route.sourceName}<ExternalLink size={11} />
                  </a>
                  · 由本站按权威资料编写
                </p>
              </div>
            </section>

            {/* 研学目标 */}
            <section className="pv-panel sp-goals">
              <h3 className="sp-sec-title"><Target size={17} /> 研学目标</h3>
              <ul>
                {route.goals.map((g, i) => (
                  <li key={i}>{g}</li>
                ))}
              </ul>
            </section>

            {/* 研学导航不可用时，原始课程地图仅作教学参考。 */}
            <section className="pv-panel sp-map-sec">
              <StudyNavigation key={routeId} ref={navRef} routeId={routeId} stops={navigationStops} visits={visits}
                openOnMount={params.get('nav') === '1'}>
              <div className="sp-map">
                <MapContainer
                  center={[29.35, 103.72]}
                  zoom={9}
                  minZoom={8}
                  maxZoom={16}
                  scrollWheelZoom
                  className="sp-map-container"
                  zoomControl={false}
                  attributionControl={false}
                >
                  <GeoJSON
                    data={geojson}
                    style={() => ({ fillColor: '#6fa0a6', fillOpacity: 0.05, color: '#c9a961', weight: 1, opacity: 0.45 })}
                  />
                  {route.stops.map((s) => (
                    <Marker key={s.order} position={[s.lat, s.lng]} icon={makePin(s.order)}>
                      <Popup className="sp-popup" maxWidth={250} minWidth={220}>
                        <div className="sp-pop">
                          <span className="sp-pop-no">第 {s.order} 站</span>
                          <h4>{s.name}</h4>
                          <p>建议停留 {s.minutes} 分钟</p>
                          <button
                            className="sp-pop-btn"
                            onClick={() => navigate(detailPath(s.refType, s.refId))}
                          >
                            查看详细档案 <ChevronRight size={13} />
                          </button>
                        </div>
                      </Popup>
                    </Marker>
                  ))}
                  <FitBounds stops={route.stops} />
                </MapContainer>
              </div>
              </StudyNavigation>
            </section>

            {/* 任务卡（可打印） */}
            <section className="pv-panel sp-print-area">
              {/* 研学进度 */}
              <div className="sp-progress">
                <div className="sp-progress-head">
                  <span>研学进度</span>
                  <b>已到访 {visits.size} / {route.stops.length} 站</b>
                </div>
                <div className="sp-progress-bar">
                  <i style={{ width: `${Math.round((visits.size / route.stops.length) * 100)}%` }} />
                </div>
                <p className="sp-progress-tip">
                  到站点后点卡片上的「打卡」，系统会记下你的足迹；集齐后可生成研学成果海报。
                </p>
              </div>

              {/* 打印封面（仅打印时出现） */}
              <div className="sp-print-cover">
                <h1>嘉州文脉 · 乡土研学手册</h1>
                <h2>{route.name}</h2>
                <p className="sp-cover-meta">{countyName} · {route.theme} · {route.duration} · 共 {route.stops.length} 站</p>
                <div className="sp-cover-fill">
                  <span>学校：<i /></span>
                  <span>班级：<i /></span>
                  <span>姓名：<i /></span>
                  <span>日期：<i /></span>
                </div>
                <p className="sp-cover-tip">
                  本手册由「嘉州文脉・乐山乡土文化智能数字地图平台」自动生成，内容依据地方志与本站已收录条目编写。
                </p>
              </div>

              <div className="sp-sec-head">
                <h3 className="sp-sec-title"><PenLine size={17} /> 研学任务卡</h3>
                <div className="sp-exports">
                  <button className="sp-print-btn" onClick={() => window.print()}>
                    <Printer size={15} /> 打印 / 导出 PDF
                  </button>
                  <button className="sp-print-btn" onClick={() => setShowPoster(true)}>
                    <Award size={15} /> 生成成果海报
                  </button>
                  <button className="sp-print-btn" onClick={shareLink}>
                    <Share2 size={15} /> 复制分享链接
                  </button>
                  <button className="sp-print-btn" onClick={() => setShowQR(true)}>
                    <QrCode size={15} /> 二维码分享
                  </button>
                  <a className="sp-print-btn sp-export-link" href={exportsApi.handbook(route.id)} download>
                    <Download size={15} /> 下载研学手册
                  </a>
                  <a className="sp-print-btn sp-export-link" href={exportsApi.offline(route.id)} download>
                    <Download size={15} /> 下载离线包
                  </a>
                  <a className="sp-print-btn sp-export-link" href={exportsApi.share(route.id)} download>
                    <Download size={15} /> 分享卡片
                  </a>
                </div>
              </div>
              {copied && <p className="sp-copied">链接已复制：{copied}</p>}
              <p className="sp-print-tip">
                路线：{route.name} · {countyName} · {route.duration} · 共 {route.stops.length} 站
              </p>

              <div className="sp-stops">
                {route.stops.map((s, i) => (
                  <motion.div
                    key={s.order}
                    className="sp-stop"
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.5, delay: i * 0.05 }}
                  >
                    <div className="sp-stop-no">{s.order}</div>
                    <div className="sp-stop-body">
                      <div className="sp-stop-head">
                        <h4>{s.name}</h4>
                        <span className="sp-stop-time"><Clock size={12} /> {s.minutes} 分钟</span>
                        <button type="button" className="sp-stop-link sn-jump" onClick={() => navRef.current?.focus(s.order)}>
                          <Navigation size={12} /> 查看导航
                        </button>
                        <Link to={detailPath(s.refType, s.refId)} className="sp-stop-link">
                          档案 <ChevronRight size={12} />
                        </Link>
                        <button
                          className={'sp-visit' + (visits.has(s.order) ? ' on' : '')}
                          onClick={() => toggleVisit(s.order)}
                        >
                          {visits.has(s.order)
                            ? <><CheckCircle2 size={13} /> 已到访</>
                            : <><Circle size={13} /> 打卡</>}
                        </button>
                      </div>

                      <div className="sp-stop-block">
                        <span className="sp-stop-label">观察任务</span>
                        <p>{s.task}</p>
                      </div>

                      <div className="sp-stop-block think">
                        <span className="sp-stop-label"><Lightbulb size={12} /> 思考题</span>
                        <p>{s.think}</p>
                      </div>

                      {/* 研学笔记 */}
                      {notes[s.order] && activeStop !== s.order && (
                        <div className="sp-note-view">
                          <span className="sp-note-tag">我的笔记</span>
                          <p>{notes[s.order]}</p>
                          <button className="sp-note-edit" onClick={() => openNote(s.order)}>编辑</button>
                        </div>
                      )}

                      {activeStop === s.order ? (
                        <div className="sp-note-edit-box">
                          <textarea
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            placeholder="写下你在这一站的观察、疑问或收获……"
                            rows={3}
                          />
                          <div className="sp-note-actions">
                            <button className="sp-note-save" onClick={() => saveNote(s.order)}>保存笔记</button>
                            <button className="sp-note-cancel" onClick={() => { setActiveStop(null); setNoteDraft('') }}>
                              取消
                            </button>
                          </div>
                          <p className="sp-note-hint">笔记保存在本机浏览器（localStorage），二期将随账号同步至云端。</p>
                        </div>
                      ) : (
                        !notes[s.order] && (
                          <button className="sp-note-add" onClick={() => openNote(s.order)}>
                            <PenLine size={13} /> 写研学笔记
                          </button>
                        )
                      )}
                    </div>
                  </motion.div>
                ))}
              </div>
            </section>

            {/* 知识测验 */}
            <section className="pv-panel sp-quiz">
              <div className="sp-sec-head">
                <h3 className="sp-sec-title"><BookOpen size={17} /> 知识小测验</h3>
                <span className="sp-quiz-count">
                  {quizMode === 'all' ? '综合闯关' : '本条路线'} · 共 {questions.length} 题
                </span>
              </div>

              {/* 测验模式切换：本条路线 / 综合闯关 */}
              <div className="pv-tabs sp-quiz-tabs">
                <button
                  className={quizMode === 'route' ? 'on' : ''}
                  onClick={() => changeQuizMode('route')}
                >
                  本条路线
                </button>
                <button
                  className={quizMode === 'all' ? 'on' : ''}
                  onClick={() => changeQuizMode('all')}
                >
                  综合闯关
                </button>
              </div>

              {/* 闯关进度 */}
              <div className="sp-quiz-progress">
                <div className="sp-quiz-progress-bar">
                  <i style={{ width: `${questions.length ? Math.round((answeredCount / questions.length) * 100) : 0}%` }} />
                </div>
                <span className="sp-quiz-progress-text">已答 {answeredCount} / {questions.length}</span>
              </div>

              {submitted && (
                <div className="sp-score">
                  <strong>{correct}</strong>
                  <span>/ {questions.length}</span>
                  {quizMode === 'all' && (
                    <em className="sp-honor"><Trophy size={15} /> {honor}</em>
                  )}
                  <p>
                    {quizMode === 'all'
                      ? (correct === questions.length
                        ? '全部答对，荣膺「研学状元」，这一趟你走透了乐山文脉。'
                        : `答对 ${correct} 题，答错 ${questions.length - correct} 题。看看解析，回到点位再走一遍。`)
                      : (correct === questions.length
                        ? '全部答对，这一趟研学你做足了功课。'
                        : `答对 ${correct} 题，答错 ${questions.length - correct} 题。看看解析，回到点位再走一遍。`)}
                  </p>
                  <div className="sp-score-btns">
                    <button onClick={() => { setAnswers({}); setSubmitted(false) }}>
                      <RotateCcw size={14} /> 重新作答
                    </button>
                    {quizMode === 'all' && (
                      <button className="sp-reshuffle" onClick={reshuffle}>
                        <Shuffle size={14} /> 重新闯关
                      </button>
                    )}
                  </div>

                  {/* 综合闯关薄弱路线建议 */}
                  {quizMode === 'all' && weakRoutes.length > 0 && (
                    <div className="sp-weak">
                      <span className="sp-weak-title">建议再走：</span>
                      {weakRoutes.map((g) => (
                        <button
                          key={g.id}
                          className="sp-weak-btn"
                          onClick={() => selectRoute(g.id)}
                        >
                          {g.label.county} · {g.label.name}（{g.right}/{g.total}）
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="sp-quiz-list">
                {questions.map((q, i) => {
                  const picked = answers[q.id]
                  const done = submitted
                  const right = picked === q.answer
                  return (
                    <div
                      key={q.id}
                      className={'sp-q' + (done ? (right ? ' right' : ' wrong') : '')}
                    >
                      <div className="sp-q-head">
                        <span className="sp-q-no">{i + 1}</span>
                        <h4>{q.q}</h4>
                        {quizMode === 'all' && routeLabel[q.route] && (
                          <span className="sp-q-route-tag">
                            {routeLabel[q.route].county} · {routeLabel[q.route].name}
                          </span>
                        )}
                      </div>
                      <div className="sp-q-options">
                        {q.options.map((opt, oi) => {
                          let cls = 'sp-q-opt'
                          if (done) {
                            if (oi === q.answer) cls += ' correct'
                            else if (oi === picked) cls += ' picked-wrong'
                          } else if (oi === picked) cls += ' picked'
                          return (
                            <button
                              key={oi}
                              className={cls}
                              onClick={() => pickAnswer(q.id, oi)}
                              disabled={done}
                            >
                              <span className="sp-q-letter">{['A', 'B', 'C', 'D'][oi]}</span>
                              <span className="sp-q-text">{opt}</span>
                              {done && oi === q.answer && <CheckCircle2 size={15} className="sp-q-mark" />}
                              {done && oi === picked && oi !== q.answer && <XCircle size={15} className="sp-q-mark" />}
                            </button>
                          )
                        })}
                      </div>
                      {done && (
                        <div className="sp-q-explain">
                          <span className="sp-q-ex-tag">{right ? '回答正确' : '正确答案：' + ['A', 'B', 'C', 'D'][q.answer]}</span>
                          <p>{q.explain}</p>
                          {q.source && q.source.startsWith('http') && (
                            <a href={q.source} target="_blank" rel="noreferrer" className="sp-q-src">
                              查看出处 <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>

              {!submitted && (
                <button
                  className="sp-submit"
                  disabled={answeredCount < questions.length}
                  onClick={() => {
                    setSubmitted(true)
                    // 记录成绩到研学护照（真实答题结果）
                    const pct = questions.length ? Math.round(correct / questions.length * 100) : 0
                    saveBestScore(quizMode === 'all' ? 'all' : routeId, pct)
                    if (quizMode !== 'all' && rate >= 0.6) markRouteDone(routeId)
                  }}
                >
                  提交作答（已答 {answeredCount}/{questions.length}）
                </button>
              )}
            </section>

            {/* 用户点评：影响路线排名与首页推荐顺序 */}
            <RouteReviewSection routeId={route.id} />

            {/* 出处 */}
            <section className="pv-panel sp-source">
              <h3 className="sp-sec-title"><BookOpen size={16} /> 本路线资料出处</h3>
              <a href={route.source} target="_blank" rel="noreferrer">
                {route.sourceName} <ExternalLink size={12} />
              </a>
              <p className="sp-source-dim">
                任务卡与测验答案均依据上述资料及本站已收录条目编写；AI 辅助解读内容以地方志原文为准。
              </p>
            </section>

            {/* 打印页脚：记录完成情况 */}
            <div className="sp-print-sign">
              <div className="sp-sign-row">
                <span>今日到访站点：<i /></span>
                <span>知识测验得分：<i /></span>
              </div>
              <div className="sp-sign-row">
                <span>随行教师签字：<i /></span>
                <span>学生签名：<i /></span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showPoster && (
        <StudyPoster
          route={route}
          countyName={countyName}
          visited={visits.size}
          stops={route.stops.length}
          score={correct}
          quizTotal={questions.length}
          tested={submitted}
          onClose={() => setShowPoster(false)}
        />
      )}

      {/* 二维码分享弹窗 */}
      {showQR && (
        <div className="qr-mask" onClick={() => setShowQR(false)}>
          <div className="qr-box" onClick={(e) => e.stopPropagation()}>
            <div className="qr-top">
              <span><QrCode size={15} /> 扫码直达研学路线</span>
              <button className="qr-close" onClick={() => setShowQR(false)} aria-label="关闭">
                <X size={18} />
              </button>
            </div>
            <canvas ref={qrRef} className="qr-canvas" />
            <p className="qr-link">{shareUrl}</p>
            <button className="qr-copy" onClick={shareLink}>复制链接</button>
            <p className="qr-tip">手机扫码即可打开本条研学路线，便于现场导览与分发。</p>
          </div>
        </div>
      )}

      {/* 研学深化工具弹层 */}
      <StudyPassport open={showPassport} onClose={() => setShowPassport(false)} />
      <StudyPlanner key={routeId} open={showPlanner} onClose={() => setShowPlanner(false)} initialRoute={routeId} />
      <StudyCourseKit open={showCourseKit} onClose={() => setShowCourseKit(false)} route={route} countyName={countyName} />
    </div>
  )
}
