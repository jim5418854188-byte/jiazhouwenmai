// 独立 Express 实例和模拟高德响应。无需密钥，不访问外部服务或本地数据库。
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { studyGroups, matchingPlaces, StudyError } from '../server/src/study-places.mjs'
import { mountStudyNavigation } from '../server/src/study-navigation.mjs'
import { roadLine, studyMap } from '../server/src/study-map.mjs'
import { navigationUrl, courseTimeline, timetable, journeyParts, mergeTimetables } from '../src/utils/studyNavigation.js'

const read = (name) => JSON.parse(readFileSync(new URL('../src/data/' + name + '.json', import.meta.url)))
const routes = read('routes')
const spots = read('theme-spots')
const base = { routeId: 'route-qianwei', stops: [1, 2, 3, 4] }
for (const route of routes) {
  const stops = route.stops.map((stop) => stop.order)
  const groups = studyGroups({ routeId: route.id, stops })
  assert.deepEqual(groups.flatMap((group) => group.keys), stops)
  assert.ok(groups.every((g) => /^5111\d\d$/.test(g.adcode) && g.query && g.district))
}
assert.deepEqual(studyGroups({ ...base, stops: [1, 2, 3, 4, 5, 6, 7, 8] }).map((g) => g.keys),
  [[1, 2], [3], [4, 5], [6, 7], [8]])
const spotKeys = new Set()
for (const spot of spots) {
  const key = spot.type + ':' + spot.id
  assert.ok(!spotKeys.has(key))
  spotKeys.add(key)
  for (const themeId of spot.themes) {
    const [group] = studyGroups({ themeId, stops: [key] })
    assert.equal(group.county, spot.county)
    if (spot.type === 'figures' || spot.type === 'foods') assert.equal(group.confirm, true)
  }
}
for (const invalid of [null, {}, { ...base, stops: [] }, { ...base, stops: [1, 1] }, { ...base, stops: [9] },
  { ...base, themeId: 'fake' }, { ...base, stops: [1, '2'] }, { routeId: 'bad', stops: [1] },
  { themeId: 'other', stops: ['scenic:guomoruo'] }, { themeId: 'guzhen', stops: Array.from({ length: 11 }, (_, i) => i) }]) {
  assert.throws(() => studyGroups(invalid), StudyError)
}

const [temple] = studyGroups(base)
const poi = { id: 'B000001', cityname: '乐山市', adcode: '511123', name: '文庙景区', location: '103.920002,29.204002',
  navi: { entr_location: '103.9211117,29.2044442' }, address: '示例路' }
const match = (...changes) => matchingPlaces(temple, changes.map((item) => ({ ...poi, ...item })))
assert.equal(match({}).options[0].location, '103.921112,29.204444')
assert.equal(match({ navi: {} }).options[0].location, poi.location)
assert.equal(match({ name: '文庙景区餐厅' }).selected, null)
assert.equal(match({}, { id: 'B000002' }).selected, null)
assert.equal(match({}, {}).options.length, 1)
for (const change of [{ cityname: '其他市' }, { adcode: '511102' }, { name: '文庙景区（不对外开放）' },
  { name: '文庙景区(暂停营业)' }, { name: '文庙景区(公交站)' }, { id: 'bad' },
  { navi: null, location: '29.5,103.5' }, { navi: {}, location: '113.5,29.5' }]) {
  assert.deepEqual(match(change).options, [])
}
const closed = match({ name: '文庙景区(暂停开放)' }, { id: 'B000002', name: '文庙景区停车场' })
assert.equal(closed.unavailable, true)
assert.deepEqual(closed.options, [])
assert.equal(matchingPlaces({ ...temple, confirm: true }, [poi]).selected, null)

const uri = new URL(navigationUrl({ ...poi, name: '文庙,南门 & 北' }, 'walking'))
assert.equal(uri.origin, 'https://uri.amap.com')
assert.equal(uri.searchParams.has('from'), false)
assert.equal(uri.searchParams.get('to'), poi.location + ',文庙，南门 & 北')
assert.equal(uri.searchParams.get('mode'), 'walk')
assert.equal(uri.searchParams.get('callnative'), '1')
const legURI = new URL(navigationUrl({ ...poi, name: '终点' }, 'driving', poi))
assert.equal(legURI.searchParams.get('mode'), 'car')
assert.equal(legURI.searchParams.get('from'), poi.location + ',文庙景区')

for (const length of [1, 10, 11, 19, 20, 35]) {
  const stops = Array.from({ length }, (_, i) => ({ key: 'spot:' + i, minutes: 10 }))
  const parts = journeyParts(stops)
  assert.ok(parts.every((part) => part.length <= 10))
  assert.deepEqual(parts.flatMap((part, i) => i ? part.slice(1) : part), stops)
  const schedules = parts.map((part) => timetable(part.map((item) => ({ keys: [item.key] })), {
    mode: 'walking', legs: part.slice(1).map(() => ({ state: 'ready', seconds: 120, meters: 90 })),
  }))
  const merged = mergeTimetables(parts, schedules, 'walking')
  assert.equal(merged.complete, true)
  assert.equal(merged.minutes, 2 * (length - 1))
  assert.equal(merged.meters, 90 * (length - 1))
  assert.equal(courseTimeline(stops, merged).at(-1).travel, length === 1 ? 0 : 2)
  assert.equal(mergeTimetables(parts, schedules, 'driving').complete, false)
  if (parts.length > 1) {
    const partial = mergeTimetables(parts, [schedules[0]], 'walking')
    assert.equal(partial.complete, false)
    assert.equal(partial.transfers['spot:9'], 2)
    assert.equal(partial.transfers['spot:10'], null)
    assert.equal(courseTimeline(stops, partial).at(-1).start, '待定')
  }
}

const places = [
  poi, { ...poi, id: 'B000002', navi: {}, name: '文峰塔', location: '103.971001,29.201001' },
  { ...poi, id: 'B000003', navi: {}, name: '清溪古镇', location: '103.931001,29.101001' },
]
const seen = []
let scenario = 'success'
const testKey = 'navigation-test-only'
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAO8AAAAASUVORK5CYII=', 'base64')
async function fakeAmap(url) {
  seen.push(url)
  const get = (key) => url.searchParams.get(key)
  if (scenario === 'timeout') throw new Error('上游超时 ' + url.href)
  if (scenario === 'quota') return Response.json({ status: '0', infocode: '10003', info: url.href })
  if (url.pathname === '/v5/place/text') {
    const result = scenario === 'same' ? poi : places.find((p) => p.name === get('keywords')) || poi
    return Response.json({ status: '1', pois: [{ ...result, adcode: get('region'), name: get('keywords') }] })
  }
  if (url.pathname === '/v3/staticmap') {
    if (scenario === 'map-error') return Response.json({ status: '0' })
    return new Response(png, { headers: { 'Content-Type': 'image/png' } })
  }
  const walking = url.pathname === '/v5/direction/walking'
  const steps = [{ instruction: '沿测试路直行', step_distance: '500',
    polyline: [get('origin'), '103.923333,29.203333', get('destination')].join(';') }]
  const path = { steps, distance: walking ? '987' : '1234', cost: { duration: walking ? '600' : '121' } }
  return Response.json({ status: '1', route: { paths: scenario === 'no-path' ? [] : [path] } })
}

const express = createRequire(new URL('../server/package.json', import.meta.url))('express')
const app = express()
app.use(express.json())
mountStudyNavigation(app, fakeAmap)
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
async function post(path, body, status = 200) {
  seen.length = 0
  const res = await fetch('http://127.0.0.1:' + server.address().port + '/api/study/' + path, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
  const text = await res.text()
  assert.ok(!text.includes(testKey))
  assert.equal(res.status, status, text.slice(0, 100))
  assert.match(res.headers.get('cache-control'), /no-store/)
  assert.ok(seen.every((u) => u.origin === 'https://restapi.amap.com' && u.searchParams.get('key') === testKey))
  return JSON.parse(text)
}
try {
  delete process.env.AMAP_WEB_KEY
  await post('places', base, 503)
  assert.equal(seen.length, 0)
  process.env.AMAP_WEB_KEY = testKey
  const area = await post('area-places', { county: 'wutongqiao', keyword: '牛华麻辣烫' })
  assert.equal(seen[0].searchParams.get('region'), '511112')
  assert.equal(area.options[0].name, '牛华麻辣烫')
  assert.ok(!('proof' in area.options[0]))
  await post('area-places', { county: 'unknown', keyword: '牛华镇' }, 400)
  await post('area-places', { county: 'wutongqiao' }, 400)
  await post('places', { ...base, focus: 0, keyword: 'https://example.com' }, 400)
  await post('places', { ...base, focus: 4, keyword: '集合地' }, 400)
  const lookup = await post('places', { ...base, focus: 1, keyword: '文化馆' })
  assert.equal(lookup.groups.length, 1)
  assert.equal(lookup.groups[0].index, 1)
  assert.equal(lookup.groups[0].selected, null)
  const { groups } = await post('places', { ...base, key: 'ignored', region: '北京' })
  assert.equal(seen.length, 3)
  assert.ok(seen.every((u) => u.pathname === '/v5/place/text' && u.searchParams.get('region') === '511123'))
  const points = groups.map((g) => g.options[g.selected])
  const req = { ...base, mode: 'driving', points }
  const directions = (changes = {}, status) => post('directions', { ...req, ...changes }, status)
  for (const change of [{ mode: 'boat' }, { points: [] }, { points: [null, null, null] }]) {
    await directions(change, 400)
    assert.equal(seen.length, 0)
  }
  for (const bad of [{ ...points[0], location: '103.987654,29.567890' }, { ...points[0], until: 1 },
    points[1], { ...points[0], proof: 'a' }, { id: 'B000001' }]) {
    await directions({ points: [bad, ...points.slice(1)] }, 409)
    assert.equal(seen.length, 0)
  }
  const drive = await directions({ origin: 'ignored', destination: 'ignored' })
  assert.deepEqual(seen.map((u) => u.pathname), ['/v5/direction/driving', '/v5/direction/driving', '/v3/staticmap'])
  assert.equal(seen[0].searchParams.get('origin'), '103.921112,29.204444')
  assert.equal(seen[0].searchParams.get('destination'), points[1].location)
  assert.equal(drive.legs[0].steps[0].instruction, '沿测试路直行')
  assert.equal(drive.map.hasPaths, true)
  assert.match(seen.at(-1).searchParams.get('paths'), /103\.923333,29\.203333/)
  assert.ok(!JSON.stringify(drive.legs).includes('polyline'))
  const walk = await directions({ mode: 'walking' })
  assert.equal(seen[0].pathname, '/v5/direction/walking')
  assert.equal(timetable(groups, walk).minutes, 20)
  const schedule = timetable(groups, drive)
  assert.equal(schedule.minutes, 6)
  assert.equal(schedule.meters, 2468)
  const stops = base.stops.map((key) => ({ key, minutes: 30 }))
  assert.deepEqual(courseTimeline(stops, schedule).map((s) => s.start), ['09:00', '09:30', '10:03', '10:36'])
  const incomplete = await directions({ points: [points[0], null, points[2]] })
  assert.equal(seen.length, 1)
  assert.equal(incomplete.map.hasPaths, false)
  assert.ok(!seen[0].searchParams.has('paths'))
  assert.deepEqual(incomplete.legs.map((s) => s.state), ['pending', 'pending'])
  const pending = timetable(groups, incomplete)
  assert.equal(pending.complete, false)
  assert.deepEqual(courseTimeline(stops, pending).map((s) => s.start), ['09:00', '09:30', '待定', '待定'])
  const subset = await directions({ stops: [1, 2, 4], points: [points[0], points[2]] })
  assert.equal(subset.legs.length, 1)
  assert.equal(seen[0].searchParams.get('destination'), points[2].location)
  scenario = 'same'
  const samePlace = await post('places', base)
  const sameRoute = await directions({ points: samePlace.groups.map((g) => g.options[g.selected]) })
  assert.deepEqual(sameRoute.legs.map((l) => l.state), ['same', 'same'])
  assert.equal(timetable(samePlace.groups, sameRoute).minutes, 0)
  assert.deepEqual(seen.map((u) => u.pathname), ['/v3/staticmap'])
  scenario = 'no-path'
  const noPath = await directions()
  assert.equal(noPath.legs[0].state, 'unavailable')
  assert.equal(noPath.map.hasPaths, false)
  scenario = 'map-error'
  const noMap = await directions()
  assert.equal(noMap.map, null)
  assert.equal(noMap.legs[0].state, 'ready')
  scenario = 'timeout'
  const failure = await post('places', base)
  assert.ok(failure.groups.every((g) => g.failed && !g.options.length))
  scenario = 'quota'
  await post('places', base, 503)
  assert.equal(seen.length, 1)
} finally {
  server.close()
}

assert.deepEqual(roadLine([{ polyline: '103.2,29.3;103.4,29.5' }, {}]), [])
const line = ['103.01,29.10', '103.02,29.13', '103.03,29.11']
let staticParams
await studyMap([poi, poi, null, poi, poi], [{ line }, {}, {}, { line }], async (_, params) => {
  staticParams = params
  return new Response(png, { headers: { 'Content-Type': 'image/png' } })
})
assert.equal(staticParams.paths.split('|').length, 2)
assert.ok(!staticParams.markers.includes(',3:'))
console.log('研学导航检查通过，共 ' + routes.length + ' 条路线、' +
  routes.reduce((n, r) => n + r.stops.length, 0) + ' 个课程站、' + spots.length + ' 个主题项目。')
