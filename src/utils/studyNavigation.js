export function formatTravelMinutes(minutes) {
  if (minutes < 60) return minutes + ' 分钟'
  return Math.floor(minutes / 60) + ' 小时' + (minutes % 60 ? ' ' + minutes % 60 + ' 分钟' : '')
}

export const formatMeters = (meters) => meters < 1000 ? meters + ' 米' : (meters / 1000).toFixed(1) + ' 公里'
export const modeLabel = (mode) => mode === 'walking' ? '步行' : '驾车'

// 高德 POI 使用经度在前的原生坐标。移动端不传 from 时由高德在用户授权后定位。
export function navigationUrl(to, mode, from) {
  const endpoint = (p) => p.location + ',' + encodeURIComponent(p.name.replaceAll(',', '，'))
  const params = [from && 'from=' + endpoint(from), 'to=' + endpoint(to),
    'mode=' + (mode === 'walking' ? 'walk' : 'car'), 'policy=0', 'src=jiazhou-wenmai', 'callnative=1']
  return 'https://uri.amap.com/navigation?' + params.filter(Boolean).join('&')
}

export function searchUrl(district, name) {
  return 'https://uri.amap.com/search?' + new URLSearchParams({
    keyword: [district, name].filter(Boolean).join(' '), city: '乐山市', src: 'jiazhou-wenmai',
  })
}

export function timetable(groups, plan) {
  if (!plan || plan.legs?.length !== groups.length - 1) return null
  const transfers = {}
  let meters = 0, minutes = 0, covered = 0
  for (const [index, group] of groups.entries()) {
    const leg = plan.legs[index - 1]
    const ok = leg?.state === 'ready' || leg?.state === 'same'
    if (ok) {
      covered++
      meters += leg.meters
      minutes += Math.ceil(leg.seconds / 60)
    }
    for (const [j, key] of group.keys.entries()) {
      transfers[key] = !index || j ? 0 : ok ? Math.ceil(leg.seconds / 60) : null
    }
  }
  return { mode: plan.mode, transfers, meters, minutes, covered, complete: covered === plan.legs.length }
}

// 每次最多查十站，相邻两段有一个共同到访点。
export function journeyParts(stops) {
  return Array.from({ length: Math.max(1, Math.ceil((stops.length - 1) / 9)) },
    (_, i) => stops.slice(i * 9, i * 9 + 10))
}

export function mergeTimetables(parts, schedules, mode) {
  const transfers = {}
  let minutes = 0, meters = 0, covered = 0, complete = true
  for (const [i, part] of parts.entries()) {
    const plan = schedules[i]?.mode === mode ? schedules[i] : null
    if (!plan?.complete) complete = false
    minutes += plan?.minutes || 0
    meters += plan?.meters || 0
    covered += plan?.covered || 0
    // 衔接站的到达时间取自上一段，不能被本段首站的零分钟覆盖。
    for (const stop of part.slice(i ? 1 : 0)) transfers[stop.key] = plan?.transfers[stop.key] ?? null
  }
  return { mode, transfers, meters, minutes, covered, complete }
}

// 未定位或无路网结果的路段保持未定，不用固定分钟数代替。
export function courseTimeline(stops, schedule) {
  function clock(time) {
    if (time === null) return '待定'
    const days = Math.floor(time / 1440)
    return (days ? '+' + days + '天 ' : '') + String(Math.floor(time / 60) % 24).padStart(2, '0') +
      ':' + String(time % 60).padStart(2, '0')
  }
  let cursor = 9 * 60
  return stops.map((stop, i) => {
    const travel = i ? schedule?.transfers[stop.key] : 0
    if (cursor !== null) cursor = travel == null ? null : cursor + travel
    const start = clock(cursor)
    if (cursor !== null) cursor += stop.minutes
    return { ...stop, travel, start, end: clock(cursor) }
  })
}
