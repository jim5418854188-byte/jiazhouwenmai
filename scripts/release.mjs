/**
 * 嘉州文脉 · 干净发布目录生成器
 *
 * 解决的问题：项目反复用 `cp -r 新构建/. dist/` 覆盖同步，dist/ 里累积了
 * 几十个历史版本的 JS/CSS（含旧实现、旧硬编码地址、潜在旧密钥）。整包上传
 * 等于把历次源码一并公开，也白白增大部署体积。
 *
 * 本脚本产出「站点根目录」，只包含本次构建真正需要的文件：
 *   index.html / favicon / icons.svg / assets/(本次 JS+CSS) / images/(正式图片)
 * 绝不复制：历史 chunk、*_test_clean 等测试图、源码、.env、seed.js、.db、.map。
 *
 * 用法（不删除任何文件：目标目录必须不存在或为空）：
 *   npm run release
 *   node scripts/release.mjs release-20261106
 *   node scripts/release.mjs release-20261106 dist-b20261106-visitor   # 复用已有干净构建，不重新构建
 *
 * 生成后：把该发布目录里的【内容】上传到服务器 web 根目录即可。
 * 同时会在 docs/ 下写出带 SHA-256 的发布存证（不放进发布目录，避免公网可下载）。
 */
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pad = n => String(n).padStart(2, '0')
const d = new Date()
const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
const dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const releaseName = process.argv[2] || `release-${stamp}`
const releaseDir = path.resolve(root, releaseName)
const sourceArg = process.argv[3]
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js')

function fail(msg) {
  console.error(`\n✗ ${msg}`)
  process.exit(1)
}
function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')
}
function emptyOrMissing(dir) {
  return !fs.existsSync(dir) || fs.readdirSync(dir).length === 0
}

// ── 0. 绝不删除任何既有目录（项目约定：删除类操作交由用户在资源管理器手动处理）──
if (!emptyOrMissing(releaseDir)) {
  fail(`发布目录 ${releaseName} 已存在且非空，请换一个名字。本脚本不会删除任何文件。`)
}

// ── 1. 取得「干净构建目录」：优先复用传入目录，否则新建目录构建 ──
let sourceDir
let buildDirCreated = false
if (sourceArg) {
  sourceDir = path.resolve(root, sourceArg)
  if (!fs.existsSync(path.join(sourceDir, 'index.html'))) {
    fail(`源目录 ${sourceArg} 里没有 index.html，不像一个构建产物目录。`)
  }
  console.log(`→ 复用已有构建目录：${sourceArg}`)
} else {
  if (!fs.existsSync(viteBin)) fail('未找到 vite，请先在项目根目录执行 npm install')
  const buildName = `dist-build-${stamp}`
  sourceDir = path.join(root, buildName)
  if (!emptyOrMissing(sourceDir)) fail(`临时构建目录 ${buildName} 已存在，请稍后重试。`)
  // 与 build-public.mjs 一致：显式置空，杜绝 .env.local 的 key 被内联进浏览器包
  const env = { ...process.env, VITE_DEEPSEEK_API_KEY: '' }
  console.log(`→ 安全构建（VITE_DEEPSEEK_API_KEY 置空，terser 加固）→ ${buildName}`)
  const r = spawnSync(process.execPath, [viteBin, 'build', '--outDir', buildName], {
    cwd: root,
    stdio: 'inherit',
    env,
  })
  if (r.status !== 0) process.exit(r.status || 1)
  buildDirCreated = true
}

if (!fs.existsSync(path.join(sourceDir, 'index.html'))) fail('源目录缺少 index.html')
if (!fs.existsSync(path.join(sourceDir, 'assets'))) fail('源目录缺少 assets/')

// ── 2. 白名单复制 ──
const TOP_EXT = new Set(['.html', '.ico', '.png', '.svg', '.jpg', '.jpeg', '.webp', '.webmanifest'])
const BANNED_EXT = /\.(map|env|db|sql|log|bak|old|ts|tsx|jsx|md|json|yml|yaml|pem|key|sh|cjs|mjs)$/i
const BANNED_NAME = /^(package(-lock)?\.json|seed\.js|\.env.*|.*\.db|.*\.map)$/i
const files = []

function shouldSkipDir(name) {
  // 下划线开头的目录是本地测试/原图遗留（_test_clean、_watermark_originals）
  return name.startsWith('_') || name.startsWith('.') || name === 'node_modules'
}

function copyOne(abs, rel) {
  const dst = path.join(releaseDir, rel)
  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.copyFileSync(abs, dst)
  files.push({ rel: rel.split(path.sep).join('/'), size: fs.statSync(dst).size, sha: sha256(dst) })
}

function walkCopy(absDir, relDir) {
  for (const e of fs.readdirSync(absDir, { withFileTypes: true })) {
    if (e.isDirectory()) {
      if (shouldSkipDir(e.name)) continue
      walkCopy(path.join(absDir, e.name), path.join(relDir, e.name))
      continue
    }
    if (!e.isFile()) continue
    const ext = path.extname(e.name).toLowerCase()
    if (e.name.endsWith('.map') || BANNED_EXT.test(e.name) || BANNED_NAME.test(e.name)) continue
    // 顶层只放行站点入口文件；assets/ 与 images/ 内部按扩展名放行
    if (!relDir && !TOP_EXT.has(ext)) continue
    if (relDir === 'assets' && !['.js', '.css', '.woff', '.woff2', '.ttf', '.svg', '.png', '.jpg', '.webp'].includes(ext)) continue
    copyOne(path.join(absDir, e.name), path.join(relDir, e.name))
  }
}

fs.mkdirSync(releaseDir, { recursive: true })
for (const e of fs.readdirSync(sourceDir, { withFileTypes: true })) {
  const abs = path.join(sourceDir, e.name)
  if (e.isDirectory()) {
    if (e.name !== 'assets' && e.name !== 'images') continue // 其它目录一律不带
    walkCopy(abs, e.name)
  } else if (e.isFile()) {
    const ext = path.extname(e.name).toLowerCase()
    if (TOP_EXT.has(ext) && !BANNED_NAME.test(e.name)) copyOne(abs, e.name)
  }
}

// ── 3. 自检：产物里不该出现的东西，一个都不能有 ──
const problems = []
const allFiles = []
function collect(dir, rel = '') {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name
    const p = path.join(dir, e.name)
    if (e.isDirectory()) collect(p, r)
    else {
      allFiles.push(r)
      if (/\.(map|env|db|sql|log|jsx|tsx|ts|md|json|pem|key)$/i.test(e.name)) problems.push(`敏感后缀文件：${r}`)
      if (/^seed\.js$|^package(-lock)?\.json$|^\.env/i.test(e.name)) problems.push(`源码/配置文件：${r}`)
    }
  }
}
collect(releaseDir)

const indexHtml = fs.readFileSync(path.join(releaseDir, 'index.html'), 'utf8')
const referenced = [...indexHtml.matchAll(/\/assets\/([A-Za-z0-9_.-]+\.(?:js|css))/g)].map(m => m[1])
for (const f of referenced) {
  if (!fs.existsSync(path.join(releaseDir, 'assets', f))) problems.push(`index.html 引用了缺失的资源：${f}`)
}
const assetJs = allFiles.filter(f => f.startsWith('assets/') && f.endsWith('.js'))
// 注：未来若启用 React.lazy 按需加载，JS 数量会多于 index.html 引用数，只提示不拦截
const lazyChunkHint = assetJs.length > referenced.filter(f => f.endsWith('.js')).length
  ? `\n  ⓘ assets/ 有 ${assetJs.length} 个 JS，多于入口引用数（若已启用按需加载属正常，否则请核对是否混入历史 chunk）`
  : ''

// 只匹配通用密钥形态，绝不在脚本里写真实口令 / 账号 / 手机号：
// 本脚本会被纳入源码存证与软著登记材料，写进来等于把秘密印进登记文件。
const secretPattern = /sk-[A-Za-z0-9_-]{20,}|(?:JWT_SECRET|DATABASE_URL|API_SECRET)\s*[:=]\s*["'][^"']{12,}["']|dev-secret/
for (const f of allFiles.filter(f => /\.(js|css|html)$/.test(f))) {
  const text = fs.readFileSync(path.join(releaseDir, f), 'utf8')
  if (secretPattern.test(text)) problems.push(`疑似密钥/口令残留：${f}`)
}
const jsBannerOk = assetJs.length > 0 && fs.readFileSync(path.join(releaseDir, assetJs[0]), 'utf8').startsWith('/*!')
if (!jsBannerOk) problems.push('JS 产物缺少版权横幅（可能被错误构建覆盖）')

if (problems.length) {
  console.error('\n✗ 发布目录自检未通过：\n  ' + problems.join('\n  '))
  fail('请修复后重新生成，不要上传这个目录。')
}

// ── 4. 生成发布存证（放在项目 docs/，不进发布目录）──
const gitHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout?.trim() || '未知'
const totalBytes = files.reduce((s, f) => s + f.size, 0)
const digest = crypto.createHash('sha256')
  .update(files.slice().sort((a, b) => a.rel.localeCompare(b.rel)).map(f => `${f.rel}:${f.sha}`).join('\n'))
  .digest('hex')

const evidence = `# 嘉州文脉 · 发布产物存证

- 生成时间：${d.toLocaleString('zh-CN', { hour12: false })}
- 发布目录：\`${releaseName}/\`
- 源构建目录：\`${path.basename(sourceDir)}\`${buildDirCreated ? '（本次新建并构建）' : '（复用已有构建）'}
- Git 提交：\`${gitHead}\`
- 文件数：${files.length}，合计 ${(totalBytes / 1024 / 1024).toFixed(2)} MiB
- **发布产物汇总 SHA-256**：\`${digest}\`

> 用途：证明某一时点公开发布的产物内容，与源码存证文件互相印证。
> 此文件属于项目内部文档，**不要上传到网站根目录**。

## 文件清单（相对路径 / 字节 / SHA-256）

| 文件 | 字节 | SHA-256 |
|---|---:|---|
${files.slice().sort((a, b) => a.rel.localeCompare(b.rel)).map(f => `| \`${f.rel}\` | ${f.size} | \`${f.sha}\` |`).join('\n')}
`
fs.writeFileSync(path.join(root, 'docs', `发布存证-${dateStr}.md`), evidence, 'utf8')

// ── 5. 摘要 ──
console.log(`\n✓ 干净发布目录已生成：${releaseName}/`)
console.log(`  文件 ${files.length} 个 / ${(totalBytes / 1024 / 1024).toFixed(2)} MiB`)
console.log(`  JS 产物 ${assetJs.length} 个，CSS 产物 ${allFiles.filter(f => f.startsWith('assets/') && f.endsWith('.css')).length} 个`)
console.log(`  已排除：历史 chunk、_ 开头测试图目录、源码、.env、seed.js、.db、.map`)
console.log(`  密钥扫描 / 版权横幅 / index.html 引用完整性：全部通过${lazyChunkHint}`)
console.log(`  发布存证：docs/发布存证-${dateStr}.md（汇总 SHA-256 ${digest.slice(0, 16)}…）`)
console.log(`\n下一步：把 ${releaseName}/ 里的【内容】上传到服务器 web 根目录（见 docs/部署清单-2核2G.md 第五节）。`)
console.log(`提示：本脚本不删除任何文件；${buildDirCreated ? `临时构建目录 ${path.basename(sourceDir)}/ 需由你之后手动清理。` : '未新建构建目录。'}`)
