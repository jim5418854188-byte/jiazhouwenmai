// ============================================================
// 把 src/utils/dailyPicks.js + dailyBoard.js（含 hours/season 与全部 JSON 数据）
// 打包成自包含 ESM bundle，供 server 的每日任务直接 import。
// 数据或算法改动后重跑：node scripts/sync-server-daily.mjs
// （gen-spot-meta.mjs 末尾会自动调用，改营业/花季数据不用手动跑）
// ============================================================
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const OUT = path.join(ROOT, 'server/src/jobs/daily-picks.bundled.mjs')
const ENTRY = path.join(ROOT, 'scripts/.daily-bundle-entry.mjs')

// 聚合入口：把两个算法导出到同一个 bundle
fs.writeFileSync(ENTRY, [
  "export { dailyPicks, tomorrowHint } from '../src/utils/dailyPicks.js'",
  "export { DAILY_SHOPS, dailyBoard, boardBatch, tomorrowBoardHint, restaurantCounties, illustration } from '../src/utils/dailyBoard.js'",
  "export { adcodeMap } from '../src/data/leshanRegions.js'",
  '',
].join('\n'))

try {
  execFileSync('npx', [
    'esbuild',
    ENTRY,
    '--bundle', '--format=esm', '--platform=node',
    `--outfile=${OUT}`,
    '--log-level=error',
  ], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' })

  // 顶部加说明头，避免手改
  const code = fs.readFileSync(OUT, 'utf8')
  fs.writeFileSync(OUT, `// ⚠️ 自动生成（node scripts/sync-server-daily.mjs），勿手改。\n// 数据或算法更新后重跑该脚本。来源：src/utils/dailyPicks.js + dailyBoard.js\n${code}`)
  console.log('daily bundle →', path.relative(ROOT, OUT), `(${(fs.statSync(OUT).size / 1024).toFixed(1)} KiB)`)
} finally {
  try { fs.unlinkSync(ENTRY) } catch { /* 临时文件清理失败不影响构建 */ }
}
