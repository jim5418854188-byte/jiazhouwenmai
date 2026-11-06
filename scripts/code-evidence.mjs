/**
 * 嘉州文脉 · 源码存证与软著材料生成器
 *
 * 竞赛/软著场景里，「某时点已拥有这套代码」的证据比前端混淆有用得多。
 * 本脚本一次性产出两份材料：
 *
 *   1) docs/代码存证-YYYY-MM-DD.md
 *      逐文件 SHA-256 + 汇总 SHA-256 + git HEAD + 时间戳。
 *      配合 git 提交历史，可作为权利归属的在先证据。
 *
 *   2) docs/软著-源代码鉴别材料.txt
 *      按中国计算机软件著作权登记的通行要求，输出源程序
 *      「前 30 页 + 后 30 页」，每页 50 行，带页眉与总页数；
 *      不足 60 页时全文提交。
 *
 * 用法：npm run evidence
 * 注意：含初始化口令的 server/prisma/seed.js 只计入哈希存证，
 *       不进入鉴别材料正文，避免明文口令随登记材料扩散。
 */
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pad = n => String(n).padStart(2, '0')
const d = new Date()
const dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const timeStr = d.toLocaleString('zh-CN', { hour12: false })

const SOURCE_DIRS = ['src', 'server/src', 'scripts']
const EXTRA_FILES = [
  'vite.config.js',
  'index.html',
  'server/prisma/schema.prisma',
  'ecosystem.config.cjs',
  'nginx.conf.example',
]
const CODE_EXT = /\.(js|jsx|mjs|cjs|css)$/i
const HASH_ONLY = new Set(['server/prisma/seed.js'])

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex')
}
function walk(dir, rel, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const r = rel ? `${rel}/${e.name}` : e.name
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue
      walk(p, r, out)
    } else if (e.isFile() && CODE_EXT.test(e.name)) {
      out.push(r)
    }
  }
}

const relFiles = []
for (const dir of SOURCE_DIRS) {
  const abs = path.join(root, dir)
  if (fs.existsSync(abs)) walk(abs, dir, relFiles)
}
for (const f of EXTRA_FILES) if (fs.existsSync(path.join(root, f))) relFiles.push(f)
relFiles.push('server/prisma/seed.js') // 仅计入哈希清单
const unique = [...new Set(relFiles)].sort((a, b) => a.localeCompare(b))

const rows = []
for (const rel of unique) {
  const abs = path.join(root, rel)
  if (!fs.existsSync(abs)) continue
  const buf = fs.readFileSync(abs)
  const text = buf.toString('utf8')
  rows.push({ rel, bytes: buf.length, lines: text.split('\n').length, sha: sha256(buf), text })
}

const gitHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout?.trim() || '未知'
const totalLines = rows.reduce((s, r) => s + r.lines, 0)
const master = sha256(rows.map(r => `${r.rel}:${r.sha}`).join('\n'))

// ── 1. 代码存证 ──
const evidence = `# 嘉州文脉 · 源代码存证

- 生成时间：${timeStr}
- Git 提交：\`${gitHead}\`
- 纳入文件：${rows.length} 个，共 ${totalLines.toLocaleString('zh-CN')} 行
- **源码汇总 SHA-256**：\`${master}\`

> 用途：与 git 提交历史、发布产物存证（\`docs/发布存证-*.md\`）互相印证，
> 证明项目组在对应时点已持有该套源代码。此文件属于内部文档，不要上传到网站根目录。
> 注：Git 提交栏记录的是生成那一刻的 HEAD，之后的新提交不会回写本文件；
>     判断源码是否一致一律以「源码汇总 SHA-256」为准。
> 校验方式：\`npm run evidence\` 重新生成后比对汇总值；源码任何改动都会导致该值变化。

## 逐文件 SHA-256

| 文件 | 行数 | 字节 | SHA-256 |
|---|---:|---:|---|
${rows.map(r => `| \`${r.rel}\` | ${r.lines} | ${r.bytes} | \`${r.sha}\` |`).join('\n')}
`
fs.writeFileSync(path.join(root, 'docs', `代码存证-${dateStr}.md`), evidence, 'utf8')

// ── 2. 软著源代码鉴别材料（前 30 页 + 后 30 页，每页 50 行）──
const LINES_PER_PAGE = 50
const MAX_PAGES = 60
const allLines = []
for (const r of rows) {
  if (HASH_ONLY.has(r.rel)) continue
  allLines.push(`// ===== 文件：${r.rel} =====`)
  allLines.push(...r.text.replace(/\r\n/g, '\n').split('\n'))
}
const pages = []
for (let i = 0; i < allLines.length; i += LINES_PER_PAGE) {
  pages.push(allLines.slice(i, i + LINES_PER_PAGE))
}
const totalPages = pages.length
const picked = totalPages <= MAX_PAGES
  ? pages.map((lines, i) => ({ no: i + 1, lines }))
  : [
      ...pages.slice(0, 30).map((lines, i) => ({ no: i + 1, lines })),
      ...pages.slice(-30).map((lines, i) => ({ no: totalPages - 30 + i + 1, lines })),
    ]

const sep = '='.repeat(72)
const doc = [
  '嘉州文脉 · 乐山乡土文化智能数字地图平台  V1.0',
  '计算机软件著作权登记 · 源程序鉴别材料',
  '',
  `生成时间：${timeStr}`,
  `源码总页数：${totalPages} 页（每页 50 行）；本文件提交 ${picked.length} 页`,
  totalPages > MAX_PAGES ? '提交范围：前 30 页 + 后 30 页' : '提交范围：全文（不足 60 页）',
  `源码汇总 SHA-256：${master}`,
  '说明：含初始化口令的 seed 脚本未纳入正文，仅计入哈希存证。',
  sep,
  '',
  ...picked.flatMap(p => [
    sep,
    `嘉州文脉 V1.0  |  源程序鉴别材料  |  第 ${p.no} 页 / 共 ${totalPages} 页`,
    sep,
    ...p.lines,
    '',
  ]),
].join('\n')
fs.writeFileSync(path.join(root, 'docs', '软著-源代码鉴别材料.txt'), doc, 'utf8')

console.log('✓ 代码存证已生成')
console.log(`  docs/代码存证-${dateStr}.md  → ${rows.length} 个文件 / ${totalLines} 行`)
console.log(`  汇总 SHA-256：${master}`)
console.log(`  Git HEAD：${gitHead}`)
console.log(`✓ 软著鉴别材料已生成`)
console.log(`  docs/软著-源代码鉴别材料.txt → 共 ${totalPages} 页，提交 ${picked.length} 页（每页 50 行）`)
console.log('  提醒：登记前请按受理机构要求核对页眉、字号与是否需加盖骑缝章。')
