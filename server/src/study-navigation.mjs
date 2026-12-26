import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { amapEnabled, limiter, placeRequest } from './food.mjs'
import { areaGroup, matchingPlaces, studyGroups, StudyError } from './study-places.mjs'
import { roadLine, studyMap } from './study-map.mjs'

// 只接受本站刚为当前课程查到的地点。签名用于校验选点，不把 POI 留在服务器上。
const signingKey = randomBytes(32)
function sign(point, group) {
  const { id, location, until } = point
  return createHmac('sha256', signingKey).update(JSON.stringify([group.keys, group.adcode, group.query, id, location, until])).digest()
}
function permit(point, group) {
  const data = { ...point, until: Date.now() + 2 * 60 * 60 * 1000 }
  return { ...data, proof: sign(data, group).toString('hex') }
}
function checkPoint(point, group) {
  if (point === null) return null
  if (!Number.isSafeInteger(point?.until) || point.until < Date.now()
    || typeof point.proof !== 'string' || !/^[0-9a-f]{64}$/.test(point.proof)
    || typeof point.id !== 'string' || typeof point.location !== 'string'
    || !timingSafeEqual(Buffer.from(point.proof, 'hex'), sign(point, group))) {
    throw new StudyError('地点已失效，请刷新导航重新确认', 409)
  }
  return { id: point.id, location: point.location }
}

function provider(key, signal, fetchPlace) {
  return async (path, params) => {
    signal.throwIfAborted()
    const url = new URL('https://restapi.amap.com/' + path)
    url.search = new URLSearchParams({ ...params, key })
    return fetchPlace(url, signal, 6500)
  }
}

async function readAmap(request, path, params) {
  const response = await request(path, params)
  if (!response.ok) throw new Error('上游响应异常')
  const data = await response.json()
  if (String(data.status) === '1') return data
  const code = String(data.infocode)
  if (['10001', '10005', '10007', '10009', '10012', '10013', '10016'].includes(code)) {
    throw new StudyError('高德服务未授权，请检查服务端 Web 服务密钥及权限', 503)
  }
  if (['10003', '10004', '10010', '10014', '10020', '10021', '10044'].includes(code)) {
    throw new StudyError('高德服务调用已达限额，请稍后刷新', 503)
  }
  if (code.startsWith('3')) throw new Error('路径计算失败')
  throw new Error('上游暂时不可用')
}

// 同一浏览器切换路线时，及时放弃上一条路线尚未发出的请求。
async function resolvePlaces(input, groups, request, signal) {
  const { focus, keyword } = input
  if (focus !== undefined || keyword !== undefined) {
    if (!Number.isInteger(focus) || !groups[focus] || typeof keyword !== 'string'
      || !/^[\p{Script=Han}\da-zA-Z·（）() -]{2,36}$/u.test(keyword.trim())
      || !/\p{Script=Han}/u.test(keyword) || /\d{7}/.test(keyword)) throw new StudyError('请填 2 至 36 字的当地场所名称')
  }
  const results = []
  for (const [index, group] of groups.entries()) {
    if (focus !== undefined && focus !== index) continue
    signal.throwIfAborted()
    const { keys, district, note } = group
    const query = keyword?.trim() || group.query
    const result = { index, keys, district, query, note, selected: null, options: [] }
    try {
      const data = await readAmap(request, 'v5/place/text', {
        keywords: query, region: group.adcode, city_limit: 'true', page_size: '10', show_fields: 'navi',
      })
      const matches = matchingPlaces(keyword ? { ...group, query, aliases: [], confirm: true } : group, data.pois)
      if (matches.unavailable) result.unavailable = true
      result.options = matches.options.map((p) => permit(p, group))
      result.selected = matches.selected
    } catch (error) {
      if (error instanceof StudyError) throw error
      result.failed = true
    }
    results.push(result)
  }
  return { groups: results }
}

const number = (value) => {
  if (!['number', 'string'].includes(typeof value) || !/^\d{1,8}$/.test(String(value))) return null
  return Number(value)
}

async function direction(request, mode, from, to) {
  if (!from || !to) return { state: 'pending' }
  if (from.id === to.id || from.location === to.location) {
    return { state: 'same', meters: 0, seconds: 0, steps: [] }
  }
  try {
    const data = await readAmap(request, 'v5/direction/' + mode, {
      origin: from.location, origin_id: from.id, destination: to.location, destination_id: to.id,
      show_fields: 'cost,polyline,navi',
    })
    const path = data.route?.paths?.[0]
    const seconds = number(path?.cost?.duration)
    const meters = number(path?.distance)
    if (!seconds || !meters || !Array.isArray(path.steps) || !path.steps.length) return { state: 'unavailable' }
    const steps = path.steps.filter((s) => typeof s.instruction === 'string' && s.instruction.trim())
      .map((s) => ({ instruction: s.instruction, meters: number(s.step_distance) }))
    return { state: 'ready', meters, seconds, steps, line: roadLine(path.steps) }
  } catch (error) {
    if (error instanceof StudyError) throw error
    return { state: 'unavailable' }
  }
}

async function resolveRoute(input, groups, request, signal) {
  const { mode, points } = input
  if (!['driving', 'walking'].includes(mode) || !Array.isArray(points) || points.length !== groups.length) {
    throw new StudyError('交通方式或站点数量不正确')
  }
  const locations = points.map((p, i) => checkPoint(p, groups[i]))
  if (!locations.some(Boolean)) throw new StudyError('请先确认一个到访地点')
  const legs = []
  for (let i = 1; i < locations.length; i++) {
    signal.throwIfAborted()
    legs.push(await direction(request, mode, locations[i - 1], locations[i]))
  }
  signal.throwIfAborted()
  const map = await studyMap(locations, legs, request)
  for (const leg of legs) delete leg.line
  return { mode, legs, map }
}

export function mountStudyNavigation(app, fetchPlace = placeRequest) {
  const register = (path, handler, groupsFor = studyGroups) => {
    app.post('/api/study/' + path, limiter(18, 60000, 75), async (req, res) => {
      res.set('Cache-Control', 'private, no-store')
      const controller = new AbortController()
      res.once('close', () => controller.abort())
      try {
        const groups = groupsFor(req.body)
        if (!amapEnabled()) throw new StudyError('尚未配置高德 Web 服务密钥', 503)
        const request = provider(process.env.AMAP_WEB_KEY.trim(), controller.signal, fetchPlace)
        const data = await handler(req.body, groups, request, controller.signal)
        if (!res.destroyed) res.json(data)
      } catch (error) {
        if (res.destroyed) return
        // 上游异常可能包含带 Key 的请求地址，不向访客或日志输出。
        if (error instanceof StudyError) return res.status(error.status).json({ error: error.message })
        res.status(503).json({ error: '高德导航暂时不可用，请稍后刷新' })
      }
    })
  }
  register('places', resolvePlaces)
  register('directions', resolveRoute)
  register('area-places', async ({ keyword }, groups, request, signal) => {
    const { groups: [result] } = await resolvePlaces({ keyword, focus: 0 }, groups, request, signal)
    if (result.failed) throw new StudyError('高德地点查询暂不可用，请重试', 503)
    return {
      unavailable: !!result.unavailable,
      options: result.options.map(({ id, name, address, location, entrance }) => ({ id, name, address, location, entrance })),
    }
  }, areaGroup)
}
