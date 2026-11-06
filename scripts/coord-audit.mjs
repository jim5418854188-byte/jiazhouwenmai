/**
 * 坐标复核工具（乐山市 11 区县专用）
 *
 *   node scripts/coord-audit.mjs            # 扫描估算坐标，生成清单 + 待填 CSV
 *   node scripts/coord-audit.mjs --apply    # 从 CSV 把实点坐标批量回填到 src/data/*.json
 *
 * 设计原则：不替用户编造坐标。脚本只做「找出来 / 算偏差 / 生成待填表 / 回填已确认值」，
 * 真实经纬度必须由人工在高德坐标拾取器（https://lbs.amap.com/tools/picker）查得。
 *
 * 回填会保留 coordNote 字段但改写为「已实点复核」，可追溯；原文件已纳入 git 可回滚。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dataDir = path.join(root, 'src', 'data')
const docsDir = path.join(root, 'docs')
const reportPath = path.join(docsDir, '坐标复核清单-2026-11-06.md')
const csvPath = path.join(docsDir, '坐标复核-待填.csv')

// 乐山市大致范围，用于拦截手滑填错（如经纬度颠倒、少一位小数）
const BOUNDS = { latMin: 28.3, latMax: 30.1, lngMin: 102.7, lngMax: 104.2 }

const counties = Object.fromEntries(
  JSON.parse(fs.readFileSync(path.join(dataDir, 'counties.json'), 'utf8')).map((c) => [c.id, c]),
)

function distanceKm(lat1, lng1, lat2, lng2) {
  const R = 6371
  const rad = (x) => (x * Math.PI) / 180
  const dLat = rad(lat2 - lat1)
  const dLng = rad(lng2 - lng1)
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(a))
}

function collect() {
  const rows = []
  for (const f of fs.readdirSync(dataDir).filter((x) => x.endsWith('.json') && !x.includes('backup')).sort()) {
    const d = JSON.parse(fs.readFileSync(path.join(dataDir, f), 'utf8'))
    if (!Array.isArray(d)) continue
    d.forEach((item, index) => {
      // 只认「估算 / 待复核」；回填后的「已实点复核」不再计入待办
      if (!item.coordNote || !/估算|待.{0,4}复核/.test(item.coordNote)) return
      const c = counties[item.county || item.countyId] || null
      const dist = c && item.lat != null && item.lng != null
        ? distanceKm(item.lat, item.lng, c.lat, c.lng)
        : null
      rows.push({
        file: f, index, id: item.id, name: item.name || '(无名称)',
        county: item.county || item.countyId || '', countyName: c?.name || item.county || '',
        lat: item.lat, lng: item.lng, dist, note: item.coordNote,
      })
    })
  }
  return rows
}

function csvEscape(v) {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
}

function generate() {
  const rows = collect()
  fs.mkdirSync(docsDir, { recursive: true })

  // CSV：new_lat / new_lng 两列留空，人工实点后填写；留空的行 --apply 会跳过
  const header = ['file', 'id', 'name', 'countyName', 'current_lat', 'current_lng', 'new_lat', 'new_lng', 'note']
  const lines = [header.join(',')]
  for (const r of rows) {
    lines.push([r.file, r.id, r.name, r.countyName, r.lat, r.lng, '', '', '实点后填写 new_lat/new_lng'].map(csvEscape).join(','))
  }
  fs.writeFileSync(csvPath, '\uFEFF' + lines.join('\r\n') + '\r\n', 'utf8')

  const suspicious = rows.filter((r) => r.dist != null && r.dist > 50)
  const md = []
  md.push('# 嘉州文脉 · 坐标复核清单')
  md.push('')
  md.push('- 生成日期：2026-11-06（由 `scripts/coord-audit.mjs` 依据实际数据自动生成）')
  md.push(`- 待复核条目：**${rows.length} 条**（均带 \`coordNote\`「估算值，待高德实点复核」）`)
  md.push(`- 疑似明显偏移（距所属区县中心 >50km）：**${suspicious.length} 条**${suspicious.length ? '，建议优先复核' : '（无）'}`)
  md.push('')
  md.push('> **诚实声明**：本站不编造坐标。以下经纬度是按乡镇/山体位置推定的估算值，')
  md.push('> 仅用于地图大致定位，**不得在论文或答辩中表述为「实测坐标」**。')
  md.push('> 复核须由人工在高德坐标拾取器逐个查得，脚本只负责回填已确认的数值。')
  md.push('')
  md.push('## 一、复核操作步骤')
  md.push('')
  md.push('1. 打开高德坐标拾取器：<https://lbs.amap.com/tools/picker>')
  md.push('2. 搜索下表「名称」（或更精确的 POI 全名，如「峨眉山万年寺」而非「万年寺」），确认点位在乐山市 11 区县内。')
  md.push('3. 复制拾取器给出的「经度,纬度」，**注意顺序：高德返回的是 `lng,lat`，本表要填 `new_lat` / `new_lng` 两列，别填反**。')
  md.push('4. 把数值填入 `docs/坐标复核-待填.csv` 对应行的 `new_lat` / `new_lng`；未复核的行留空即可（脚本会跳过）。')
  md.push('5. 执行 `node scripts/coord-audit.mjs --apply` 批量回填；脚本会校验坐标范围并改写 `coordNote` 为「已实点复核」。')
  md.push('6. 复核后重新执行 `node scripts/coord-audit.mjs` 生成新清单，确认剩余条目数下降。')
  md.push('')
  md.push('## 二、待复核明细')
  md.push('')
  md.push('| # | 数据文件 | id | 名称 | 区县 | 当前 lat | 当前 lng | 距区县中心 | 标记 |')
  md.push('|---:|---|---|---|---|---:|---:|---:|---|')
  rows.forEach((r, i) => {
    const flag = r.dist != null && r.dist > 50 ? '⚠️ 优先' : '待实点'
    md.push(`| ${i + 1} | \`${r.file}\` | \`${r.id}\` | ${r.name} | ${r.countyName} | ${r.lat} | ${r.lng} | ${r.dist == null ? '—' : r.dist.toFixed(1) + ' km'} | ${flag} |`)
  })
  md.push('')
  md.push('## 三、判定口径')
  md.push('')
  md.push('- 「距区县中心」由 Haversine 公式按 `counties.json` 的区县治所坐标计算，仅作**异常筛查**，不是精度评价。')
  md.push('- 乐山市部分区县（马边、峨边、金口河）辖区较大，30–50km 属正常；>50km 才标为疑似异常。')
  md.push('- 合法范围：`lat 28.3–30.1`、`lng 102.7–104.2`，回填时越界会直接报错拒写。')
  md.push('- `coordNote` 回填后改写为「已按高德坐标拾取器实点复核」，保留字段便于展示层与溯源；不新增数据字段。')
  md.push('')
  md.push('## 四、可回滚')
  md.push('')
  md.push('所有 `src/data/*.json` 均已纳入 git。若回填有误：`git checkout -- src/data/` 即可整体恢复。')
  md.push('')
  md.push('---')
  md.push('')
  md.push('*本清单不改动任何坐标值；生成时仅读取现有数据。*')
  fs.writeFileSync(reportPath, md.join('\n') + '\n', 'utf8')
  console.log(`✓ 清单：${path.relative(root, reportPath)}（${rows.length} 条，疑似异常 ${suspicious.length} 条）`)
  console.log(`✓ 待填表：${path.relative(root, csvPath)}`)
}

function parseCSV(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  const parseLine = (line) => {
    const out = []
    let cur = '', quoted = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (quoted && line[i + 1] === '"') { cur += '"'; i++ }
        else quoted = !quoted
      } else if (ch === ',' && !quoted) { out.push(cur); cur = '' }
      else cur += ch
    }
    out.push(cur)
    return out
  }
  const head = parseLine(lines[0])
  return lines.slice(1).map((l) => Object.fromEntries(parseLine(l).map((v, i) => [head[i], v])))
}

function apply() {
  if (!fs.existsSync(csvPath)) {
    console.error('✗ 找不到待填表，请先执行 node scripts/coord-audit.mjs')
    process.exit(1)
  }
  const entries = parseCSV(fs.readFileSync(csvPath, 'utf8'))
    .filter((r) => String(r.new_lat || '').trim() && String(r.new_lng || '').trim())
  if (!entries.length) {
    console.log('没有填写 new_lat / new_lng 的行，未做任何修改。')
    return
  }
  const byFile = new Map()
  for (const e of entries) {
    const lat = Number(e.new_lat), lng = Number(e.new_lng)
    if (!Number.isFinite(lat) || !Number.isFinite(lng) ||
        lat < BOUNDS.latMin || lat > BOUNDS.latMax || lng < BOUNDS.lngMin || lng > BOUNDS.lngMax) {
      console.error(`✗ ${e.id} 坐标越界或非法：${e.new_lat}, ${e.new_lng}（乐山范围 lat ${BOUNDS.latMin}-${BOUNDS.latMax}, lng ${BOUNDS.lngMin}-${BOUNDS.lngMax}）`)
      process.exit(1)
    }
    if (!byFile.has(e.file)) byFile.set(e.file, [])
    byFile.get(e.file).push({ id: e.id, lat, lng })
  }

  let changed = 0
  for (const [file, list] of byFile) {
    const p = path.join(dataDir, path.basename(file))
    if (!fs.existsSync(p)) { console.error(`✗ 数据文件不存在：${file}`); process.exit(1) }
    const data = JSON.parse(fs.readFileSync(p, 'utf8'))
    for (const u of list) {
      const item = data.find((x) => x.id === u.id)
      if (!item) { console.error(`✗ ${file} 中找不到 id=${u.id}`); process.exit(1) }
      item.lat = u.lat
      item.lng = u.lng
      item.coordNote = '坐标已按高德坐标拾取器实点复核（2026-11-06）'
      changed++
      console.log(`  ✓ ${u.id}: ${u.lat}, ${u.lng}`)
    }
    fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', 'utf8')
  }
  console.log(`\n✓ 已回填 ${changed} 条到 ${byFile.size} 个数据文件。`)
  console.log('  复核后请重新执行 node scripts/coord-audit.mjs 更新清单。')
}

if (process.argv.includes('--apply')) apply()
else generate()
