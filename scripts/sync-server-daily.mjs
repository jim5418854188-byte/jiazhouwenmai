// ============================================================
// 把 src/utils/dailyPicks.js（含 hours/season 与全部 JSON 数据）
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

execFileSync('npx', [
  'esbuild',
  'src/utils/dailyPicks.js',
  '--bundle', '--format=esm', '--platform=node',
  `--outfile=${OUT}`,
  '--log-level=error',
], { cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32' })

// 顶部加说明头，避免手改
const code = fs.readFileSync(OUT, 'utf8')
fs.writeFileSync(OUT, `// ⚠️ 自动生成（node scripts/sync-server-daily.mjs），勿手改。\n// 数据或算法更新后重跑该脚本。来源：src/utils/dailyPicks.js\n${code}`)
console.log('dailyPicks bundle →', path.relative(ROOT, OUT), `(${(fs.statSync(OUT).size / 1024).toFixed(1)} KiB)`)
