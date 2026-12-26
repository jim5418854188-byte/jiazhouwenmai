import { useCallback, useEffect, useRef, useState } from 'react'
import { agents, normalizeAgentId } from '../utils/agents'
import { answerQuestion } from '../utils/agentChat'
import { fetchAIStatus } from '../utils/llm'

function welcome(agent, context) {
  return [{
    role: 'assistant', agent: agent.id, refs: [],
    text: context ? '正在查看「' + context.name + '」。你可以直接围绕这条档案提问。'
      : agent.id === 'reviewer'
        ? '把要核对的乐山文史原文贴过来。我会逐条比对资料，指出冲突和还无法确认的地方。'
        : '你好！我可以查乐山文史、讲非遗、推荐小吃，也能按你的时间安排研学。想从哪里聊起？',
  }]
}

// 两个入口共享问答行为。每个角色的对话只留在当前页面，切换角色时中止尚未完成的请求。
export function useAgentChat(initial) {
  const [agentId, setAgentId] = useState(() => normalizeAgentId(initial?.agent))
  const [context, setContext] = useState(initial?.context || null)
  const [threads, setThreads] = useState(() => ({
    [agentId]: initial?.thread?.length ? initial.thread : welcome(agents[agentId], context),
  }))
  const [input, setInput] = useState(initial?.draft || '')
  const [loading, setLoading] = useState(false)
  const [preview, setPreview] = useState(null)
  const [aiStatus, setAiStatus] = useState({ configured: false, model: '' })
  const statusRequest = useRef(null)
  const current = useRef(null)
  const agent = agents[agentId]
  const messages = threads[agentId]

  const refreshStatus = useCallback(() => {
    const request = fetchAIStatus()
    statusRequest.current = request
    request.then((s) => { if (statusRequest.current === request) setAiStatus(s) })
  }, [])

  useEffect(() => {
    refreshStatus()
    return () => {
      current.current?.abort()
      statusRequest.current = null
    }
  }, [refreshStatus])

  function cancel() {
    current.current?.abort()
    current.current = null
    setLoading(false)
  }

  function switchAgent(id) {
    if (id === agentId) return
    cancel()
    setThreads((prev) => prev[id] ? prev : { ...prev, [id]: welcome(agents[id], context) })
    setAgentId(id)
    setInput('')
  }

  function resetChat() {
    cancel()
    setContext(null)
    setThreads({ [agentId]: welcome(agent, null) })
    setInput('')
  }

  async function handleSend(raw) {
    const question = (typeof raw === 'string' ? raw : input).trim()
    if (!question || current.current) return
    const request = new AbortController()
    current.current = request
    setInput('')
    setPreview(null)
    setLoading(true)
    const add = (msg) => setThreads((prev) => ({ ...prev, [agentId]: [...prev[agentId], msg] }))
    add({ role: 'user', text: question })
    try {
      const answer = await answerQuestion({
        agent, question, history: messages, context, signal: request.signal,
        onPreview: setPreview,
        configured: statusRequest.current?.then((s) => s.configured) ?? aiStatus.configured,
      })
      if (!request.signal.aborted) add({ role: 'assistant', agent: agentId, ...answer })
    } catch {
      if (!request.signal.aborted) add({ role: 'assistant', agent: agentId, text: '这次没能完成检索，请稍后重试。', refs: [], skipContext: true })
    } finally {
      if (current.current === request) {
        current.current = null
        setLoading(false)
      }
    }
  }

  return {
    agent, agentId, messages, input, setInput, loading, handleSend, switchAgent, resetChat,
    context, setContext, aiStatus, refreshStatus, preview,
  }
}
