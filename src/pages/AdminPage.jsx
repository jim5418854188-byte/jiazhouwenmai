import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  LayoutDashboard, ShieldCheck, PenLine, BookOpen, GraduationCap,
  Sparkles, Database, Layers, MapPin, Map as MapIcon, Users,
} from 'lucide-react'
import { api } from '../api/client'
import './AdminPage.css'

const LINKS = [
  { to: '/admin/review', label: '线索审核', desc: '对待审线索做通过 / 驳回', icon: ShieldCheck },
  { to: '/contribute', label: '文脉共建', desc: '用户端提交入口（免登录）', icon: PenLine },
  { to: '/library', label: '分类资源库', desc: '八类目 × 11 区县统一浏览', icon: BookOpen },
  { to: '/study', label: '乡土研学', desc: '研学路线与知识测验', icon: GraduationCap },
  { to: '/map', label: '文化地图', desc: '点位与区县边界', icon: MapIcon },
  { to: '/ai', label: 'AI 智能体', desc: '四角色对话与史料勘误', icon: Sparkles },
]

export default function AdminPage() {
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let alive = true
    api
      .get('/api/admin/stats', true)
      .then((d) => {
        if (alive) {
          setStats(d)
          setError('')
        }
      })
      .catch((e) => {
        if (alive) setError(e.message || '加载失败')
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [])

  if (loading) {
    return (
      <div className="am">
        <div className="container am-body">
          <p style={{ padding: '40px', textAlign: 'center', opacity: 0.6 }}>加载中…</p>
        </div>
      </div>
    )
  }

  const byType = stats?.byType || []
  const byCounty = stats?.byCounty || []
  const subs = stats?.submissions || { all: 0, pending: 0, checking: 0, passed: 0, rejected: 0 }
  const counts = stats?.counts || { routes: 0, quiz: 0, counties: 0 }
  const total = stats?.total || 0
  const maxCounty = Math.max(1, ...byCounty.map((c) => c.n))
  const maxType = Math.max(1, ...byType.map((t) => t.n))

  const cards = [
    { label: '入库条目', value: total, unit: '条', note: '七类合计', icon: Database },
    { label: '覆盖区县', value: counts.counties, unit: '个', note: '乐山市全域', icon: MapPin },
    { label: '研学路线', value: counts.routes, unit: '条', note: '站点与区县见路线页', icon: GraduationCap },
    { label: '知识题库', value: counts.quiz, unit: '题', note: '研学测验', icon: BookOpen },
    { label: '共建线索', value: subs.all, unit: '条', note: `待审核 ${subs.pending}`, icon: Users },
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
            数据由后端数据库实时统计，覆盖乐山 11 区县七类乡土文化资源；
            二期将扩展内容录入、用户管理与角色权限配置。
          </p>
        </motion.div>
      </header>

      <div className="container am-body">
        {error ? (
          <div className="am-panel">
            <p style={{ color: '#c04a3e' }}>{error}</p>
            <span>请确认后端服务已启动（默认 :8787）且已登录管理员。</span>
          </div>
        ) : (
          <>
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
              <section className="am-panel">
                <h2><MapPin size={16} /> 11 区县条目分布</h2>
                <div className="am-bars">
                  {byCounty.map((c) => (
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

              <section className="am-panel">
                <h2><Layers size={16} /> 七类数据分布</h2>
                <div className="am-bars">
                  {byType.map((t) => (
                    <div key={t.key} className="am-bar-row">
                      <span className="am-bar-label">{t.label}</span>
                      <span className="am-bar-track">
                        <i style={{ width: `${(t.n / maxType) * 100}%`, background: '#c9a961' }} />
                      </span>
                      <b>{t.n}</b>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <section className="am-panel">
              <h2><ShieldCheck size={16} /> 共建线索状态</h2>
              <div className="am-clues">
                {[
                  { label: '全部', n: subs.all, cls: '' },
                  { label: '待审核', n: subs.pending, cls: 'pending' },
                  { label: '核对中', n: subs.checking, cls: 'checking' },
                  { label: '已入库', n: subs.passed, cls: 'passed' },
                  { label: '已驳回', n: subs.rejected, cls: 'rejected' },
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
          </>
        )}
      </div>
    </div>
  )
}
