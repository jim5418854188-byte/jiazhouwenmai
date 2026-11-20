import { useState, useEffect, useRef } from 'react'
import { useLocation, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Send, Settings, X, Bot, AlertTriangle, ExternalLink,
  ChevronRight, Sparkles, Compass, MapPin, ScrollText, Route,
} from 'lucide-react'
import { agents, AGENT_ORDER, normalizeAgentId, buildSystemPrompt, localReply } from '../utils/agents'
import { search, findDoc, refreshCommunityDocs, isLocalQuestion, resolveQuestion } from '../utils/knowledge'
import { chatLLM, fetchAIStatus } from '../utils/llm'
import './AIPage.css'

function welcomeMsg(agent) {
  return {
    role: 'assistant',
    agent: agent.id,
    text: `你好，我是「${agent.name}」。${agent.desc}。你可以直接提问，或点下方的示例问题。`,
    refs: [],
  }
}

const OUT_OF_DOMAIN = '这个问题超出了我的乐山本地资料范围。你可以问我乐山的历史、非遗、景点、小吃或研学路线。'

export default function AIPage() {
  const location = useLocation()
  // 跳转时可指定智能体角色（详情页"史料勘误"入口等）；旧 id 自动归并到新角色
  const initAgentId = normalizeAgentId(location.state?.agent)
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
  const [aiStatus, setAiStatus] = useState({ configured: false, model: '' })
  const scrollRef = useRef(null)

  const agent = agents[agentId]

  useEffect(() => {
    fetchAIStatus().then(setAiStatus)
  }, [])

  // 自动滚动到底部
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, loading])

  // 接收首页 / 详情页传入的问题（可同时指定角色与条目上下文）
  useEffect(() => {
    const st = location.state || {}
    if (st.question) {
      window.history.replaceState({}, document.title)
      handleSend(st.question, normalizeAgentId(st.agent))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const switchAgent = (id) => {
    if (id === agentId) return
    setAgentId(id)
    setMessages([welcomeMsg(agents[id])])
  }

  async function handleSend(raw, agentOverride) {
    const question = (typeof raw === 'string' ? raw : input).trim()
    if (!question || loading) return
    const active = agentOverride || agent
    setInput('')

    const userMsg = { role: 'user', text: question }
    const history = [...messages, userMsg]
    setMessages(history)
    setLoading(true)

    // 1. 领域围栏（前置）：域外问题不检索、不调 API，直接回复
    await refreshCommunityDocs()
    const resolved = resolveQuestion(question, messages)
    let refs = search(resolved, active.id === 'qa' ? 6 : 4, messages)
    const pinned = context ? findDoc(context.type, context.id) : null
    if (pinned) {
      refs = [pinned, ...refs.filter((d) => !(d.type === pinned.type && d.id === pinned.id))].slice(0, active.id === 'qa' ? 6 : 4)
    }

    // 绑定上下文时天然是域内；否则按全量实体名 + 关键词 + 会话上下文判断
    if (!pinned && !isLocalQuestion(question, refs, messages)) {
      setMessages((prev) => [...prev, {
        role: 'assistant', agent: active.id, text: OUT_OF_DOMAIN, refs: [], outOfDomain: true,
      }])
      setLoading(false)
      return
    }

    try {
      if (aiStatus.configured) {
        // 2a. 后端代理调用大模型（RAG：system prompt 注入本地资料）
        const convo = messages
          .filter((m) => m.text && !m.outOfDomain)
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
        const text = await chatLLM(llmMessages)
        setMessages((prev) => [...prev, { role: 'assistant', agent: active.id, text, refs }])
      } else {
        // 2b. 服务端未配 key：本地模板回复（基于检索，不杜撰）
        const result = localReply(active, refs, question)
        setMessages((prev) => [...prev, { role: 'assistant', agent: active.id, text: result.text, refs: result.refs }])
      }
    } catch (e) {
      // 接口失败时降级为本地回复
      const result = localReply(active, refs, question)
      setMessages((prev) => [...prev, {
        role: 'assistant', agent: active.id,
        text: `（智能服务暂不可用，已切换为本地知识库模式）\n${result.text}`,
        refs: result.refs,
      }])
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
            乐山文史、非遗、美食与研学 · 本地资料辅助作答，网传店铺不当官方排名
          </p>
        </div>
        <button className="ai-settings-btn" onClick={() => setShowSettings(true)}>
          <Settings size={17} /> 运行状态
        </button>
      </div>

      {/* 差异化说明：这个智能体为谁服务、和通用大模型有什么不同 */}
      <section className="ai-value">
        <div className="ai-value-head">
          <Compass size={17} />
          <span>专为来乐山的人服务 · 学生研学、游客出行、本地居民查证</span>
        </div>
        <div className="ai-value-grid">
          <div className="ai-value-item">
            <span className="ai-value-icon"><MapPin size={17} /></span>
            <div>
              <strong>只答乐山</strong>
              <p>专注乐山 11 个区县，范围外的问题会婉拒，不拼凑通用答案。</p>
            </div>
          </div>
          <div className="ai-value-item">
            <span className="ai-value-icon"><ScrollText size={17} /></span>
            <div>
              <strong>有据可查</strong>
              <p>依据本地地方志与权威资料作答，每条答案都能点开看出处。</p>
            </div>
          </div>
          <div className="ai-value-item">
            <span className="ai-value-icon"><Route size={17} /></span>
            <div>
              <strong>直达本站</strong>
              <p>回答连着地图点位、研学路线与文物条目，问完就能接着用。</p>
            </div>
          </div>
        </div>
        <p className="ai-value-foot">通用 AI 什么都答一点；文脉智能体只在"乐山乡土文化"这一件事上，答得更准、有据、能落地。</p>
      </section>

      {/* 角色选择：仅两个 */}
      <div className="ai-agents ai-agents-two">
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
                        if (r.type === 'scenic' || r.type === 'foods' || r.type === 'foodGuide') {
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

      {/* 运行状态弹窗（不再收集用户 key） */}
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
                <h3>服务运行状态</h3>
                <button onClick={() => setShowSettings(false)}><X size={18} /></button>
              </div>
              <p className="ai-modal-tip">
                智能体已接入平台服务端，无需你填写任何密钥，打开即可提问。
              </p>
              <div className="ai-status-row">
                <span>大模型服务</span>
                <strong className={aiStatus.configured ? 'ok' : 'off'}>
                  {aiStatus.configured ? '已就绪' : '未配置（本地知识库模式）'}
                </strong>
              </div>
              <div className="ai-status-row">
                <span>当前模型</span>
                <strong>{aiStatus.model || '—'}</strong>
              </div>
              <p className="ai-modal-tip ai-status-note">
                {aiStatus.configured
                  ? '回答由服务端大模型结合本地资料生成，覆盖乐山文史、非遗、美食与研学；其他城市或无关问题会被婉拒。'
                  : '当前由本地知识库作答：检索到资料时摘录重点，检索不到时如实说明，不会编造。'}
              </p>
              <button className="ai-modal-save" onClick={() => { fetchAIStatus().then(setAiStatus); setShowSettings(false) }}>知道了</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
