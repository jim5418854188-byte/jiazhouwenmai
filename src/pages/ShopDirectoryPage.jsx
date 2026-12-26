import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Store, MapPin, Search, ShieldCheck, Send, X, CheckCircle2, RefreshCw,
  Trash2, Sparkles, ExternalLink, Phone, Link2, Copy, Package, Info,
  ArrowRight, MessageCircle,
} from 'lucide-react'
import counties from '../data/counties.json'
import planSpots from '../data/plan-spots.json'
import { api } from '../api/client'
import { fetchApprovedShops } from '../api/planShops'
import { detailPath } from '../utils/spotDetail'
import './ShopDirectoryPage.css'

const STORE_KEY = 'jz-shops'
const CATEGORIES = [
  '小吃摊点', '餐饮老店', '甜品冰粉', '茶馆咖啡', '土特产品',
  '文创手作', '非遗好物', '民宿客栈', '导览服务', '其他',
]
const STATUS = {
  pending: { label: '待审核', cls: 'pending' },
  checking: { label: '核对中', cls: 'checking' },
  passed: { label: '已收录', cls: 'passed' },
  rejected: { label: '已驳回', cls: 'rejected' },
}
// 这些是描述性标签，不是「产品」，不进招牌清单
const GENERIC = new Set([
  '网红', '排队', '第一次来', '辣', '红油', '打包', '免费', '安静', '拍照',
  '本地老味', '老字号', '小众', '小份', '错峰', '朋友聚会', '热闹', '夜市',
  '亲子', '省钱', '避晒', '宠物友好', '出片', '深夜', '学生党', '共建已核实', '本地人',
])

const splitProducts = (raw) => String(raw || '')
  .split(/[，,、/；;\n]+/)
  .map((x) => x.trim().replace(/^推荐[:：]/, ''))
  .filter((x) => x && x.length <= 18)
  .slice(0, 6)

function load() {
  try {
    const arr = JSON.parse(localStorage.getItem(STORE_KEY) || '[]')
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}
const persist = (list) => localStorage.setItem(STORE_KEY, JSON.stringify(list))
const countyName = (id) => counties.find((c) => c.id === id)?.name || '乐山'

// 编辑部已收录：只取官方 / 媒体出处、明确是「吃」的真实门店，不收探店待核实线索
const EDITORIAL = (Array.isArray(planSpots) ? planSpots : [])
  .filter((s) => s.kind === '吃' && ['official', 'media'].includes(s.tier))
  .map((s) => ({
    id: `ed-${s.id}`,
    originId: s.id,
    name: s.name,
    county: s.county,
    area: s.area,
    category: s.category,
    desc: s.desc,
    products: [...new Set([
      s.category,
      ...(Array.isArray(s.tags) ? s.tags.filter((t) => !GENERIC.has(t)) : []),
    ])].slice(0, 4),
    contact: '',
    contactPublic: false,
    source: s.source,
    sourceName: s.sourceName,
    openHint: s.openHint,
    budget: s.budget,
    tier: 'editorial',
    heat: s.heat,
  }))

const toCommunity = (s) => ({
  id: `cm-${s.id}`,
  originId: s.id,
  name: s.name,
  county: s.county,
  area: s.area || s.place || countyName(s.county),
  category: s.category || '本地小店',
  desc: s.desc,
  products: splitProducts(s.products || s.dishes).length
    ? splitProducts(s.products || s.dishes)
    : [s.category || '本地小店'],
  contact: s.contact || '',
  contactPublic: !!s.contactPublic,
  source: s.source,
  sourceName: s.sourceName || '嘉州文脉 · 本地人共建（审核通过）',
  openHint: '共建线索，出发前请自行核对营业时间',
  budget: null,
  tier: 'community',
  reviewedAt: s.reviewedAt,
})

const fmt = (iso) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** 联系方式：电话拨号、网址跳转、微信号复制；未公开的一律不展示 */
function ContactBox({ shop, onJoin }) {
  const [copied, setCopied] = useState(false)
  if (!shop.contactPublic || !shop.contact) {
    return (
      <div className="sd-contact sd-contact-none">
        <MessageCircle size={14} />
        <span>店家未公开联系方式；可先看下方出处，或直接到店。</span>
        {onJoin && (
          <button type="button" className="sd-claim" onClick={onJoin}>我是店家 · 认领并公开联系方式</button>
        )}
      </div>
    )
  }
  const raw = String(shop.contact).trim()
  const tel = raw.replace(/[\s-]/g, '')
  const isTel = /^1[3-9]\d{9}$/.test(tel) || /^0\d{2,3}-?\d{7,8}$/.test(tel)
  const isUrl = /^https?:\/\//i.test(raw)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(raw)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch { /* 剪贴板不可用时仍可直接阅读 */ }
  }
  return (
    <div className="sd-contact">
      <span className="sd-contact-label"><Phone size={13} /> 店家公开联系方式</span>
      {isTel ? (
        <a href={`tel:${tel}`} className="sd-contact-value">{raw} <span>点击拨打</span></a>
      ) : isUrl ? (
        <a href={raw} target="_blank" rel="noreferrer" className="sd-contact-value"><Link2 size={13} /> 店铺主页 / 预订入口 <ExternalLink size={12} /></a>
      ) : (
        <span className="sd-contact-value">{raw}</span>
      )}
      {!isUrl && (
        <button type="button" className="sd-copy" onClick={copy}>
          {copied ? <><CheckCircle2 size={13} /> 已复制</> : <><Copy size={13} /> 复制</>}
        </button>
      )}
    </div>
  )
}

export default function ShopDirectoryPage() {
  const [list, setList] = useState(load)
  const [approved, setApproved] = useState([])
  const [shopSource, setShopSource] = useState('local')
  const [open, setOpen] = useState(false)
  const [done, setDone] = useState('')
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [county, setCounty] = useState('')
  const [cat, setCat] = useState('')
  const [origin, setOrigin] = useState('all')
  const [product, setProduct] = useState('')
  const [form, setForm] = useState({
    name: '', county: '', category: '', area: '', products: '',
    desc: '', source: '', contact: '', contactPublic: false, agree: false,
  })
  const set = (k, v) => setForm((p) => ({ ...p, [k]: v }))

  useEffect(() => {
    let alive = true
    fetchApprovedShops().then((r) => {
      if (!alive) return
      setApproved(Array.isArray(r?.shops) ? r.shops : [])
      setShopSource(r?.source || 'local')
    }).catch(() => { if (alive) setApproved([]) })
    return () => { alive = false }
  }, [])

  // 弹层打开时锁背景滚动（html + body 一起锁，避免手势穿透）
  useEffect(() => {
    if (!open) return
    const prevHtml = document.documentElement.style.overflow
    const prevBody = document.body.style.overflow
    document.documentElement.style.overflow = 'hidden'
    document.body.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = prevHtml
      document.body.style.overflow = prevBody
    }
  }, [open])

  const refreshStatuses = useCallback(async () => {
    const cur = load()
    if (!cur.length) return
    const ids = cur.map((x) => x.id).filter(Boolean).slice(-50)
    try {
      const remote = await api.get('/api/submissions/mine?ids=' + encodeURIComponent(ids.join(',')))
      if (!Array.isArray(remote) || !remote.length) return
      const map = Object.fromEntries(remote.map((r) => [r.id, r]))
      const next = cur.map((c) => (map[c.id] ? {
        ...c, status: map[c.id].status || c.status, reviewNote: map[c.id].reviewNote || '',
      } : c))
      setList(next); persist(next)
    } catch { /* 后端离线时保留本机记录 */ }
  }, [])
  useEffect(() => { refreshStatuses() }, [refreshStatuses])

  const community = useMemo(() => (Array.isArray(approved) ? approved : []).map(toCommunity), [approved])
  const all = useMemo(() => [...community, ...EDITORIAL], [community])

  const productCloud = useMemo(() => {
    const freq = new Map()
    for (const s of all) for (const p of (s.products || [])) freq.set(p, (freq.get(p) || 0) + 1)
    return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 18).map(([p, n]) => ({ p, n }))
  }, [all])

  const catList = useMemo(() => {
    const freq = new Map()
    for (const s of all) freq.set(s.category, (freq.get(s.category) || 0) + 1)
    return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([c]) => c)
  }, [all])

  const countyList = useMemo(() => {
    const ids = new Set(all.map((s) => s.county))
    return counties.filter((c) => ids.has(c.id))
  }, [all])

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return all.filter((s) => {
      if (origin !== 'all' && s.tier !== origin) return false
      if (county && s.county !== county) return false
      if (cat && s.category !== cat) return false
      if (product && !(s.products || []).includes(product)) return false
      if (kw) {
        const hay = [s.name, s.area, s.category, s.desc, ...(s.products || [])].join(' ').toLowerCase()
        if (!hay.includes(kw)) return false
      }
      return true
    })
  }, [all, q, county, cat, origin, product])

  const resetFilters = () => { setQ(''); setCounty(''); setCat(''); setOrigin('all'); setProduct('') }
  const hasFilter = !!(q || county || cat || origin !== 'all' || product)

  const submit = async (e) => {
    e.preventDefault()
    if (!form.name.trim()) return setErr('请填写店名')
    if (!form.county) return setErr('请选择所在区县')
    if (!form.category) return setErr('请选择经营品类')
    if (form.desc.trim().length < 15) return setErr('推荐理由请不少于 15 字')
    if (form.contactPublic && !form.contact.trim()) return setErr('勾选了公开联系方式，请填写电话、微信或店铺主页')
    if (!form.agree) return setErr('请先确认所填信息真实')
    setErr('')
    const desc = [
      form.desc.trim(),
      form.products.trim() ? `招牌：${form.products.trim()}` : '',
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
      products: form.products.trim(),
      contactPublic: form.contactPublic,
    }
    try {
      const item = await api.post('/api/submissions', payload)
      const next = [{
        ...item, category: form.category, area: form.area.trim(),
        products: form.products.trim(), contact: form.contact.trim(),
        contactPublic: form.contactPublic, desc, source: form.source.trim(),
        status: item?.status || 'pending',
      }, ...list]
      setList(next); persist(next)
      setForm({
        name: '', county: '', category: '', area: '', products: '', desc: '',
        source: '', contact: '', contactPublic: false, agree: false,
      })
      setDone(item?.title || form.name)
      setOpen(false)
      setTimeout(() => setDone(''), 4500)
    } catch (e2) {
      setErr(e2.message || '提交失败，请稍后重试')
    }
  }

  const remove = (id) => {
    const next = list.filter((x) => x.id !== id)
    setList(next); persist(next)
  }

  return (
    <div className="sd-page pv">
      <header className="sd-head">
        <div className="container">
          <div className="sd-head-inner">
            <Store size={30} className="sd-head-icon" />
            <div>
              <h2 className="pv-sec">嘉州好店 · 真实店铺联系</h2>
              <p className="pv-sub">看得见店、看得见招牌、联系得到人。这里收录乐山本地真实小吃、老店与手作：一部分来自文旅部门与媒体公开资料，一部分由本地人提交、编辑部核对后收录。</p>
            </div>
          </div>
          <div className="sd-head-ops">
            <button type="button" className="sd-primary" onClick={() => setOpen(true)}><Send size={16} /> 我的店也想被看见</button>
            <Link to="/ai?view=plan" className="sd-secondary">让 AI 排一条吃逛路线 <ArrowRight size={14} /></Link>
          </div>
        </div>
      </header>

      <div className="container sd-body">
        <div className="sd-notice">
          <Info size={16} />
          <span>
            本站是乡土文化数字地图，<b>不直接售卖商品、不做商业排名</b>。
            「编辑部收录」的店均带公开出处；「本地人共建」的店须审核通过才显示。
            联系方式<b>只在店家主动勾选同意公开后才展示</b>，未公开的不猜测、不编造。
            价格与营业信息请出发前再核实，平台与店家无广告合作。
          </span>
        </div>

        <div className="sd-stats">
          <div><strong>{EDITORIAL.length}</strong><span>编辑部收录 · 带出处</span></div>
          <div><strong>{community.length}</strong><span>本地人共建 · 已核实</span></div>
          <div><strong>{productCloud.length}+</strong><span>招牌产品 / 品类</span></div>
          <div><strong>{shopSource === 'server' ? '实时' : '本机'}</strong><span>共建数据来源</span></div>
        </div>

        {done && (
          <motion.div className="sd-toast" initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
            <CheckCircle2 size={16} /> 已收到「{done}」的入驻申请，可在页面底部查看审核进度
          </motion.div>
        )}

        <section className="sd-products">
          <div className="sd-sec-head">
            <h2><Package size={18} /> 本地有什么好吃的、好带的</h2>
            <span>点一个招牌，只看做这个的店</span>
          </div>
          <div className="sd-cloud">
            {productCloud.map(({ p, n }) => (
              <button key={p} type="button" className={'sd-cloud-chip' + (product === p ? ' on' : '')}
                onClick={() => setProduct(product === p ? '' : p)}>
                {p} <i>{n}</i>
              </button>
            ))}
          </div>
        </section>

        <section className="sd-catalog">
          <div className="sd-sec-head">
            <h2><Store size={18} /> 好店名录 <small>{filtered.length} 家</small></h2>
            {hasFilter && <button type="button" className="sd-reset" onClick={resetFilters}>清空筛选 <X size={13} /></button>}
          </div>

          <div className="sd-filters">
            <label className="sd-search">
              <Search size={16} />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜店名、招牌、街巷…" />
              {q && <button type="button" onClick={() => setQ('')} aria-label="清空搜索"><X size={14} /></button>}
            </label>
            <div className="sd-tab-row">
              {[
                ['all', '全部'], ['editorial', '编辑部收录'], ['community', '本地人共建'],
              ].map(([id, label]) => (
                <button key={id} type="button" className={'sd-tab' + (origin === id ? ' on' : '')} onClick={() => setOrigin(id)}>{label}</button>
              ))}
            </div>
            <div className="sd-chip-row">
              <button type="button" className={'sd-chip' + (!county ? ' on' : '')} onClick={() => setCounty('')}>全部区县</button>
              {countyList.map((c) => (
                <button key={c.id} type="button" className={'sd-chip' + (county === c.id ? ' on' : '')} onClick={() => setCounty(c.id)}>{c.name}</button>
              ))}
            </div>
            <div className="sd-chip-row">
              <button type="button" className={'sd-chip' + (!cat ? ' on' : '')} onClick={() => setCat('')}>全部品类</button>
              {catList.map((c) => (
                <button key={c} type="button" className={'sd-chip' + (cat === c ? ' on' : '')} onClick={() => setCat(c)}>{c}</button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="sd-empty">没有符合条件的店。清空筛选看看，或<a href="#sd-join">提交一家你常去的好店</a>。</p>
          ) : (
            <div className="sd-grid">
              {filtered.map((s, i) => (
                <motion.article className="sd-card" key={s.id}
                  initial={{ opacity: 0, y: 14 }} whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }} transition={{ duration: 0.35, delay: (i % 3) * 0.04 }}>
                  <div className="sd-card-top">
                    <span className="sd-avatar">{s.name.slice(0, 1)}</span>
                    <div className="sd-card-title">
                      <h3>{s.name}</h3>
                      <p><MapPin size={12} /> {countyName(s.county)}{s.area ? ` · ${s.area}` : ''}</p>
                    </div>
                    <span className={'sd-badge ' + s.tier}>
                      {s.tier === 'editorial' ? '编辑部收录' : '共建已核实'}
                    </span>
                  </div>

                  <div className="sd-card-cat"><span>{s.category}</span>{s.budget != null && <span>人均约 ¥{s.budget}（估算）</span>}</div>

                  <div className="sd-card-products">
                    <span className="sd-prod-label"><Sparkles size={12} /> 招牌 / 产品</span>
                    <div className="sd-prod-tags">
                      {(s.products || []).length
                        ? s.products.map((p) => <button key={p} type="button" onClick={() => setProduct(p)}>{p}</button>)
                        : <span className="sd-prod-empty">店家还没填招牌，可看出处了解</span>}
                    </div>
                  </div>

                  <p className="sd-card-desc">{s.desc}</p>
                  {s.openHint && <p className="sd-card-hint">{s.openHint}</p>}

                  <ContactBox shop={s} onJoin={() => setOpen(true)} />

                  <div className="sd-card-ops">
                    {s.source && (
                      <a href={s.source} target="_blank" rel="noreferrer">
                        出处 · {s.sourceName || '查看原始资料'} <ExternalLink size={12} />
                      </a>
                    )}
                    {s.tier === 'editorial' && s.originId && (
                      <Link to={detailPath('planSpot', s.originId)}>点位档案 <ArrowRight size={12} /></Link>
                    )}
                  </div>
                </motion.article>
              ))}
            </div>
          )}
        </section>

        <section className="sd-join" id="sd-join">
          <div className="sd-join-intro">
            <div className="sd-intro-card">
              <span><ShieldCheck size={21} /></span>
              <h3>真实可查</h3>
              <p>填真实店名与所在区县，附上公开报道或店铺主页，编辑部核对通过后才会出现在名录里。</p>
            </div>
            <div className="sd-intro-card">
              <span><Package size={21} /></span>
              <h3>写清招牌与产品</h3>
              <p>把最值得点的一样写清楚，来乐山的人不用翻排行榜也能找到对味的那家。</p>
            </div>
            <div className="sd-intro-card">
              <span><MessageCircle size={21} /></span>
              <h3>联系由你决定</h3>
              <p>电话、微信或店铺主页可选填；只有你勾选「同意公开」且审核通过，访客才看得到。</p>
            </div>
          </div>
          <div className="sd-join-cta">
            <div>
              <h3>开在乐山的好店，想让更多人看见？</h3>
              <p>入驻免费、审核公开；收录不代表商业背书，本站保留依据事实调整与下架的权利。</p>
            </div>
            <button type="button" className="sd-primary" onClick={() => setOpen(true)}><Send size={15} /> 提交我的店铺</button>
          </div>

          <div className="sd-mine">
            <div className="sd-mine-head">
              <h2><Store size={17} /> 我的入驻申请 <small>{list.length} 条</small></h2>
              <button type="button" className="sd-refresh" onClick={refreshStatuses}><RefreshCw size={13} /> 刷新审核状态</button>
            </div>
            {!list.length ? (
              <p className="sd-mine-empty">还没提交过店铺。点上方「提交我的店铺」，让好味道被看见。</p>
            ) : (
              <div className="sd-mine-list">
                {list.map((x) => {
                  const st = STATUS[x.status] || STATUS.pending
                  return (
                    <div className="sd-mine-item" key={x.id}>
                      <div>
                        <div className="sd-mine-title"><strong>{x.title || x.name}</strong><span className={'sd-status ' + st.cls}>{st.label}</span></div>
                        <p className="sd-mine-meta">
                          {x.category && <span>{x.category}</span>}
                          {(x.countyName || countyName(x.county)) && <span>{x.countyName || countyName(x.county)}</span>}
                          <span>{fmt(x.createdAt)}</span>
                          {x.contactPublic && <span>已同意公开联系方式</span>}
                        </p>
                        {x.reviewNote && <p className="sd-review-note">审核意见：{x.reviewNote}</p>}
                      </div>
                      <button type="button" className="sd-del" onClick={() => remove(x.id)} aria-label="从本机移除"><Trash2 size={15} /></button>
                    </div>
                  )
                })}
              </div>
            )}
            <p className="sd-mine-note">申请仅保存在本机浏览器用于查看进度；审核由编辑部在后台完成，通过后才会进入上方名录与活化方案候选池。</p>
          </div>
        </section>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div className="sd-mask" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}>
            <motion.form className="sd-form" onSubmit={submit}
              initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 30, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}>
              <div className="sd-form-top">
                <h2><Store size={18} /> 商家入驻 · 好店收录申请</h2>
                <button type="button" className="sd-form-close" onClick={() => setOpen(false)} aria-label="关闭"><X size={20} /></button>
              </div>
              <div className="sd-form-body">
                <label className="sd-field"><span>店名 <i>*</i></span>
                  <input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="例：叶婆婆钵钵鸡（总店）" /></label>
                <div className="sd-row">
                  <label className="sd-field"><span>所在区县 <i>*</i></span>
                    <select value={form.county} onChange={(e) => set('county', e.target.value)}>
                      <option value="">请选择</option>
                      {counties.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select></label>
                  <label className="sd-field"><span>经营品类 <i>*</i></span>
                    <select value={form.category} onChange={(e) => set('category', e.target.value)}>
                      <option value="">请选择</option>
                      {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select></label>
                </div>
                <label className="sd-field"><span>所在街巷 / 门牌</span>
                  <input value={form.area} onChange={(e) => set('area', e.target.value)} placeholder="例：东大街 41 号、上中顺、苏稽古镇" /></label>
                <label className="sd-field"><span>招牌产品 / 推荐菜 <em>逗号分隔，会展示在店铺卡上</em></span>
                  <input value={form.products} onChange={(e) => set('products', e.target.value)} placeholder="例：四味汤底钵钵鸡，藤椒钵钵鸡，冰粉" /></label>
                <label className="sd-field"><span>推荐理由 <i>*</i></span>
                  <textarea rows={3} value={form.desc} onChange={(e) => set('desc', e.target.value)} placeholder="说说这家店值得去的理由、当地人怎么评价、价格是否实在（不少于 15 字）" /></label>
                <label className="sd-field"><span>出处链接</span>
                  <input value={form.source} onChange={(e) => set('source', e.target.value)} placeholder="公开报道或店铺主页链接（选填，能加快核对）" /></label>
                <label className="sd-field"><span>联系方式 <em>电话 / 微信 / 店铺主页，选填</em></span>
                  <input value={form.contact} onChange={(e) => set('contact', e.target.value)} placeholder="例：13800000000 或店铺主页链接" /></label>
                <label className="sd-agree">
                  <input type="checkbox" checked={form.contactPublic} onChange={(e) => set('contactPublic', e.target.checked)} />
                  <span>我同意在<b>审核通过后</b>把上面的联系方式公开展示，方便来乐山的人联系我</span>
                </label>
                <label className="sd-agree">
                  <input type="checkbox" checked={form.agree} onChange={(e) => set('agree', e.target.checked)} />
                  <span>我确认所填信息真实、不杜撰，且有权推荐这家店铺</span>
                </label>
                {err && <p className="sd-err">{err}</p>}
              </div>
              <div className="sd-form-actions">
                <button type="button" className="sd-cancel" onClick={() => setOpen(false)}>取消</button>
                <button type="submit" className="sd-primary"><Send size={15} /> 提交申请</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
