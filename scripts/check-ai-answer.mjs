// 连接本机已配置的模型，使用和整页、悬浮窗相同的问答逻辑。仅发送公开示例。
import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({
  configFile: false, appType: 'custom', server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
const base = process.env.CHECK_API_BASE || 'http://127.0.0.1:8787'
try {
  const { answerQuestion } = await server.ssrLoadModule('/src/utils/agentChat.js')
  const { agents } = await server.ssrLoadModule('/src/utils/agents.js')
  const status = await (await fetch(base + '/api/ai/status', { signal: AbortSignal.timeout(5000) })).json()
  assert.ok(status.configured, '未配置本地问答服务')
  const complete = async (messages, signal, purpose) => {
    const res = await fetch(base + '/api/ai/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages, purpose }), signal,
    })
    if (!res.ok) throw new Error('问答服务返回 ' + res.status)
    return (await res.json()).text
  }
  const cases = [
    ['qa', '乐山大佛是谁修的？', /海通/],
    ['qa', '它有多高？', /71\s*米|七十一米/],
    ['qa', '犍为有不辣的小吃吗？', /叶儿粑|泡粑/],
    ['qa', '那峨眉山呢？', /峨眉|叶儿粑|雪魔芋/],
    ['qa', '带孩子在夹江做半天研学，怎么安排？', /夹江|造纸|竹纸|年画/],
    ['reviewer', '核对：乐山大佛高71米，开凿于宋代。', /唐|713/],
  ]
  const history = []
  const failures = []
  for (const [id, question, expected] of cases) {
    const start = Date.now()
    const reply = await answerQuestion({
      agent: agents[id], question, history: id === 'qa' ? history : [], configured: true,
      signal: AbortSignal.timeout(100_000), complete, refresh: async () => {},
    })
    console.log(question, reply.mode, Date.now() - start + 'ms', reply.refs.map((d) => d.name).join(' | '))
    console.log(reply.text.slice(0, 650))
    if (reply.mode !== 'model' || !expected.test(reply.text) || !reply.refs.length) failures.push(question)
    if (id === 'qa') history.push({ role: 'user', text: question }, { role: 'assistant', ...reply })
  }
  assert.deepEqual(failures, [])
} finally {
  await server.close()
}
