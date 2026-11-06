/**
 * 本地/服务器备份：SQLite 运行库 + 用户上传图片。
 *
 *   node scripts/backup.mjs                 # 备份到 ./backups/<时间戳>/
 *   node scripts/backup.mjs --out /mnt/bak  # 指定备份根目录（建议挂另一块盘）
 *
 * 只创建、不删除任何已有文件（保留策略由你自己在资源管理器/运维侧执行）。
 * 配合 crontab：0 3 * * * cd /var/www/jiazhou-wenmai && /usr/bin/node scripts/backup.mjs >> /var/log/jiazhou-wenmai/backup.log 2>&1
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const outArg = process.argv.indexOf('--out')
const outRoot = outArg > -1 ? path.resolve(process.argv[outArg + 1]) : path.join(root, 'backups')

const dbFile = path.join(root, 'server', 'prisma', 'dev.db')
const uploadsDir = path.join(root, 'server', 'uploads')

const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12) // YYYYMMDDHHmm
const dest = path.join(outRoot, stamp)
if (fs.existsSync(dest)) {
  console.error(`✗ 备份目录已存在：${dest}（同一分钟内重复执行），已跳过`)
  process.exit(1)
}
fs.mkdirSync(dest, { recursive: true })

function sizeOf(p) {
  const st = fs.statSync(p)
  if (st.isFile()) return st.size
  let n = 0
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    n += sizeOf(path.join(p, e.name))
  }
  return n
}
const human = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2)}M` : `${(n / 1024).toFixed(0)}K`)

let ok = true
if (fs.existsSync(dbFile)) {
  fs.copyFileSync(dbFile, path.join(dest, 'dev.db'))
  console.log(`  ✓ 数据库  dev.db  ${human(fs.statSync(dbFile).size)}`)
} else {
  console.error(`  ✗ 找不到运行库：${dbFile}`)
  ok = false
}

let uploaded = 0
let skipped = 0
if (fs.existsSync(uploadsDir)) {
  // 逐文件复制而非目录级 cpSync：某些受管环境会拒绝整目录复制（EIO / Access denied）
  const destUploads = path.join(dest, 'uploads')
  fs.mkdirSync(destUploads, { recursive: true })
  for (const name of fs.readdirSync(uploadsDir)) {
    const src = path.join(uploadsDir, name)
    if (!fs.statSync(src).isFile()) continue
    try {
      fs.copyFileSync(src, path.join(destUploads, name))
      uploaded++
    } catch (e) {
      skipped++
      console.warn(`  ⚠ 跳过 ${name}：${e.message}`)
    }
  }
  console.log(`  ✓ 上传目录 uploads/  已复制 ${uploaded} 个文件${skipped ? `，跳过 ${skipped} 个` : ''}  ${human(sizeOf(uploadsDir))}`)
} else {
  console.log('  · 暂无 uploads/ 目录（还没有用户上传内容）')
}

// 写一份校验清单，便于恢复时核对
const manifest = {
  createdAt: new Date().toISOString(),
  database: fs.existsSync(dbFile) ? 'dev.db' : null,
  uploadsCount: uploaded,
  uploadsSkipped: skipped,
  note: '恢复：停 pm2 → 把 dev.db 覆盖回 server/prisma/、uploads/ 覆盖回 server/uploads/ → 重启 pm2',
}
fs.writeFileSync(path.join(dest, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8')

console.log(`\n${ok ? '✓ 备份完成' : '⚠ 备份不完整'}：${dest}`)
console.log(`  总大小 ${human(sizeOf(dest))}`)
process.exit(ok ? 0 : 1)
