import { useState, useRef, useEffect } from 'react'
import { useLocation, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Send, X, Sparkles, AlertTriangle } from 'lucide-react'
import { agents, buildSystemPrompt, localReply } from '../utils/agents'
import { search, refreshCommunityDocs } from '../utils/knowledge'
import { chatLLM } from '../utils/llm'
import './AIWidget.css'

const AGENT_ORDER = ['scholar', 'inheritor', 'guide', 'reviewer']
// 悬浮窗空间有限，角色用短名
const SHORT_NAME = { scholar: '史官', inheritor: '传承人', guide: '向导', reviewer: '勘误' }

function hrefOf(d) {
  if (d.type === 'relics' || d.type === 'heritage') return `/detail/${d.type}/${d.id}`
  if (d.type === 'routes') return '/study'
  if (d.type === 'scenic' || d.type === 'foods') return '/travel'
  if (d.type === 'figures') return `/figures?p=${d.id}`
  return `/county/${d.county}`
}

export default function AIWidget() {
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [agentId, setAgentId] = useState('scholar')
  const [messages, setMessages] = useState(() => [{
    role: 'assistant',
    agent: 'scholar',
    text: '你好，我是「嘉州史官」。想查什么乐山文史，直接问就行；也可以切换下方角色。',
    refs: [],
  }])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef(null)

  const agent = agents[agentId]
  // 在文脉智能体整页内不再重复挂悬浮球
  const hidden = location.pathname === '/ai'

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, loading, open])

  const switchAgent = (id) => {
    if (id === agentId) return
    setAgentId(id)
    setMessages([{
      role: 'assistant',
      agent: id,
      text: `已切换为「${agents[id].name}」。${agents[id].desc}。`,
      refs: [],
    }])
  }

  async function send() {
    const question = input.trim()
    if (!question || loading) return
    const apiKey = localStorage.getItem('llm_api_key') || import.meta.env.VITE_DEEPSEEK_API_KEY || ''
    const baseUrl = localStorage.getItem('llm_base_url') || ''
    const model = localStorage.getItem('llm_model') || ''

    setInput('')
    setMessages((prev) => [...prev, { role: 'user', text: question }])
    setLoading(true)

    // 先确保共建入库条目已纳入检索层（首次会自动拉取，之后走缓存）
    await refreshCommunityDocs()
    const refs = search(question, 3)

    try {
      if (apiKey) {
        const convo = messages
          .filter((m) => m.text)
          .slice(-6)
          .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }))
        const text = await chatLLM(apiKey, baseUrl, model, [
          { role: 'system', content: buildSystemPrompt(agent, refs) },
          ...convo,
          { role: 'user', content: question },
        ])
        setMessages((prev) => [...prev, { role: 'assistant', agent: agentId, text, refs }])
      } else {
        const result = localReply(agent, refs, question)
        setMessages((prev) => [...prev, { role: 'assistant', agent: agentId, text: result.text, refs: result.refs }])
      }
    } catch {
      const result = localReply(agent, refs, question)
      setMessages((prev) => [...prev, {
        role: 'assistant', agent: agentId,
        text: `（大模型调用失败，已切换为本地知识库模式）\n${result.text}`,
        refs: result.refs,
      }])
    } finally {
      setLoading(false)
    }
  }

  if (hidden) return null

  return (
    <>
      <button
        className={'aiw-fab' + (open ? ' on' : '')}
        onClick={() => setOpen((v) => !v)}
        aria-label="文脉智能体"
      >
        {open ? <X size={20} /> : <Sparkles size={20} />}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            className="aiw-panel"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
          >
            <div className="aiw-head">
              <div className="aiw-head-l">
                <Sparkles size={15} className="aiw-head-icon" />
                <span>文脉智能体</span>
              </div>
              <Link to="/ai" className="aiw-more" onClick={() => setOpen(false)}>完整版</Link>
              <button className="aiw-close" onClick={() => setOpen(false)} aria-label="收起">
                <X size={15} />
              </button>
            </div>

            <div className="aiw-agents">
              {AGENT_ORDER.map((id) => (
                <button
                  key={id}
                  className={'aiw-agent' + (id === agentId ? ' on' : '')}
                  onClick={() => switchAgent(id)}
                >
                  {SHORT_NAME[id]}
                </button>
              ))}
            </div>

            <div className="aiw-body" ref={scrollRef}>
              {messages.map((m, i) => (
                <div key={i} className={'aiw-msg ' + (m.role === 'user' ? 'me' : 'ai')}>
                  <div className="aiw-bubble">{m.text}</div>
                  {m.refs && m.refs.length > 0 && (
                    <div className="aiw-refs">
                      <span className="aiw-refs-t">参考：</span>
                      {m.refs.map((r) => (
                        <Link
                          key={`${r.type}-${r.id}`}
                          to={hrefOf(r)}
                          className="aiw-ref"
                          onClick={() => setOpen(false)}
                        >
                          {r.name}
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {loading && (
                <div className="aiw-msg ai">
                  <div className="aiw-bubble aiw-typing">正在检索地方志……</div>
                </div>
              )}
            </div>

            <div className="aiw-input">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                placeholder={`向「${agent.name}」提问…`}
              />
              <button onClick={send} disabled={loading || !input.trim()} aria-label="发送">
                <Send size={16} />
              </button>
            </div>

            <p className="aiw-foot">
              <AlertTriangle size={11} />
              AI 辅助解读，内容以地方志原文为准；检索不到即如实说明，不作杜撰。
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
