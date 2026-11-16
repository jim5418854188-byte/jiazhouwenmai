// 本地回归检查：验证智能体对口语化美食问题的领域判断与资料召回
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true },
  appType: 'custom',
})

try {
  const k = await server.ssrLoadModule('/src/utils/knowledge.js')
  const cases = [
    { q: '吃什么呢', history: [] },
    { q: '在犍为吃什么呢', history: [] },
    { q: '吃什么呢', history: [{ role: 'user', text: '犍为一日研学怎么安排？' }] },
    { q: '乐山有哪些小吃街？', history: [] },
    { q: '成都火锅推荐', history: [] },
  ]

  for (const c of cases) {
    const resolved = k.resolveQuestion(c.q, c.history)
    const refs = k.search(resolved, 5, c.history)
    console.log(`\nQ: ${c.q}`)
    console.log(`resolved: ${resolved}`)
    console.log(`inDomain: ${k.isLocalQuestion(c.q, refs, c.history)}`)
    console.log(`refs: ${refs.map((d) => `${d.typeName}/${d.name}`).join(' | ') || '(none)'}`)
  }
} finally {
  await server.close()
}
