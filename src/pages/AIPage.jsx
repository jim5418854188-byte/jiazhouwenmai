import { useState, useEffect, useRef } from 'react'
import { useLocation, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Send, Settings, X, Bot, AlertTriangle, ExternalLink,
  ChevronRight, Sparkles,
} from 'lucide-react'
import { agents, buildSystemPrompt, localReply } from '../utils/agents'
import { search, findDoc, refreshCommunityDocs } from '../utils/knowledge'
import { chatLLM } from '../utils/llm'
import './AIPage.css'

const AGENT_ORDER = ['scholar', 'inheritor', 'guide', 'reviewer']

function welcomeMsg(agent) {
  return {
    role: 'assistant',
    agent: agent.id,
    text: `你好，我是「${agent.name}」。${agent.desc}。你可以直接提问，或点下方的示例问题。`,
    refs: [],
  }
}

export default function AIPage() {
  const location = useLocation()
  // 跳转时可指定智能体角色（如详情页的"史料勘误"入口直接切到 reviewer）
  const initAgentId = location.state?.agent && agents[location.state.agent]
    ? location.state.agent
    : 'scholar'
  const [agentId, setAgentId] = useState(initAgentId)
  // 上下文绑定：由详情页 / 畅游页跳转带入，如 { type:'heritage', id:'jiajiang-zhuzhi', name:'夹江竹纸' }
  const [context, setContext] = useState(location.state?.context || null)
  const [messages, setMessages] = useState(() => {
    const c = location.state?.context
    const base = welcomeMsg(agents[initAgentId])
    if (!c) return [base]
    return [base, {
      role: 'assistant',
      agent: initAgentId,
      text: `已绑定上下文「${c.name}」。接下来你的提问会优先以这条地方志资料为依据作答；点右侧"解除绑定"可恢复自由提问。`,
      refs: [],
    }]
  })
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [apiKey, setApiKey] = useState(localStorage.getItem('llm_api_key') || import.meta.env.VITE_DEEPSEEK_API_KEY || '')
  const [baseUrl, setBaseUrl] = useState(localStorage.getItem('llm_base_url') || '')
  const [model, setModel] = useState(localStorage.getItem('llm_model') || '')
  const [notice, setNotice] = useState('')
  const scrollRef = useRef(null)

  const agent = agents[agentId]

  // 自动滚动到底部
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, loading])

  // 接收首页 / 详情页传入的问题（可同时指定角色与条目上下文）
  useEffect(() => {
    const st = location.state || {}
    if (st.question) {
      window.history.replaceState({}, document.title)
      handleSend(st.question, st.agent ? agents[st.agent] : undefined)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const switchAgent = (id) => {
    if (id === agentId) return
    setAgentId(id)
    setMessages([welcomeMsg(agents[id])])
    setNotice('')
  }

  const saveSettings = () => {
    localStorage.setItem('llm_api_key', apiKey)
    localStorage.setItem('llm_base_url', baseUrl)
    localStorage.setItem('llm_model', model)
    setShowSettings(false)
  }

  // 清除浏览器里保存的旧 key（例如已退役的密钥），回到系统默认配置。
  // localStorage 优先级高于 .env.local，旧 key 不清会一直覆盖新配置。
  const resetSettings = () => {
    localStorage.removeItem('llm_api_key')
    localStorage.removeItem('llm_base_url')
    localStorage.removeItem('llm_model')
    setApiKey('')
    setBaseUrl('')
    setModel('')
    setShowSettings(false)
  }

  async function handleSend(raw, agentOverride) {
    const question = (typeof raw === 'string' ? raw : input).trim()
    if (!question || loading) return
    const active = agentOverride || agent
    setInput('')
    setNotice('')

    const userMsg = { role: 'user', text: question }
    const history = [...messages, userMsg]
    setMessages(history)
    setLoading(true)

    // 1. 本地知识库检索；若绑定了条目上下文，则该条资料置顶参与作答
    await refreshCommunityDocs()
    let refs = search(question, 4)
    const pinned = context ? findDoc(context.type, context.id) : null
    if (pinned) {
      refs = [pinned, ...refs.filter((d) => !(d.type === pinned.type && d.id === pinned.id))].slice(0, 4)
    }

    try {
      if (apiKey) {
        // 2a. 调用大模型（RAG：system prompt 注入本地资料）
        const convo = messages
          .filter((m) => m.text)
          .slice(-8)
          .map((m) => ({
            role: m.role === 'user' ? 'user' : 'assistant',
            content: m.text,
          }))
        const llmMessages = [
          { role: 'system', content: buildSystemPrompt(active, refs) },
          ...convo,
          { role: 'user', content: question },
        ]
        const text = await chatLLM(apiKey, baseUrl, model, llmMessages)
        setMessages((prev) => [...prev, { role: 'assistant', agent: active.id, text, refs }])
      } else {
        // 2b. 无 key：本地模板回复（基于检索，不杜撰）
        const result = localReply(active, refs, question)
        setMessages((prev) => [...prev, { role: 'assistant', agent: active.id, text: result.text, refs: result.refs }])
      }
    } catch (e) {
      // 接口失败时降级为本地回复
      const result = localReply(active, refs, question)
      setMessages((prev) => [...prev, {
        role: 'assistant', agent: active.id,
        text: `（大模型调用失败，已切换为本地知识库模式）\n${result.text}`,
        refs: result.refs,
      }])
      setNotice(e.message || '调用失败')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="ai-page">
      <div className="ai-top">
        <div>
          <h1 className="ai-title">文脉智能体</h1>
        <p className="ai-sub">
          <AlertTriangle size={13} />
          AI 为辅助解读，所有回答基于本地地方志与官方资料，权威内容以原文为准
        </p>
      </div>
        <button className="ai-settings-btn" onClick={() => setShowSettings(true)}>
          <Settings size={17} /> 模型设置
        </button>
      </div>

      {/* 角色选择 */}
      <div className="ai-agents">
        {AGENT_ORDER.map((id) => {
          const a = agents[id]
          const Icon = a.icon
          const active = id === agentId
          return (
            <button
              key={id}
              className={`ai-agent ${active ? 'active' : ''}`}
              onClick={() => switchAgent(id)}
            >
              <span className="ai-agent-role">{a.role}</span>
              <Icon size={24} className="ai-agent-icon" />
              <span className="ai-agent-name">{a.name}</span>
              <span className="ai-agent-desc">{a.desc}</span>
            </button>
          )
        })}
      </div>

      {/* 条目上下文绑定提示 */}
      {context && (
        <div className="ai-context">
          <Sparkles size={14} />
          <span>已绑定</span>
          <span className="ai-context-name">{context.name}</span>
          {context.typeName && <span className="ai-context-type">· {context.typeName}</span>}
          <button
            className="ai-context-clear"
            onClick={() => setContext(null)}
            title="解除上下文绑定"
          >
            <X size={13} /> 解除绑定
          </button>
        </div>
      )}

      {/* 对话窗口 */}
      <div className="ai-chat">
        <div className="ai-messages" ref={scrollRef}>
          <AnimatePresence initial={false}>
            {messages.map((m, i) => (
              <motion.div
                key={i}
                className={`ai-msg ${m.role === 'user' ? 'is-user' : 'is-bot'}`}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
              >
                {m.role === 'assistant' && (
                  <div className="ai-avatar">
                    <Bot size={18} />
                  </div>
                )}
                <div className="ai-bubble">
                  <p className="ai-bubble-text">{m.text}</p>
                  {m.refs && m.refs.length > 0 && (
                    <div className="ai-refs">
                      <span className="ai-refs-label"><Sparkles size={12} /> 参考来源</span>
                      {m.refs.map((r) => {
                        const key = `${r.type}-${r.id}`
                        const inner = (
                          <>
                            <span className="ai-ref-type">{r.typeName}</span>
                            {r.name}
                          </>
                        )
                        if (r.type === 'relics' || r.type === 'heritage') {
                          return (
                            <Link key={key} to={`/detail/${r.type}/${r.id}`} className="ai-ref">
                              {inner} <ChevronRight size={11} />
                            </Link>
                          )
                        }
                        if (r.type === 'scenic' || r.type === 'foods') {
                          return (
                            <Link key={key} to="/travel" className="ai-ref">
                              {inner} <ChevronRight size={11} />
                            </Link>
                          )
                        }
                        if (r.type === 'figures') {
                          return (
                            <Link key={key} to={`/figures?p=${r.id}`} className="ai-ref">
                              {inner} <ChevronRight size={11} />
                            </Link>
                          )
                        }
                        if (r.type === 'routes') {
                          return (
                            <Link key={key} to="/study" className="ai-ref">
                              {inner} <ChevronRight size={11} />
                            </Link>
                          )
                        }
                        return (
                          <a key={key} href={r.source} target="_blank" rel="noreferrer" className="ai-ref">
                            {inner} <ExternalLink size={11} />
                          </a>
                        )
                      })}
                    </div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {loading && (
            <div className="ai-msg is-bot">
              <div className="ai-avatar"><Bot size={18} /></div>
              <div className="ai-bubble ai-typing">
                <span /><span /><span />
              </div>
            </div>
          )}
        </div>

        {/* 示例问题 */}
        <div className="ai-examples">
          {agent.examples.map((q) => (
            <button key={q} onClick={() => handleSend(q)} disabled={loading}>
              {q}
            </button>
          ))}
        </div>

        {/* 输入区 */}
        <div className="ai-input">
          <input
            value={input}
            placeholder={`向「${agent.name}」提问，回车发送……`}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            disabled={loading}
          />
          <button onClick={() => handleSend()} disabled={loading || !input.trim()}>
            <Send size={17} />
          </button>
        </div>
      </div>

      {notice && <p className="ai-notice">{notice}</p>}

      {/* 设置弹窗 */}
      <AnimatePresence>
        {showSettings && (
          <motion.div
            className="ai-modal-mask"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setShowSettings(false)}
          >
            <motion.div
              className="ai-modal"
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ai-modal-head">
                <h3>大模型设置</h3>
                <button onClick={() => setShowSettings(false)}><X size={18} /></button>
              </div>
              <p className="ai-modal-tip">
                不填也能用：系统会基于本地知识库作答，且不会编造。
                填入后将调用真实大模型（RAG 仍会先检索本地权威资料）。
                <br />本机浏览器保存的 Key 优先级最高；若更换过密钥或遇到鉴权失败，请点「清除本机配置」。
              </p>
              <label>API Key</label>
              <input
                type="password"
                value={apiKey}
                placeholder="sk-...（仅保存在本机浏览器）"
                onChange={(e) => setApiKey(e.target.value)}
              />
              <label>接口地址（可选 · 兼容 OpenAI 协议）</label>
              <input
                value={baseUrl}
                placeholder="https://your-llm-endpoint/v1"
                onChange={(e) => setBaseUrl(e.target.value)}
              />
              <label>模型名（可选）</label>
              <input
                value={model}
                placeholder="模型名称"
                onChange={(e) => setModel(e.target.value)}
              />
              <button className="ai-modal-save" onClick={saveSettings}>保存</button>
              <button className="ai-modal-reset" onClick={resetSettings}>清除本机配置 / 恢复系统默认</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
