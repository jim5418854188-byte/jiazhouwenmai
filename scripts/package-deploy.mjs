/**
 * 嘉州文脉 · 公网部署包生成器
 *
 * 一句话：把「服务器上真正需要的东西」打成一个 zip 放到桌面，解压后的目录结构
 * 与 /var/www/jiazhou-wenmai/ 完全一致，上传即可用，不需要在服务器上改路径。
 *
 * 为什么不能「整个项目目录压一下」：
 *   - .git/ 含全部提交历史（包括曾经写进去的密钥与口令）；
 *   - .env / .env.local / server/.env 含真实密钥；
 *   - dev.db 与 server/uploads/ 含本地用户数据；
 *   - dist 与 dist-b 系列目录含几十个历史构建 chunk（等于公开历次源码实现）；
 *   - .workbuddy/ 是项目内部笔记，绝不能外传；
 *   - src/data/*backup*.json 是过期数据快照，会误导 seed。
 *   以上全部由白名单机制排除，脚本末尾还会再做一次自检。
 *
 * 用法：
 *   npm run package:deploy
 *   node scripts/package-deploy.mjs release-final "C:/Users/xxx/Desktop/自定义.zip"
 *   node scripts/package-deploy.mjs release-final "已存在的.zip" --replace
 *
 * 默认输出：~/Desktop/嘉州文脉-公网部署包-YYYYMMDD-HHmm.zip
 * 脚本不删除任何文件；同名 zip 默认报错，只有显式 --replace 才覆盖。
 */
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pad = n => String(n).padStart(2, '0')
const d = new Date()
const dateStr = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
const folderName = '嘉州文脉-公网部署包'

const rawArgs = process.argv.slice(2)
const allowReplace = rawArgs.includes('--replace')
const args = rawArgs.filter(a => a !== '--replace')
const releaseName = args[0] || 'release-final'
const releaseDir = path.join(root, releaseName)
const outZip = args[1]
  ? path.resolve(args[1])
  : path.join(os.homedir(), 'Desktop', `${folderName}-${stamp}.zip`)

function fail(msg) {
  console.error(`\n✗ ${msg}`)
  process.exit(1)
}
function sha(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex')
}

// ── 零依赖 ZIP 写入器 ────────────────────────────────────────────────
// 不用第三方压缩库：项目里曾有 archiver（带 5 个 dev 漏洞），且系统 bsdtar
// 写 zip 时中文文件名会用系统编码，Linux 上解压乱码。这里直接写 ZIP 容器，
// 文件名以 UTF-8 写入并置 general purpose bit 11，跨平台可正确识别。
const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
    t[n] = c >>> 0
  }
  return t
})()
function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
// 已经压缩过的图片/字体不再 deflate，省 CPU；其余文本文件用 deflate
const STORE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.ico', '.woff', '.woff2', '.mp4', '.zip', '.gz'])
function createZipSync(outPath, files) {
  const now = new Date()
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1)
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()
  const FLAG = 0x0800 // UTF-8 文件名
  const parts = []
  const central = []
  let offset = 0
  for (const f of files) {
    const nameBuf = Buffer.from(f.name, 'utf8')
    const data = f.dir ? Buffer.alloc(0) : f.data
    const crc = crc32(data)
    const method = (f.dir || STORE_EXT.has(path.extname(f.name).toLowerCase())) ? 0 : 8
    const payload = method === 8 ? zlib.deflateRawSync(data, { level: 6 }) : data

    const lh = Buffer.alloc(30)
    lh.writeUInt32LE(0x04034b50, 0)  // local file header
    lh.writeUInt16LE(20, 4)          // version needed
    lh.writeUInt16LE(FLAG, 6)
    lh.writeUInt16LE(method, 8)
    lh.writeUInt16LE(dosTime, 10)
    lh.writeUInt16LE(dosDate, 12)
    lh.writeUInt32LE(crc, 14)
    lh.writeUInt32LE(payload.length, 18)
    lh.writeUInt32LE(data.length, 22)
    lh.writeUInt16LE(nameBuf.length, 26)
    lh.writeUInt16LE(0, 28)
    parts.push(lh, nameBuf, payload)

    const ch = Buffer.alloc(46)
    ch.writeUInt32LE(0x02014b50, 0)  // central directory header
    ch.writeUInt16LE(0x0314, 4)      // made by: Unix + v20
    ch.writeUInt16LE(20, 6)
    ch.writeUInt16LE(FLAG, 8)
    ch.writeUInt16LE(method, 10)
    ch.writeUInt16LE(dosTime, 12)
    ch.writeUInt16LE(dosDate, 14)
    ch.writeUInt32LE(crc, 16)
    ch.writeUInt32LE(payload.length, 20)
    ch.writeUInt32LE(data.length, 24)
    ch.writeUInt16LE(nameBuf.length, 28)
    ch.writeUInt32LE(f.dir ? 0x41ed0010 : 0x81a40000, 38) // Unix 权限位
    ch.writeUInt32LE(offset, 42)
    central.push(Buffer.concat([ch, nameBuf]))

    offset += lh.length + nameBuf.length + payload.length
  }
  const cdBuf = Buffer.concat(central)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0) // end of central directory
  eocd.writeUInt16LE(files.length, 8)
  eocd.writeUInt16LE(files.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  fs.writeFileSync(outPath, Buffer.concat([...parts, cdBuf, eocd]))
}
if (!fs.existsSync(path.join(releaseDir, 'index.html'))) {
  fail(`找不到发布产物 ${releaseName}/，请先执行 npm run release（或把正确的发布目录名作为第一个参数）。`)
}
// 默认不覆盖：同名文件一律报错，避免把用户已有交付物冲掉。
// 只有显式传 --replace 才允许覆盖（交付前重新打包时用）。
if (fs.existsSync(outZip) && !allowReplace) {
  fail(`目标文件已存在：${outZip}\n  请换一个文件名；确需覆盖同一文件时显式加 --replace。`)
}
if (!fs.existsSync(path.dirname(outZip))) fail(`输出目录不存在：${path.dirname(outZip)}`)

// ── 收集条目：{ name: zip 内相对路径, abs: 源文件 或 text: 文本内容, dir } ──
const entries = []
const dirs = new Set()
const seen = new Set()

function addText(name, text) {
  if (seen.has(name)) fail(`重复条目：${name}`)
  seen.add(name)
  entries.push({ name: `${folderName}/${name}`, text })
  markDirs(name)
}
function addFile(name, abs) {
  if (!fs.existsSync(abs)) fail(`缺少待打包文件：${abs}`)
  if (seen.has(name)) fail(`重复条目：${name}`)
  seen.add(name)
  entries.push({ name: `${folderName}/${name}`, abs })
  markDirs(name)
}
function markDirs(name) {
  const parts = name.split('/')
  for (let i = 1; i < parts.length; i++) dirs.add(parts.slice(0, i).join('/'))
}
function addTree(namePrefix, absDir, filter = () => true) {
  if (!fs.existsSync(absDir)) fail(`缺少待打包目录：${absDir}`)
  for (const e of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = `${namePrefix}/${e.name}`
    const abs = path.join(absDir, e.name)
    if (e.isDirectory()) {
      if (!filter(rel, true)) continue
      addTree(rel, abs, filter)
    } else if (e.isFile() && filter(rel, false)) {
      addFile(rel, abs)
    }
  }
}

// 1) 前端：只放干净发布产物（本次 1 个 JS + 1 个 CSS + 图片），绝不放源码
addTree('release', releaseDir, (rel, isDir) => {
  if (isDir && path.basename(rel).startsWith('_')) return false
  return !/\.(map|env|db|sql|log|bak|old|md|json|yml|yaml|pem|key)$/i.test(rel)
})

// 2) 后端：源码 + 数据模型 + 依赖清单
// 目录必须放行：filter 的第二个参数 isDir 若为 false 判断，middleware/ 这类子目录
// 的路径不以 .js 结尾，会被整棵跳过（曾导致 server/src/middleware/auth.js 漏包、
// 线上报 ERR_MODULE_NOT_FOUND，Node 起不来）。
addTree('server/src', path.join(root, 'server', 'src'), (rel, isDir) => isDir || /\.(js|mjs|cjs|json)$/i.test(rel))
addFile('server/prisma/schema.prisma', path.join(root, 'server', 'prisma', 'schema.prisma'))
addFile('server/package.json', path.join(root, 'server', 'package.json'))
addFile('server/package-lock.json', path.join(root, 'server', 'package-lock.json'))

// 3) 脱敏版 seed.js：移除源码里的明文超管口令，改由服务器 .env 提供
const seedSrc = fs.readFileSync(path.join(root, 'server', 'prisma', 'seed.js'), 'utf8')
if (!seedSrc.includes("bcrypt.hashSync('jiazhouwenmai20060208', 10)")) {
  fail('seed.js 结构与预期不符，无法安全脱敏。请人工检查后再打包，避免把明文口令带出去。')
}
let seed = seedSrc
  .replace(
    "import { PrismaClient } from '@prisma/client'",
    "import 'dotenv/config'\nimport { PrismaClient } from '@prisma/client'"
  )
  .replace(
    /  \/\/ 初始超级管理员：[^\n]*\n  const adminHash = bcrypt\.hashSync\('jiazhouwenmai20060208', 10\)\n  await prisma\.user\.upsert\(\{\n    where: \{ username: '13540920378' \},\n    update: \{\},\n    create: \{ username: '13540920378', passwordHash: adminHash, role: 'admin', isSuper: true, displayName: '编辑部' \},\n  \}\)/,
    `  // 公网部署包已移除明文口令：超管账号与口令必须由 server/.env 提供。
  // 这样即使打包文件外泄，也不会直接暴露超级管理员凭据。
  const adminUsername = process.env.SUPER_ADMIN_USERNAME
  const adminPassword = process.env.SUPER_ADMIN_PASSWORD
  if (!adminUsername || !adminPassword) {
    throw new Error('[seed] 缺少 SUPER_ADMIN_USERNAME / SUPER_ADMIN_PASSWORD，请先在 server/.env 中设置后再执行 db:seed')
  }
  const adminHash = bcrypt.hashSync(adminPassword, 10)
  await prisma.user.upsert({
    where: { username: adminUsername },
    update: {},
    create: { username: adminUsername, passwordHash: adminHash, role: 'admin', isSuper: true, displayName: '编辑部' },
  })`
  )
if (seed.includes('jiazhouwenmai20060208') || seed.includes('13540920378')) {
  fail('seed.js 脱敏未彻底，打包中止。')
}
addText('server/prisma/seed.js', seed)

// 4) seed 依赖的文化数据：DATA_DIR 指向 ../src/data，没有它服务器首次灌数据会失败
addTree('src/data', path.join(root, 'src', 'data'), rel => !/-backup-|backup-\d|-b\.json|-src\.json/i.test(rel))

// 5) 运维脚本与配置（路径与服务器目录结构一一对应）
for (const f of ['backup.mjs', 'coord-audit.mjs', 'optimize-images.py']) {
  const p = path.join(root, 'scripts', f)
  if (fs.existsSync(p)) addFile(`scripts/${f}`, p)
}
for (const f of ['ecosystem.config.cjs', 'nginx.conf.example', 'LICENSE', 'package.json']) {
  addFile(f, path.join(root, f))
}
for (const f of [
  '部署清单-2核2G.md', '用户手册.md', '评审演示脚本.md', '代码保护措施-2026-11-06.md',
]) {
  const p = path.join(root, 'docs', f)
  if (fs.existsSync(p)) addFile(`docs/${f}`, p)
}

// 6) 空目录占位：Nginx 的 /uploads alias 需要它存在
addText('server/uploads/.gitkeep', '此文件仅用于保留空目录；用户上传的图片由后端写入，不随部署包分发。\n')

// 7) 环境变量模板（只有键名与占位符，无任何真实值）
addText('server/.env.example', `# 嘉州文脉 · 后端环境变量模板
# 用法：在服务器上复制为 server/.env 并逐项填写，chmod 600 server/.env
# ⚠️ 绝不要把本模板改名后原样使用；JWT_SECRET 必须重新随机生成。
# ⚠️ 这个文件不含任何真实密钥，也不要把本地的 .env / .env.local 上传到服务器。

DATABASE_URL="file:./dev.db"
JWT_SECRET="<在服务器执行 openssl rand -hex 32，把 64 位输出粘到这里>"
PORT=8787
HOST=0.0.0.0
NODE_ENV=production
STATIC_DIR=C:/inetpub/wwwroot/jiazhou-wenmai/release

# 可选，研学导航和今日去吃共用的高德 Web 服务密钥，仅在服务端填写
AMAP_WEB_KEY=

# 首次 db:seed 创建唯一超级管理员时使用；登录后请立即在后台修改口令
SUPER_ADMIN_USERNAME="<你的超管账号（手机号）>"
SUPER_ADMIN_PASSWORD="<自己设定一个足够强的口令>"

# 文脉智能体：DeepSeek 服务端密钥（只在后端读取，绝不进前端包）
# 不填也能用：/api/ai/chat 返回 503，前端自动降级为本地知识库检索
# 填写后必须重启后端服务才生效；域外问题会被前后端拦截，不消耗 token
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-chat
`)

// 8) 部署说明
const gitHead = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout?.trim() || '未知'
addText('部署说明.txt', `嘉州文脉 · 公网部署包
生成时间：${d.toLocaleString('zh-CN', { hour12: false })}
源码版本：${gitHead}
前端产物：${releaseName}/

════════════════════════════════════════════════════════
一、这个包里有什么
════════════════════════════════════════════════════════
release/     前端站点。这是 Nginx 的 web 根，只有本次构建产物，没有源码
server/      后端代码、数据模型、依赖清单、.env.example（放服务器，不在 web 根内）
src/data/    文化数据 JSON —— seed.js 从 ../src/data 读取，缺了首次灌库会失败
scripts/     备份 / 坐标复核 / 图片优化脚本
docs/        部署清单、用户手册、评审脚本、代码保护说明
ecosystem.config.cjs / nginx.conf.example / LICENSE / package.json
server/uploads/   空目录，供 Nginx 直发用户上传图片

包里【没有】：.git 历史、任何 .env 真实文件、node_modules、dev.db、
本地用户上传图片、历史 dist 构建、数据备份快照、源码存证与软著登记材料。

【本次更新 · 文脉智能体改为后端代理 DeepSeek】
- 后端新增 /api/ai/chat（源码 server/src/index.js），四个智能体合并为
  「文脉问答官 + 史料勘误助手」，并加了乐山领域围栏，非乐山及区县相关的问题直接拒答。
- 密钥只从 server/.env 的 DEEPSEEK_API_KEY 读取，前端包里没有任何 key。
- 因为动了后端代码和环境变量，本次升级【必须覆盖 server/src 并重启后端服务】，
  不像以前只覆盖前端 release/ 就行。
- 在服务器 server/.env 末尾追加（不要上传本地 .env）：
      DEEPSEEK_API_KEY=你的真实key
      DEEPSEEK_BASE_URL=https://api.deepseek.com
      DEEPSEEK_MODEL=deepseek-chat
  追加后重启服务；校验：curl http://127.0.0.1:8080/api/ai/status 应返回 configured:true。
  不填也能运行：会自动降级为本地知识库检索模式，其他功能不受影响。

════════════════════════════════════════════════════════
二、三条红线
════════════════════════════════════════════════════════
1. 不要把 server/、src/、scripts/、docs/ 放进 release/。
   release/ 会被公网直接访问，放进去等于公开源码。
2. .env 必须在服务器上重新生成，尤其 JWT_SECRET 要用 openssl rand -hex 32。
   不要上传本地 .env / .env.local，也不要把 .env.example 原样改名使用。
3. 不要在 2 核 2G 服务器上跑 vite build / npm run release / npm run package:deploy。
   前端已经在本地构建好了，服务器只负责发文件。

════════════════════════════════════════════════════════
三、部署步骤（按顺序照抄）
════════════════════════════════════════════════════════
# 0) 本机解压后，把本文件夹【内容】整包上传到服务器项目根
scp -r ./嘉州文脉-公网部署包/* user@服务器:/var/www/jiazhou-wenmai/
#    上传后的结构应为：
#    /var/www/jiazhou-wenmai/release/   ← Nginx root
#    /var/www/jiazhou-wenmai/server/    ← 后端（不在 web 根内）
#    /var/www/jiazhou-wenmai/src/data/  ← seed 数据源
#    /var/www/jiazhou-wenmai/ecosystem.config.cjs  ← 项目根

# 1) 生成 server/.env（在服务器上执行）
cd /var/www/jiazhou-wenmai/server
cat > .env <<'EOF'
DATABASE_URL="file:./dev.db"
JWT_SECRET="<openssl rand -hex 32 的输出>"
PORT=8787
SUPER_ADMIN_USERNAME="<你的超管账号>"
SUPER_ADMIN_PASSWORD="<你设定的强口令>"
EOF
chmod 600 .env

# 2) 装依赖、建表、灌数据
cd /var/www/jiazhou-wenmai/server
npm ci                    # 首次部署建议装全量：prisma CLI 是 devDependency，
                          # 若用 --omit=dev，npx prisma / npm run db:seed 会找不到命令
npx prisma generate
npx prisma db push
npm run db:seed           # 灌入 251+ 条文化数据 + 唯一超管
#    已有数据的服务器不要重复执行 db:seed

# 3) 启动后端
cd /var/www/jiazhou-wenmai
pm2 start ecosystem.config.cjs
pm2 save && pm2 startup  # 按提示执行输出的那条命令
pm2 logs jiazhou-wenmai --lines 30
#    应看到：[static] 已挂载前端构建产物 release/  /  [db] SQLite 连接就绪

# 4) Nginx（本机没有 nginx，这份配置未做 nginx -t，服务器上必须先验证）
sudo cp nginx.conf.example /etc/nginx/sites-available/jiazhou-wenmai
sudo nano /etc/nginx/sites-available/jiazhou-wenmai
#    改 server_name、证书路径；确认 root = /var/www/jiazhou-wenmai/release
#    确认 /uploads/ alias = /var/www/jiazhou-wenmai/server/uploads/
#    不要删掉那段「代码保护」正则 location
sudo ln -s /etc/nginx/sites-available/jiazhou-wenmai /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx

# 5) HTTPS
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d 你的域名 -d www.你的域名

════════════════════════════════════════════════════════
四、部署后必测（这些必须返回 404）
════════════════════════════════════════════════════════
curl -I https://域名/.env
curl -I https://域名/server/src/index.js
curl -I https://域名/assets/<本次JS>.js.map
curl -I https://域名/api/submissions          # 无痕访问应返回 401，不是 404
curl -s  https://域名/ | grep -o 'assets/[^"]*\\.js'   # 只应列出一个 JS

其余验收见 docs/部署清单-2核2G.md 第八节。

════════════════════════════════════════════════════════
五、关于超管口令
════════════════════════════════════════════════════════
本包内 server/prisma/seed.js 已【移除源码里的明文超管口令】，改为从
server/.env 读取 SUPER_ADMIN_USERNAME / SUPER_ADMIN_PASSWORD，未设置会直接
报错拒绝灌库。这是为了防止打包文件外泄时直接暴露超管凭据。
本地开发用的 seed.js 未改动，两边功能一致，只是取值来源不同。
首次登录后请立即在后台修改口令，且不要把口令写进 PPT、文档或聊天记录。

════════════════════════════════════════════════════════
六、还没修的运行安全问题（不阻塞上线，但要知道）
════════════════════════════════════════════════════════
登录接口无限流/无失败锁定、cors() 全开、部分接口把原始异常回传浏览器、
JWT 7 天且无法吊销、后端依赖 3 个 high（prisma 构建期工具链）。
这些属于「服务器被攻破」的范畴，和「代码被抄」是两条线。
`)

// ── 自检：包里不该出现的东西，一个都不能有 ──
const problems = []
const FORBIDDEN_CONTENT = [/jiazhouwenmai20060208/, /13540920378/, /sk-[A-Za-z0-9_-]{20,}/]
const FORBIDDEN_PATH = [
  /(^|\/)\.env(\.local)?$/i, /(^|\/)\.git\//i, /(^|\/)node_modules\//i,
  /(^|\/)\.workbuddy\//i, /\.db$/i, /\.map$/i, /-backup-|backup-\d/i,
  /(^|\/)dist(-|b|\/)/i, /存证|软著-源代码鉴别材料/i, /_test_clean|_watermark_originals/i,
]
for (const e of entries) {
  const rel = e.name.replace(`${folderName}/`, '')
  for (const re of FORBIDDEN_PATH) if (re.test(rel)) problems.push(`不该出现的文件：${rel}`)
  if (e.text !== undefined) {
    for (const re of FORBIDDEN_CONTENT) if (re.test(e.text)) problems.push(`文本含敏感串：${rel}`)
  } else if (/\.(js|jsx|mjs|cjs|json|md|txt|html|css|geojson|example|prisma)$/i.test(rel)) {
    const text = fs.readFileSync(e.abs, 'utf8')
    for (const re of FORBIDDEN_CONTENT) if (re.test(text)) problems.push(`源码含敏感串：${rel}`)
  }
}
// 确认前端只有本次的 JS
const jsCount = entries.filter(e => /^release\/assets\/.*\.js$/.test(e.name.replace(`${folderName}/`, ''))).length
if (jsCount !== 1) problems.push(`release/assets/ 里 JS 数量为 ${jsCount}（应为 1），可能混入了历史 chunk`)
// 确认关键依赖都在
const mustHave = ['release/index.html', 'server/src/index.js', 'server/src/load-env.js',
  'server/src/middleware/auth.js', 'server/prisma/schema.prisma', 'server/prisma/seed.js',
  'server/.env.example', 'src/data/heritage.json', 'ecosystem.config.cjs', 'nginx.conf.example', '部署说明.txt']
for (const m of mustHave) if (!seen.has(m)) problems.push(`缺少关键文件：${m}`)
if (problems.length) {
  console.error('\n✗ 部署包自检未通过：\n  ' + problems.join('\n  '))
  fail('请修复后重新打包，不要上传这个包。')
}

// ── 文件清单（路径 / 字节 / SHA-256），放在包内便于服务器核对完整性 ──
const rows = []
for (const e of entries) {
  const buf = e.text !== undefined ? Buffer.from(e.text, 'utf8') : fs.readFileSync(e.abs)
  rows.push({ rel: e.name.replace(`${folderName}/`, ''), size: buf.length, sha: sha(buf) })
}
const totalBytes = rows.reduce((s, r) => s + r.size, 0)
const manifest = `# 嘉州文脉 · 部署包文件清单

- 生成时间：${d.toLocaleString('zh-CN', { hour12: false })}
- 源码版本：${gitHead}
- 前端产物：${releaseName}/
- 文件数：${rows.length}，合计 ${(totalBytes / 1024 / 1024).toFixed(2)} MiB
- 汇总 SHA-256：${sha(Buffer.from(rows.map(r => `${r.rel}:${r.sha}`).join('\n')))}

> 上传后可在服务器执行 sha256sum 抽查。此文件属于运维资料，不要放进 release/。

| 文件 | 字节 | SHA-256 |
|---|---:|---|
${rows.sort((a, b) => a.rel.localeCompare(b.rel)).map(r => `| \`${r.rel}\` | ${r.size} | \`${r.sha}\` |`).join('\n')}
`
addText('文件清单-SHA256.md', manifest)

// ── 生成 zip（UTF-8 文件名，中文目录在 Linux 上不乱码）──
const zipFiles = []
for (const dir of [...dirs].sort()) {
  zipFiles.push({ name: `${folderName}/${dir}/`, data: Buffer.alloc(0), dir: true })
}
for (const e of entries) {
  const data = e.text !== undefined ? Buffer.from(e.text, 'utf8') : fs.readFileSync(e.abs)
  zipFiles.push({ name: e.name, data, dir: false })
}
createZipSync(outZip, zipFiles)

console.log(`\n✓ 部署包已生成：${outZip}`)
console.log(`  条目 ${entries.length} 个文件 + ${dirs.size} 个目录 / ${(fs.statSync(outZip).size / 1024 / 1024).toFixed(2)} MiB`)
console.log(`  前端 release/ 只有 ${jsCount} 个 JS；源码与配置在 server/，两者物理隔离`)
console.log(`  seed.js 已脱敏（超管口令改由 server/.env 提供），包内无任何真实密钥`)
console.log(`  自检通过：无 .git / .env / node_modules / dev.db / 历史 dist / 数据备份 / 存证材料`)
console.log(`\n下一步：解压后按包内「部署说明.txt」把内容上传到 /var/www/jiazhou-wenmai/`)
