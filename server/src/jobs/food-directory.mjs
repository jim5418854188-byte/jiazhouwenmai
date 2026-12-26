// 独立于社区投稿和地图搜索的公开餐饮名录。只接收明确的店名、区县和地址字段。
import { randomUUID } from 'node:crypto'
import { chinaDay, DISH, fetchPublicHtml, htmlToText, isRecentArticle } from './discovery-source.mjs'
import { dailyBoard, restaurantCounties } from './daily-picks.bundled.mjs'

export const DIRECTORY_INDEX = 'https://www.henglvwang.cn/information/zuixinyaowen/'
const FULU = 'https://rmt.leshan.cn/html/a1100/2025/11/14/1989155856939991042_share.html'
export const GUIDES = [
  FULU, DIRECTORY_INDEX + '2024/0924/4840.html', DIRECTORY_INDEX + '2024/0531/4751.html',
]
const guidePattern = /^https:\/\/www\.henglvwang\.cn\/information\/zuixinyaowen\/(20\d\d)\/(\d\d)(\d\d)\/\d{1,9}\.html$/
const allowed = (url) => url === DIRECTORY_INDEX || url === FULU || guidePattern.test(url)
const readGuide = (url) => fetchPublicHtml(url, allowed)
const topic = /跷脚牛肉|钵钵鸡|甜皮鸭|油炸|烧烤|豆腐脑|麻辣烫|临江鳝丝|咔饼|蛋烘糕|火锅|冰粉|小吃|叶儿粑/
const food = /豆花|拌鸡|黄鸡肉|烧麦|砂锅|麻辣|牛肉|鳝丝|馒头|饭店|火锅|米线|咖啡|粥铺|夜宵|烤鱼|绵绵冰|饭馆|汉堡|串串|鱼庄|把把烧|饭庄|茶楼|冻糕|鸭子|甜品|卤肉|乌鱼|粉店|炒饭|咔饼/
const districtNames = Object.keys(restaurantCounties)
const norm = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}]/gu, '').replace(/嬢/g, '孃')
const brand = (s) => norm(String(s || '').split(/[（(]/)[0]).replace(/(?:总店|旗舰店|分店|老店|地址)$/, '')

export function sameShop(a, b) {
  if (a.county && b.county && a.county !== b.county) return false
  const left = brand(a.name), right = brand(b.name)
  if (!left || !right) return false
  if (left === right) return true
  const addr = (s) => norm(s.area).replace(/^(?:四川省)?(?:乐山市)?/, '').replace(s.countyName || '', '')
  const x = addr(a), y = addr(b)
  if (x && y && (x === y || x.startsWith(y) || y.startsWith(x))) {
    if (left.includes(right) || right.includes(left) || left.slice(0, 2) === right.slice(0, 2)) return true
    if (x === y && /\d+号/.test(x) && (a.category || a.meta) === (b.category || b.meta)) return true
  }
  return Math.min(left.length, right.length) >= 3 && (left.includes(right) || right.includes(left))
}

export function guideLinks(html, today) {
  const urls = new Set()
  for (const [, tag, body] of html.matchAll(/<a\b([^>]{1,1000})>([\s\S]{0,1500}?)<\/a>/gi)) {
    const title = tag.match(/\btitle\s*=\s*["']([^"']+)["']/i)?.[1] || htmlToText(body)
    if (!/美食|小吃|逛吃|寻味|味在嘉州|吃遍|必吃|好吃/.test(title)) continue
    const raw = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i)?.[1]
    if (!raw) continue
    let href
    try { href = new URL(raw, DIRECTORY_INDEX).href } catch { continue }
    const m = href.match(guidePattern)
    if (m && isRecentArticle(m.slice(1).join('-'), today)) urls.add(href)
  }
  return [...urls].slice(0, 4)
}

export function parseDirectory(html, source, today = chinaDay()) {
  const fulu = source === FULU
  const date = fulu ? '2025-11-14' : source.match(guidePattern)?.slice(1).join('-')
  if (!date || date > today || !allowed(source)) return []
  const text = htmlToText(html)
  if (fulu ? !/福禄美食地图/.test(text) : !text.includes(date)) return []
  const lines = text.split('\n').map((s) => s.trim()).filter(Boolean)
  const rows = []
  let section = ''
  for (const [i, line] of lines.entries()) {
    if (/^(上一篇|下一篇|相关推荐)/.test(line)) break
    if (/^\d{2}[\u4e00-\u9fff]{2,12}$/.test(line)) section = line.match(topic)?.[0] || ''
    let name, address
    if (fulu) {
      if (!/^📍推荐地址：福禄镇/.test(line) || !/^\d{2}$/.test(lines[i - 3])) continue
      name = lines[i - 2]
      address = '沙湾区' + line.split('：')[1]
    } else {
      const pair = line.match(/^([^:：]{2,42})\s*[:：]\s*([^:：]{5,64})$/u)
      if (!pair) continue
      name = pair[1].replace(/地址$/, '').trim()
      address = pair[2].replace(/^(?:四川省)?(?:乐山市)?/, '').trim()
    }
    const district = districtNames.find((s) => address.startsWith(s))
    if (!district) continue
    // 一条列出多家分店的名录只取首个明确位置，不能拼成一个地图搜索地址。
    const area = address.slice(district.length).trim().split(/[、；](?=.{2,8}(?:区|县|市))/)[0]
    if (name.length < 2 || name.length > 36 || !/^[\u4e00-\u9fff\da-zA-Z·•（）()&. —-]+$/u.test(name)) continue
    if (/地址|电话|联系人|景区|博物馆|非遗馆|停业|暂停|闭店|注销|搬迁|图源|^(?:店名|推荐|美食|刀削面|家乡汤圆|地摊火锅)$/.test(name)) continue
    if (area.length < 4 || area.length > 48 || !/[\u4e00-\u9fff].*\d[^号]{0,10}号/.test(area)) continue
    if (/\d{7}|电话|微信|联系|停业|暂停|注销|关闭|迁至|网址|[<>@&]|https?/i.test(area + name)) continue
    const dish = name.match(DISH)?.[0] || name.match(food)?.[0]
    if (dish === name || (!dish && !section && !fulu)) continue
    const category = name.includes('牛肉饼') ? '牛肉饼' : dish || section || '本地餐饮'
    const fingerprint = norm(name) + '|' + norm(area)
    rows.push({
      name, county: restaurantCounties[district], area, category, kind: '吃', fingerprint,
      source, sourceName: fulu ? '沙湾发布' : '恒旅网', sourceDomain: new URL(source).hostname,
      publishedAt: date, status: 'listed', reviewNote: '公开美食名录自动收录，营业情况以门店为准',
    })
  }
  // 新链接须明确是多店、美食主题的地址名录，不接受散文中零星提及的地址。
  if (!GUIDES.includes(source) && (rows.length < 3 || !/美食|小吃|逛吃|寻味|味在嘉州/.test(text))) return []
  return rows
}

export async function syncDirectory({ db, read = readGuide, today = chinaDay() }) {
  const stats = { sources: [], found: 0, added: 0, duplicates: 0, failed: 0 }
  let latest = []
  try { latest = guideLinks(await read(DIRECTORY_INDEX), today) } catch {
    stats.sources.push({ url: DIRECTORY_INDEX, failed: true })
    stats.failed++
  }
  const base = dailyBoard(today, { keepReserve: true })
  const saved = await db.discovery.findMany({ select: { name: true, area: true, county: true, category: true } })
  const known = [...base.shops, ...base.reserve, ...saved]
  const additions = []
  for (const url of new Set([...latest, ...GUIDES])) {
    try {
      const rows = parseDirectory(await read(url), url, today)
      const failed = GUIDES.includes(url) && !rows.length
      stats.sources.push({ url, count: rows.length, failed })
      if (failed) stats.failed++
      stats.found += rows.length
      for (const row of rows) {
        if (known.some((item) => sameShop(item, row))) { stats.duplicates++; continue }
        known.push(row)
        additions.push(row)
      }
    } catch {
      stats.sources.push({ url, failed: true })
      stats.failed++
    }
  }
  if (additions.length) {
    stats.added = await db.$transaction(async (tx) => {
      let added = 0
      for (const data of additions) {
        const id = randomUUID()
        const saved = await tx.discovery.upsert({
          where: { fingerprint: data.fingerprint }, update: {}, create: { ...data, id }, select: { id: true },
        })
        if (saved.id === id) added++
      }
      return added
    }, { timeout: 15000 })
    stats.duplicates += additions.length - stats.added
  }
  return stats
}

// 复用应用现有的每日刷新任务。按乐山日期占位，避免同一天重启重复抓取。
export async function refreshDirectory({ db, trigger = 'clock', today = chinaDay(), read }) {
  const id = trigger === 'clock' ? 'food-directory:' + today : undefined
  let run
  try {
    run = await db.jobRun.create({
      data: { id, name: 'food-directory', ok: false, detail: JSON.stringify({ trigger }) },
    })
  } catch (e) {
    if (id && e.code === 'P2002') return { skipped: true }
    throw e
  }
  let report
  try {
    report = await syncDirectory({ db, read, today })
  } catch {
    report = { failed: 1, added: 0, error: '名录同步失败，保留上次数据' }
  }
  const ok = !report.failed && report.found > 0
  await db.jobRun.update({
    where: { id: run.id },
    data: { ok, finishedAt: new Date(), detail: JSON.stringify({ trigger, ...report }) },
  })
  return { ...report, ok }
}
