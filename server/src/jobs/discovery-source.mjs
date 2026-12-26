// 乐山新闻网首页列出的市、区县新闻站。融媒分享页可以解析，首页是演示页，不作为新闻列表。
export const DISCOVERY_SOURCES = [
  ['www', '乐山'], ['qw', '犍为'], ['szq', '市中区'], ['sw', '沙湾'], ['wtq', '五通桥'],
  ['jy', '井研'], ['mc', '沐川'], ['eb', '峨边'], ['mb', '马边'], ['jkh', '金口河'],
].map(([host, name]) => ({ url: 'https://' + host + '.leshan.cn/', sourceName: name + '新闻网' }))

const NEWS = new Map(DISCOVERY_SOURCES.map((s) => [new URL(s.url).hostname, s.sourceName]))
NEWS.set('rmt.leshan.cn', '乐山新闻网·融媒')
const PICTURE_HOSTS = new Set([...NEWS.keys(), 'mobile.leshan.cn'])
const MAX_BYTES = 2 * 1024 * 1024
const DAY = 86400000
const MAX_AGE_DAYS = 180

// 本地或服务器的时区设置都不影响乐山日历。
export const chinaDay = (now = new Date()) => new Date(now.getTime() + 8 * 3600000).toISOString().slice(0, 10)
export function isRecentArticle(day, today = chinaDay()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false
  const t = Date.parse(day)
  const age = Date.parse(today) - t
  return age >= 0 && age < MAX_AGE_DAYS * DAY && new Date(t).toISOString().slice(0, 10) === day
}

function permitted(u, hosts) {
  return u.protocol === 'https:' && !u.username && !u.password && !u.port && hosts.has(u.hostname)
}

export function isDiscoveryURL(url) {
  try {
    const u = new URL(url)
    if (!permitted(u, NEWS)) return false
    // 只读公开文章，排除其他栏目、外部跳转页和带操作参数的链接。
    return /^\/(?:Home\/Article\/[\w-]+={0,2}|html\/[\w-]+\/20\d{2}\/\d{1,2}\/\d{1,2}\/(?:view_[\w-]+|\d+_share)\.html)$/i.test(u.pathname)
      && (!u.search || /^\?t=\d+$/.test(u.search))
  } catch { return false }
}

export function fetchDiscoveryPage(url) {
  return fetchPublicHtml(url, (target) => isDiscoveryURL(target) || DISCOVERY_SOURCES.some((s) => s.url === target))
}

export async function fetchPublicHtml(url, allowed) {
  const signal = AbortSignal.timeout(7000)
  // 每一跳都校验；首页只允许表中固定的列表路径。
  for (let hop = 0; hop <= 2; hop++) {
    if (!allowed(url)) throw new Error('非许可新闻页面')
    const res = await fetch(url, {
      headers: { 'User-Agent': 'JiazhouWenmai/1.0', 'Accept-Language': 'zh-CN,zh;q=0.9' },
      signal, redirect: 'manual',
    })
    if (res.status >= 300 && res.status < 400 && res.headers.has('location')) {
      await res.body?.cancel()
      url = new URL(res.headers.get('location'), url).href
      continue
    }
    if (!res.ok || !res.body || !/text\/html|application\/xhtml/i.test(res.headers.get('content-type') || '')) {
      await res.body?.cancel()
      throw new Error('新闻页响应异常 HTTP ' + res.status)
    }
    let bytes = 0
    const chunks = []
    for await (const chunk of res.body) {
      bytes += chunk.byteLength
      if (bytes > MAX_BYTES) throw new Error('新闻页超过大小限制')
      chunks.push(chunk)
    }
    return Buffer.concat(chunks).toString('utf8')
  }
  throw new Error('新闻页重定向次数超限')
}

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', mdash: '—', ndash: '–' }
const decode = (s) => s
  .replace(/&([a-z]+);/gi, (m, k) => ENT[k.toLowerCase()] ?? m)
  .replace(/&#(x[0-9a-f]+|\d+);/gi, (m, k) => {
    const n = /^x/i.test(k) ? parseInt(k.slice(1), 16) : Number(k)
    return n <= 0x10ffff ? String.fromCodePoint(n) : ''
  })
function clean(html) {
  return html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
}
function attr(tag, name) {
  return decode(tag.match(new RegExp('(?:^|\\s)' + name + '\\s*=\\s*["\']([^"\']+)["\']', 'i'))?.[1] || '')
}

const FOOD_HINT = /小吃|美食|抄手|豆腐脑|钵钵鸡|跷脚牛肉|米线|茶饮|奶茶|火锅|烧烤|早餐|夜宵|新店|小店|老店|餐馆|实体店|开业|逛吃|探店|风味|味道|寻味|好吃|餐厅|鱼庄|甜皮鸭|叶儿粑|烧麦|蛋烘糕|油炸|串串|鳝丝|餐饮|食客|羊肉汤|家宴|刨汤|舌尖|美味|小馆|食在|烟火味|面馆/

export function extractArticleLinks(html, base) {
  const out = new Map()
  for (const [, attrs, body] of clean(html).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const href = attr(attrs, 'href')
    if (!href) continue
    let target
    try { target = new URL(href, base) } catch { continue }
    if (!isDiscoveryURL(target)) continue
    target.hash = ''
    target.search = '' // 融媒分享页 ?t= 时间戳
    const title = (attr(attrs, 'title') || decode(body.replace(/<[^>]*>/g, '')).trim() || attr(body, 'alt')).trim().replace(/\s+/g, ' ')
    if (title.length < 4 || title.length > 100 || !FOOD_HINT.test(title)) continue
    out.set(target.href, {
      url: target.href, title, sourceName: NEWS.get(target.hostname),
      publishedAt: dateIn(target.pathname),
    })
  }
  return [...out.values()]
}

function dateIn(input) {
  const m = input.match(/(20\d\d)[年./-](\d{1,2})[月./-](\d{1,2})(?!\d)/)
  return m ? [m[1], m[2].padStart(2, '0'), m[3].padStart(2, '0')].join('-') : ''
}

// 列表中的 /Home/Article/... 没有日期，仅读正文元数据，不把页脚或活动日期当发布日期。
export function publicationDate(html, url) {
  const page = decode(clean(html))
  const time = page.match(/<(?:span|div)\b[^>]*class=["'](?:addtime|article-meta|article-time|wb_time)["'][^>]*>([\s\S]{0,1000}?)<\/(?:div|span)>/i)
  return dateIn(time?.[1] || '') || dateIn(page.match(/发布时间\s*[:：]\s*([^<]{1,24})/)?.[1] || '') || dateIn(new URL(url).pathname)
}

function articleBody(html) {
  const page = clean(html)
  const start = page.match(/<div\b[^>]*(?:id=["']p_content["']|class=["'](?:wb_content|content-text|article-text)["'])[^>]*>/i)
  if (!start) return page.split(/<footer\b|<div\b[^>]*class=["'](?:foot|footer|share|statement)\b/i)[0]
  const body = page.slice(start.index + start[0].length)
  let depth = 1
  for (const token of body.matchAll(/<\/?div\b[^>]*>/gi)) {
    depth += token[0].startsWith('</') ? -1 : 1
    if (!depth) return body.slice(0, token.index)
  }
  return body
}

export function htmlToText(html) {
  return decode(articleBody(html)
    .replace(/<br\s*\/?>|<\/(?:p|div|h[1-6]|li|section)>/gi, '\n')
    .replace(/<[^>]*>/g, ''))
    .replace(/[ \t\u00a0]+/g, ' ').replace(/\r/g, '').replace(/\n{2,}/g, '\n').trim().slice(0, 9000)
}

// 用户主动选图时只给出站内候选；不会自动采纳或存图片。
export function extractArticleImages(html, base) {
  const out = new Map()
  for (const [tag] of articleBody(html).matchAll(/<img\b[^>]*>/gi)) {
    const src = attr(tag, 'src')
    if (!src) continue
    let url
    try { url = new URL(src, base) } catch { continue }
    if (!permitted(url, PICTURE_HOSTS) || !/\.(jpe?g|png|webp)$/i.test(url.pathname)) continue
    if (/logo|icon|qrcode|ewm|view_bottom|\d+x\d+\./i.test(url.pathname)) continue
    const alt = attr(tag, 'alt').slice(0, 120)
    const repost = /小红书|抖音|来自.{0,6}网页版|@[\w\u4e00-\u9fa5]{2,20}/i.test(alt)
    out.set(url.href, {
      url: url.href, alt, from: repost ? 'platform-repost' : 'official',
      note: repost ? '原文转载图，请核对授权' : '原文配图，待管理员确认',
    })
  }
  return [...out.values()]
}

export const DISH = /豆腐脑|钵钵鸡|跷脚牛肉|甜皮鸭|豆花饭|抄手|米线|烧烤|火锅|麻辣烫|油炸串串|叶儿粑|烧麦|蛋烘糕|茶饮|奶茶|小吃|西坝豆腐|临江鳝丝|羊肉汤|面馆|鱼馆|烤鱼|冰粉|豆腐干|泡粑|油炸|凉糕|饺子|串串|川菜/
const SHOP = /餐饮店|家常菜|餐厅|饭店|饭馆|小馆|食府|酒楼|鱼庄|小吃店|咖啡馆|私房菜|火锅店|甜品店/
const GENERIC = /^(?:美食|小吃|餐饮|牛肉|早餐|夜宵|豆腐|鳝丝|钵钵|烧烤店|餐馆|本地人|烤鸭|饮品店|小店|食客)$/
const ADDRESS = /路|街|巷|号|段|村|镇|组|广场|小区|坝|市场|里弄|大道/

// 仅从明确的店名 + 地址句式提取待审核线索。推荐地址列表不能跨过上一个地址。
export function extractByRules(text) {
  const items = []
  function add(name, area) {
    const dish = name.match(DISH)?.[0]
    if (!dish && !SHOP.test(name)) return
    items.push({ name, area, category: dish || '餐饮', kind: '吃' })
  }
  const names = /^(?:[一-龥\d·（）a-zA-Z]{3,28})$/
  for (const [, area, name] of text.matchAll(/(?:位于|坐落在)([一-龥\d]{3,25}(?:路|街|巷|号|村|镇|广场))的([一-龥\d·（）a-zA-Z]{3,28})(?=[，。,！；\n]|$)/g)) {
    add(name, area)
  }
  for (const [, area, list] of text.matchAll(/(?:^|[。！\n]|来到)在?([一-龥\d]{2,16}(?:路|街|巷|村|古镇|广场))，[^。！？，\n]{0,40}?(?:来到|走进|探访)([一-龥\d·（）a-zA-Z、]{3,100})(?=[，。,！；\n]|$)/g)) {
    for (const name of list.split('、').slice(0, 6)) add(name, area)
  }
  let prev = []
  for (const line of text.split('\n').map((s) => s.trim()).filter(Boolean)) {
    const addr = line.match(/^(?:📍\s*)?(?:推荐|店铺|门店)?地址[：:]\s*([^。；;，,\n]{3,45})/)
    if (addr) {
      const name = prev.find((s) => names.test(s) && (DISH.test(s) || SHOP.test(s)))
      if (name) add(name, addr[1])
      prev = []
    } else {
      prev = [line, ...prev.slice(0, 2)]
    }
  }
  return items
}

const COUNTY_BY_NAME = [
  ['shizhong', /市中区|乐山市区|中心城区|嘉州/],
  ['shawan', /沙湾/],
  ['wutongqiao', /五通桥/],
  ['jinkouhe', /金口河/],
  ['qianwei', /犍为/],
  ['jingyan', /井研/],
  ['jiajiang', /夹江/],
  ['muchuan', /沐川/],
  ['ebian', /峨边/],
  ['mabian', /马边/],
  ['emeishan', /峨眉山|峨眉/],
]
function inferCounty(...parts) {
  const s = parts.join(' ')
  for (const [id, re] of COUNTY_BY_NAME) if (re.test(s)) return id
  return ''
}

const normalize = (s) => String(s || '').replace(/[\s（）()·、，,。.：:；;"'“”‘’]/g, '').toLowerCase()

// 模型和规则共用硬校验。未经人工审核的图片、正文、评分和营业状态都不写入数据库。
export function validateCandidates(items, text, article) {
  const rows = new Map()
  for (const x of items) {
    if (x?.kind !== '吃' || typeof x.name !== 'string' || typeof x.area !== 'string') continue
    const name = x.name.trim()
    const area = x.area.trim()
    if (name.length < 3 || name.length > 32 || GENERIC.test(name)) continue
    if (name.match(DISH)?.[0] === name || name.match(SHOP)?.[0] === name) continue
    if (area.length < 3 || area.length > 60 || !ADDRESS.test(area) || /\d{8,}|https?:|@|[\r\n]/.test(area + name)) continue
    if (!text.includes(name) || !text.includes(area)) continue
    const category = String(x.category || '').trim().slice(0, 20)
    const desc = String(x.desc || '').trim().slice(0, 20)
    const fingerprint = normalize(name) + '|' + normalize(area)
    rows.set(fingerprint, {
      name, area, kind: '吃', fingerprint,
      category: category && text.includes(category) ? category : '餐饮',
      desc: desc && text.includes(desc) && !/\d{8,}/.test(desc) ? desc : '',
      county: inferCounty(area) || inferCounty(article.sourceName) || inferCounty(article.title),
      source: article.url, sourceName: article.sourceName, sourceDomain: new URL(article.url).hostname,
      publishedAt: article.publishedAt, status: 'pending',
    })
  }
  return [...rows.values()]
}
