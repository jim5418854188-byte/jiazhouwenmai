import { ensureToday } from './jobs/daily.mjs'
import { boardBatch } from './jobs/daily-picks.bundled.mjs'
import { boardWithDiscoveries } from './jobs/discover.mjs'
import { exploreRestaurants } from './food-explore.mjs'
import {
  foodLead, leshanDay, validDay, limiter, amapEnabled, lookupBusiness,
  trendCounts, recordInterest, validVisitor,
} from './food.mjs'

function readBatch(req, res, next) {
  const value = req.query.batch ?? '0'
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,5})$/.test(value)) {
    return res.status(400).json({ error: '清单批次无效' })
  }
  res.locals.batch = Number(value)
  next()
}

async function currentBoard(batch, prisma) {
  const [record, counts] = await Promise.all([ensureToday(), prisma && trendCounts(prisma)])
  const board = boardBatch(JSON.parse(record.board), batch, counts)
  return { board, updatedAt: record.updatedAt, generatedBy: record.generatedBy }
}

// 共用尚未完成的请求。最后一个页面离开这批时，取消正在排队的高德调用。
function sharedQuery(pending, id, res, run) {
  if (res.destroyed) throw new Error('客户端已断开')
  let entry = pending.get(id)
  if (!entry) {
    const controller = new AbortController()
    entry = { controller, clients: 0 }
    entry.promise = run(controller.signal).finally(() => {
      if (pending.get(id) === entry) pending.delete(id)
    })
    pending.set(id, entry)
  }
  entry.clients++
  res.once('close', () => {
    if (--entry.clients === 0 && pending.get(id) === entry) {
      pending.delete(id)
      entry.controller.abort()
    }
  })
  return entry.promise
}

export function mountFoodBoard(app, prisma) {
  app.get('/api/daily-board', readBatch, async (req, res) => {
    res.set('Cache-Control', 'no-store')
    try {
      const date = req.query.date ?? leshanDay()
      const { batch } = res.locals
      if (!validDay(date)) return res.status(400).json({ error: '日期格式无效' })
      if (date !== leshanDay()) {
        return res.json({ source: 'server-live', board: await boardWithDiscoveries(date, { batch }), amapEnabled: false })
      }
      const result = await currentBoard(batch, prisma)
      res.json({ source: 'cloud', ...result, amapEnabled: amapEnabled() })
    } catch (err) {
      console.error('[daily-board]', err.message)
      res.status(503).json({ error: '今日清单暂不可用' })
    }
  })

  app.post('/api/daily-board/interest', readBatch, limiter(40, 60_000, 900), async (req, res) => {
    const { key, visitor } = req.body || {}
    if (typeof key !== 'string' || !validVisitor(visitor)) return res.status(400).json({ error: '意向信息无效' })
    try {
      const { board } = await currentBoard(res.locals.batch)
      if (!board.shops.some((s) => s.key === key)) return res.status(409).json({ error: '今日清单已更新，请刷新' })
      const count = await recordInterest(prisma, key, visitor)
      res.json({ ok: true, count })
    } catch (err) {
      console.error('[food-interest]', err.message)
      res.status(503).json({ error: '暂时无法记录想吃' })
    }
  })

  // 多个页面同时请求同一批店时复用正在进行的查询，完成后立即释放。
  const searches = new Map()
  app.get('/api/daily-board/explore', readBatch, limiter(12, 60_000, 60), async (_req, res) => {
    res.set('Cache-Control', 'private, no-store')
    const { batch } = res.locals
    if (!amapEnabled()) return res.json({ date: leshanDay(), batch, shops: [], queriedAt: null })
    try {
      const record = await ensureToday()
      const { date, shops, reserve = [] } = JSON.parse(record.board)
      const id = [date, +record.updatedAt, batch].join(':')
      const extra = await sharedQuery(searches, id, res, async (signal) => {
        const hidden = await prisma.discovery.findMany({
          where: { kind: '吃', status: { in: ['rejected', 'pending'] } },
          select: { name: true, county: true, area: true, category: true },
        })
        const known = [...shops, ...reserve, ...hidden]
        return exploreRestaurants({ date, batch, known, signal }, process.env.AMAP_WEB_KEY.trim())
      })
      res.json({ date, batch, shops: extra, queriedAt: new Date() })
    } catch {
      res.status(503).json({ error: '暂时无法查找更多餐厅' })
    }
  })

  const queries = new Map()
  app.get('/api/daily-board/business', readBatch, limiter(12, 60_000, 60), async (_req, res) => {
    res.set('Cache-Control', 'private, no-store')
    if (!amapEnabled()) return res.json({ date: leshanDay(), business: {}, queriedAt: null })
    try {
      const { board } = await currentBoard(res.locals.batch)
      const batch = JSON.stringify([board.date, ...board.shops.map((shop) => shop.key)])
      const business = await sharedQuery(queries, batch, res, (signal) =>
        lookupBusiness(board.shops, process.env.AMAP_WEB_KEY.trim(), undefined, signal))
      res.json({ date: board.date, batch: board.batch, business, queriedAt: new Date() })
    } catch {
      res.status(503).json({ error: '暂时无法查询店铺信息' })
    }
  })

  app.post('/api/daily-board/leads', limiter(6, 600_000, 120), async (req, res) => {
    const { data, error } = foodLead(req.body)
    if (error) return res.status(400).json({ error })
    try {
      await prisma.discovery.create({ data })
      res.status(201).json({ ok: true, status: 'pending' })
    } catch (err) {
      if (err.code === 'P2002') return res.status(409).json({ error: '已有这家店的线索，无需重复提交' })
      res.status(503).json({ error: '暂时无法提交线索' })
    }
  })
}
