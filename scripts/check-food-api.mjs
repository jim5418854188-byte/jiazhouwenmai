// 独立临时 SQLite 库和本机随机端口，测试不访问高德、不修改开发数据库。
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, unlinkSync, rmdirSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { foodLead, matchBusiness, lookupBusiness, trendCounts, leshanDay } from '../server/src/food.mjs'
import { DIRECTORY_INDEX, GUIDES, guideLinks, parseDirectory, refreshDirectory } from '../server/src/jobs/food-directory.mjs'
import { explorePlan, exploreRestaurants } from '../server/src/food-explore.mjs'

const shop = { name: '示例小店', key: 'demo', area: '东大街 11 号', countyName: '市中区' }
const poi = {
  name: shop.name, address: '东大街11号', cityname: '乐山市', adname: '市中区',
  business: { rating: '4.6', cost: '23.5', opentime_today: '10:00-20:00' },
}
const info = { rating: 4.6, cost: 23.5, hours: '10:00-20:00' }
assert.deepEqual(matchBusiness(shop, [poi]), info)
const original = { ...shop, name: '示例家·钵钵鸡（总店）', meta: '钵钵鸡' }
const extended = { ...poi, name: '示例家·钵钵鸡·传统风味(东大街店)' }
assert.deepEqual(matchBusiness(original, [extended]), info)
assert.equal(matchBusiness(original, [{ ...extended, address: '东大街12号' }]), null)
assert.equal(matchBusiness({ ...original, area: '东大街' }, [extended]), null)
assert.equal(matchBusiness(original, [extended, extended]), null)
assert.equal(matchBusiness(original, [{ ...extended, name: '示例家·钵钵鸡旁边餐厅' }]), null)
assert.equal(matchBusiness(shop, [poi, poi]), null)
for (const change of [{ address: '东大街12号' }, { cityname: '其他市' }, { adname: '沙湾区' }, { name: '别的店' }, { business: {} }]) {
  assert.equal(matchBusiness(shop, [{ ...poi, ...change }]), null)
}
// 模拟连锁店、简称、门牌附号和非餐饮同名结果，不保存真实高德返回。
const noodle = { ...shop, name: '示例面馆', area: '东大街11号—1', meta: '面馆' }
const short = { ...poi, name: '示例面', address: '东大街11号-(巷口)' }
assert.deepEqual(matchBusiness(noodle, [short]), info)
assert.equal(matchBusiness(noodle, [{ ...short, address: '东大街11号-2' }]), null)
assert.equal(matchBusiness(noodle, [{ ...short, address: '东大街111号' }]), null)
assert.equal(matchBusiness(noodle, [{ ...short, address: '新东大街11号' }]), null)
assert.equal(matchBusiness(noodle, [{ ...short, typecode: '060200' }]), null)
assert.equal(matchBusiness({ ...noodle, area: '东大街' }, [short]), null)
assert.deepEqual(matchBusiness({ ...shop, name: '示例坊钵钵鸡（总店）', meta: '钵钵鸡' },
  [{ ...poi, name: '示例坊乐山老店' }]), info)
assert.deepEqual(matchBusiness({ ...shop, name: '示例的冰', meta: '甜品' },
  [{ ...poi, name: '示例', address: '东大街11号(公园旁)' }]), info)
assert.deepEqual(matchBusiness(shop, [{ ...poi, name: '示例小店(东大街店)' }]), info)
assert.equal(matchBusiness(shop, [{ ...poi, name: '示例小店隔壁餐厅' }]), null)
const streetOnly = { ...shop, area: '箱箱街 / 东大街' }
assert.deepEqual(matchBusiness(streetOnly, [poi]), info)
assert.equal(matchBusiness(streetOnly, [poi, { ...poi, address: '箱箱街22号' }]), null)
let calls = 0
const fakeApi = async (url) => {
  calls++
  assert.equal(url.searchParams.get('region'), '乐山市')
  assert.equal(url.searchParams.get('keywords'), '示例小店 东大街')
  assert.equal(url.searchParams.get('city_limit'), 'true')
  assert.equal(url.searchParams.get('show_fields'), 'business')
  if (calls === 1) throw new Error('timeout')
  return { ok: true, json: async () => ({ status: '1', pois: [poi] }) }
}
assert.deepEqual(await lookupBusiness([shop], '', fakeApi), {})
assert.equal(calls, 0)
assert.deepEqual(await lookupBusiness([{ ...shop, key: 'timeout' }, shop], 'test-only', fakeApi), { demo: info })
const batch = Array.from({ length: 9 }, (_, i) => ({ ...shop, key: 'shop-' + i }))
const matched = await lookupBusiness(batch, 'test-only', fakeApi)
assert.deepEqual(Object.keys(matched), batch.slice(0, 8).map((item) => item.key))
assert.equal(calls, 10, '八家都查，超出当日上限的不查')
const stop = new AbortController()
const partial = await lookupBusiness(batch, 'test-only', async (url) => {
  stop.abort()
  return fakeApi(url)
}, stop.signal)
assert.equal(calls, 11, '离开这批后不继续发起其余查询')
assert.deepEqual(Object.keys(partial), ['shop-0'])

const plan = (batch) => explorePlan(leshanDay(), batch)
assert.equal(new Set(Array.from({ length: 11 }, (_, i) => plan(i)[1].region)).size, 11)
assert.equal(new Set(Array.from({ length: 24 }, (_, i) => plan(i)[0].keywords)).size, 24)
assert.equal(plan(11)[1].page_num, 2)
assert.equal(plan(24)[0].page_num, 2)
const candidate = {
  ...poi, id: 'B000001', name: '测试渔家烧烤', typecode: '050100',
  business: { ...poi.business, tel: 'test-phone', keytag: '烧烤', business_area: '测试街' },
}
const sample = { known: [shop], date: leshanDay(), batch: 2 }
const foodOnly = async (url) => {
  if (!url.searchParams.has('keywords')) throw new Error('模拟区县搜索超时')
  const invalid = [
    { cityname: '成都市' }, { adname: '__proto__' }, { name: '过期饭店（已关闭）' },
    { name: '无地址', address: [] }, { name: '被过滤的店', typecode: '060100' },
    { name: '示例小店（东大街店）' }, { name: '联系13300000000' }, { id: 'X&key=private' },
  ]
  const pois = [
    ...invalid.map((s, i) => ({ ...candidate, id: 'B00100' + i, ...s })),
    candidate, { ...candidate, id: 'B000123', name: candidate.name + '（总店）' },
    { ...candidate, name: '名称不同但同一个地点' },
  ]
  return Response.json({ status: '1', pois })
}
const discovered = await exploreRestaurants(sample, 'fake-only', foodOnly)
assert.equal(discovered.length, 1)
assert.deepEqual(discovered[0].business, info)
assert.equal(discovered[0].name, candidate.name)
assert.equal(discovered[0].source, 'https://uri.amap.com/poidetail?poiid=B000001&src=jiazhou-wenmai')
assert.doesNotMatch(JSON.stringify(discovered), /fake-only|test-phone|private/)
assert.deepEqual(await exploreRestaurants(sample, '', foodOnly), [])
assert.deepEqual(await exploreRestaurants(sample, 'fake-only', async () => Response.json({ status: '0' })), [])

const form = { name: shop.name, county: 'shizhong', area: '东大街11号', category: '抄手', source: 'https://v.douyin.com/demo/?tracking=123' }
assert.equal(foodLead(form).data.source, 'https://v.douyin.com/demo/')
assert.ok(foodLead({ ...form, source: 'https://xhslink.com/a/demo' }).data)
for (const invalid of [{ source: 'https://douyin.com.example.com/video/123' }, { source: 'http://localhost' }, { county: 'xxx' }, { publishedAt: '2100-01-01' }]) {
  assert.ok(foodLead({ ...form, ...invalid }).error)
}

const serverDir = fileURLToPath(new URL('../server/', import.meta.url))
const dir = mkdtempSync(join(serverDir, 'prisma', '.tmp-food-test-'))
const testDb = join(dir, 'test.db')
writeFileSync(testDb, '', { flag: 'wx' })
const require = createRequire(new URL('../server/package.json', import.meta.url))
const express = require('express')
process.env.DATABASE_URL = 'file:./' + basename(dir) + '/test.db'
process.env.AMAP_WEB_KEY = ''
process.env.DISCOVERY_AUTO = '0'
process.env.DISCOVERY_USE_MODEL = '0'
execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'db', 'push', '--skip-generate'], {
  cwd: serverDir, stdio: 'pipe',
})
const { mountFoodBoard } = await import('../server/src/food-routes.mjs')
const { prisma, genPicks, seedDirectory } = await import('../server/src/jobs/daily.mjs')
const { prisma: discoveries } = await import('../server/src/jobs/discover.mjs')
const app = express()
app.use(express.json())
mountFoodBoard(app, prisma)
const server = app.listen(0, '127.0.0.1')
await once(server, 'listening')
const origin = 'http://127.0.0.1:' + server.address().port + '/api/daily-board'
async function call(path = '', body, status = 200) {
  const response = await fetch(origin + path, body && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  assert.equal(response.status, status, path)
  return response.json()
}
try {
  assert.equal(await prisma.discovery.count(), 0)
  await call('?date=2026-02-31', null, 400)
  for (const query of ['batch=-1', 'batch=1.5', 'batch=2&batch=3', 'batch=1000000']) {
    await call('?' + query, null, 400)
    await call('/business?' + query, null, 400)
    await call('/explore?' + query, null, 400)
  }
  const initial = await call()
  assert.equal(initial.board.date, leshanDay())
  assert.equal(initial.board.shops.length, 8)
  assert.equal(initial.board.poolSize, 36)
  assert.equal(initial.board.batch, 0)
  assert.ok(!('reserve' in initial.board))
  await prisma.dailyPickRecord.update({
    where: { date: initial.board.date },
    data: { board: JSON.stringify({ ...initial.board, foodVersion: 3 }) },
  })
  const pages = []
  for (let index = 0; index < 5; index++) {
    const { board } = await call('?batch=' + index)
    assert.equal(board.batch, index)
    assert.equal(board.shops.length, 8)
    assert.equal(board.poolSize, 36, '旧版快照当天重建')
    assert.ok(!('reserve' in board))
    assert.deepEqual(board.spots, initial.board.spots)
    pages.push(board)
  }
  const allKeys = pages.flatMap((page) => page.shops.map((s) => s.key))
  assert.equal(new Set(allKeys.slice(0, 32)).size, 32)
  assert.equal(new Set(allKeys.slice(0, 36)).size, 36)
  assert.equal(new Set(allKeys.slice(-32)).size, 32)
  const stored = await prisma.dailyPickRecord.findUniqueOrThrow({ where: { date: initial.board.date } })
  assert.ok(!('reserve' in JSON.parse(stored.payload).board))
  assert.equal(JSON.parse(stored.board).reserve.length, 28)
  assert.equal(initial.amapEnabled, false)
  assert.deepEqual((await call('/business')).business, {})
  assert.deepEqual((await call('/explore')).shops, [])
  // 两个同时打开的页面共用一批请求，商户数据不会进入清单。
  const originalFetch = globalThis.fetch
  const requestedAt = []
  process.env.AMAP_WEB_KEY = 'local-test-only'
  try {
    globalThis.fetch = async (url, options) => {
      if (String(url).startsWith(origin)) return originalFetch(url, options)
      assert.equal(url.origin, 'https://restapi.amap.com')
      assert.equal(options.redirect, 'error')
      assert.equal(url.searchParams.get('key'), 'local-test-only')
      requestedAt.push(Date.now())
      const { name, area, countyName } = pages[1].shops[requestedAt.length - 1]
      return Response.json({ status: '1', pois: [{ ...poi, name, address: area.split('/')[0], adname: countyName }] })
    }
    const [one, two] = await Promise.all([call('/business?batch=1'), call('/business?batch=1')])
    assert.equal(requestedAt.length, 8, '并发请求只用一批额度')
    assert.ok(requestedAt.at(-1) - requestedAt[0] >= 2600, '同一批请求需错开')
    assert.deepEqual(one.business, two.business)
    assert.equal(one.batch, 1)
    assert.ok(Object.keys(one.business).length > 0)
    assert.ok(Object.keys(one.business).every((key) => pages[1].shops.some((s) => s.key === key)))
    assert.equal(JSON.stringify(one).includes('local-test-only'), false)
    assert.equal((await call()).board.shops.some((s) => s.business || s.rating), false)
    const visits = []
    const reserved = JSON.parse(stored.board).reserve[0]
    globalThis.fetch = async (url, options) => {
      if (String(url).startsWith(origin)) return originalFetch(url, options)
      visits.push(url)
      if (!url.searchParams.has('keywords')) return Response.json({ status: '1', pois: [] })
      const pois = [
        { ...candidate, id: 'B009999', name: reserved.name, address: reserved.area, adname: reserved.countyName },
        ...Array.from({ length: 6 }, (_, i) => ({
          ...candidate, id: 'B00900' + i, name: '测试' + i + '号餐馆', address: '样本路' + i + '号',
        })),
      ]
      return Response.json({ status: '1', pois })
    }
    const [first, second] = await Promise.all([call('/explore?batch=2'), call('/explore?batch=2')])
    assert.equal(visits.length, 2, '合并相同批次的高德请求')
    assert.ok(visits.every((url) => url.origin === 'https://restapi.amap.com' && url.searchParams.get('types') === '050000'
      && url.searchParams.get('city_limit') === 'true' && url.searchParams.get('key') === 'local-test-only'))
    assert.deepEqual(first.shops, second.shops)
    assert.equal(first.batch, 2)
    assert.equal(first.shops.length, 4)
    assert.ok(first.shops.every((s) => s.type === 'amap' && s.name !== reserved.name))
    assert.doesNotMatch(JSON.stringify(first), /test-phone|local-test-only/)
    const follow = await originalFetch(origin + '/explore?batch=2')
    assert.equal(follow.headers.get('cache-control'), 'private, no-store')
    assert.equal(visits.length, 4, '完成后不缓存地图结果')
    await call('/interest?batch=2', { key: first.shops[0].key, visitor: randomUUID() }, 409)
    assert.equal(await prisma.discovery.count(), 0)
    assert.doesNotMatch((await prisma.dailyPickRecord.findUniqueOrThrow({ where: { date: first.date } })).board, /B00900/)
  } finally {
    globalThis.fetch = originalFetch
    process.env.AMAP_WEB_KEY = ''
  }
  const key = initial.board.shops[7].key
  const visitor = randomUUID()
  const nextKey = pages[1].shops[0].key
  await call('/interest', { key: nextKey, visitor }, 409)
  await call('/interest?batch=-1', { key: nextKey, visitor }, 400)
  assert.equal((await call('/interest?batch=1', { key: nextKey, visitor })).count, 1)
  assert.equal((await call('?batch=1')).board.shops[0].trendCount, 1)
  await call('/interest', { key: 'unknown', visitor }, 409)
  await call('/interest', { key, visitor: 'invalid' }, 400)
  const clicks = await Promise.all([0, 1].map(() => call('/interest', { key, visitor })))
  assert.deepEqual(clicks.map((x) => x.count), [1, 1])
  for (let i = 2; i <= 3; i++) assert.equal((await call('/interest', { key, visitor: randomUUID() })).count, i)
  assert.equal((await call()).board.shops.find((x) => x.key === key).badge, '站内人气')
  assert.equal((await trendCounts(prisma, new Date(Date.now() + 7 * 86400000)))[key], undefined)
  assert.ok((await prisma.foodInterest.findMany()).every((x) => x.visitorHash !== visitor))
  await call('/leads', form, 201)
  await call('/leads', form, 409)
  const pending = await prisma.discovery.findFirstOrThrow()
  assert.equal(pending.status, 'pending')
  assert.ok(!(await call()).board.shops.some((x) => x.name === form.name))
  for (const status of ['passed', 'rejected']) {
    await prisma.discovery.update({ where: { id: pending.id }, data: { status, reviewedAt: new Date() } })
    await genPicks({ trigger: 'discovery' })
    assert.equal((await call()).board.shops.some((x) => x.name === form.name), status === 'passed')
    assert.equal((await call('?batch=2')).board.poolSize, status === 'passed' ? 37 : 36)
  }
  const archive = '<p>2024-09-24</p><p>乐水示例面馆：市中区测试路99号</p><p>乐水示例面馆（总店）：市中区测试路99号</p>' +
    '<p>测试烧烤：沙湾区测试街12号</p><p>01烧烤</p><p>示例小店：市中区东大街11号</p><p>示例火锅：其他市测试街88号</p>' +
    '<p>暂停营业烧麦：市中区测试街88号</p><p>示例串串：沙湾区测试街3号 电话13300000000</p>'
  const read = async (url) => {
    if (url === GUIDES[0]) return '<p>福禄美食地图</p><p>01</p><p>福禄示例烧烤</p><p>简介</p><p>📍推荐地址：福禄镇测试街15号</p>'
    if (url === GUIDES[2]) return '<p>2024-05-31</p><p>乐水示例面馆：市中区测试路99号</p>'
    return url === GUIDES[1] ? archive : ''
  }
  const current = leshanDay()
  const latest = DIRECTORY_INDEX + current.replaceAll('-', '').replace(/^(\d{4})/, '$1/') + '/9999.html'
  const link = (url) => '<a href="' + url + '" title="乐山美食指南">指南</a>'
  assert.deepEqual(guideLinks(link(latest) + link('https://example.org/guide') + link(latest), current), [latest])
  assert.deepEqual(parseDirectory(archive, 'https://example.org/guide'), [])
  assert.deepEqual(parseDirectory(archive.replace('2024-09-24', current), latest), [], '未明确美食主题的网页不能收录')
  const earlyMorning = { read, now: new Date(current + 'T05:15:00+08:00') }
  assert.equal(await seedDirectory(earlyMorning), undefined, '关闭自动发现时不初始化')
  process.env.DISCOVERY_AUTO = '1'
  const report = await seedDirectory(earlyMorning)
  assert.equal(report.ok, true)
  assert.equal(report.added, 3)
  assert.equal(report.duplicates, 3)
  assert.equal(await seedDirectory(earlyMorning), undefined, '重启不会重复初始化')
  process.env.DISCOVERY_AUTO = '0'
  assert.equal((await refreshDirectory({ db: prisma, read })).added, 0)
  assert.equal((await refreshDirectory({ db: prisma, read })).skipped, true)
  const expanded = (await call()).board
  assert.equal(expanded.poolSize, 39)
  assert.equal(expanded.directoryCount, 3)
  const expandedNames = new Set()
  for (let i = 0; i < 5; i++) {
    for (const item of (await call('?batch=' + i)).board.shops) {
      if (item.type !== 'directory') continue
      assert.equal(item.source, item.name === '福禄示例烧烤' ? GUIDES[0] : GUIDES[1])
      assert.equal(item.fresh, false)
      expandedNames.add(item.name)
    }
  }
  assert.deepEqual([...expandedNames].sort(), ['乐水示例面馆', '测试烧烤', '福禄示例烧烤'])
  await prisma.discovery.updateMany({ where: { status: 'listed', name: '测试烧烤' }, data: { status: 'rejected' } })
  assert.equal((await refreshDirectory({ db: prisma, read, trigger: 'admin' })).added, 0)
  await genPicks({ trigger: 'directory' })
  assert.equal((await call()).board.poolSize, 38)
  const offline = await refreshDirectory({ db: prisma, read: async () => { throw new Error('offline') }, trigger: 'admin' })
  assert.equal(offline.added, 0)
  assert.equal(offline.failed, 4)
  assert.ok(offline.sources.every((s) => s.failed))
  assert.equal((await call()).board.poolSize, 38)
  assert.equal((await prisma.discovery.count({ where: { status: 'rejected' } })), 2)
  // 模拟次日首页发布新名录，须能自己发现链接，保留人工撤下的决定。
  const tomorrow = new Date(Date.parse(current) + 86400000).toISOString().slice(0, 10)
  const newGuide = '<a href="' + new URL(latest).pathname + '"><b>美食地图</b></a>'
  const nextRead = async (url) => {
    if (url === DIRECTORY_INDEX) return newGuide + link('https://example.com/untrusted.html')
    if (url === latest) return '<p>美食地图 ' + current + '</p><p>测试烧烤：沙湾区测试街12号</p>' +
      '<p>林下示例火锅：井研县测试街2号</p><p>山中示例面馆：夹江县测试路3号</p>'
    assert.ok(GUIDES.includes(url))
    return read(url)
  }
  const nextDay = await refreshDirectory({ db: prisma, read: nextRead, today: tomorrow })
  assert.equal(nextDay.ok, true)
  assert.equal(nextDay.added, 2)
  assert.equal(await prisma.discovery.count({ where: { source: latest, status: 'listed' } }), 2)
  await genPicks({ trigger: 'directory' })
  assert.equal((await call()).board.poolSize, 40)
  assert.equal((await call()).board.directoryCount, 4)
  assert.equal(await prisma.discovery.count({ where: { status: 'rejected' } }), 2)
  console.log('通过：真实 HTTP + 独立 SQLite，分批换店、意向并发去重、过期、人气、审核上下架、名录自动扩充防重复、高德按批匹配及降级')
} finally {
  await new Promise((resolve) => server.close(resolve))
  await Promise.all([prisma.$disconnect(), discoveries.$disconnect()])
  unlinkSync(testDb)
  rmdirSync(dir)
}
