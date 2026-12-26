import { useState, useRef, useEffect } from 'react'
import RichText from './RichText'
import { useLocation, Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Send, X, Sparkles, AlertTriangle } from 'lucide-react'
import { AGENT_ORDER } from '../utils/agents'
import { useAgentChat } from '../hooks/useAgentChat'
import { refPath } from '../utils/agentChat'
import './AIWidget.css'

// 悬浮窗空间有限，角色用短名（两角色）
const SHORT_NAME = { qa: '问答', reviewer: '勘误' }
export default function AIWidget() {
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const { agentId, agent, input, setInput, messages, loading, switchAgent, handleSend, resetChat, preview } = useAgentChat()
  const scrollRef = useRef(null)

  // 在文脉智能体整页内不再重复挂悬浮球
  const hidden = location.pathname === '/ai'

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, loading, open, preview])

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
              <Link to="/ai" className="aiw-more" onClick={() => setOpen(false)}
                state={{
                  agent: agentId, draft: input,
                  thread: (loading ? messages.slice(0, -1) : messages).slice(-12),
                }}>完整版</Link>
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
              {messages.length > 1 && <button type="button" className="aiw-agent" onClick={resetChat}>新对话</button>}
            </div>

            <div className="aiw-body" ref={scrollRef} role="log" aria-label="问答记录">
              {messages.map((m, i) => (
                <div key={i} className={'aiw-msg ' + (m.role === 'user' ? 'me' : 'ai')}>
                  <div className="aiw-bubble">
                    {(m.mode === 'local' || m.mode === 'fallback') && <small>本地档案摘录<br /></small>}
                    <RichText text={m.text} />
                  </div>
                  {m.refs && m.refs.length > 0 && (
                    <div className="aiw-refs">
                      <span className="aiw-refs-t">参考：</span>
                      {m.refs.map((r, n) => {
                        const url = refPath(r)
                        const key = r.type + '-' + r.id
                        return url.startsWith('/')
                          ? <Link key={key} to={url} className="aiw-ref" onClick={() => setOpen(false)}>[{n + 1}] {r.name}</Link>
                          : <a key={key} href={url} className="aiw-ref" target="_blank" rel="noreferrer">[{n + 1}] {r.name}</a>
                      })}
                    </div>
                  )}
                </div>
              ))}
              {loading && (
                <div className="aiw-msg ai">
                  <div className="aiw-bubble aiw-typing" role="status">
                    {preview ? '正在整理回答，先看「' + preview.name + '」摘录：' + preview.text : '正在查找资料……'}
                  </div>
                </div>
              )}
            </div>

            <div className="aiw-input">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && handleSend()}
                placeholder={`向「${agent.name}」提问…`}
              />
              <button onClick={() => handleSend()} disabled={loading || !input.trim()} aria-label="发送">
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
