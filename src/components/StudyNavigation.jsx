import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, CarFront, Check, ChevronDown, ChevronLeft, ChevronRight, Expand, Footprints,
  MapPin, MapPinned, Navigation, QrCode, RefreshCw, Search, X } from 'lucide-react'
import QRCode from 'qrcode'
import { api } from '../api/client'
import { formatMeters, formatTravelMinutes, journeyParts, mergeTimetables, modeLabel, navigationUrl, searchUrl, timetable } from '../utils/studyNavigation'
import './StudyNavigation.css'

const call = async (path, data, signal) => {
  const limited = AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(45000)]) : signal
  try {
    return await api.post('/api/study/' + path, data, false, limited)
  } catch (error) {
    if (limited.aborted) throw new Error('查询超时，请刷新导航')
    if (error.message.includes('无法连接后端')) throw new Error('暂时无法连接导航服务')
    throw error
  }
}
const chosen = (group) => group?.options[group.selected] || null
const pointNumber = (i) => i === 9 ? 'A' : i + 1
const closedNotice = '高德标注该场所暂不开放，请核实后另选集合点。'
const goUrl = (group, mode) => navigationUrl(chosen(group), mode)

// 选好的地点只留在当前路线组件中，切换交通方式无需重新查询地点。
function useJourney(spec, mode, confirmedOnly, boundaries) {
  const [resolved, setResolved] = useState(null)
  const [result, setResult] = useState(null)
  const first = boundaries?.first
  const last = boundaries?.last
  const allGroups = useMemo(() => {
    const original = resolved?.groups
    if (!original || (!first && !last)) return original
    return original.map((group, i) => {
      const shared = i === 0 ? first : i === original.length - 1 ? last : null
      return shared && group.keys.length === 1 ? { ...group, ...shared } : group
    })
  }, [resolved, first, last])
  const groups = useMemo(() => confirmedOnly ? allGroups?.filter(chosen) : allGroups, [confirmedOnly, allGroups])
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    call('places', JSON.parse(spec), signal).then((res) => {
      if (!res?.groups?.length) throw new Error('地点查询无结果')
      if (!signal.aborted) setResolved({ groups: res.groups })
    }).catch((e) => {
      if (!signal.aborted) setResolved({ error: e.message })
    })
    return () => controller.abort()
  }, [spec])

  const points = useMemo(() => groups?.map((group) => {
    const p = chosen(group)
    return p ? { id: p.id, location: p.location, until: p.until, proof: p.proof } : null
  }), [groups])
  const hasPoints = !!points?.some(Boolean)
  useEffect(() => {
    if (!hasPoints) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = setTimeout(() => {
      const stops = groups.flatMap((g) => g.keys)
      call('directions', { ...JSON.parse(spec), stops, points, mode }, signal).then((plan) => {
        if (plan.mode !== mode || plan.legs?.length !== points.length - 1) throw new Error('路线数据不完整')
        if (!signal.aborted) setResult({ points, mode, plan })
      }).catch((e) => {
        if (!signal.aborted) setResult({ points, mode, error: e.message })
      })
    }, 180)
    return () => { clearTimeout(timer); controller.abort() }
  }, [points, hasPoints, mode, spec, groups])

  const current = result?.points === points && result?.mode === mode ? result : null
  const schedule = useMemo(() => timetable(groups, current?.plan), [groups, current])
  function select(index, options, selected) {
    const choice = { options, selected, failed: false, unavailable: false }
    const group = allGroups[index]
    if (boundaries && group.keys.length === 1 && (index === 0 || index === allGroups.length - 1)) {
      boundaries.save(group.keys[0], choice)
    } else {
      setResolved({ groups: resolved.groups.map((g, i) => i === index ? { ...g, ...choice } : g) })
    }
  }
  return {
    allGroups, groups, plan: current?.plan, schedule, select, error: resolved?.error || current?.error,
    loading: !resolved ? '正在核对研学地点' : hasPoints && !current ? '高德正在规划' + modeLabel(mode) + '路线' : '',
  }
}

function PlacePicker({ group, spec, select, close }) {
  const [keyword, setKeyword] = useState(group.query)
  const [options, setOptions] = useState(group.options)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(group.failed ? '查询暂时失败，请重试' : group.unavailable ? closedNotice : '')
  const search = useRef(null)
  useEffect(() => () => search.current?.abort(), [])
  async function submit(e) {
    e.preventDefault()
    search.current?.abort()
    const controller = new AbortController()
    search.current = controller
    setLoading(true)
    setError('')
    setOptions([])
    try {
      const res = await call('places', { ...JSON.parse(spec), focus: group.index, keyword: keyword.trim() }, controller.signal)
      const match = res.groups[0]
      if (match.failed) throw new Error('地点搜索暂不可用，请稍后再试')
      if (match.unavailable) throw new Error(closedNotice)
      if (!controller.signal.aborted) setOptions(match.options)
    } catch (e) {
      if (!controller.signal.aborted) setError(e.message)
    } finally {
      if (!controller.signal.aborted) setLoading(false)
    }
  }
  return (
    <div className="sn-picker">
      <div className="sn-row">
        <strong>确认{group.district}的到访地点</strong>
        <button type="button" className="sn-icon" aria-label="关闭地点选择" onClick={close}><X size={16} /></button>
      </div>
      <form onSubmit={submit}>
        <input aria-label="集合地点名称" maxLength={36} placeholder="输入景区入口、场馆或集合地" value={keyword}
          onChange={(e) => setKeyword(e.target.value)} />
        <button className="sn-button" disabled={loading || keyword.trim().length < 2}><Search size={14} />搜索</button>
      </form>
      <p className="sn-fine">地点名称将发送至高德地图，仅搜索本区县的公开场所。</p>
      {loading || error || !options.length
        ? <p role="status">{loading ? '查找中…' : error || '未找到匹配地点，请换个场馆或入口名称。'}</p>
        : <div className="sn-options">{options.map((p, i) => (
          <button type="button" key={p.id} onClick={() => { select(group.index, options, i); close() }}>
            <MapPin size={16} /><span><b>{p.name}</b><small>{p.address || group.district}</small></span>
            {chosen(group)?.id === p.id ? <Check size={16} /> : <span>选用</span>}
          </button>
        ))}</div>}
    </div>
  )
}

export function JourneyDialog({ map, destination, mode, close }) {
  const dialog = useRef(null)
  const [qr, setQR] = useState('')
  const url = !map && navigationUrl(destination, mode)
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    let alive = true
    if (url) QRCode.toDataURL(url, { width: 260, margin: 3 }).then((data) => {
      if (alive) setQR(data)
    }).catch(() => { if (alive) setQR('error') })
    return () => { alive = false; el.close() }
  }, [url])
  return (
    <dialog ref={dialog} className={'sn-dialog' + (map ? ' map' : '')} aria-label={map ? '高德路线大图' : '手机扫码导航'}
      onCancel={close} onClick={(e) => { if (e.target === dialog.current) close() }}>
      <div>
        <div className="sn-row"><b>{map ? '高德地图 · 研学路线' : '手机扫码导航'}</b>
          <button type="button" className="sn-icon" aria-label="关闭" onClick={close}><X size={18} /></button>
        </div>
        {map ? <img src={map.src} alt="高德地图研学地点与路线" /> : <>
          {qr && qr !== 'error' ? <img src={qr} alt="高德地图导航二维码" /> : <p>{qr ? '二维码暂不可用' : '生成中…'}</p>}
          <strong>{modeLabel(mode)}前往{destination.name}</strong>
          <p>用手机扫码，在高德地图确认起点后开始导航。</p>
          <a href={url} target="_blank" rel="noreferrer">在高德地图打开 <ArrowUpRight size={14} /></a>
        </>}
      </div>
    </dialog>
  )
}

function TravelLeg({ leg, mode, from, to, index }) {
  if (!from || !to) return <p className="sn-leg">确认两端地点后计算</p>
  if (!leg) return <p className="sn-leg">站间用时待定</p>
  if (leg.state === 'same') return <p className="sn-leg">同一地点，无需转场</p>
  const Mode = mode === 'walking' ? Footprints : CarFront
  return (
    <div className="sn-leg">
      {leg.state === 'ready' ? (
        <details>
          <summary>
            <Mode size={14} />{formatMeters(leg.meters)} · 约 {formatTravelMinutes(Math.ceil(leg.seconds / 60))}
            {leg.steps.length > 0 && <><span>路线详情</span><ChevronDown size={13} /></>}
          </summary>
          {leg.steps.length > 0 && <ol aria-label={from.name + '至' + to.name + '路线详情'}>
            {leg.steps.map((step, i) => <li key={i}>{step.instruction}</li>)}
          </ol>}
        </details>
      ) : <span>未查到{modeLabel(mode)}路线，请更换方式或地点</span>}
      <a href={navigationUrl(to, mode, from)} target="_blank" rel="noreferrer"
        aria-label={'高德查看第 ' + index + ' 段，' + from.name + '至' + to.name}>高德查看本段<ArrowUpRight size={13} /></a>
    </div>
  )
}

function JourneySummary({ groups, schedule, stops, mode }) {
  const unresolved = groups.filter((g) => !chosen(g)).length
  const stay = stops.reduce((time, s) => time + s.minutes, 0)
  const legs = groups.length - 1
  return (
    <div className="sn-stats">
      <span><b>{groups.length}</b> 个到访点</span>
      {legs > 0 && (schedule?.complete
        ? <span>{modeLabel(mode)} <b>{formatMeters(schedule.meters)}</b> · 约 <b>{formatTravelMinutes(schedule.minutes)}</b></span>
        : <span>已规划 {schedule?.covered || 0} / {legs} 段</span>)}
      {unresolved > 0 && <span className="sn-warn">{unresolved} 处待确认</span>}
      <span>研学停留 <b>{formatTravelMinutes(stay)}</b></span>
    </div>
  )
}

function Journey({ stops, spec, mode, focusKey, visits, onSchedule, children, boundaries }) {
  const [subset, setSubset] = useState(null)
  const confirmedOnly = !!subset && subset.action === focusKey
  const { allGroups, groups, plan, schedule, select, error, loading } = useJourney(spec, mode, confirmedOnly, boundaries)
  const [focus, setFocus] = useState(null)
  const [modal, setModal] = useState('')
  const card = useRef(null)
  useEffect(() => { onSchedule?.(schedule) }, [onSchedule, schedule])
  const pending = allGroups?.filter((g) => !chosen(g)) || []
  const plannedStops = confirmedOnly ? stops.filter((s) => groups.some((g) => g.keys.includes(s.key))) : stops
  const nextStop = plannedStops.find((s) => !visits?.has(s.key)) || plannedStops[0]
  const selectedKey = focusKey?.key ?? nextStop.key
  const highlighted = focus?.action === focusKey ? focus : null
  const activeIndex = highlighted?.index ?? Math.max(0, groups?.findIndex((g) => g.keys.includes(selectedKey)) ?? 0)
  const active = groups?.[activeIndex]
  const destination = chosen(active)
  const map = plan?.map
  const label = (group) => group.keys.map((k) => stops.find((s) => s.key === k)?.name).join('、')
  const jump = (index, edit = false, scroll = false) => {
    setFocus({ index, edit, action: focusKey })
    if (scroll) card.current?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <>
      {groups && <JourneySummary groups={groups} schedule={schedule} mode={mode} stops={plannedStops} />}
      {pending.length > 0 && <div className="sn-adjust">
        {confirmedOnly ? <span>本次跳过 {pending.map(label).join('、')}，不计入里程或停留时长。</span>
          : <button type="button" className="sn-text-btn" onClick={() => jump(pending[0].index, true, true)}>
            <MapPin size={14} />确认下一个集合点
          </button>}
        {visits && allGroups.length - pending.length >= 2 &&
          <button type="button" className="sn-button" onClick={() => {
            setFocus(null)
            setSubset(confirmedOnly ? null : { action: focusKey })
          }}>{confirmedOnly ? '恢复全部站点' : '仅规划已确认地点'}</button>}
      </div>}
      {loading && <p className="sn-loading" role="status"><RefreshCw size={15} />{loading}…</p>}
      {error && <div className="sn-alert" role="alert">{error}。可点击右上角刷新，或在高德地图中核对目的地。</div>}
      {!groups && error && <>
        <div className="sn-searches">{stops.map((s) => (
          <a key={s.key} href={searchUrl('', s.name)} target="_blank" rel="noreferrer"><Search size={13} />{s.name}</a>
        ))}</div>
        {children && <details><summary>查看课程示意点，仅供教学参考</summary>{children}</details>}
      </>}
      {active && <>
        <div className={'sn-main' + (map ? ' with-map' : '')} ref={card}>
          {map && <button type="button" className="sn-preview" onClick={() => setModal('map')} aria-label="放大高德地图">
            <img src={map.src} alt={map.hasPaths ? '高德地图站间道路预览' : '高德地图已确认到访点'} />
            <span>{map.hasPaths ? '站间路线' : '已确认地点'}<Expand size={14} /></span>
          </button>}
          <div className="sn-dest">
            <div className="sn-row">
              <b className="sn-eyebrow"><MapPin size={14} />到访点 {pointNumber(activeIndex)} / {groups.length} · {active.district}</b>
              {groups.length > 1 && <div className="sn-pair">
                <button type="button" className="sn-icon" aria-label="上一个到访点" disabled={!activeIndex}
                  onClick={() => jump(activeIndex - 1)}><ChevronLeft size={16} /></button>
                <button type="button" className="sn-icon" aria-label="下一个到访点" disabled={activeIndex === groups.length - 1}
                  onClick={() => jump(activeIndex + 1)}><ChevronRight size={16} /></button>
              </div>}
            </div>
            <div aria-live="polite">
              <h4>{destination?.name || label(active)}</h4>
              {destination ? <p>{destination.entrance && <b>入口 · </b>}{destination.address || active.district}</p>
                : <p>{active.failed ? '地点查询暂时失败，请重新搜索。'
                  : active.unavailable ? closedNotice : '请与带队老师核对集合点，再选择导航目的地。'}</p>}
              {active.note && <p>{active.note}</p>}
            </div>
            <div className="sn-actions">
              {destination ? <>
                <a className="sn-button primary" href={goUrl(active, mode)} rel="noreferrer" target="_blank">
                  <Navigation size={15} />从当前位置导航
                </a>
                <button type="button" className="sn-button" onClick={() => setModal('qr')}><QrCode size={15} />手机扫码</button>
              </> : <button type="button" className="sn-button primary" onClick={() => jump(activeIndex, true)}>
                <Search size={15} />选择集合点
              </button>}
            </div>
            {destination && <button type="button" className="sn-text-btn" onClick={() => jump(activeIndex, !highlighted?.edit)}>
              {highlighted?.edit ? '收起地点选择' : '更换地点'}
            </button>}
          </div>
        </div>
        {highlighted?.edit && <PlacePicker key={active.index} group={active} spec={spec} select={select}
          close={() => jump(activeIndex)} />}
        <p className="sn-fine">{plan && !map && '地图预览暂不可用。'}手机端由高德定位并导航，本站不读取你的位置。站间用时不含前往首站的路程。</p>
        <ol className="sn-stops" aria-label="按到访顺序导航">
          {groups.map((group, i) => {
            const point = chosen(group)
            return (
              <li key={group.index}>
                <div className={'sn-stop' + (i === activeIndex ? ' current' : '')}>
                  <button className="sn-select" type="button" onClick={() => jump(i, !point, true)}
                    aria-current={i === activeIndex ? 'step' : undefined}>
                    <span className="sn-number">{pointNumber(i)}</span>
                    <span><strong>{point?.name || label(group)}</strong>
                      <small>{typeof group.keys[0] === 'number' && '第 ' + group.keys.join('、') + ' 站 · '}
                        {point && label(group) !== point.name ? label(group) : group.district}
                        {!point && (group.unavailable ? ' · 暂不开放，另选地点' : ' · 待确认')}
                      </small>
                    </span>
                  </button>
                  {point ? <a href={goUrl(group, mode)} target="_blank" rel="noreferrer" aria-label={'导航至' + point.name}>
                    <Navigation size={14} />导航
                  </a> : <button type="button" className="sn-text-btn" onClick={() => jump(i, true, true)}>选地点</button>}
                </div>
                {i < groups.length - 1 && <TravelLeg leg={plan?.legs[i]} mode={mode} from={point} to={chosen(groups[i + 1])} index={i + 1} />}
              </li>
            )
          })}
        </ol>
        {((modal === 'map' && map) || (modal === 'qr' && destination)) && <JourneyDialog
          map={modal === 'map' ? map : null} destination={destination} mode={mode} close={() => setModal('')} />}
      </>}
    </>
  )
}

// 按需加载各段。保留已查看的选点，让相邻两段重算时使用同一个集合地点。
function LongJourney({ routeId, themeId, stops, mode, onSchedule }) {
  const [paging, setPaging] = useState({ page: 0, seen: 1 })
  const { page, seen } = paging
  const [choices, setChoices] = useState({})
  const [schedules, setSchedules] = useState({})
  const parts = useMemo(() => journeyParts(stops), [stops])
  const handlers = useMemo(() => parts.map((_, i) => (plan) => {
    setSchedules((prev) => prev[i] === plan ? prev : { ...prev, [i]: plan })
  }), [parts])
  const combined = useMemo(() => mergeTimetables(parts, schedules, mode), [parts, schedules, mode])
  useEffect(() => { onSchedule?.(combined) }, [onSchedule, combined])
  const turn = (n) => setPaging({ page: n, seen: Math.max(seen, n + 1) })
  function save(key, choice) { setChoices((prev) => ({ ...prev, [key]: choice })) }
  return (
    <>
      <div className="sn-row sn-paging">
        <button type="button" className="sn-icon" aria-label="上一段行程" disabled={!page} onClick={() => turn(page - 1)}><ChevronLeft size={15} /></button>
        <span>第 {page + 1} / {parts.length} 段 · 第 {page * 9 + 1} 至 {page * 9 + parts[page].length} 站<br />
          {combined.complete ? '全程 ' + formatMeters(combined.meters) + ' · ' + modeLabel(mode) + '约 ' + formatTravelMinutes(combined.minutes)
            : '逐段确认地点后汇总全程，衔接站仅计一次。'}
        </span>
        <button type="button" className="sn-icon" aria-label="下一段行程" disabled={page + 1 === parts.length} onClick={() => turn(page + 1)}><ChevronRight size={15} /></button>
      </div>
      {parts.slice(0, seen).map((part, i) => {
        const spec = JSON.stringify({ routeId, themeId, stops: part.map((s) => s.key) })
        const boundaries = { first: choices[part[0].key], last: choices[part.at(-1).key], save }
        return <div key={spec} hidden={page !== i}>
          <Journey stops={part} mode={mode} spec={spec} onSchedule={handlers[i]} boundaries={boundaries} />
        </div>
      })}
    </>
  )
}

export default function StudyNavigation({ ref, routeId, themeId, stops, visits, onSchedule, openOnMount, children }) {
  const root = useRef(null)
  const [enabled, setEnabled] = useState(false)
  const [focusKey, setFocusKey] = useState(null)
  const [mode, setMode] = useState('driving')
  const [refresh, setRefresh] = useState(0)
  const spec = JSON.stringify({ routeId, themeId, stops: stops.map((s) => s.key) })
  useImperativeHandle(ref, () => ({
    focus(key) {
      setEnabled(true)
      setFocusKey({ key })
      root.current?.scrollIntoView({ block: 'start' })
    },
  }), [])
  useEffect(() => {
    const el = root.current
    if (openOnMount) {
      const frame = requestAnimationFrame(() => {
        setEnabled(true)
        el.scrollIntoView({ block: 'start' })
      })
      return () => cancelAnimationFrame(frame)
    }
    if (enabled) return
    if (!window.IntersectionObserver) {
      const timer = setTimeout(() => setEnabled(true), 0)
      return () => clearTimeout(timer)
    }
    let timer
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer)
      if (entry.isIntersecting) timer = setTimeout(() => setEnabled(true), 220)
    }, { rootMargin: '120px' })
    observer.observe(el)
    return () => { observer.disconnect(); clearTimeout(timer) }
  }, [enabled, openOnMount])
  return (
    <section className="study-nav" aria-label="高德路线导航" ref={root}>
      <div className="sn-row sn-head">
        <h3><MapPinned size={18} />高德路线导航</h3>
        <div className="sn-controls">
          <div className="sn-modes" role="group" aria-label="出行方式">
            {['driving', 'walking'].map((m) => (
              <button type="button" key={m} aria-pressed={mode === m} onClick={() => { setMode(m); setEnabled(true) }}>
                {m === 'driving' ? <CarFront size={15} /> : <Footprints size={15} />}{modeLabel(m)}
              </button>
            ))}
          </div>
          <button type="button" className="sn-icon" title="刷新导航并重新匹配地点" aria-label="刷新导航"
            onClick={() => { setEnabled(true); setRefresh((n) => n + 1) }}><RefreshCw size={15} /></button>
        </div>
      </div>
      {!enabled ? <button type="button" className="sn-button sn-init" onClick={() => setEnabled(true)}>查看站间路线</button>
        : stops.length > 10 ? <LongJourney key={spec + '/' + refresh} routeId={routeId} themeId={themeId}
          mode={mode} stops={stops} onSchedule={onSchedule} />
          : <Journey key={spec + '/' + refresh} spec={spec} stops={stops} visits={visits} mode={mode}
            focusKey={focusKey} onSchedule={onSchedule}>{children}</Journey>}
    </section>
  )
}
