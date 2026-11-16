// 端到端回归检查：本地知识检索 + 本地后端 DeepSeek 代理
// 使用前先启动后端：npm --prefix server start
import { createServer } from 'vite'

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
const BASE = process.env.CHECK_API_BASE || 'http://127.0.0.1:8787'

try {
  const k = await server.ssrLoadModule('/src/utils/knowledge.js')
  const a = await server.ssrLoadModule('/src/utils/agents.js')

  const cases = [
    { q: '吃什么呢', history: [] },
    { q: '在犍为吃什么呢', history: [] },
    { q: '吃什么呢', history: [{ role: 'user', text: '犍为一日研学怎么安排？' }] },
    { q: '乐山有哪些小吃街？', history: [] },
  ]

  for (const c of cases) {
    const resolved = k.resolveQuestion(c.q, c.history)
    const refs = k.search(resolved, 6, c.history)
    const messages = [
      { role: 'system', content: a.buildSystemPrompt(a.agents.qa, refs) },
      ...c.history.map((m) => ({ role: m.role, content: m.text })),
      { role: 'user', content: c.q },
    ]
    const res = await fetch(`${BASE}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages }),
    })
    const data = await res.json()
    console.log(`\n===== ${c.q} (HTTP ${res.status}) =====`)
    console.log(data.text ? data.text.slice(0, 900) : JSON.stringify(data))
  }
} finally {
  await server.close()
}
