// 本地回归，无需启动后端，不会消耗模型额度。
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
try {
  const k = await server.ssrLoadModule('/src/utils/knowledge.js')
  const { answerQuestion, citedReply, refPath } = await server.ssrLoadModule('/src/utils/agentChat.js')
  const { agents } = await server.ssrLoadModule('/src/utils/agents.js')
  const user = (text) => ({ role: 'user', text })
  const ask = (question, opts = {}) => answerQuestion({
    agent: agents.qa, question, configured: false, refresh: async () => {}, ...opts,
  })
  const cases = [
    ['吃什么呢', 'guide-city-streets'],
    ['乐山有哪些小吃街？', 'guide-city-streets'],
    ['在犍为吃什么呢', 'guide-qianwei-snacks'],
    ['吃什么呢', 'guide-qianwei-snacks', '犍为一日研学怎么安排？'],
    ['那峨眉山呢？', 'guide-emei-cakes', '犍为有不辣的小吃吗？'],
    ['它有多高？', 'leshan-buddha', '乐山大佛是谁修的？'],
    ['门票多少？', 'suoluo', '嘉阳小火车是什么？'],
    ['怎么造出来的？', 'jiajiang-zhuzhi', '夹江竹纸为什么叫贡纸？'],
    ['夹江亲子研学半天怎么安排？', 'route-jiajiang'],
    ['井研有哪些非遗？', 'jingyan-nongminhua'],
  ]
  for (const [q, id, prev] of cases) {
    const history = prev ? [user(prev)] : []
    const refs = k.search(q, 5, history)
    assert.ok(k.isLocalQuestion(q, refs, history), q)
    assert.equal(refs[0]?.id, id, q + ' 首条返回 ' + refs[0]?.name + '/' + refs[0]?.id)
  }
  const history = [user('犍为吃什么'), { role: 'assistant', text: '顺便介绍峨眉山、井研' }]
  assert.match(k.resolveQuestion('吃啥', history), /犍为/)
  assert.doesNotMatch(k.resolveQuestion('那峨眉山呢', history), /犍为/)
  assert.match(k.resolveQuestion('那峨眉山呢', history), /小吃/)
  assert.ok(k.search('夹江有哪些非遗？', 10).every((d) => d.county === 'jiajiang' && d.type === 'heritage'))
  assert.ok(k.search('不辣的小吃推荐').every((d) => !/红油|辣/.test(d.taste)))
  assert.match((await ask('票价多少？', { history: [user('嘉阳小火车')] })).text, /80元起/)
  assert.match((await ask('它有多高？', { context: { type: 'relics', id: 'leshan-buddha' } })).text, /71米/)
  assert.match((await ask('夹江竹纸是怎么造出来的？')).text, /选竹.*抄纸/)
  const naming = await ask('嘉州为什么改名乐山？')
  assert.match(naming.text, /嘉州/)
  assert.match(naming.text, /乐山县/)
  for (const ref of naming.refs) {
    assert.match(refPath(ref), /^\/history\//)
    assert.equal(k.findDoc('timeline', ref.historyId), ref)
  }
  assert.equal(refPath(k.search('犍为研学路线')[0]), '/study?route=route-qianwei')
  let calls = 0
  const never = { configured: true, complete: async () => { calls++; return '' } }
  for (const question of ['成都小吃推荐', '重庆有哪些景点', '北京一日游', '帮我写代码']) {
    const result = await ask(question, { ...never, history, context: { type: 'relics', id: 'leshan-buddha' } })
    assert.ok(result.outOfDomain && !result.refs.length, question)
  }
  for (const question of ['你好', '你能做什么？', '谢谢', '我附近有什么小吃？', '今天天气如何？']) {
    const result = await ask(question, never)
    assert.ok(result.text && !result.outOfDomain && !result.refs.length, question)
  }
  assert.match((await ask('请帮我核对一下', { ...never, agent: agents.reviewer })).text, /原文/)
  assert.equal(calls, 0)

  const refs = k.search('乐山大佛是谁修的？', 4)
  const cited = citedReply('资料甲[2]，资料乙【资料1】，两者[1,2]。', refs)
  assert.deepEqual(cited.refs, [refs[1], refs[0]])
  assert.equal(cited.text, '资料甲[1]，资料乙[2]，两者[2][1]。')
  for (const bad of ['', '[1]', '未知说法[99]', '随便编一条', '请访问 https://example.com [1]']) {
    assert.equal(citedReply(bad, refs), null)
  }
  const safe = await ask('乐山大佛是谁修的？', { configured: true, complete: async () => '错误引用[99]' })
  assert.equal(safe.mode, 'fallback')
  assert.doesNotMatch(safe.text, /错误引用/)
  const empty = await ask('乐山大佛是谁修的？', { configured: true, complete: async () => { throw Error('offline') } })
  assert.equal(empty.mode, 'fallback')
  assert.match(empty.text, /海通/)
  let preview
  const reply = await ask('它有多高？', {
    history: [user('乐山大佛是谁修的？')], configured: Promise.resolve(true),
    onPreview: (info) => { preview = info },
    complete: async (messages) => {
      assert.match(messages.at(-1).content, /乐山大佛/)
      return '通高71米。[1]'
    },
  })
  assert.equal(reply.mode, 'model')
  assert.match(preview.text, /71米/)
  assert.equal(reply.refs.length, 1)
  console.log('通过：口语与追问、换区县、绑定档案、史料、路线深链、领域判断、引用编号、模型异常降级')
} finally {
  await server.close()
}
