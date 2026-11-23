import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { X, Clock, MapPin, Route as RouteIcon, Printer, RotateCcw, ExternalLink, Plus, Check } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import routes from '../data/routes.json'
import themes from '../data/study-themes.json'
import themeSpots from '../data/theme-spots.json'
import counties from '../data/counties.json'
import { addToTrip, inTrip, removeFromTrip } from '../utils/trip'
import './StudyPlanner.css'

const TIME_OPTIONS = [
  { id: 'half', name: '半天', minutes: 180 },
  { id: 'day', name: '一天', minutes: 420 },
  { id: 'two', name: '两天', minutes: 800 },
]

// 不同类型点位的参考停留时长（非实测，用于行程估算）
const DURATION = { 景点: 90, 商家: 45, 风味: 30, 人物: 45 }

export default function StudyPlanner({ open, onClose, initialRoute }) {
  const [routeId, setRouteId] = useState(initialRoute || routes[0].id)
  const [timeId, setTimeId] = useState('day')
  const [themeId, setThemeId] = useState('')
  const [picked, setPicked] = useState([])       // 路线站点模式下存 order；主题模式下存 spot key
  const [pickedSpots, setPickedSpots] = useState([]) // 主题模式选中的 spot id
  const [tripTick, setTripTick] = useState(0)     // 触发行程按钮重渲染
  const [built, setBuilt] = useState(false)

  const route = useMemo(() => routes.find((r) => r.id === routeId) || routes[0], [routeId])
  const stops = Array.isArray(route.stops) ? route.stops : []
  const budget = TIME_OPTIONS.find((t) => t.id === timeId)?.minutes || 420
  const theme = themeId ? themes.find((t) => t.id === themeId) : null

  // 主题模式：筛出该主题的点位，按区县分组
  const themeSpotsByCounty = useMemo(() => {
    if (!themeId) return []
    const list = themeSpots.filter((s) => Array.isArray(s.themes) && s.themes.includes(themeId))
    const groups = {}
    for (const s of list) {
      if (!groups[s.county]) groups[s.county] = []
      groups[s.county].push(s)
    }
    return Object.entries(groups).map(([cid, items]) => ({
      id: cid,
      name: counties.find((c) => c.id === cid)?.name || cid,
      items,
    }))
  }, [themeId])

  const spotCount = themeSpotsByCounty.reduce((n, g) => n + g.items.length, 0)

  // 路线模式时长
  const routeMinutes = picked.reduce(
    (n, order) => n + (stops.find((s) => s.order === order)?.minutes || 0), 0
  )
  // 主题模式时长
  const spotMinutes = pickedSpots.reduce((n, id) => {
    const s = themeSpots.find((x) => x.id === id)
    return n + (s ? (DURATION[s.kind] || 45) : 0)
  }, 0)

  const totalMinutes = themeId ? spotMinutes : routeMinutes
  const overload = totalMinutes > budget

  const toggleStop = (order) => {
    setBuilt(false)
    setPicked((prev) => prev.includes(order) ? prev.filter((o) => o !== order) : [...prev, order])
  }
  const toggleSpot = (id) => {
    setBuilt(false)
    setPickedSpots((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])
  }
  const reset = () => { setPicked([]); setPickedSpots([]); setBuilt(false) }
  const changeRoute = (id) => { setRouteId(id); setPicked([]); setBuilt(false) }
  const chooseTheme = (id) => { setThemeId(id); setPickedSpots([]); setBuilt(false) }

  const toggleTrip = (s) => {
    const ref = { type: s.type, id: s.id, name: s.name, county: s.county }
    if (inTrip(ref)) {
      removeFromTrip(ref)
      setTripTick((t) => t + 1)
    } else {
      addToTrip(ref)
      setTripTick((t) => t + 1)
    }
  }

  // 生成行程时间轴
  const timeline = useMemo(() => {
    let cursor = 9 * 60
    const hh = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    if (themeId) {
      return pickedSpots.map((id) => {
        const s = themeSpots.find((x) => x.id === id)
        if (!s) return null
        const start = cursor
        const dur = DURATION[s.kind] || 45
        cursor += dur + 20
        return { key: s.id, name: s.name, desc: s.desc, start: hh(start), end: hh(cursor - 20) }
      }).filter(Boolean)
    }
    return [...picked].sort((a, b) => a - b).map((order) => {
      const s = stops.find((x) => x.order === order)
      if (!s) return null
      const start = cursor
      cursor += (s.minutes || 0) + 20
      return { key: s.order, name: s.name, desc: s.task, start: hh(start), end: hh(cursor - 20) }
    }).filter(Boolean)
  }, [picked, pickedSpots, stops, themeId])

  const canBuild = themeId ? pickedSpots.length > 0 : picked.length > 0

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="spl-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div className="spl-sheet" role="dialog" aria-label="行程规划器"
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
            onClick={(e) => e.stopPropagation()}>
            <div className="spl-grab" />
            <div className="spl-head">
              <div>
                <span className="spl-kicker">智能行程规划</span>
                <h2>拼一条属于你的路线</h2>
              </div>
              <button className="spl-close" onClick={onClose} aria-label="关闭"><X size={20} /></button>
            </div>

            {/* 配置区 */}
            <div className="spl-config">
              <div className="spl-field">
                <span>偏好主题<i>（选主题后展示各地景点与商家）</i></span>
                <div className="spl-chips">
                  <button className={'spl-chip' + (!themeId ? ' on' : '')} onClick={() => chooseTheme('')}>全部 · 按路线挑站点</button>
                  {themes.map((t) => (
                    <button key={t.id} className={'spl-chip' + (themeId === t.id ? ' on' : '')} onClick={() => chooseTheme(t.id)}>
                      {t.icon} {t.name}
                    </button>
                  ))}
                </div>
              </div>

              {!themeId && (
                <label className="spl-field">
                  <span>选一条底图路线</span>
                  <select value={routeId} onChange={(e) => changeRoute(e.target.value)}>
                    {routes.map((r) => <option key={r.id} value={r.id}>{r.countyName} · {r.name}</option>)}
                  </select>
                </label>
              )}
              {theme && (
                <p className="spl-theme-tip">
                  「{theme.name}」· {theme.kicker}：已为你筛出 <b>{spotCount}</b> 处真实景点与商家，分布在 {themeSpotsByCounty.length} 个区县。点选后加入行程。
                </p>
              )}
              <div className="spl-field">
                <span>有多少时间</span>
                <div className="spl-chips">
                  {TIME_OPTIONS.map((t) => (
                    <button key={t.id} className={'spl-chip' + (timeId === t.id ? ' on' : '')} onClick={() => { setTimeId(t.id); setBuilt(false) }}>
                      {t.name}<small>约{t.minutes}分钟</small>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* 主题模式：景点+商家混合清单，按区县分组 */}
            {themeId ? (
              <div className="spl-section">
                <div className="spl-sec-head">
                  <h3><MapPin size={15} /> {theme.name} · 挑景点与商家 <small>{spotCount} 处</small></h3>
                  <button className="spl-reset" onClick={reset}><RotateCcw size={13} /> 清空</button>
                </div>
                <div className="spl-spot-groups">
                  {themeSpotsByCounty.map((g) => (
                    <div className="spl-spot-group" key={g.id}>
                      <h4 className="spl-group-title">{g.name} <span>{g.items.length} 处</span></h4>
                      <div className="spl-spot-list">
                        {g.items.map((s) => {
                          const on = pickedSpots.includes(s.id)
                          const inTripNow = inTrip({ type: s.type, id: s.id })
                          void tripTick
                          return (
                            <div className={'spl-spot' + (on ? ' on' : '')} key={s.id}>
                              <button className="spl-spot-main" onClick={() => toggleSpot(s.id)}>
                                <span className={'spl-kind kind-' + s.kind}>{s.kind}</span>
                                <span className="spl-spot-name">{s.name}</span>
                                <span className="spl-spot-dur"><Clock size={11} /> {DURATION[s.kind] || 45}分</span>
                                <span className="spl-check">{on ? '✓' : ''}</span>
                              </button>
                              <div className="spl-spot-sub">
                                <span className="spl-spot-cat">{s.category}</span>
                                {s.desc && <span className="spl-spot-desc">{s.desc}</span>}
                                <span className="spl-spot-links">
                                  <Link to={`/spot/${s.type}/${s.id}`} onClick={(e) => e.stopPropagation()}>
                                    详情 <ExternalLink size={11} />
                                  </Link>
                                  {s.source && (
                                    <a href={s.source} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                                      出处 <ExternalLink size={11} />
                                    </a>
                                  )}
                                  <button className={'spl-addtrip' + (inTripNow ? ' in' : '')} onClick={() => toggleTrip(s)}>
                                    {inTripNow ? <><Check size={11} /> 已加入</> : <><Plus size={11} /> 加入行程</>}
                                  </button>
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              /* 路线模式：原底图站点勾选 */
              <div className="spl-section">
                <div className="spl-sec-head">
                  <h3><MapPin size={15} /> 挑站点 <small>{route.name}</small></h3>
                  <button className="spl-reset" onClick={reset}><RotateCcw size={13} /> 清空</button>
                </div>
                <div className="spl-stops">
                  {stops.map((s) => {
                    const on = picked.includes(s.order)
                    return (
                      <button key={s.order} className={'spl-stop' + (on ? ' on' : '')} onClick={() => toggleStop(s.order)}>
                        <span className="spl-stop-no">{s.order}</span>
                        <span className="spl-stop-name">{s.name}</span>
                        <span className="spl-stop-min"><Clock size={12} /> {s.minutes}分钟</span>
                        <span className="spl-check">{on ? '✓' : ''}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {/* 时长条 */}
            <div className={'spl-budget' + (overload ? ' over' : '')}>
              <div className="spl-budget-top">
                <span><Clock size={13} /> 预计用时 {totalMinutes} 分钟 / 预算 {budget} 分钟</span>
                <span>{overload ? '超出预算，建议减少点位' : '时间合适'}</span>
              </div>
              <div className="spl-budget-track"><div style={{ width: Math.min(100, Math.round(totalMinutes / budget * 100)) + '%' }} /></div>
            </div>

            <button className="spl-build" disabled={!canBuild} onClick={() => setBuilt(true)}>
              <RouteIcon size={16} /> 生成行程表
            </button>

            {/* 生成的行程表 */}
            {built && (
              <motion.div className="spl-result" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
                <div className="spl-result-head">
                  <h3>{themeId ? theme.name + ' · 我的行程' : route.countyName + ' · 我的研学行程'}</h3>
                  <button className="spl-print" onClick={() => window.print()}><Printer size={14} /> 打印带走</button>
                </div>
                <div className="spl-timeline">
                  {timeline.map((s, i) => (
                    <div className="spl-tl-item" key={s.key}>
                      <div className="spl-tl-time">{s.start}<br /><small>{s.end}</small></div>
                      <div className="spl-tl-dot" />
                      <div className="spl-tl-body">
                        <strong>{i + 1}. {s.name}</strong>
                        {s.desc && <p>{s.desc}</p>}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="spl-disclaimer">行程按所选点位与参考停留时长自动编排（景点约90分/商家约45分/风味约30分），站间预留20分钟，均为估算、非实测，实际以现场为准。所有点位与出处可在详情核对。</p>
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
