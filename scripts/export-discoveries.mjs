/**
 * 导出「智能体新发现」表为纯数据 JSON，供部署到服务器时增量导入。
 * 用法：node scripts/export-discoveries.mjs <输出路径>
 * 只导出事实字段，不含任何密钥；线上用 server/scripts/import-discoveries.mjs 幂等导入。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const discoverUrl = pathToFileURL(path.join(__dirname, '../server/src/jobs/discover.mjs')).href
const { prisma } = await import(discoverUrl)

const out = process.argv[2]
if (!out) {
  console.error('用法：node scripts/export-discoveries.mjs <输出路径>')
  process.exit(1)
}

const rows = await prisma.discovery.findMany({ orderBy: [{ status: 'asc' }, { discoveredAt: 'asc' }] })
const data = rows.map((r) => ({
  fingerprint: r.fingerprint,
  name: r.name,
  area: r.area,
  category: r.category,
  desc: r.desc,
  kind: r.kind,
  county: r.county,
  source: r.source,
  sourceName: r.sourceName,
  publishedAt: r.publishedAt,
  discoveredAt: r.discoveredAt?.toISOString?.() || r.discoveredAt,
  status: r.status,
  reviewNote: r.reviewNote,
  reviewedAt: r.reviewedAt?.toISOString?.() || r.reviewedAt,
  reviewerId: r.reviewerId,
  imageUrl: r.imageUrl,
  imageAlt: r.imageAlt,
  imageFrom: r.imageFrom,
  imageNote: r.imageNote,
}))

fs.mkdirSync(path.dirname(out), { recursive: true })
fs.writeFileSync(out, JSON.stringify({ exportedAt: new Date().toISOString(), count: data.length, rows: data }, null, 2))
console.log(`已导出 ${data.length} 条 → ${out}`)
console.log('状态分布:', JSON.stringify(rows.reduce((m, r) => { m[r.status] = (m[r.status] || 0) + 1; return m }, {})))
process.exit(0)
