// 今日乐山清单回归：出处/配图标注/保底招牌/天天不重样
// 用法：node scripts/check-board.mjs
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const coreCats = ['钵钵鸡', '跷脚牛肉', '甜皮鸭', '豆腐脑', '烧麦', '冰粉', '蛋烘糕', '叶儿粑']

// 用 bundle（与 server 同源）跑，避免 Node 静态 JSON import 差异
const m = await import('../server/src/jobs/daily-picks.bundled.mjs')

const seenSpot = new Set()
const seenShop = new Set()
const everyShop = new Set()

for (let i = 0; i < 14; i++) {
  const d = new Date(Date.UTC(2026, 10, 20 + i, 4)) // 11-20 → 12-03，跨月
  const b = m.dailyBoard(d)
  const label = b.date

  assert.match(label, /^\d{4}-\d{2}-\d{2}$/, `${label} 日期格式`)
  assert.equal(b.spots.length, 3, `${label} 打卡 3 处`)
  assert.equal(b.shops.length, 8, `${label} 小店 8 家`)
  for (const c of b.checks) assert.equal(c.ok, true, `${label} 自检「${c.label}」`)

  // 出处与配图
  for (const x of [...b.spots, ...b.shops]) {
    assert.ok(/^https?:\/\//.test(x.source), `${label} ${x.name} 出处为链接`)
    assert.ok(x.image && x.image.startsWith('/images/'), `${label} ${x.name} 有配图`)
    assert.ok(x.href && x.href.startsWith('/spot/'), `${label} ${x.name} 有详情链接`)
  }
  // 店配图必须标明示意
  for (const s of b.shops) {
    assert.match(s.imageNote, /示意|非该店实拍/, `${label} ${s.name} 配图标注`)
    everyShop.add(s.id)
  }
  // 打卡地必须有真实配图（来自 scenic），不能是品类示意
  for (const s of b.spots) {
    assert.equal(s.type, 'scenic', `${label} ${s.name} 是真实景区`)
    seenSpot.add(s.id)
  }
  b.shops.forEach((s) => seenShop.add(s.id))

  // 保底：至少 1 个核心景区 + 2 家招牌店
  const coreSpots = new Set(['leshan-buddha', 'emeishan', 'suji', 'dongfang', 'lvxin', 'shuifo', 'wumu-bowuguan'])
  assert.ok(b.spots.some((s) => coreSpots.has(s.id)), `${label} 含核心景区`)
  assert.ok(b.shops.filter((s) => coreCats.some((k) => s.meta.includes(k))).length >= 2, `${label} 含 2 家招牌`)
  // 区县尽量分散
  assert.ok(new Set(b.spots.map((s) => s.county)).size >= 2, `${label} 打卡地跨区县`)
}

assert.ok(seenSpot.size >= 8, `14 天覆盖 ${seenSpot.size} 个打卡地，应 ≥8`)
assert.ok(seenShop.size >= 12, `14 天覆盖 ${seenShop.size} 家小店，应 ≥12`)
assert.ok(everyShop.size >= 20, `候选池 ${everyShop.size} 家店，应 ≥20`)

// 确定性：同一天两次结果一致
const a = m.dailyBoard(new Date('2026-12-03T08:00:00+08:00'))
const b = m.dailyBoard(new Date('2026-12-03T21:00:00+08:00'))
assert.deepEqual(a, b, '同一天早晚结果一致')

// 智能体新发现注入：审核通过的条目要能进池、打 fresh 标、外链原文、且不重复
const fakeDiscovery = [{
  key: 'discovery:test-1', id: 'test-1', name: '测试新店（原文核实）',
  kind: '吃', county: 'shizhong', area: '市中区测试路 1 号', category: '钵钵鸡',
  desc: '原文事实', source: 'https://www.leshan.cn/test.html', sourceName: '乐山新闻网',
  discoveredAt: '2026-12-04T08:00:00.000Z', publishedAt: '2026-12-03',
}]
let injected = 0
for (let i = 0; i < 14; i++) {
  const d = new Date(Date.UTC(2026, 11, 4 + i, 4))
  const b = m.dailyBoard(d, { discovered: fakeDiscovery })
  const hits = b.shops.filter((s) => s.fresh)
  if (hits.length) {
    injected++
    for (const s of hits) {
      assert.equal(s.type, 'discovery', '新发现标记为 discovery')
      assert.equal(s.href, 'https://www.leshan.cn/test.html', '新发现外链原文出处')
      assert.match(s.imageNote, /示意|非该店实拍/, '新发现配图仍是示意')
      assert.ok(s.publishedAt, '新发现带原文发布日期')
    }
    assert.equal(b.freshCount, 1, 'freshCount 反映入池数量')
  }
  for (const c of b.checks) assert.equal(c.ok, true, `注入后自检「${c.label}」`)
}
assert.equal(injected, 7, '近七天标为新收录，之后保留在普通候选池')

// 同一家店不能既在静态池又在发现池里重复占位
const dupBoard = m.dailyBoard('2026-12-04', {
  discovered: [{ ...fakeDiscovery[0], name: '叶婆婆钵钵鸡（总店）', area: '东大街 41 号' }],
})
assert.equal(dupBoard.shops.filter((s) => s.name === '叶婆婆钵钵鸡（总店）').length, 1, '重复店只出现一次')

console.log(`14 天清单通过，覆盖 ${seenSpot.size} 个打卡地、${seenShop.size} 家店，新发现标注 ${injected} 天`)

// 2026 全年 + 前后各 6 天，覆盖每个跨月、跨年边界。没有历史记录时也应均匀轮换。
const usage = new Map()
const history = []
const eligible = new Map(JSON.parse(readFileSync(new URL('../src/data/plan-spots.json', import.meta.url), 'utf8'))
  .filter((x) => x.kind === '吃' && ['official', 'media'].includes(x.tier))
  .map((x) => [x.id, x]))
const isoDay = (base, i) => new Date(Date.parse(base) + i * 86400000).toISOString().slice(0, 10)
for (let i = -6; i < 365 + 6; i++) {
  const date = isoDay('2026-01-01', i)
  const { shops } = m.dailyBoard(date)
  assert.equal(shops.length, 8, `${date} 每日八家`)
  assert.equal(new Set(shops.map((s) => s.key)).size, 8, `${date} 八家店不重复`)
  assert.ok(new Set(shops.map((s) => s.meta)).size >= 7, `${date} 品类分散`)
  assert.equal(new Set(shops.map((s) => s.badge)).size, 8, `${date} 标签分散`)
  for (const group of [shops.slice(0, 4), shops.slice(4)]) {
    assert.equal(new Set(group.map((s) => s.meta)).size, 4, `${date} 每组不同品类`)
    assert.ok(group.filter((s) => coreCats.includes(s.meta)).length >= 2, `${date} 每组含两家招牌`)
  }
  for (const s of shops) {
    const src = eligible.get(s.id)
    assert.ok(src, `排除非吃类、未经核实的店 ${s.name}`)
    assert.ok(!history.slice(0, 3).flat().includes(s.key), `${date} 四天内重复 ${s.name}`)
    if (shops.indexOf(s) < 4) {
      assert.ok(history.every((day) => !day.slice(0, 4).includes(s.key)), `${date} 首组七天内重复 ${s.name}`)
    }
    assert.ok(s.reason && s.badge && !s.fresh && !s.imageAdopted)
    assert.equal(s.trendCount, 0)
    assert.notEqual(s.badge, '站内人气')
    assert.ok(!s.dish || (src.name + src.desc).includes(s.dish), `菜名可溯源 ${s.name}`)
    assert.ok(existsSync(new URL('../public' + s.image, import.meta.url)), `图片存在 ${s.image}`)
    if (i >= 0 && i < 365) usage.set(s.key, (usage.get(s.key) || 0) + 1)
  }
  history.unshift(shops.map((s) => s.key))
  history.length = Math.min(6, history.length)
}
assert.equal(usage.size, eligible.size)
assert.ok(Math.max(...usage.values()) - Math.min(...usage.values()) <= 1, '同年各店展示次数之差不超过一次')

// 日期按乐山时间切换。日期字符串不应因服务器时区变化而漂移。
assert.equal(m.dailyBoard(new Date('2026-12-31T15:59:59.999Z')).date, '2026-12-31')
assert.deepEqual(m.dailyBoard('2026-12-31T16:00:00Z'), m.dailyBoard('2027-01-01'))
assert.deepEqual(m.dailyBoard('2027-01-01T00:00:00+08:00'), m.dailyBoard('2027-01-01'))

// 用审核日判定近七天，原文时间另作 180 天有效期检查。无真实品类图仍可入选。
const date = '2026-12-24'
const lead = {
  ...fakeDiscovery[0], status: 'passed', category: '庭院餐', reviewedAt: '2026-12-17T16:00:00Z',
  imageUrl: 'https://www.leshan.cn/test.jpg', imageNote: '管理员已看图核对采纳',
}
const withLead = (overrides = {}) => m.dailyBoard(date, { discovered: [{ ...lead, ...overrides }] })
const candidate = withLead().shops.find((s) => s.fresh)
assert.equal(candidate.badge, '本周新收录')
assert.equal(candidate.image, '/images/food-placeholder.svg')
assert.equal(candidate.imageAdopted, false)
assert.equal(candidate.dish, '')
assert.equal(candidate.hours, '')
assert.equal(candidate.reviewedAt, lead.reviewedAt)
assert.equal(candidate.discoveredAt, lead.discoveredAt)
assert.equal(withLead({ reviewedAt: '2026-12-17T15:59:59Z' }).freshCount, 0)
const photo = withLead({ imageApproved: true })
assert.ok(photo.checks.every((c) => c.ok))
assert.equal(photo.shops.find((s) => s.imageAdopted).image, lead.imageUrl)
for (const bad of [
  { kind: '买' }, { kind: '拍' }, { kind: '逛' }, { status: 'pending' }, { status: 'rejected' },
  { name: '' }, { area: '' }, { source: '' }, { source: 'javascript:void(0)' },
  { reviewedAt: '2026-12-25' }, { discoveredAt: '2026-12-25' }, { publishedAt: '2026-12-25' },
  { publishedAt: isoDay(date, -180) }, { publishedAt: '', discoveredAt: isoDay(date, -180) },
  { reviewedAt: '', discoveredAt: '' }, { reviewedAt: '无效日期' },
]) assert.deepEqual(withLead(bad), m.dailyBoard(date), `拒绝无效发现 ${JSON.stringify(bad)}`)

// 多篇报道重复、标点和空格变体，合并为一个站内档案。旧标识仍能用于去重。
const local = { ...lead, name: '叶婆婆钵钵鸡(总店)', area: '东大街41号' }
const latest = { ...local, id: 'new-id', source: 'https://www.leshan.cn/latest.html', reviewedAt: date }
const merged = m.dailyBoard(date, { discovered: [local, latest] })
assert.equal(merged.freshCount, 1)
const mergedShop = merged.shops.find((s) => s.fresh)
assert.equal(mergedShop.key, 'planSpot:ps-yepopo')
assert.equal(mergedShop.href, '/spot/planSpot/ps-yepopo')
assert.equal(mergedShop.source, latest.source)
const skipped = m.dailyBoard(date, { discovered: [local, latest], recent: [[local.key]] })
assert.ok(!skipped.shops.some((s) => s.key === mergedShop.key))

// 实际站内意向达到门槛才进入人气位，真实曝光历史优先于人气和新收录。
const hotKey = 'planSpot:ps-youji'
const hot = (count) => m.dailyBoard(date, { trends: { [hotKey]: count } })
for (const count of [2, -1, Infinity, '9']) {
  assert.ok(!hot(count).shops.some((s) => s.badge === '站内人气'))
}
const first = hot(3).shops.find((s) => s.badge === '站内人气')
assert.equal(first.key, hotKey)
assert.equal(first.trendCount, 3)
const recent = []
for (let i = 0; i < 45; i++) {
  const current = isoDay(date, i)
  const extra = { trends: { [hotKey]: 8, 'planSpot:ps-lijia': 4 }, discovered: [lead], recent }
  const board = m.dailyBoard(current, extra)
  assert.deepEqual(board, m.dailyBoard(current, extra))
  assert.equal(board.shops.length, 8)
  if (i === 0) {
    assert.equal(board.shops[0].key, hotKey)
    assert.ok(board.shops.some((s) => s.fresh))
  }
  assert.equal(new Set(board.shops.map((s) => s.key)).size, 8)
  assert.ok(board.shops.every((s) => !recent.slice(0, 3).flat().includes(s.key)), `${current} 避开最近三天曝光`)
  assert.ok(board.shops.filter((s) => coreCats.includes(s.meta)).length >= 2)
  recent.unshift(board.shops.map((s) => s.key))
  recent.length = Math.min(6, recent.length)
}

console.log(`静态清单全年 ${usage.size} 店，各展示 ${Math.min(...usage.values())}–${Math.max(...usage.values())} 次，连续 4 天不重复，首组连续 7 天不重复`)
console.log('跨年、时区、审核时效、配图、同店合并、人气门槛及 45 天动态避重均通过')

// 同日换批与每日首批分别验证。覆盖 36 家、含已审核新店的 37 家和完整批数的 40 家。
for (const count of [0, 1, 4]) {
  const discovered = Array.from({ length: count }, (_, i) => ({
    ...lead, id: 'fresh-' + i, name: '新店' + i, area: '测试路' + i + '号',
  }))
  const snapshot = m.dailyBoard(date, { discovered, keepReserve: true })
  const seen = []
  let previousTypes = new Set()
  for (let batch = 0; batch < 40; batch++) {
    const page = m.boardBatch(snapshot, batch)
    assert.deepEqual(page, m.dailyBoard(date, { discovered, batch }), '服务端、离线换批应一致')
    assert.equal(page.poolSize, 36 + count)
    assert.ok(!('reserve' in page))
    assert.ok(page.checks.every((item) => item.ok))
    assert.equal(page.shops.length, 8)
    const left = page.poolSize - (batch * 8) % page.poolSize
    if (page.shops.slice(0, left).some((shop) => !previousTypes.has(shop.meta))) {
      assert.ok(!previousTypes.has(page.shops[0].meta), '上一批没有的口味应排在前面')
    }
    previousTypes = new Set(page.shops.map((shop) => shop.meta))
    const keys = page.shops.map((s) => s.key)
    assert.ok(keys.every((key) => !seen.slice(-24).includes(key)), '连续 4 批不应重复')
    seen.push(...keys)
  }
  for (let pos = 0; pos + 36 + count <= seen.length; pos += 36 + count) {
    assert.equal(new Set(seen.slice(pos, pos + 36 + count)).size, 36 + count, '每轮覆盖全部店铺')
  }
}
console.log('通过：36、37、40 家店连续切换 40 批，每轮覆盖全库，连续 4 批不重复')

const directory = Array.from({ length: 116 }, (_, i) => ({
  id: 'guide-' + i, name: '名录示例店' + i, county: 'shizhong', area: '示例路' + i + '号',
  category: coreCats[i % coreCats.length], status: 'listed', kind: '吃', publishedAt: '2024-09-24',
  sourceName: '恒旅网', source: 'https://www.henglvwang.cn/information/zuixinyaowen/2024/0924/4840.html',
}))
const expanded = m.dailyBoard('2026-12-24', { directory, keepReserve: true })
assert.equal(expanded.directoryCount, 116)
for (let round = 0; round < 3; round++) {
  const all = Array.from({ length: 19 }, (_, i) => m.boardBatch(expanded, round * 19 + i)).flatMap((b) => b.shops)
  assert.equal(new Set(all.map((s) => s.key)).size, 152)
  assert.equal(all.filter((s) => s.type === 'directory' && !s.fresh).length, 116)
}
console.log('通过：扩充到 152 家后，连续三轮各 19 批完整覆盖，旧名录不标新店')
