// 不改系统时间、不请求外部接口，模拟跨日、切回标签页和网络恢复。
import assert from 'node:assert/strict'
import { mock } from 'node:test'
import { boardDate, initialBatch, nextBatch, rememberBatch, watchBoard, watchBusiness } from '../src/utils/boardRefresh.js'

const minute = 60_000
const start = Date.parse('2026-12-31T23:54:00+08:00')
mock.timers.enable({ apis: ['Date', 'setTimeout'], now: start })
globalThis.document = new EventTarget()
globalThis.window = new EventTarget()
const calls = []
const watcher = watchBoard((event) => calls.push(event))
try {
  const now = boardDate()
  const shown = { date: now, batch: 2 }
  assert.equal(nextBatch(shown, now, 'manual', true), 3, '手动换一批')
  assert.equal(nextBatch(shown, now, 'auto', false), 3, '自动换一批')
  assert.equal(nextBatch(shown, now, 'auto', true), 2, '浏览卡片时不跳动')
  assert.equal(nextBatch(shown, now, 'resume', false), 2)
  assert.equal(nextBatch(shown, '2027-01-01', 'auto', false), 0, '跨日回首批')
  let saved = null
  globalThis.sessionStorage = { setItem: (_, value) => { saved = value }, getItem: () => saved }
  assert.equal(initialBatch(now), 0)
  rememberBatch(shown)
  assert.equal(initialBatch(now), 2, '返回详情时保留批次')
  saved = JSON.stringify({ ...shown, page: -1 })
  assert.equal(initialBatch(now), 3, '重新加载继续换店')
  assert.equal(initialBatch('2027-01-01'), 0)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].date, '2026-12-31')
  mock.timers.tick(minute - 1)
  assert.equal(calls.length, 1)
  mock.timers.tick(51)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].reason, 'auto')
  assert.ok(calls[0].signal.aborted)
  watcher.refresh()
  assert.equal(calls.at(-1).reason, 'manual')
  assert.ok(calls[1].signal.aborted)
  mock.timers.tick(5 * minute)
  assert.equal(calls.length, 4)
  assert.equal(calls.at(-1).date, '2027-01-01')
  assert.equal(calls.at(-1).reason, 'auto')

  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  assert.ok(calls.at(-1).signal.aborted)
  window.dispatchEvent(new Event('online'))
  mock.timers.tick(86_400_000)
  assert.equal(calls.length, 4, '后台暂停')
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(calls.length, 5)
  assert.equal(calls.at(-1).date, '2027-01-02')
  window.dispatchEvent(new Event('online'))
  assert.equal(calls.length, 6)
  assert.equal(calls.at(-1).reason, 'resume')
  watcher.stop()
  mock.timers.tick(10 * minute)
  window.dispatchEvent(new Event('online'))
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(calls.length, 6, '页面卸载后应清理定时器和监听')
  assert.ok(calls.at(-1).signal.aborted)
  const queries = []
  let intersect, disconnected = false
  window.IntersectionObserver = class {
    constructor(callback) { intersect = (isIntersecting) => callback([{ isIntersecting }]) }
    observe() {}
    disconnect() { disconnected = true }
  }
  const stop = watchBusiness({}, boardDate(), (signal) => queries.push(signal))
  mock.timers.tick(19 * minute)
  assert.equal(queries.length, 0, '列表未进入视野不查商户')
  intersect(true)
  mock.timers.tick(500)
  intersect(false)
  mock.timers.tick(300)
  assert.equal(queries.length, 0, '快速翻过不占用高德配额')
  intersect(true)
  mock.timers.tick(650)
  mock.timers.tick(2 * minute)
  intersect(false)
  intersect(true)
  assert.equal(queries.length, 1, '跨整点和滚动不重复查询')
  mock.timers.tick(28 * minute)
  assert.equal(queries.length, 2, '从首次查询起满 30 分钟再查')
  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  mock.timers.tick(40 * minute)
  assert.equal(queries.length, 2)
  document.hidden = false
  document.dispatchEvent(new Event('visibilitychange'))
  mock.timers.tick(650)
  assert.equal(queries.length, 3, '回到页面补查过期数据')
  intersect(false)
  mock.timers.tick(40 * minute)
  assert.equal(queries.length, 3, '已滚出视野不查商户')
  intersect(true)
  mock.timers.tick(650)
  assert.equal(queries.length, 4)
  mock.timers.tick(86_400_000)
  assert.equal(queries.length, 4, '不为旧日期发起查询')
  stop()
  assert.ok(queries.at(-1).aborted && disconnected)
  console.log('通过：5 分钟同步、手动刷新、跨年零点、隐藏暂停、切回与联网、请求取消和高德按需刷新')
} finally {
  watcher.stop()
  mock.timers.reset()
  delete globalThis.document
  delete globalThis.window
  delete globalThis.sessionStorage
}
