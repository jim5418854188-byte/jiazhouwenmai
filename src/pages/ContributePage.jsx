import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  PenLine, Send, Trash2, ShieldCheck, BookOpen, Users,
  Landmark, ScrollText, Utensils, MapPin, HelpCircle, Sparkles, X, CheckCircle2, RefreshCw,
} from 'lucide-react'
import counties from '../data/counties.json'
import { api } from '../api/client'
import { useAuth } from '../context/AuthContext'
import './ContributePage.css'

const STORE_KEY = 'jz-clues'

// 可提交的文化线索类型
const TYPES = [
  { id: 'relics', label: '文物古迹', icon: Landmark, hint: '古建、石窟、遗址、碑刻等' },
  { id: 'heritage', label: '非遗民俗', icon: ScrollText, hint: '手作技艺、节庆、民歌等' },
  { id: 'figures', label: '乡土人物', icon: Users, hint: '先贤、匠人、乡贤、老战士等' },
  { id: 'foods', label: '风味物产', icon: Utensils, hint: '老字号、乡土菜、土特产等' },
  { id: 'correction', label: '史料纠错', icon: ShieldCheck, hint: '指出本站记载的错漏' },
]

const STATUS = {
  pending: { label: '待审核', cls: 'pending' },
  checking: { label: '核对中', cls: 'checking' },
  passed: { label: '已入库', cls: 'passed' },
  rejected: { label: '已驳回', cls: 'rejected' },
}

function load() {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    const arr = raw ? JSON.parse(raw) : []
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

function persist(list) {
  localStorage.setItem(STORE_KEY, JSON.stringify(list))
}

const fmtDate = (iso) => {
  const d = new Date(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export default function ContributePage() {
  const { session } = useAuth()
  // 编辑部审核台属于管理功能：游客与普通用户不展示入口，仅管理员登录后可见
  const isAdmin = session?.role === 'admin'

  // 惰性初始化：直接读本机线索库，无需放到 effect 里再 setState
  const [list, setList] = useState(load)
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState('')
  const [form, setForm] = useState({
    type: 'relics',
    name: '',
    county: '',
    era: '',
    place: '',
    desc: '',
    source: '',
    contact: '',
    agree: false,
  })
  const [err, setErr] = useState('')

  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }))

  // 与后端同步审核状态：本机只保存 id 列表，进页时按 id 拉脱敏状态，
  // 这样管理员在别的设备审完，投稿人刷新后就能看到「已入库 / 已驳回 + 理由」。
  const refreshStatuses = useCallback(async () => {
    const cur = load()
    if (!cur.length) return
    const ids = cur.map((x) => x.id).filter(Boolean).slice(-50)
    try {
      const remote = await api.get('/api/submissions/mine?ids=' + encodeURIComponent(ids.join(',')))
      if (!Array.isArray(remote) || !remote.length) return
      const map = Object.fromEntries(remote.map((r) => [r.id, r]))
      const next = cur.map((c) => (map[c.id] ? {
        ...c,
        status: map[c.id].status || c.status,
        reviewNote: map[c.id].reviewNote || '',
        reviewedAt: map[c.id].reviewedAt || null,
      } : c))
      setList(next)
      persist(next)
    } catch {
      // 后端离线时保留本机记录，不打断浏览
    }
  }, [])

  useEffect(() => { refreshStatuses() }, [refreshStatuses])

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return setErr('请填写这条线索的名称')
    if (!form.county) return setErr('请选择所属区县')
    if (form.desc.trim().length < 15) return setErr('描述请不少于 15 字，方便编辑部核对')
    if (!form.agree) return setErr('请先确认「所填内容真实、不杜撰」')
    setErr('')

    const payload = {
      type: form.type,
      name: form.name.trim(),
      county: form.county,
      era: form.era.trim(),
      place: form.place.trim(),
      desc: form.desc.trim(),
      source: form.source.trim(),
      contact: form.contact.trim(),
    }
    try {
      const item = await api.post('/api/submissions', payload)
      // 乐观更新：把后端返回的条目加入本机"我的提交"展示（已真实入库）
      const next = [item, ...list]
      setList(next)
      persist(next)
      setForm({
        type: 'relics', name: '', county: '', era: '', place: '',
        desc: '', source: '', contact: '', agree: false,
      })
      setDone(item.name)
      setOpen(false)
      setTimeout(() => setDone(''), 4000)
    } catch (e2) {
      setErr(e2.message || '提交失败，请稍后重试')
    }
  }

  const remove = (id) => {
    const next = list.filter((x) => x.id !== id)
    setList(next)
    persist(next)
  }

  const TypeIcon = (id) => (TYPES.find((t) => t.id === id) || TYPES[0]).icon

  // 审核通过的线索 = 共建成果，公开展示，让提交者看到"我的线索真的进了资源库"
  const passed = list.filter((x) => x.status === 'passed')

  return (
    <div className="ct">
      <header className="ct-hero">
        <motion.div
          className="container ct-hero-inner"
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        >
          <span className="ct-kicker"><PenLine size={15} /> 人人都是地方志的编者</span>
          <h1>文脉共建</h1>
          <p>
            乐山的乡土记忆不全在书里——你爷爷讲过的老地名、村口那座没人登记的老桥、
            外婆还会做的那道菜，都是文脉的一部分。把线索交给我们，由编辑部核对出处后入库并署名。
          </p>
          <div className="ct-hero-btns">
            <button className="ct-hero-btn" onClick={() => setOpen(true)}>
              <Send size={15} /> 提交一条文化线索
            </button>
            {isAdmin && (
              <Link to="/admin/review" className="ct-hero-btn ghost">
                <ShieldCheck size={15} /> 编辑部审核台
              </Link>
            )}
          </div>
        </motion.div>
      </header>

      <div className="container ct-body">
        {/* 流程说明 */}
        <section className="ct-flow">
          {[
            { n: '一', t: '你提交', d: '填清名称、地点与出处，越具体越好。' },
            { n: '二', t: '我们核对', d: '编辑部对照县志、文物普查名录与政府公开资料逐条核实。' },
            { n: '三', t: '入库署名', d: '核实通过即录入平台，并在条目出处栏标注线索提供者。' },
          ].map((s) => (
            <div key={s.n} className="ct-flow-item">
              <span className="ct-flow-no">{s.n}</span>
              <h3>{s.t}</h3>
              <p>{s.d}</p>
            </div>
          ))}
        </section>

        {/* 类型说明 + 我的提交 */}
        <div className="ct-cols">
          <section className="ct-types">
            <h2 className="ct-sec-title"><BookOpen size={17} /> 我们收什么</h2>
            <div className="ct-type-list">
              {TYPES.map((t) => {
                const Icon = t.icon
                return (
                  <div key={t.id} className="ct-type">
                    <Icon size={18} />
                    <div>
                      <b>{t.label}</b>
                      <span>{t.hint}</span>
                    </div>
                  </div>
                )
              })}
            </div>
            <div className="ct-rule">
              <h4>共建公约</h4>
              <ul>
                <li>不杜撰：不确定的信息请注明「听说」「待考」，由我们核对。</li>
                <li>注出处：县志页码、碑文拓片、老照片、口述者姓名，能写就写。</li>
                <li>可撤回：提交后可在下方「我的提交」中随时撤回。</li>
                <li>涉隐私：他人姓名、电话等敏感信息请勿填写。</li>
              </ul>
            </div>
          </section>

          <section className="ct-mine">
            <h2 className="ct-sec-title">
              <Users size={17} /> 我的提交
              <span className="ct-mine-count">{list.length} 条</span>
              {list.length > 0 && (
                <button className="ct-refresh" onClick={refreshStatuses} title="向编辑部查询最新审核结果">
                  <RefreshCw size={12} /> 刷新状态
                </button>
              )}
            </h2>
            {list.length === 0 ? (
              <div className="ct-empty">
                <HelpCircle size={26} />
                <p>还没有提交记录</p>
                <span>线索已提交至云端审核台，本机仅作留存展示。</span>
              </div>
            ) : (
              <div className="ct-list">
                {list.map((c) => {
                  const Icon = TypeIcon(c.type)
                  const st = STATUS[c.status] || STATUS.pending
                  return (
                    <article key={c.id} className="ct-item">
                      <div className="ct-item-head">
                        <span className="ct-item-type"><Icon size={14} /> {c.typeLabel}</span>
                        <span className={'ct-item-status ' + st.cls}>{st.label}</span>
                        <button className="ct-item-del" onClick={() => remove(c.id)} aria-label="撤回">
                          <Trash2 size={14} />
                        </button>
                      </div>
                      <h3>{c.name}</h3>
                      <p className="ct-item-meta">
                        {c.countyName}{c.era ? ` · ${c.era}` : ''}
                        {c.place ? <><MapPin size={11} /> {c.place}</> : null}
                      </p>
                      <p className="ct-item-desc">{c.desc}</p>
                      {c.source && <p className="ct-item-src">出处：{c.source}</p>}
                      {c.reviewNote && (
                        <div className={'ct-item-review ' + (c.status === 'rejected' ? 'rejected' : '')}>
                          <b>{c.status === 'rejected' ? '驳回理由' : '审核意见'}</b>
                          <p>{c.reviewNote}</p>
                        </div>
                      )}
                      <div className="ct-item-foot">
                        <span>{fmtDate(c.createdAt)}</span>
                        <Link
                          to="/ai"
                          state={{
                            agent: 'reviewer',
                            question: `请帮我核这条线索：「${c.name}」—${c.desc}`,
                          }}
                          className="ct-item-ai"
                        >
                          <Sparkles size={12} /> 让史料勘误助手先核一遍
                        </Link>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        {/* 已入库的共建线索：审核通过后的成果 */}
        {passed.length > 0 && (
          <section className="ct-passed">
            <h2 className="ct-sec-title">
              <CheckCircle2 size={17} /> 已入库的共建线索
              <span className="ct-mine-count">{passed.length} 条</span>
            </h2>
            <div className="ct-list">
              {passed.map((c) => {
                const Icon = TypeIcon(c.type)
                return (
                  <article key={c.id} className="ct-item">
                    <div className="ct-item-head">
                      <span className="ct-item-type"><Icon size={14} /> {c.typeLabel}</span>
                      <span className="ct-item-status passed">已入库</span>
                    </div>
                    <h3>{c.name}</h3>
                    <p className="ct-item-meta">
                      {c.countyName}{c.era ? ` · ${c.era}` : ''}
                      {c.place ? <><MapPin size={11} /> {c.place}</> : null}
                    </p>
                    <p className="ct-item-desc">{c.desc}</p>
                    {c.reviewNote && (
                      <div className="ct-item-review">
                        <b>审核意见</b>
                        <p>{c.reviewNote}</p>
                      </div>
                    )}
                  </article>
                )
              })}
            </div>
          </section>
        )}
      </div>

      {/* 提交表单弹窗 */}
      <AnimatePresence>
        {open && (
          <motion.div
            className="ct-mask"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          >
            <motion.form
              className="ct-form"
              initial={{ opacity: 0, y: 26, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.98 }}
              transition={{ duration: 0.26, ease: 'easeOut' }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={submit}
            >
              <div className="ct-form-top">
                <h2>提交文化线索</h2>
                <button type="button" className="ct-form-close" onClick={() => setOpen(false)} aria-label="关闭">
                  <X size={19} />
                </button>
              </div>

              <div className="ct-field">
                <label>线索类型</label>
                <div className="ct-type-pick">
                  {TYPES.map((t) => (
                    <button
                      type="button"
                      key={t.id}
                      className={'ct-type-btn' + (form.type === t.id ? ' on' : '')}
                      onClick={() => set('type', t.id)}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="ct-field">
                <label>名称 <i>*</i></label>
                <input
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  placeholder="如：犍为县清溪镇老码头"
                />
              </div>

              <div className="ct-row">
                <div className="ct-field">
                  <label>所属区县 <i>*</i></label>
                  <select value={form.county} onChange={(e) => set('county', e.target.value)}>
                    <option value="">请选择</option>
                    {counties.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div className="ct-field">
                  <label>年代 / 时间</label>
                  <input
                    value={form.era}
                    onChange={(e) => set('era', e.target.value)}
                    placeholder="如：清代 / 1958 年"
                  />
                </div>
              </div>

              <div className="ct-field">
                <label>具体地点</label>
                <input
                  value={form.place}
                  onChange={(e) => set('place', e.target.value)}
                  placeholder="如：清溪镇沉犀村 3 组，距镇政府约 800 米"
                />
              </div>

              <div className="ct-field">
                <label>内容描述 <i>*</i></label>
                <textarea
                  value={form.desc}
                  onChange={(e) => set('desc', e.target.value)}
                  rows={5}
                  placeholder="它长什么样、有什么讲究、现在还在不在、与当地人生活有什么关系……越具体越容易核实。"
                />
              </div>

              <div className="ct-field">
                <label>线索出处</label>
                <input
                  value={form.source}
                  onChange={(e) => set('source', e.target.value)}
                  placeholder="如：《犍为县志》1993 版第 412 页 / 村中老人李某某口述 / 家中老照片"
                />
              </div>

              <div className="ct-field">
                <label>联系方式（选填，仅用于核对时回访）</label>
                <input
                  value={form.contact}
                  onChange={(e) => set('contact', e.target.value)}
                  placeholder="邮箱或手机号，可留空"
                />
              </div>

              <label className="ct-agree">
                <input
                  type="checkbox"
                  checked={form.agree}
                  onChange={(e) => set('agree', e.target.checked)}
                />
                <span>我确认所填内容真实，未杜撰，并同意平台公开收录（可署名）。</span>
              </label>

              {err && <p className="ct-err">{err}</p>}

              <div className="ct-form-actions">
                <button type="button" className="ct-btn" onClick={() => setOpen(false)}>取消</button>
                <button type="submit" className="ct-btn primary"><Send size={15} /> 提交线索</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 提交成功提示 */}
      <AnimatePresence>
        {done && (
          <motion.div
            className="ct-toast"
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 16 }}
          >
            <ShieldCheck size={16} /> 已收到「{done}」，编辑部会在核实后回复
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
