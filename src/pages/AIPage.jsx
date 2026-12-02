import { useState, useEffect, useRef } from 'react'
import { useLocation, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Send, Settings, X, Bot, ExternalLink, ChevronRight, Sparkles,
  MapPin, ScrollText, Route, ListChecks, Plus, Check, Trash2, BookOpen,
} from 'lucide-react'
import { agents, AGENT_ORDER, normalizeAgentId, buildSystemPrompt, localReply } from '../utils/agents'
import { search, findDoc, refreshCommunityDocs, isLocalQuestion, resolveQuestion } from '../utils/knowledge'
import { chatLLM, fetchAIStatus } from '../utils/llm'
import { readTrip, addToTrip, removeFromTrip, inTrip, clearTrip, canAddToTrip } from '../utils/trip'
import { detailPath } from '../utils/spotDetail'
import RichText from '../components/RichText'
import './AIPage.css'

function welcomeMsg(agent) {
  return {
    role: 'assistant',
    agent: agent.id,
    text: `你好，我是「${agent.name}」。${agent.desc}。你可以直接提问，或点上方示例问题。`,
    refs: [],
  }
}

const OUT_OF_DOMAIN = '这个问题超出了我的乐山本地资料范围。你可以问我乐山的历史、非遗、景点、小吃或研学路线。'

export default function AIPage() {
  const location = useLocation()
  const initAgentId = normalizeAgentId(location.state?.agent)
  const [agentId, setAgentId] = useState(initAgentId)
  const [context, setContext] = useState(location.state?.context || null)
  const [messages, setMessages] = useState(() => {
    const c = location.state?.context
    const base = welcomeMsg(agents[initAgentId])
    if (!c) return [base]
    return [base, {
      role: 'assistant',
      agent: initAgentId,
      text: `已绑定上下文「${c.name}」。接下来你的提问会优先以这条地方志资料为依据作答；点上方"解除绑定"可恢复自由提问。`,
      refs: [],
    }]
  })
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [showTrip, setShowTrip] = useState(false)
  const [trip, setTrip] = useState(() => readTrip())
  const [aiStatus, setAiStatus] = useState({ configured: false, model: '' })
  const scrollRef = useRef(null)

  const agent = agents[agentId]

  useEffect(() => { fetchAIStatus().then(setAiStatus) }, [])

  useEffect(() => {
    const sync = () => setTrip(readTrip())
    window.addEventListener('storage', sync)
    window.addEventListener('jz-trip-change', sync)
    return () => {
      window.removeEventListener('storage', sync)
      window.removeEventListener('jz-trip-change', sync)
    }
  }, [])

  const toggleTrip = (ref) => {
    const next = inTrip(ref) ? removeFromTrip(ref) : addToTrip(ref)
    setTrip(next)
    window.dispatchEvent(new Event('jz-trip-change'))
  }

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight
  }, [messages, loading])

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

    await refreshCommunityDocs()
    const resolved = resolveQuestion(question, messages)
    let refs = search(resolved, active.id === 'qa' ? 6 : 4, messages)
    const pinned = context ? findDoc(context.type, context.id) : null
    if (pinned) {
      refs = [pinned, ...refs.filter((d) => !(d.type === pinned.type && d.id === pinned.id))]
        .slice(0, active.id === 'qa' ? 6 : 4)
    }

    if (!pinned && !isLocalQuestion(question, refs, messages)) {
      setMessages((prev) => [...prev, {
        role: 'assistant', agent: active.id, text: OUT_OF_DOMAIN, refs: [], outOfDomain: true,
      }])
      setLoading(false)
      return
    }

    try {
      if (aiStatus.configured) {
        const convo = messages
          .filter((m) => m.text && !m.outOfDomain)
          .slice(-8)
          .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.text }))
        const llmMessages = [
          { role: 'system', content: buildSystemPrompt(active, refs) },
          ...convo,
          { role: 'user', content: question },
        ]
        const text = await chatLLM(llmMessages)
        setMessages((prev) => [...prev, { role: 'assistant', agent: active.id, text, refs }])
      } else {
        const result = localReply(active, refs, question)
        setMessages((prev) => [...prev, { role: 'assistant', agent: active.id, text: result.text, refs: result.refs }])
      }
    } catch (e) {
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

  const renderRef = (r) => {
    const key = `${r.type}-${r.id}`
    const inner = (<><span className="ai-ref-type">{r.typeName}</span>{r.name}</>)
    if (r.type === 'relics' || r.type === 'heritage') {
      return <Link key={key} to={`/detail/${r.type}/${r.id}`} className="ai-ref">{inner} <ChevronRight size={11} /></Link>
    }
    if (r.type === 'scenic' || r.type === 'foods' || r.type === 'foodGuide') {
      return <Link key={key} to={detailPath(r.type, r.id)} className="ai-ref">{inner} <ChevronRight size={11} /></Link>
    }
    if (r.type === 'figures') {
      return <Link key={key} to={`/spot/figures/${r.id}`} className="ai-ref">{inner} <ChevronRight size={11} /></Link>
    }
    if (r.type === 'routes') {
      return <Link key={key} to="/study" className="ai-ref">{inner} <ChevronRight size={11} /></Link>
    }
    return <a key={key} href={r.source} target="_blank" rel="noreferrer" className="ai-ref">{inner} <ExternalLink size={11} /></a>
  }

  return (
    <div className="pv">
      <h2 className="pv-sec">文脉智能体 · 多角色 RAG</h2>
      <p className="pv-sub">
        只回答乐山相关文化问题，无权威来源即拒答。依据本地地方志与权威资料作答，每条答案都能点开看出处。
      </p>

      <div className="ai-values">
        <span><MapPin size={13} /> 只答乐山</span>
        <span><ScrollText size={13} /> 有据可查</span>
        <span><Route size={13} /> 直达本站</span>
        <span className="ai-values-tip">通用 AI 什么都答一点；这里只在「乐山乡土文化」这件事上答得更准</span>
      </div>

      <div className="pv-ai-layout">
        <div className="pv-chat">
          <div className="pv-chip-row">
            {agent.examples.map((q) => (
              <button key={q} className="pv-chip" onClick={() => handleSend(q)} disabled={loading}>{q}</button>
            ))}
          </div>

          {context && (
            <div className="ai-context">
              <Sparkles size={14} />
              <span>已绑定</span>
              <span className="ai-context-name">{context.name}</span>
              {context.typeName && <span className="ai-context-type">· {context.typeName}</span>}
              <button className="ai-context-clear" onClick={() => setContext(null)} title="解除上下文绑定">
                <X size={13} /> 解除绑定
              </button>
            </div>
          )}

          <div className="ai-messages" ref={scrollRef}>
            <AnimatePresence initial={false}>
              {messages.map((m, i) => (
                <motion.div
                  key={i}
                  className={`ai-msg ${m.role === 'user' ? 'is-user' : 'is-bot'}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  <div className={`pv-msg ${m.role === 'user' ? 'u' : 'a'}`}>
                    <p className="ai-bubble-text"><RichText text={m.text} /></p>
                    {m.refs && m.refs.length > 0 && (
                      <div className="ai-refs">
                        <span className="ai-refs-label"><Sparkles size={12} /> 参考来源</span>
                        {m.refs.map(renderRef)}
                      </div>
                    )}
                    {m.role === 'assistant' && m.refs && m.refs.filter(canAddToTrip).length > 0 && (
                      <div className="ai-actions">
                        <span className="ai-actions-label"><Route size={12} /> 接着做</span>
                        {m.refs.filter(canAddToTrip).slice(0, 4).map((r) => {
                          const key = `${r.type}-${r.id}`
                          const added = inTrip(r)
                          return (
                            <span className="ai-action-group" key={key}>
                              <button
                                className={'ai-action' + (added ? ' added' : '')}
                                onClick={() => toggleTrip(r)}
                                title={added ? '从行程移除' : '加入我的行程'}
                              >
                                {added ? <Check size={12} /> : <Plus size={12} />}
                                {r.name}
                              </button>
                              {r.county && (
                                <Link to={`/map?county=${r.county}`} className="ai-action ai-action-map" title="在地图上定位到该区县">
                                  <MapPin size={12} />
                                </Link>
                              )}
                            </span>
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
                <div className="pv-msg a ai-typing"><span /><span /><span /></div>
              </div>
            )}
          </div>

          <div className="ai-input">
            <input
              value={input}
              placeholder={`向「${agent.name}」提问，回车发送……`}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              disabled={loading}
            />
            <button onClick={() => handleSend()} disabled={loading || !input.trim()} aria-label="发送">
              <Send size={17} />
            </button>
          </div>
        </div>

        <aside className="pv-role-panel">
          <h3 className="role-panel-title">两个专业角色</h3>
          {AGENT_ORDER.map((id) => {
            const a = agents[id]
            const Icon = a.icon
            const activeRole = id === agentId
            return (
              <button
                key={id}
                className={'pv-role' + (activeRole ? ' on' : '')}
                onClick={() => switchAgent(id)}
              >
                <span className="ri"><Icon size={24} /></span>
                <span className="role-txt">
                  <h4>{a.role} · {a.name}</h4>
                  <p>{a.desc}</p>
                </span>
              </button>
            )
          })}

          <div className="role-tools">
            <button className="pv-btn g xs" onClick={() => setShowTrip(true)}>
              <ListChecks size={14} /> 我的行程{trip.length > 0 ? ` ${trip.length}` : ''}
            </button>
            <button className="pv-btn g xs" onClick={() => setShowSettings(true)}>
              <Settings size={14} /> 运行状态
            </button>
          </div>

          <div className="pv-srcbox">
            技术：检索增强（RAG）+ 服务端代理调用大模型，无需用户填写密钥；
            无密钥或离线时自动降级为本地检索，路演断网也能演示。
            <br />
            当前状态：{aiStatus.configured ? `已就绪 · ${aiStatus.model || '服务端模型'}` : '本地知识库模式'}
          </div>
        </aside>
      </div>

      {/* 运行状态 */}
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
                <button onClick={() => setShowSettings(false)} aria-label="关闭"><X size={18} /></button>
              </div>
              <p className="ai-modal-tip">智能体已接入平台服务端，无需你填写任何密钥，打开即可提问。</p>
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

      {/* 我的行程 */}
      <AnimatePresence>
        {showTrip && (
          <motion.div
            className="ai-modal-mask"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setShowTrip(false)}
          >
            <motion.div
              className="ai-modal ai-trip-modal"
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="ai-modal-head">
                <h3><ListChecks size={18} /> 我的行程</h3>
                <button onClick={() => setShowTrip(false)} aria-label="关闭"><X size={18} /></button>
              </div>
              <p className="ai-modal-tip">
                向智能体提问时，点回答下方点位上的「＋」就能收进这里。清单只存在本机浏览器，不会上传。
              </p>
              {trip.length === 0 ? (
                <div className="ai-trip-empty">
                  <ListChecks size={30} />
                  <p>还没有收藏点位</p>
                  <span>试试问「帮我在犍为规划一日游」，再把感兴趣的点位加进来。</span>
                </div>
              ) : (
                <>
                  <ul className="ai-trip-list">
                    {trip.map((t) => (
                      <li key={`${t.type}-${t.id}`}>
                        <span className="ai-trip-type">{t.typeName || '点位'}</span>
                        <div className="ai-trip-name">{t.name}</div>
                        <div className="ai-trip-ops">
                          {t.county && (
                            <Link to={`/map?county=${t.county}`} onClick={() => setShowTrip(false)}>
                              <MapPin size={13} /> 地图
                            </Link>
                          )}
                          <Link to={detailPath(t.type, t.id)} onClick={() => setShowTrip(false)}>
                            <BookOpen size={13} /> 档案
                          </Link>
                          <button
                            className="ai-trip-remove"
                            onClick={() => {
                              const next = removeFromTrip(t)
                              setTrip(next)
                              window.dispatchEvent(new Event('jz-trip-change'))
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="ai-trip-foot">
                    <Link to="/study" className="ai-trip-study" onClick={() => setShowTrip(false)}>
                      <Route size={15} /> 去看现成的研学路线
                    </Link>
                    <button
                      className="ai-trip-clear"
                      onClick={() => {
                        clearTrip()
                        setTrip([])
                        window.dispatchEvent(new Event('jz-trip-change'))
                      }}
                    >
                      清空
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
