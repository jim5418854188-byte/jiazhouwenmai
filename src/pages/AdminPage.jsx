import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  LayoutDashboard, ShieldCheck, PenLine, BookOpen, GraduationCap,
  Sparkles, Database, Layers, MapPin, Map as MapIcon, Users,
} from 'lucide-react'
import counties from '../data/counties.json'
import relics from '../data/relics.json'
import heritage from '../data/heritage.json'
import figures from '../data/figures.json'
import customs from '../data/customs.json'
import timeline from '../data/timeline.json'
import scenic from '../data/scenic.json'
import foods from '../data/foods.json'
import routes from '../data/routes.json'
import quiz from '../data/quiz.json'
import './AdminPage.css'

const CLUE_KEY = 'jz-clues'

// 七类入库数据（数字全部由这些 JSON 实时统计，不是写死的示例值）
const DATA = [
  { key: 'relics', label: '文物古迹', list: relics, color: '#c9a961' },
  { key: 'heritage', label: '非遗民俗', list: heritage, color: '#c04a3e' },
  { key: 'figures', label: '乡土人物', list: figures, color: '#7a6b8f' },
  { key: 'customs', label: '民俗节庆', list: customs, color: '#b07d4a' },
  { key: 'timeline', label: '历史大事', list: timeline, color: '#6fa0a6' },
  { key: 'scenic', label: '自然人文景点', list: scenic, color: '#5f8f96' },
  { key: 'foods', label: '风味物产', list: foods, color: '#96683c' },
]

const TOTAL = DATA.reduce((a, d) => a + d.list.length, 0)
const BY_TYPE = DATA.map((d) => ({ key: d.key, label: d.label, n: d.list.length, color: d.color }))
const BY_COUNTY = counties
  .map((c) => ({
    id: c.id,
    name: c.name,
    n: DATA.reduce((a, d) => a + d.list.filter((x) => x.county === c.id).length, 0),
  }))
  .sort((a, b) => b.n - a.n)
const STOP_COUNT = routes.reduce((a, r) => a + r.stops.length, 0)
const COVERED = new Set(routes.map((r) => r.county)).size

function readClues() {
  try {
    const arr = JSON.parse(localStorage.getItem(CLUE_KEY) || '[]')
    return Array.isArray(arr) ? arr : []
  } catch {
    return []
  }
}

const LINKS = [
  { to: '/admin/review', label: '线索审核', desc: '对待审线索做通过 / 驳回', icon: ShieldCheck },
  { to: '/contribute', label: '文脉共建', desc: '用户端提交入口（免登录）', icon: PenLine },
  { to: '/library', label: '分类资源库', desc: '八类目 × 11 区县统一浏览', icon: BookOpen },
  { to: '/study', label: '乡土研学', desc: '研学路线与知识测验', icon: GraduationCap },
  { to: '/map', label: '文化地图', desc: '点位与区县边界', icon: MapIcon },
  { to: '/ai', label: 'AI 智能体', desc: '四角色对话与史料勘误', icon: Sparkles },
]

export default function AdminPage() {
  const [clues] = useState(readClues)

  const clueStat = (s) => (s ? clues.filter((x) => (x.status || 'pending') === s).length : clues.length)
  const maxCounty = Math.max(1, ...BY_COUNTY.map((c) => c.n))
  const maxType = Math.max(1, ...BY_TYPE.map((t) => t.n))

  const cards = [
    { label: '入库条目', value: TOTAL, unit: '条', note: '七类合计', icon: Database },
    { label: '覆盖区县', value: counties.length, unit: '个', note: '乐山市全域', icon: MapPin },
    { label: '研学路线', value: routes.length, unit: '条', note: `覆盖 ${COVERED}/11 区县 · ${STOP_COUNT} 站`, icon: GraduationCap },
    { label: '知识题库', value: quiz.length, unit: '题', note: '研学测验', icon: BookOpen },
    { label: '共建线索', value: clues.length, unit: '条', note: `待审核 ${clueStat('pending')}`, icon: Users },
  ]

  return (
    <div className="am">
      <header className="am-hero">
        <motion.div
          className="container"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: 'easeOut' }}
        >
          <span className="am-kicker"><LayoutDashboard size={15} /> 文脉数据总览</span>
          <h1>管理后台</h1>
          <p>
            下面的每个数字都由当前已入库的 JSON 实时统计，不是写死的示例值。
            二期接入后端后，本页将扩展内容录入、用户管理与角色权限配置。
          </p>
        </motion.div>
      </header>

      <div className="container am-body">
        {/* 概览 */}
        <section className="am-cards">
          {cards.map((c) => {
            const Icon = c.icon
            return (
              <div key={c.label} className="am-card">
                <Icon size={18} />
                <b>{c.value}<i>{c.unit}</i></b>
                <span>{c.label}</span>
                <em>{c.note}</em>
              </div>
            )
          })}
        </section>

        <div className="am-cols">
          {/* 区县分布 */}
          <section className="am-panel">
            <h2><MapPin size={16} /> 11 区县条目分布</h2>
            <div className="am-bars">
              {BY_COUNTY.map((c) => (
                <div key={c.id} className="am-bar-row">
                  <span className="am-bar-label">{c.name}</span>
                  <span className="am-bar-track">
                    <i style={{ width: `${(c.n / maxCounty) * 100}%`, background: '#c9a961' }} />
                  </span>
                  <b>{c.n}</b>
                </div>
              ))}
            </div>
          </section>

          {/* 七类分布 */}
          <section className="am-panel">
            <h2><Layers size={16} /> 七类数据分布</h2>
            <div className="am-bars">
              {BY_TYPE.map((t) => (
                <div key={t.key} className="am-bar-row">
                  <span className="am-bar-label">{t.label}</span>
                  <span className="am-bar-track">
                    <i style={{ width: `${(t.n / maxType) * 100}%`, background: t.color }} />
                  </span>
                  <b>{t.n}</b>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* 线索状态 */}
        <section className="am-panel">
          <h2><ShieldCheck size={16} /> 共建线索状态</h2>
          <div className="am-clues">
            {[
              { label: '全部', n: clueStat(null), cls: '' },
              { label: '待审核', n: clueStat('pending'), cls: 'pending' },
              { label: '核对中', n: clueStat('checking'), cls: 'checking' },
              { label: '已入库', n: clueStat('passed'), cls: 'passed' },
              { label: '已驳回', n: clueStat('rejected'), cls: 'rejected' },
            ].map((s) => (
              <div key={s.label} className={'am-clue ' + s.cls}>
                <b>{s.n}</b>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
          <Link to="/admin/review" className="am-panel-btn">
            进入线索审核 <ShieldCheck size={14} />
          </Link>
        </section>

        {/* 快捷入口 */}
        <section className="am-panel">
          <h2><Sparkles size={16} /> 快捷入口</h2>
          <div className="am-links">
            {LINKS.map((l) => {
              const Icon = l.icon
              return (
                <Link key={l.to} to={l.to} className="am-link">
                  <Icon size={17} />
                  <div>
                    <b>{l.label}</b>
                    <span>{l.desc}</span>
                  </div>
                </Link>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
