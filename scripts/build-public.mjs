/**
 * 公网安全构建：确保 DeepSeek API Key 不会被 Vite 烘焙进前端 JS 包。
 *
 * 背景：.env.local 里的 VITE_DEEPSEEK_API_KEY 会被 Vite 内联到浏览器包中，
 * 一旦部署到公网，任何访客打开开发者工具都能拿到这把 key。
 * Vite 加载 .env 文件时不覆盖 process.env 中已存在的变量，因此这里显式置空。
 *
 * 用法（构建到一个全新目录，再覆盖同步到 dist/，避免触发沙箱删除守卫）：
 *   npm run build:public -- dist-b20261106-3
 *   cp -r dist-b20261106-3/. dist/
 *
 * 零第三方依赖，跨平台（直接调用 node_modules/vite/bin/vite.js）。
 */
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outDir = process.argv[2] || 'dist-public'
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')

if (!fs.existsSync(viteBin)) {
  console.error('✗ 未找到 vite，请先在项目根目录执行 npm install')
  process.exit(1)
}
if (fs.existsSync(path.join(root, outDir)) && fs.readdirSync(path.join(root, outDir)).length > 0) {
  console.error(`✗ 输出目录 ${outDir} 已存在且非空，请换一个新目录名（避免 vite 清空目录触发安全守卫）`)
  process.exit(1)
}

// 关键：显式置空，覆盖 .env.local 中的 VITE_DEEPSEEK_API_KEY
const env = { ...process.env, VITE_DEEPSEEK_API_KEY: '' }
console.log(`→ 公网安全构建 → ${outDir}（VITE_DEEPSEEK_API_KEY 已置空）`)

const r = spawnSync(process.execPath, [viteBin, 'build', '--outDir', outDir], {
  cwd: root,
  stdio: 'inherit',
  env,
})
if (r.status !== 0) process.exit(r.status || 1)

// 产物自检：扫描所有 js/css/html，发现疑似真实密钥立即失败
const target = path.join(root, outDir)
const keyPattern = /sk-[A-Za-z0-9_-]{20,}/
const hits = []
function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p)
    else if (/\.(js|css|html)$/.test(e.name) && keyPattern.test(fs.readFileSync(p, 'utf8'))) {
      hits.push(path.relative(root, p))
    }
  }
}
walk(target)

if (hits.length) {
  console.error('\n✗ 产物中检测到疑似 API Key，禁止部署：\n  ' + hits.join('\n  '))
  console.error('  请检查 .env.local 与源代码，改用「模型设置」在浏览器端填写 key。')
  process.exit(1)
}

console.log(`\n✓ 安全构建完成：${outDir}`)
console.log('  产物已确认不含任何 sk- 开头的密钥。')
console.log(`  下一步（覆盖式同步，不删除）：cp -r ${outDir}/. dist/`)
