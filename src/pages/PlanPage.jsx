import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  WandSparkles, ChevronDown, ChevronUp, ArrowRight, RotateCcw,
  Printer, Share2, CalendarPlus, Check, MapPin, ExternalLink, Clock3,
  Wallet, ShieldCheck, Store, Bot, X, SlidersHorizontal, Bell, CalendarDays,
} from 'lucide-react'
import { RolePicker, RoleResults } from '../components/PlanRoles'
import {
  OPTION_GROUPS, PROMPTS, parseBrief, buildPlan, planToTripRefs,
} from '../utils/planEngine'
import { addToTrip, inTrip } from '../utils/trip'
import { detailPath } from '../utils/spotDetail'
import { polishPlan } from '../utils/planAI'
import { fetchApprovedShops } from '../api/planShops'
import './PlanPage.css'

// 本地日期字符串（不用 toISOString，避免东八区凌晨被算成前一天）
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const dayFromNow = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return ymd(d)
}

const TIER = {
  study: { label: '研学档案', cls: 'official' },
  official: { label: '官方出处', cls: 'official' },
  media: { label: '媒体报道', cls: 'media' },
  community: { label: '共建已核实', cls: 'community' },
  ugc: { label: '网友线索 · 待核实', cls: 'ugc' },
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
}[c]))

function shareSvg(plan) {
  const lines = plan.stops.slice(0, 6).map((s, i) => `
    <text x="90" y="${330 + i * 46}" font-size="23" fill="#4a3b33">${esc(s.time)}　${esc(s.spot.name)}</text>
    <text x="90" y="${354 + i * 46}" font-size="16" fill="#8b7a6b">${esc(s.spot.area)}　·　${esc(s.spot.category)}　·　人均约 ${Number(s.spot.budget || 0)} 元</text>
  `).join('')
  const title = esc(plan.title)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="720" viewBox="0 0 1200 720">
  <rect width="1200" height="720" fill="#f6efdd"/>
  <rect x="30" y="30" width="1140" height="660" fill="#fdfaf1" stroke="#c9ac85" stroke-width="2"/>
  <text x="90" y="120" font-family="SimSun, serif" font-size="22" fill="#b06a70" letter-spacing="6">嘉 州 文 脉 · 智 能 行 程 规 划</text>
  <text x="90" y="200" font-family="SimSun, serif" font-size="52" fill="#5b3d40">${title}</text>
  <text x="90" y="250" font-size="20" fill="#7a5457">${esc(plan.subtitle)}</text>
  <line x1="90" y1="285" x2="1110" y2="285" stroke="#d9c4a3" stroke-width="2"/>
  ${lines}
  <line x1="90" y1="630" x2="1110" y2="630" stroke="#d9c4a3" stroke-width="2"/>
  <text x="90" y="668" font-size="17" fill="#8b7a6b">共 ${plan.stops.length} 站 · ${plan.summary.budgetLabel} · 用时与花费均为规划估算，非实测</text>
  <text x="1110" y="668" text-anchor="end" font-size="18" fill="#b23a26">嘉州文脉</text>
</svg>`
}

function downloadShare(plan) {
  const blob = new Blob([shareSvg(plan)], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `嘉州活化方案-${new Date().toISOString().slice(0, 10)}.svg`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export default function PlanPanel({ text, setText, aiReady }) {
  // 出行日期：营业时间、闭馆日、花季都按这一天判断，默认今天
  const [planDate, setPlanDate] = useState(() => ymd(new Date()))
  const dateTouched = useRef(false)
  const [selections, setSelections] = useState({})
  const [includeUgc, setIncludeUgc] = useState(false)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [dismissed, setDismissed] = useState([])
  const [plan, setPlan] = useState(null)
  const [roleIds, setRoleIds] = useState(['planner', 'teacher'])
  const revision = useRef(0)
  const [brief, setBrief] = useState(null)
  const [shops, setShops] = useState([])
  const [shopSource, setShopSource] = useState('local')
  const [shopTotal, setShopTotal] = useState(0)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiNote, setAiNote] = useState('')
  const [tripVersion, setTripVersion] = useState(0)
  const [toast, setToast] = useState('')
  const resultRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    let alive = true
    fetchApprovedShops().then((r) => {
      if (!alive) return
      setShops(Array.isArray(r?.shops) ? r.shops : [])
      setShopSource(r?.source || 'local')
      setShopTotal(Number(r?.localTotal) || 0)
    }).catch(() => { if (alive) setShops([]) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2600)
    return () => clearTimeout(t)
  }, [toast])

  const selectedCount = Object.values(selections).reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0)
  const totalOptions = OPTION_GROUPS.reduce((n, g) => n + (g.options || []).length, 0)

  const toggleOption = (groupId, optId, multi) => {
    setSelections((prev) => {
      const cur = Array.isArray(prev[groupId]) ? prev[groupId] : []
      if (!multi) return { ...prev, [groupId]: cur[0] === optId ? [] : [optId] }
      return { ...prev, [groupId]: cur.includes(optId) ? cur.filter((x) => x !== optId) : [...cur, optId] }
    })
  }

  const runGenerate = (exclude = dismissed, scroll = true) => {
    const b = parseBrief(text, selections, { includeUgc, exclude, date: planDate })
    const p = buildPlan(b, { shops })
    setBrief(b)
    setPlan({ ...p, roleIds, revision: ++revision.current })
    setAiNote('')
    if (scroll) setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 90)
  }

  // 换日期就按新的开馆/花季重排，不用再点一次生成
  useEffect(() => {
    if (!dateTouched.current || !plan) return
    runGenerate(dismissed, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planDate])

  const dismissUnderstanding = (label) => {
    const next = dismissed.includes(label) ? dismissed : [...dismissed, label]
    setDismissed(next)
    const b = parseBrief(text, selections, { includeUgc, exclude: next, date: planDate })
    setBrief(b)
    setPlan({ ...buildPlan(b, { shops }), roleIds, revision: ++revision.current })
    setAiNote('')
  }

  const restoreUnderstanding = () => {
    setDismissed([])
    runGenerate([], false)
  }

  const addOne = (s) => {
    const ref = {
      type: s.spot.type || 'planSpot', id: s.spot.id, name: s.spot.name,
      county: s.spot.county, typeName: '活化点位',
    }
    if (inTrip(ref)) return setToast('这一站已经在「我的行程」里了')
    addToTrip(ref)
    setTripVersion((v) => v + 1)
    window.dispatchEvent(new Event('jz-trip-change'))
    setToast(`已加入：${s.spot.name} · 在「我的」主页可查看`)
  }

  const addAll = () => {
    let n = 0
    for (const ref of planToTripRefs(plan)) {
      const r = { ...ref, typeName: '活化点位' }
      if (!inTrip(r)) { addToTrip(r); n += 1 }
    }
    setTripVersion((v) => v + 1)
    window.dispatchEvent(new Event('jz-trip-change'))
    setToast(n ? `已把 ${n} 站收进「我的行程」，去「我的」主页可查看并设出发提醒` : '这些站点都已在行程里了')
  }

  const doPrint = () => {
    document.body.classList.add('pl-print')
    window.print()
    setTimeout(() => document.body.classList.remove('pl-print'), 800)
  }

  const doAI = async () => {
    if (!plan || aiLoading) return
    setAiLoading(true)
    setAiNote('')
    try {
      const next = await polishPlan(plan)
      if (revision.current !== plan.revision) return
      setPlan(next)
      setAiNote('AI 已润色措辞；站点、时间、出处仍全部来自本地已核实数据。')
    } catch (e) {
      if (revision.current !== plan.revision) return
      setAiNote(`AI 暂时没接上（${e?.message || '模型不可用'}），已完整保留规则版方案。`)
    } finally {
      setAiLoading(false)
    }
  }

  const applyPrompt = (p) => {
    setText(p)
    inputRef.current?.focus()
  }

  return (
    <div className="pl-page" data-trip-version={tripVersion}>
      <div className="pl-wrap">
        <p className="pv-sub">写下出行想法，选择需要的专业角色。生成后可按角色查看、下载或转发方案。</p>

        {/* ① 自由输入为主 */}
        <section className="pv-plan-hero pl-input">
          <div className="pl-step-head">
            <span className="pl-step-no">01</span>
            <div>
              <h2>先说说，这趟你想怎么过</h2>
              <p>一句话、一段话都行；也可以什么都不写，直接生成一版随性走法。</p>
            </div>
            <span className="pl-optional">可不写</span>
          </div>
          <textarea
            ref={inputRef}
            className="pv-plan-input pl-textarea"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="例如：下午三点半要去高铁站，两个人，想吃甜的、不想排太久的队……"
            rows={4}
            maxLength={500}
          />
          <div className="pl-input-foot">
            <span className="pl-count">{text.length} / 500</span>
            <span className="pl-tip">会把你的话拆成可核对的约束，再排动线</span>
          </div>

          <div className="pl-date">
            <span className="pl-date-lbl"><CalendarDays size={14} /> 哪天去</span>
            <input
              type="date"
              value={planDate}
              onChange={(e) => { dateTouched.current = true; setPlanDate(e.target.value) }}
            />
            <div className="pl-date-quick">
              {[['今天', 0], ['明天', 1], ['下周', 7]].map(([t, n]) => (
                <button
                  key={t}
                  type="button"
                  className={planDate === dayFromNow(n) ? 'on' : ''}
                  onClick={() => { dateTouched.current = true; setPlanDate(dayFromNow(n)) }}
                >{t}</button>
              ))}
            </div>
            <small>营业时间、闭馆日、花季都按这天算；换日期会自动重排</small>
          </div>

          <div className="pl-prompts">
            <span className="pl-prompts-label">没思路？点一句改改也行</span>
            <div className="pl-prompt-row">
              {PROMPTS.map((p, i) => (
                <button key={i} type="button" className="pv-mini-chip pl-prompt" onClick={() => applyPrompt(p)}>{p}</button>
              ))}
            </div>
          </div>

          <div className="pl-shopbar">
            <Store size={15} />
            <span>
              {shops.length
                ? `已有 ${shops.length} 家本地人共建、且审核通过的小店进入候选池`
                : '暂无审核通过的共建商家；未审核的线索不会进入推荐'}
            </span>
            <span className="pl-src">{shopSource === 'server' ? '服务端实时' : `本机已核实记录${shopTotal ? ` ${shopTotal} 条` : ''}`}</span>
            <Link to="/shops">去逛好店 / 提交一家 <ArrowRight size={13} /></Link>
          </div>

          <RolePicker selected={roleIds} onChange={setRoleIds} />
          <div className="pl-generate-row">
            <label className="pl-switch">
              <input type="checkbox" checked={includeUgc} onChange={(e) => setIncludeUgc(e.target.checked)} />
              <span>探店模式</span>
              <small>纳入世豪等网友线索，会标注「待核实」</small>
            </label>
            <button type="button" className="pv-btn p pl-generate" onClick={() => runGenerate()}>
              <WandSparkles size={18} /> 生成专属于我的活化方案 <ArrowRight size={17} />
            </button>
          </div>
        </section>

        {/* ② 宽维度辅助，默认收起、可全跳过 */}
        <section className="pv-panel pl-options">
          <button type="button" className="pl-options-head" onClick={() => setOptionsOpen((v) => !v)}>
            <span className="pl-step-no">02</span>
            <span className="pl-options-title">
              <strong>想加就加，也全都可以跳过</strong>
              <small>{OPTION_GROUPS.length} 组宽维度 · {totalOptions} 个标签 · 已选 {selectedCount} 个</small>
            </span>
            {optionsOpen ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
          </button>
          {optionsOpen && (
            <div className="pl-options-body">
              <p className="pl-options-note">
                <SlidersHorizontal size={14} /> 这些只是辅助，不是必答题。多选、单选、一个不选都能生成；写了的话以你那句话为准。
              </p>
              {OPTION_GROUPS.map((g) => (
                <div className="pl-group" key={g.id}>
                  <div className="pl-group-head">
                    <h3>{g.label}</h3>
                    <span>{g.hint || (g.multi ? '可多选' : '单选，也可不选')}</span>
                  </div>
                  <div className="pl-chip-row">
                    {(g.options || []).map((o) => {
                      const on = (selections[g.id] || []).includes(o.id)
                      return (
                        <button
                          key={o.id}
                          type="button"
                          className={'pv-chip pl-chip' + (on ? ' on' : '')}
                          onClick={() => toggleOption(g.id, o.id, g.multi)}
                          aria-pressed={on}
                        >
                          {on && <Check size={12} />}{o.label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
              <div className="pl-options-foot">
                <button type="button" className="pv-btn g sm" onClick={() => { setSelections({}); setDismissed([]) }}>
                  <RotateCcw size={14} /> 清空所有选择
                </button>
                <button type="button" className="pv-btn p" onClick={() => runGenerate()}>
                  <WandSparkles size={15} /> 按当前选择生成
                </button>
              </div>
            </div>
          )}
        </section>

        {/* ③ 活化方案卡 */}
        {plan && (
          <section className="pl-result" ref={resultRef}>
            <motion.div className="pv-panel pl-result-card" initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
              <div className="pl-result-head">
                <div className="pl-kicker"><ShieldCheck size={14} /> {plan.stops.length ? '活化方案 · 附站点出处' : '当前条件下暂无合适站点，请调整时段或预算'}</div>
                <h2>{plan.title}{plan.aiPolished && <span className="pl-ai-badge">AI 润色</span>}</h2>
                <p>{plan.subtitle}</p>
                <div className="pl-stat-row">
                  <span><MapPin size={14} /> {plan.summary.county} · {plan.summary.areas.length} 片动线</span>
                  <span><Clock3 size={14} /> {plan.stops.length} 站 · 收尾约 {plan.summary.endAt}</span>
                  <span><Wallet size={14} /> {plan.summary.budgetLabel}</span>
                </div>
              </div>

              {plan.stops.length > 0 && plan.roleIds.length > 0 &&
                <RoleResults key={plan.revision} plan={plan} date={planDate} ready={aiReady} />}

              <div className="pl-understand">
                <div className="pl-understand-head">
                  <strong>我理解到的是</strong>
                  <span>点 × 去掉理解错的那条，方案会立刻重排</span>
                  {dismissed.length > 0 && (
                    <button type="button" onClick={restoreUnderstanding}>恢复全部</button>
                  )}
                </div>
                <div className="pl-understand-chips">
                  {(brief?.understood || []).length ? brief.understood.map((x) => (
                    <button key={x} type="button" className="pl-under-chip" onClick={() => dismissUnderstanding(x)}>
                      {x} <X size={12} />
                    </button>
                  )) : <span className="pl-under-empty">没有读到限定条件，按随性走法排的</span>}
                  {(brief?.freeHints || []).map((x, i) => <span className="pl-under-hint" key={i}>{x}</span>)}
                </div>
                <div className="pl-followup">
                  <button type="button" className="pl-edit-need" onClick={() => inputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
                    理解得不对？回去改那句话 <ArrowRight size={13} />
                  </button>
                  {brief?.constraints?.deadline == null && brief?.constraints?.budget == null && !brief?.constraints?.company && (
                    <span>想更贴你的话，再补一句就行：几点出发、和谁一起、预算多少、不想排多久队。</span>
                  )}
                </div>
              </div>

              {(plan.summary.intentMix || []).length >= 2 && (
                <div className="pl-mix">
                  <strong>你一次说了几件事，我分开安排了</strong>
                  <div className="pl-mix-row">
                    {(plan.summary.intentMix || []).map((m) => (
                      <span key={m.id} className="pl-mix-item">
                        <i>{m.count}</i> 站 · {m.verb}
                      </span>
                    ))}
                  </div>
                  <small>不会再出现「说好又逛又吃，结果一整排都是吃的」。</small>
                </div>
              )}

              <div className="pl-timeline">
                {plan.stops.map((s, i) => {
                  const tier = TIER[s.spot.tier] || TIER.media
                  const ref = { type: s.spot.type || 'planSpot', id: s.spot.id }
                  const added = inTrip(ref)
                  return (
                    <div className="pl-stop" key={`${s.id}-${i}`}>
                      <div className="pl-stop-rail">
                        <span className="pl-stop-time">{s.time}</span>
                        <span className="pl-stop-dot" />
                      </div>
                      <div className="pl-stop-body">
                        <div className="pl-stop-head">
                          <span className="pl-slot">{s.slotLabel}</span>
                          <h4><Link to={detailPath(ref.type, ref.id)}>{s.spot.name}</Link></h4>
                          {s.intentLabel && <span className="pl-intent-tag">留给「{s.intentLabel}」</span>}
                          <span className={'pl-tier ' + tier.cls}>{tier.label}</span>
                        </div>
                        <div className="pl-stop-meta">
                          {s.spot.category} · {s.spot.area} · 约 {s.minutes} 分钟 · {s.spot.budget == null ? '费用待核实' : '人均约 ¥' + s.spot.budget} · {s.spot.effort || '轻松'}
                        </div>
                        <p className="pl-stop-reason">{s.reason}{s.aiReason && <em> · AI 润色</em>}</p>
                        <div className="pl-stop-tags">
                          {(s.spot.tags || []).slice(0, 5).map((t) => <span key={t}>{t}</span>)}
                        </div>
                        <div className="pl-stop-ops">
                          <Link to={detailPath(ref.type, ref.id)}>点位档案 <ArrowRight size={12} /></Link>
                          {s.spot.routeId && <Link to={'/study?route=' + s.spot.routeId}>查看研学导航 <ArrowRight size={12} /></Link>}
                          {s.spot.source && (
                            <a href={s.spot.source} target="_blank" rel="noreferrer">
                              出处：{s.spot.sourceName || '查看原始资料'} <ExternalLink size={12} />
                            </a>
                          )}
                          <button type="button" className={added ? 'is-added' : ''} onClick={() => addOne(s)}>
                            {added ? <><Check size={13} /> 已在行程</> : <><CalendarPlus size={13} /> 加入行程</>}
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="pl-why">
                <h3>这样排的理由与提醒</h3>
                <p className="pl-ethics">{plan.ethics}</p>
                <ul>
                  {plan.warnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
                {plan.summary.deadline && (
                  <p className="pl-deadline">硬约束已生效：所有站点在 {plan.summary.deadline} 前收尾，末站留了返程时间。</p>
                )}
              </div>

              {aiNote && <div className="pl-ai-note"><Bot size={15} /> {aiNote}</div>}

              {plan.stops.length > 0 && <div className="pl-ops">
                <button type="button" className="pv-btn p" onClick={addAll}><CalendarPlus size={16} /> 整单加入我的行程</button>
                <Link to="/profile" className="pl-ghost pl-ops-link"><Bell size={16} /> 去我的主页看行程</Link>
                <button type="button" className="pv-btn g sm" onClick={doAI} disabled={aiLoading}>
                  <Bot size={16} /> {aiLoading ? '正在润色…' : aiReady ? '让 AI 改一版说法' : '让 AI 改一版（无 key 自动降级）'}
                </button>
                <button type="button" className="pv-btn g sm" onClick={doPrint}><Printer size={16} /> 打印 / 存 PDF</button>
                <button type="button" className="pv-btn g sm" onClick={() => downloadShare(plan)}><Share2 size={16} /> 生成分享卡</button>
                <button type="button" className="pv-btn g sm" onClick={() => runGenerate()}><RotateCcw size={16} /> 换一版</button>
              </div>}
              <p className="pl-footnote">
                站点和出处来自本地收录资料，专业角色提供创意建议。用时与花费均为估算，出发前请核实。
                本页为文化体验建议，非商业推荐，平台与店家无广告合作。
              </p>
            </motion.div>
          </section>
        )}
      </div>
      {toast && <div className="pl-toast"><Check size={15} /> {toast}</div>}
    </div>
  )
}
