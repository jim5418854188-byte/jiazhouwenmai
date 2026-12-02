import { useState, useRef, useEffect } from 'react'
import RichText from './RichText'
import { useLocation, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Send, X, Sparkles, AlertTriangle } from 'lucide-react'
import { agents, AGENT_ORDER, buildSystemPrompt, localReply } from '../utils/agents'
import { search, refreshCommunityDocs, isLocalQuestion, resolveQuestion } from '../utils/knowledge'
import { chatLLM, fetchAIStatus } from '../utils/llm'
import './AIWidget.css'

// 悬浮窗空间有限，角色用短名（两角色）
const SHORT_NAME = { qa: '问答', reviewer: '勘误' }
const OUT_OF_DOMAIN = '这个问题超出了我的乐山本地资料范围。你可以问我乐山的历史、非遗、景点、小吃或研学路线。'

function hrefOf(d) {
  if (d.type === 'relics' || d.type === 'heritage') return `/detail/${d.type}/${d.id}`
  if (d.type === 'routes') return '/study'
  if (d.type === 'scenic' || d.type === 'foods' || d.type === 'foodGuide') return `/spot/${d.type}/${d.id}`
  if (d.type === 'figures') return `/spot/figures/${d.id}`
  return `/county/${d.county}`
}

export default function AIWidget() {
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [agentId, setAgentId] = useState('qa')
  const [messages, setMessages] = useState(() => [{
    role: 'assistant',
    agent: 'qa',
    text: '你好，我是「文脉问答官」。想查什么乐山文史，直接问就行；也可切到「勘误」核对文字。',
    refs: [],
  }])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [aiStatus, setAiStatus] = useState({ configured: false })
  const scrollRef = useRef(null)

  const agent = agents[agentId]
  // 在文脉智能体整页内不再重复挂悬浮球
  const hidden = location.pathname === '/ai'

  useEffect(() => {
    fetchAIStatus().then(setAiStatus)
  }, [])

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

    setInput('')
    setMessages((prev) => [...prev, { role: 'user', text: question }])
    setLoading(true)

    // 先确保共建入库条目已纳入检索层（首次会自动拉取，之后走缓存）
    await refreshCommunityDocs()
    const resolved = resolveQuestion(question, messages)
    const refs = search(resolved, 4, messages)

    // 领域围栏：域外问题不检索、不调 API
    if (!isLocalQuestion(question, refs, messages)) {
      setMessages((prev) => [...prev, {
        role: 'assistant', agent: agentId, text: OUT_OF_DOMAIN, refs: [], outOfDomain: true,
      }])
      setLoading(false)
      return
    }

    try {
      if (aiStatus.configured) {
        const convo = messages
          .filter((m) => m.text && !m.outOfDomain)
          .slice(-6)
          .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }))
        const text = await chatLLM([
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
        text: `（智能服务暂不可用，已切换为本地知识库模式）\n${result.text}`,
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
                  <div className="aiw-bubble"><RichText text={m.text} /></div>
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
