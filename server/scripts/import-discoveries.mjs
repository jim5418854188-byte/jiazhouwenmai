/**
 * 服务器端增量导入「智能体新发现」（幂等，不删不改线上已有用户数据）。
 * 用法：node scripts/import-discoveries.mjs <discoveries.json>
 * 依赖：prisma db push 已建好 Discovery 表。按 fingerprint 去重：
 *   线上没有 → 插入；线上已有 → 保留线上状态（管理员在服务器上的审核结果优先）。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { PrismaClient } from '@prisma/client'
import '../src/load-env.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const file = process.argv[2]
if (!file) {
  console.error('用法：node scripts/import-discoveries.mjs <discoveries.json>')
  process.exit(1)
}
const payload = JSON.parse(fs.readFileSync(file, 'utf8'))
const rows = Array.isArray(payload.rows) ? payload.rows : []
if (!rows.length) {
  console.log('无数据可导入')
  process.exit(0)
}

const prisma = new PrismaClient()
let inserted = 0
let skipped = 0
let errors = 0
for (const r of rows) {
  try {
    const exists = await prisma.discovery.findUnique({ where: { fingerprint: r.fingerprint } })
    if (exists) { skipped++; continue }
    const data = { ...r }
    delete data.discoveredAt
    delete data.reviewedAt
    if (r.discoveredAt) data.discoveredAt = new Date(r.discoveredAt)
    if (r.reviewedAt) data.reviewedAt = new Date(r.reviewedAt)
    await prisma.discovery.create({ data })
    inserted++
  } catch (e) {
    errors++
    console.error('导入失败:', r.name, e.message.split('\n')[0])
  }
}
const byStatus = await prisma.discovery.groupBy({ by: ['status'], _count: { _all: true } })
console.log(`导入完成：新增 ${inserted}，已存在跳过 ${skipped}，失败 ${errors}`)
console.log('线上状态分布:', JSON.stringify(byStatus))
await prisma.$disconnect()
process.exit(errors ? 1 : 0)
