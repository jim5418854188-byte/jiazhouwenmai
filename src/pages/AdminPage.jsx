import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  LayoutDashboard, ShieldCheck, PenLine, BookOpen, GraduationCap,
  Sparkles, Database, Layers, MapPin, Map as MapIcon, Users, UserCog,
} from 'lucide-react'
import { api, accounts } from '../api/client'
import { useAuth } from '../context/AuthContext'
import './AdminPage.css'

const LINKS = [
  { to: '/admin/review', label: '线索审核', desc: '对待审线索做通过 / 驳回', icon: ShieldCheck },
  { to: '/admin/discoveries', label: '美食新发现', desc: '每日媒体报道与探店线索，核对后进今日去吃', icon: Sparkles },
  { to: '/contribute', label: '文脉共建', desc: '用户端提交入口（免登录）', icon: PenLine },
  { to: '/library', label: '分类资源库', desc: '八类目 × 11 区县统一浏览', icon: BookOpen },
  { to: '/study', label: '乡土研学', desc: '研学路线与知识测验', icon: GraduationCap },
  { to: '/map', label: '文化地图', desc: '点位与区县边界', icon: MapIcon },
  { to: '/ai', label: 'AI 智能体', desc: '四角色对话与史料勘误', icon: Sparkles },
]

const ROLE_LABEL = { visitor: '访客', user: '普通用户', editor: '编辑', admin: '管理员' }

export default function AdminPage() {
  const { session } = useAuth()
  const isSuper = !!session?.isSuper
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [view, setView] = useState('overview')
  const [users, setUsers] = useState([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersErr, setUsersErr] = useState('')
  const [resetInfo, setResetInfo] = useState(null)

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

  useEffect(() => {
    if (view !== 'users') return
    let alive = true
    setUsersLoading(true)
    setUsersErr('')
    api
      .get('/api/users', true)
      .then((d) => {
        // 后端异常或返回非数组时兜底，避免 users.map 让整个管理页白屏
        if (alive) setUsers(Array.isArray(d) ? d : [])
      })
      .catch((e) => {
        if (alive) setUsersErr(e.message || '加载失败')
      })
      .finally(() => {
        if (alive) setUsersLoading(false)
      })
    return () => {
      alive = false
    }
  }, [view])

  const refreshUsers = () => {
    api
      .get('/api/users', true)
      .then((d) => setUsers(Array.isArray(d) ? d : []))
      .catch((e) => setUsersErr(e.message || '刷新失败'))
  }

  const patchUser = async (id, body) => {
    try {
      await api.patch('/api/users/' + id, body, true)
      refreshUsers()
    } catch (e) {
      setUsersErr(e.message || '操作失败')
    }
  }

  const deleteUser = async (u) => {
    if (!window.confirm(`确定删除账号「${u.username}」？此操作不可撤销。`)) return
    try {
      await api.del('/api/users/' + u.id, true)
      refreshUsers()
    } catch (e) {
      setUsersErr(e.message || '删除失败')
    }
  }

  if (loading) {
    return (
      <div className="am pv">
        <h2 className="pv-sec">管理后台 · 数据总览</h2>
        <p className="pv-sub">数据由后端数据库实时统计，正在读取…</p>
        <p className="am-loading">加载中…</p>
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
    <div className="am pv">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
      >
        <h2 className="pv-sec">管理后台 · 数据总览</h2>
        <p className="pv-sub">
          数据由后端数据库实时统计，覆盖乐山 11 区县七类乡土文化资源；可在此进行线索审核、
          账号管理与角色权限配置。仅 <b>role=admin</b> 账号可进入。
        </p>
      </motion.div>

      <div className="am-body">
        {/* 标签页切换 */}
        <div className="pv-tabs am-tabs">
          <button
            className={view === 'overview' ? 'on' : ''}
            onClick={() => setView('overview')}
          >
            <LayoutDashboard size={15} /> 数据总览
          </button>
          <button
            className={view === 'users' ? 'on' : ''}
            onClick={() => setView('users')}
          >
            <UserCog size={15} /> 账号管理
          </button>
        </div>

        {error ? (
          <div className="pv-panel am-panel">
            <h3>读取失败</h3>
            <p className="am-err-line">{error}</p>
            <p className="am-hint">请确认后端服务已启动（默认 :8787）且已登录管理员。</p>
          </div>
        ) : (
          <>
            {view === 'overview' && (
              <>
                <section className="pv-stats am-cards">
                  {cards.map((c) => {
                    const Icon = c.icon
                    return (
                      <div key={c.label} className="pv-stat am-card">
                        <div className="n">{c.value}<i>{c.unit}</i></div>
                        <div className="l">{c.label}</div>
                        <em>{c.note}</em>
                        <Icon size={15} className="am-card-icon" />
                      </div>
                    )
                  })}
                </section>

                <div className="am-cols">
                  <section className="pv-panel am-panel">
                    <h3><MapPin size={16} /> 11 区县条目分布</h3>
                    <div className="am-bars">
                      {byCounty.map((c) => (
                        <div key={c.id} className="am-bar-row">
                          <span className="am-bar-label">{c.name}</span>
                          <span className="am-bar-track">
                            <i style={{ width: `${(c.n / maxCounty) * 100}%` }} />
                          </span>
                          <b>{c.n}</b>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="pv-panel am-panel">
                    <h3><Layers size={16} /> 七类数据分布</h3>
                    <div className="am-bars">
                      {byType.map((t) => (
                        <div key={t.key} className="am-bar-row">
                          <span className="am-bar-label">{t.label}</span>
                          <span className="am-bar-track">
                            <i style={{ width: `${(t.n / maxType) * 100}%` }} />
                          </span>
                          <b>{t.n}</b>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>

                <section className="pv-panel am-panel">
                  <h3><ShieldCheck size={16} /> 共建线索状态</h3>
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
                  <Link to="/admin/review" className="pv-btn p am-panel-btn">
                    进入线索审核 <ShieldCheck size={14} />
                  </Link>
                </section>

                <section className="pv-panel am-panel">
                  <h3><Sparkles size={16} /> 快捷入口</h3>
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

            {view === 'users' && (
              <section className="pv-panel am-panel">
                <h3><UserCog size={16} /> 账号管理</h3>
                {!isSuper && (
                  <p className="am-note">
                    账号列表可见；设为管理号 / 拉黑 / 删除等敏感操作仅超级管理员可执行。
                  </p>
                )}
                {usersErr && <p className="am-err-line">{usersErr}</p>}
                {usersLoading ? (
                  <p className="am-loading">加载中…</p>
                ) : (
                  <div className="am-users">
                    <div className="am-user-head">
                      <span>账号</span>
                      <span>昵称</span>
                      <span>角色</span>
                      <span>状态</span>
                      <span>注册时间</span>
                      <span className="am-user-act">操作</span>
                    </div>
                    {users.map((u) => {
                      const banned = u.status === 'banned'
                      const isAdmin = u.role === 'admin'
                      return (
                        <div key={u.id} className={'am-user-row' + (banned ? ' banned' : '')}>
                          <span className="am-user-name">
                            {u.username}
                            {u.isSuper && <em className="am-super-tag">超级</em>}
                          </span>
                          <span>{u.displayName || '—'}</span>
                          <span>
                            <i className={'am-role role-' + u.role}>{ROLE_LABEL[u.role] || u.role}</i>
                          </span>
                          <span>
                            <i className={'am-status ' + (banned ? 'st-banned' : 'st-active')}>
                              {banned ? '已拉黑' : '正常'}
                            </i>
                          </span>
                          <span className="am-user-date">
                            {u.createdAt ? new Date(u.createdAt).toLocaleDateString('zh-CN') : '—'}
                          </span>
                          <span className="am-user-act">
                            {u.isSuper ? (
                              <span className="am-super-only">超级管理员</span>
                            ) : (
                              <>
                                <button
                                  className="am-btn"
                                  disabled={!isSuper}
                                  title={isSuper ? '' : '仅超级管理员可操作'}
                                  onClick={() => patchUser(u.id, { role: isAdmin ? 'user' : 'admin' })}
                                >
                                  {isAdmin ? '取消管理号' : '设为管理号'}
                                </button>
                                <button
                                  className={'am-btn' + (banned ? ' ok' : ' danger')}
                                  disabled={!isSuper}
                                  title={isSuper ? '' : '仅超级管理员可操作'}
                                  onClick={() => patchUser(u.id, { status: banned ? 'active' : 'banned' })}
                                >
                                  {banned ? '解封' : '拉黑'}
                                </button>
                                <button
                                  className="am-btn"
                                  disabled={!isSuper}
                                  title={isSuper ? '' : '仅超级管理员可操作'}
                                  onClick={async () => {
                                    if (!window.confirm(`确定为「${u.username}」重置密码？原密码将立即失效。`)) return
                                    try {
                                      const r = await accounts.resetPassword(u.id)
                                      setResetInfo(r)
                                      setUsersErr('')
                                    } catch (e) {
                                      setUsersErr(e.message || '重置失败')
                                    }
                                  }}
                                >
                                  重置密码
                                </button>
                                <button
                                  className="am-btn danger"
                                  disabled={!isSuper}
                                  title={isSuper ? '' : '仅超级管理员可操作'}
                                  onClick={() => deleteUser(u)}
                                >
                                  删除
                                </button>
                              </>
                            )}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
                <p className="am-hint">
                  自注册用户默认角色为「普通用户」。超级管理员可将其提升为「管理号」（可进入本后台、审核线索），或对其「拉黑」（禁止登录）。
                </p>
              </section>
            )}
          </>
        )}
      </div>

      {resetInfo && (
        <div className="am-reset-mask" onClick={() => setResetInfo(null)}>
          <div className="am-reset-box" onClick={(e) => e.stopPropagation()}>
            <h3>临时口令已生成</h3>
            <p>
              账号 <b>{resetInfo.username}</b> 的密码已重置。请把下面的临时口令转交本人，
              并提醒登录后在「我的」页修改为自己的密码。
            </p>
            <code className="am-reset-code">{resetInfo.tempPassword}</code>
            <p className="am-reset-warn">该口令只显示这一次，关闭后无法再次查看；如遗失请重新重置。</p>
            <div className="am-reset-actions">
              <button className="pv-btn p" onClick={() => setResetInfo(null)}>我已记录</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
