import { useState, useEffect, useRef } from 'react'
import { useLocation, Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Send, Settings, X, Bot, ExternalLink, ChevronRight, Sparkles,
  MapPin, ScrollText, Route, ListChecks, Plus, Check, Trash2, BookOpen,
} from 'lucide-react'
import { agents, AGENT_ORDER } from '../utils/agents'
import { refPath } from '../utils/agentChat'
import { useAgentChat } from '../hooks/useAgentChat'
import { readTrip, addToTrip, removeFromTrip, inTrip, clearTrip, canAddToTrip } from '../utils/trip'
import { detailPath } from '../utils/spotDetail'
import RichText from '../components/RichText'
import SectionHeader from '../components/SectionHeader'
import PlanPanel from './PlanPage'
import './AIPage.css'

export default function AIPage() {
  const location = useLocation()
  const planning = new URLSearchParams(location.search).get('view') === 'plan'
  // 首次打开方案才加载店铺，之后保留草稿、生成结果和进行中的角色任务。
  const [planOpened, setPlanOpened] = useState(planning)
  if (planning && !planOpened) setPlanOpened(true)
  const [planText, setPlanText] = useState('')
  const {
    agent, agentId, messages, input, setInput, loading, handleSend, switchAgent, resetChat,
    context, setContext, aiStatus, refreshStatus, preview,
  } = useAgentChat(location.state)
  const [showSettings, setShowSettings] = useState(false)
  const [showTrip, setShowTrip] = useState(false)
  const [trip, setTrip] = useState(() => readTrip())
  const scrollRef = useRef(null)

  const lastReply = messages.at(-1)
  const prompt = input.trim() || lastReply?.resolved || context?.name
  const combined = [planText.trim(), prompt].filter(Boolean).join('\n')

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
  }, [messages, loading, planning, preview])

  useEffect(() => {
    // 等开发模式的首次挂载检查完成，确保从档案进入只发出一次请求。
    const question = location.state?.question
    if (!question && !location.state?.thread) return
    const timer = setTimeout(() => {
      window.history.replaceState({ ...window.history.state, usr: null }, document.title)
      if (question) void handleSend(question)
    }, 0)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const renderRef = (r, index) => {
    const key = r.type + '-' + r.id
    const url = refPath(r)
    const inner = <><span className="ai-ref-type">[{index + 1}] {r.typeName}</span>{r.name}</>
    return url.startsWith('/')
      ? <Link key={key} to={url} className="ai-ref">{inner} <ChevronRight size={11} /></Link>
      : <a key={key} href={url} target="_blank" rel="noreferrer" className="ai-ref">{inner} <ExternalLink size={11} /></a>
  }

  return (
    <div className="pv">
      <SectionHeader title="文脉智能体" views={[
        { to: '/ai', label: '智能问答', icon: Bot, active: !planning },
        { to: '/ai?view=plan', label: '活化方案', icon: Sparkles, active: planning },
      ]} />
      <div hidden={planning}>
      <p className="pv-sub">
        可以接着上一句追问。回答中的编号对应下方档案，想实地走一趟，也可以把问题带入活化方案。
      </p>

      <div className="ai-values">
        <span><MapPin size={13} /> 只答乐山</span>
        <span><ScrollText size={13} /> 有据可查</span>
        <span><Route size={13} /> 可加入行程</span>
        {(messages.length > 1 || context) && <button type="button" className="ai-reset" onClick={resetChat}>新对话</button>}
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

          <div className="ai-messages" ref={scrollRef} role="log" aria-label="问答记录">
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
                    {(m.mode === 'local' || m.mode === 'fallback') && <small className="ai-source-note">
                      {m.mode === 'fallback' ? '本轮使用档案摘录，模型未返回可核对的答案' : '本地档案摘录'}
                    </small>}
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
                <div className="pv-msg a" role="status">
                  <div className="ai-typing"><span /><span /><span />{preview ? '正在核对资料，先看一段摘录' : '正在查找资料'}</div>
                  {preview && <p className="ai-preview"><b>{preview.name}</b> · {preview.text}</p>}
                </div>
              </div>
            )}
          </div>

          {!loading && lastReply?.suggestions?.length > 0 && (
            <div className="ai-follow" aria-label="接着问">
              {lastReply.suggestions.map((q) => (
                <button type="button" key={q} onClick={() => handleSend(q)}>{q}</button>
              ))}
            </div>
          )}
          {prompt && !planText.includes(prompt) && combined.length <= 500 && (
            <Link className="ai-to-plan" to="/ai?view=plan" onClick={() => {
              setPlanText(combined)
              window.scrollTo(0, 0)
            }}>
              <Sparkles size={14} />
              {planText.trim() ? '追加到方案草稿' : '带入活化方案'}
              <ChevronRight size={14} />
            </Link>
          )}
          <div className="ai-input">
            <input
              value={input}
              placeholder={`向「${agent.name}」提问，回车发送……`}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && handleSend()}
              disabled={loading}
            />
            <button onClick={() => handleSend()} disabled={loading || !input.trim()} aria-label="发送">
              <Send size={17} />
            </button>
          </div>
        </div>

        <aside className="pv-role-panel">
          <h3 className="role-panel-title">问答角色</h3>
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
            档案信息以原始出处为准。票价、营业和开放情况请以当天公告为准。
            <br />
            当前状态：{aiStatus.configured ? `已就绪 · ${aiStatus.model || '服务端模型'}` : '本地知识库模式'}
          </div>
        </aside>
      </div>

      </div>
      <div hidden={!planning}>
        {planOpened && <PlanPanel text={planText} setText={setPlanText} aiReady={aiStatus.configured} />}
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
              <button className="ai-modal-save" onClick={() => { refreshStatus(); setShowSettings(false) }}>知道了</button>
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
