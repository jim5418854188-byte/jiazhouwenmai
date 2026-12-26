// 离线测试。任务使用内存对象和固定页面，无数据库写入、网络或模型费用。
// node scripts/check-discovery.mjs
import assert from 'node:assert/strict'
import {
  chinaDay, DISCOVERY_SOURCES, extractArticleImages, extractArticleLinks, extractByRules,
  fetchDiscoveryPage, htmlToText, isDiscoveryURL, isRecentArticle, publicationDate, validateCandidates,
} from '../server/src/jobs/discovery-source.mjs'
import { executeDiscovery } from '../server/src/jobs/discover.mjs'

const today = '2026-12-24'
const base = 'https://qw.leshan.cn/'
const article = base + 'Home/Article/article_1=='
const list = '<a href="/Home/Article/article_1==">&#x7F8E;&#x98DF;探店记</a>'
const page = '<div class="wb_time">发布时间：<!--时间-->2026&#x5E74;12&#x6708;22&#x65E5;</div>' +
  '<div class="wb_content"><div>位于玉津镇测试路的示例餐饮店，今日开业。</div>' +
  '<img src="/upload/example.jpg" alt="店铺"/><img src="https://mobile.leshan.cn/example2.jpg" alt="来自小红书"/>' +
  '<img src="https://untrusted.example.net/other.jpg"/></div><footer>位于测试街的页脚餐饮店。</footer>'

assert.equal(chinaDay(new Date('2026-12-23T16:00:00Z')), today)
assert.ok(isRecentArticle('2026-12-22', today))
for (const day of ['2026-12-25', '2026-04-01', '2026-11-31', '', '明天']) assert.equal(isRecentArticle(day, today), false)
assert.equal(publicationDate(page, article), '2026-12-22')
assert.equal(publicationDate('<p>活动日期 2026-12-22</p>', article), '')
assert.equal(publicationDate('<span class="addtime">2026-12-19</span>', article), '2026-12-19')
assert.ok(isDiscoveryURL(article))
for (const url of [
  article.replace('https:', 'http:'), article.replace('qw.', 'fake.'), article.replace('qw.', 'user@qw.'),
  article.replace('.cn/', '.cn:8888/'), article + '?redirect=external', 'https://bbs.leshan.cn/Home/Article/a',
  'https://mp.weixin.qq.com/s/abc', 'https://www.leshan.cn.other.cn/Home/Article/a',
]) assert.equal(isDiscoveryURL(url), false)

const rmt = 'https://rmt.leshan.cn/html/a1100/2026/12/23/123_share.html'
const links = extractArticleLinks(list + list + '<a href="' + rmt + '?t=123"><img alt="小吃店开业"></a>' +
  '<a href="' + rmt + '?t=124" title="小吃店开业"></a><a href="https://example.net/article/x">探店报道</a>', base)
assert.deepEqual(links.map((s) => s.url), [article, rmt])
assert.equal(links[1].publishedAt, '2026-12-23')
const text = htmlToText(page)
assert.ok(!text.includes('页脚'))
assert.deepEqual(extractArticleImages(page, article).map((img) => img.from), ['official', 'platform-repost'])
const sample = { ...links[0], publishedAt: '2026-12-22' }
const items = extractByRules(text)
const candidate = validateCandidates([...items, ...items, { ...items[0], name: '虚构店名' }, { ...items[0], kind: '买' }], text, sample)
assert.equal(candidate.length, 1)
assert.equal(candidate[0].name, '示例餐饮店')
assert.equal(candidate[0].county, 'qianwei')
assert.equal(candidate[0].status, 'pending')
assert.equal(candidate[0].imageNote, undefined)
assert.equal(extractByRules('在测试街，一行人来到示例豆腐脑、示例甜皮鸭。').length, 2)
assert.equal(extractByRules('示例抄手\n📍推荐地址：测试街3号').length, 1)
assert.equal(extractByRules('地址：测试街3号').length, 0)

// 重定向到外站不能发起第二次请求。
const realFetch = globalThis.fetch
let attempts = 0
try {
  globalThis.fetch = async () => {
    attempts++
    return Response.redirect('https://example.net/other')
  }
  await assert.rejects(fetchDiscoveryPage(article), /非许可/)
  assert.equal(attempts, 1)
} finally {
  globalThis.fetch = realFetch
}

const jobs = new Map()
const rows = []
const db = {
  jobRun: {
    create({ data }) {
      const id = data.id || String(jobs.size)
      if (jobs.has(id)) throw Object.assign(new Error('duplicate'), { code: 'P2002' })
      jobs.set(id, { ...data, id })
      return { id }
    },
    update({ where, data }) { Object.assign(jobs.get(where.id), data) },
    findMany() { return [...jobs.values()] },
  },
  discovery: {
    findMany() { return rows },
    create({ data }) { rows.push(data) },
  },
}
const read = async (url) => url === base ? list : url === article ? page : ''
const opts = { db, read, today, model: null, trigger: 'clock' }
assert.equal((await executeDiscovery(opts)).added, 1)
assert.equal((await executeDiscovery(opts)).skipped, true)
assert.equal(jobs.size, 1)
assert.equal((await executeDiscovery({ ...opts, trigger: 'admin' })).added, 0)
assert.equal(rows.length, 1)
assert.equal(rows[0].status, 'pending')

// 模拟大量文章、采集失败及模型补充无结果，保证有上限、不生成假商户、保留已有数据。
const many = Array.from({ length: 15 }, (_, i) => list.replace('article_1', 'many_' + i)).join('')
const run = await executeDiscovery({
  ...opts, today: '2026-12-25', model: async () => [],
  read: async (url) => {
    if (url === base) return many
    if (url.endsWith('/')) return ''
    if (url.includes('many_1==')) throw new Error('示例异常')
    return page.replace('位于', '本周')
  },
})
assert.equal(run.sources.length, DISCOVERY_SOURCES.length)
assert.equal(run.articles, 12)
assert.equal(run.modelCalls, 3)
assert.equal(run.errors.length, 1)
assert.equal(run.ok, false)
assert.equal(rows.length, 1)
assert.ok([...jobs.values()].every((r) => r.finishedAt))
console.log('通过：乐山日期、来源与重定向、实体与正文解析、店名地址核验、待审、定时防重、限额及失败记录')
