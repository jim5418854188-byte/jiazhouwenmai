import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Store, MapPin, ShieldCheck,
  Send, X, CheckCircle2, RefreshCw, Trash2, Sparkles,
} from 'lucide-react'
import counties from '../data/counties.json'
import { api } from '../api/client'
import './ShopJoinPage.css'

const STORE_KEY = 'jz-shops'
const CATEGORIES = ['餐饮老店', '小吃摊点', '茶馆咖啡', '民宿客栈', '文创手作', '土特产品', '导览服务', '其他']

const STATUS = {
  pending: { label: '待审核', cls: 'pending' },
  checking: { label: '核对中', cls: 'checking' },
  passed: { label: '已收录', cls: 'passed' },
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
function persist(list) { localStorage.setItem(STORE_KEY, JSON.stringify(list)) }

const fmt = (iso) => {
  const d = new Date(iso)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export default function ShopJoinPage() {
  const [list, setList] = useState(load)
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState('')
  const [err, setErr] = useState('')
  const [form, setForm] = useState({
    name: '', county: '', category: '', area: '', dishes: '',
    desc: '', source: '', contact: '', agree: false,
  })
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }))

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
      } : c))
      setList(next); persist(next)
    } catch { /* 后端离线时保留本机记录 */ }
  }, [])
  useEffect(() => { refreshStatuses() }, [refreshStatuses])

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return setErr('请填写店名')
    if (!form.county) return setErr('请选择所在区县')
    if (!form.category) return setErr('请选择经营品类')
    if (form.desc.trim().length < 15) return setErr('推荐理由请不少于 15 字')
    if (!form.agree) return setErr('请先确认所填信息真实')
    setErr('')
    const desc = [
      form.desc.trim(),
      form.dishes.trim() ? `推荐：${form.dishes.trim()}` : '',
      form.area.trim() ? `位置：${form.area.trim()}` : '',
    ].filter(Boolean).join('。')
    const payload = {
      type: 'shop',
      name: form.name.trim(),
      county: form.county,
      era: form.category,
      place: form.area.trim(),
      desc,
      source: form.source.trim(),
      contact: form.contact.trim(),
    }
    try {
      const item = await api.post('/api/submissions', payload)
      const next = [{ ...item, category: form.category, dishes: form.dishes }, ...list]
      setList(next); persist(next)
      setForm({ name: '', county: '', category: '', area: '', dishes: '', desc: '', source: '', contact: '', agree: false })
      setDone(item.title || form.name)
      setOpen(false)
      setTimeout(() => setDone(''), 4000)
    } catch (e2) {
      setErr(e2.message || '提交失败，请稍后重试')
    }
  }

  const remove = (id) => {
    const next = list.filter((x) => x.id !== id)
    setList(next); persist(next)
  }

  return (
    <div className="sj-page">
      <header className="sj-head">
        <div className="container">
          <div className="sj-head-inner">
            <Store size={30} className="sj-head-icon" />
            <div>
              <h1>商家入驻 · 本地人带路</h1>
              <p>开在乐山的老店、小摊、民宿与手作——让你的好味道被更多来乐山的人看见。提交后由编辑部核对，通过即可收录进本站推荐。</p>
            </div>
          </div>
        </div>
      </header>

      <div className="container sj-body">
        <div className="sj-intro">
          <div className="sj-intro-card">
            <span className="sj-intro-icon"><ShieldCheck size={22} /></span>
            <h3>真实可查</h3>
            <p>请填写真实店名与所在区县，最好附上公开报道或店铺主页链接，方便编辑部核对。</p>
          </div>
          <div className="sj-intro-card">
            <span className="sj-intro-icon"><Sparkles size={22} /></span>
            <h3>本地推荐</h3>
            <p>写清楚"为什么值得去"，你的一句真心话，比排行榜更能帮到来乐山的人避开游客陷阱。</p>
          </div>
          <div className="sj-intro-card">
            <span className="sj-intro-icon"><MapPin size={22} /></span>
            <h3>不收费用</h3>
            <p>入驻免费、审核公开。收录不代表商业背书，本站保留依据事实调整与下架的权利。</p>
          </div>
        </div>

        <div className="sj-action-row">
          <button className="sj-primary" onClick={() => setOpen(true)}><Send size={16} /> 提交我的店铺</button>
          <Link to="/contribute" className="sj-secondary">去提交文化线索 →</Link>
        </div>

        {done && <motion.div className="sj-toast" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}><CheckCircle2 size={16} /> 已收到「{done}」的入驻申请，请在下方查看进度</motion.div>}

        <section className="sj-mine">
          <div className="sj-mine-head">
            <h2><Store size={17} /> 我的入驻申请 <small>{list.length} 条</small></h2>
            <button className="sj-refresh" onClick={refreshStatuses}><RefreshCw size={13} /> 刷新审核状态</button>
          </div>
          {list.length === 0 ? (
            <p className="sj-empty">还没有提交过店铺。点上方"提交我的店铺"，让好味道被看见。</p>
          ) : (
            <div className="sj-list">
              {list.map((x) => {
                const st = STATUS[x.status] || STATUS.pending
                return (
                  <div className="sj-item" key={x.id}>
                    <div className="sj-item-main">
                      <div className="sj-item-title">
                        <strong>{x.title || x.name}</strong>
                        <span className={'sj-status ' + st.cls}>{st.label}</span>
                      </div>
                      <p className="sj-item-meta">
                        {x.category && <span>{x.category}</span>}
                        {(x.countyName || counties.find((c) => c.id === x.county)?.name) && <span>{x.countyName || counties.find((c) => c.id === x.county)?.name}</span>}
                        <span>{fmt(x.createdAt)}</span>
                      </p>
                      {x.reviewNote && <p className="sj-review-note">审核意见：{x.reviewNote}</p>}
                    </div>
                    <button className="sj-del" onClick={() => remove(x.id)} aria-label="从本机移除"><Trash2 size={15} /></button>
                  </div>
                )
              })}
            </div>
          )}
          <p className="sj-note">申请仅保存在本机浏览器用于查看进度；审核由本站编辑部在后台完成，通过后收录进推荐清单。</p>
        </section>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div className="sj-mask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
            <motion.form className="sj-form" onSubmit={submit}
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}>
              <div className="sj-form-top">
                <h2><Store size={18} /> 商家入驻申请</h2>
                <button type="button" className="sj-form-close" onClick={() => setOpen(false)}><X size={20} /></button>
              </div>
              <div className="sj-form-body">
                <label className="sj-field"><span>店名 <i>*</i></span>
                  <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="例：叶婆婆钵钵鸡（总店）" /></label>
                <div className="sj-row">
                  <label className="sj-field"><span>所在区县 <i>*</i></span>
                    <select value={form.county} onChange={(e) => set('county', e.target.value)}>
                      <option value="">请选择</option>
                      {counties.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select></label>
                  <label className="sj-field"><span>经营品类 <i>*</i></span>
                    <select value={form.category} onChange={(e) => set('category', e.target.value)}>
                      <option value="">请选择</option>
                      {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select></label>
                </div>
                <label className="sj-field"><span>所在街巷 / 区域</span>
                  <input value={form.area} onChange={(e) => set('area', e.target.value)} placeholder="例：东大街、上中顺、苏稽古镇" /></label>
                <label className="sj-field"><span>推荐菜 / 招牌</span>
                  <input value={form.dishes} onChange={(e) => set('dishes', e.target.value)} placeholder="例：跷脚牛肉、甜皮鸭（可逗号分隔）" /></label>
                <label className="sj-field"><span>推荐理由 <i>*</i></span>
                  <textarea rows={3} value={form.desc} onChange={(e) => set('desc', e.target.value)} placeholder="说说这家店值得去的理由、价格是否实在、当地人怎么评价（不少于15字）" /></label>
                <label className="sj-field"><span>出处链接</span>
                  <input value={form.source} onChange={(e) => set('source', e.target.value)} placeholder="公开报道或店铺主页链接（选填，能加快核对）" /></label>
                <label className="sj-field"><span>联系方式</span>
                  <input value={form.contact} onChange={(e) => set('contact', e.target.value)} placeholder="选填，仅编辑部核对时使用，不公开展示" /></label>
                <label className="sj-agree">
                  <input type="checkbox" checked={form.agree} onChange={(e) => set('agree', e.target.checked)} />
                  <span>我确认所填信息真实、不杜撰，且有权推荐这家店铺</span>
                </label>
                {err && <p className="sj-err">{err}</p>}
              </div>
              <div className="sj-form-actions">
                <button type="button" className="sj-cancel" onClick={() => setOpen(false)}>取消</button>
                <button type="submit" className="sj-primary"><Send size={15} /> 提交申请</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
