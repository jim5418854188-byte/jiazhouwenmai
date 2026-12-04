// 今日乐山清单回归：出处/配图标注/保底招牌/天天不重样
// 用法：node scripts/check-board.mjs
import assert from 'node:assert/strict'

// 用 bundle（与 server 同源）跑，避免 Node 静态 JSON import 差异
const m = await import('../server/src/jobs/daily-picks.bundled.mjs')

const seenSpot = new Set()
const seenShop = new Set()
const everyShop = new Set()

for (let i = 0; i < 14; i++) {
  const d = new Date(2026, 10, 20 + i, 12) // 11-20 → 12-03，跨月
  const b = m.dailyBoard(d)
  const label = b.date

  assert.match(label, /^\d{4}-\d{2}-\d{2}$/, `${label} 日期格式`)
  assert.equal(b.spots.length, 3, `${label} 打卡 3 处`)
  assert.equal(b.shops.length, 4, `${label} 小店 4 家`)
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
  const coreCats = ['钵钵鸡', '跷脚牛肉', '甜皮鸭', '豆腐脑', '烧麦', '冰粉', '蛋烘糕', '叶儿粑']
  assert.ok(b.shops.filter((s) => coreCats.some((k) => s.meta.includes(k))).length >= 2, `${label} 含 2 家招牌`)
  // 区县尽量分散
  assert.ok(new Set(b.spots.map((s) => s.county)).size >= 2, `${label} 打卡地跨区县`)
}

assert.ok(seenSpot.size >= 8, `14 天覆盖 ${seenSpot.size} 个打卡地，应 ≥8`)
assert.ok(seenShop.size >= 12, `14 天覆盖 ${seenShop.size} 家小店，应 ≥12`)
assert.ok(everyShop.size >= 20, `候选池 ${everyShop.size} 家店，应 ≥20`)

// 确定性：同一天两次结果一致
const a = m.dailyBoard(new Date(2026, 11, 3, 8))
const b = m.dailyBoard(new Date(2026, 11, 3, 21))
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
  const d = new Date(2026, 11, 4 + i, 12)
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
assert.ok(injected >= 1, `14 天里新发现至少露出 1 次（实际 ${injected} 次）`)

// 同一家店不能既在静态池又在发现池里重复占位
const dupBoard = m.dailyBoard(new Date(2026, 11, 4, 12), {
  discovered: [{ ...fakeDiscovery[0], name: '叶婆婆钵钵鸡（总店）', area: '东大街 41 号' }],
})
assert.equal(dupBoard.shops.filter((s) => s.name === '叶婆婆钵钵鸡（总店）').length, 1, '重复店只出现一次')

console.log(`结果：14 天 × 6 项断言全过 · 覆盖 ${seenSpot.size} 打卡地 / ${seenShop.size} 店 · 新发现注入 ${injected} 天 · 确定性 ✓`)
