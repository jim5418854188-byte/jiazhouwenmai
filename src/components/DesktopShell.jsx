import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Stamp, ShieldCheck, ChevronDown } from 'lucide-react'
import AIWidget from './AIWidget'
import ThemeToggle from './ThemeToggle'
import { useAuth } from '../context/AuthContext'
import { assetUrl } from '../api/client'
import { readTrip } from '../utils/trip'
import './Layout.css'

// 桌面门户顶栏导航（预览版 desktop.html 的门户式横排）
const navItems = [
  { to: '/', label: '首页', end: true },
  { to: '/fengwu', label: '风物志' },
  { to: '/map', label: '文化地图' },
  { to: '/study', label: '乡土研学' },
  { to: '/plan', label: '活化方案' },
  { to: '/circle', label: '研学圈' },
  { to: '/library', label: '资源库' },
  { to: '/search', label: '全域检索' },
  { to: '/timeline', label: '嘉州通史' },
  { to: '/shops', label: '嘉州好店' },
  { to: '/ai', label: '文脉智能体' },
]
const userNavItems = [{ to: '/profile', label: '我的' }]
const adminNavItems = [
  { to: '/admin', label: '管理后台', icon: ShieldCheck },
  { to: '/admin/review', label: '线索审核', icon: Stamp },
]

export default function DesktopShell({ children }) {
  const [name, setName] = useState('')
  const [showSeal, setShowSeal] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [tripCount, setTripCount] = useState(() => readTrip().length)
  const navigate = useNavigate()
  const location = useLocation()
  const { session, openEntrance, logout } = useAuth()

  const isAdmin = session?.role === 'admin'
  const navList = session ? [...navItems, ...userNavItems] : navItems

  useEffect(() => {
    const sync = () => setTripCount(readTrip().length)
    window.addEventListener('jz-trip-change', sync)
    window.addEventListener('storage', sync)
    window.addEventListener('focus', sync)
    return () => {
      window.removeEventListener('jz-trip-change', sync)
      window.removeEventListener('storage', sync)
      window.removeEventListener('focus', sync)
    }
  }, [])
  useEffect(() => { setAdminOpen(false) }, [location.pathname])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setAdminOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const submitName = (e) => {
    e.preventDefault()
    const v = e.target.guestName.value.trim()
    if (v) {
      setName(v)
      setShowSeal(true)
      setTimeout(() => setShowSeal(false), 1200)
    }
  }

  return (
    <>
      <header className="navbar">
        <div className="container navbar-inner">
          <Link to="/" className="brand" aria-label="嘉州文脉首页">
            <img className="brand-logo" src="/images/brand-logo.jpg" alt="嘉州文脉 · 乐山" />
            <span className="brand-word">
              <b>嘉州文脉</b>
              <small>JIAZHOU WENMAI</small>
            </span>
          </Link>

          <nav className="nav-links" aria-label="主导航">
            {navList.map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>
                {label}
                {to === '/profile' && tripCount > 0 && (
                  <span className="nav-trip-badge" title={`我的行程 ${tripCount} 站`}>
                    {tripCount > 9 ? '9+' : tripCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>

          <div className="navbar-tools">
            <span className="nav-badge">◈ 乡土文化智能数字地图</span>
            <ThemeToggle />
          </div>

          {isAdmin && (
            <div className="admin-menu">
              <button type="button"
                className={'admin-menu-trigger' + (adminOpen ? ' open' : '')}
                onClick={() => setAdminOpen((v) => !v)}
                aria-expanded={adminOpen} aria-label="管理入口">
                <ShieldCheck size={14} /> 管理 <ChevronDown size={12} className="admin-menu-caret" />
              </button>
              {adminOpen && (
                <>
                  <div className="admin-menu-backdrop" onClick={() => setAdminOpen(false)} />
                  <div className="admin-menu-pop">
                    {adminNavItems.map(({ to, label, icon: Icon }) => (
                      <NavLink key={to} to={to}
                        className={({ isActive }) => 'admin-menu-item' + (isActive ? ' active' : '')}
                        onClick={() => setAdminOpen(false)}>
                        <Icon size={15} /> {label}
                      </NavLink>
                    ))}
                    <div className="admin-menu-note">编辑部专用 · 仅管理员可见</div>
                  </div>
                </>
              )}
            </div>
          )}

          <div className="guest-area">
            {session ? (
              <>
                <span className="guest-name">
                  {session.avatarUrl
                    ? <img className="nav-avatar" src={assetUrl(session.avatarUrl)} alt="" />
                    : <Stamp size={14} />}{' '}{session.name}
                </span>
                <button type="button" className="seal-btn" onClick={logout}>退出</button>
              </>
            ) : (
              <>
                {name ? (
                  <span className="guest-name seal-done" title="点击重新题名"
                    onClick={() => setName('')} style={{ cursor: 'pointer' }}>
                    <Stamp size={14} /> 访客 · {name}
                  </span>
                ) : (
                  <form className="seal-form" onSubmit={submitName}>
                    <input name="guestName" className="seal-input" placeholder="题名留印" maxLength={12} />
                    <button type="submit" className="seal-btn">钤印</button>
                  </form>
                )}
                <button type="button" className="login-btn" onClick={openEntrance}>登录</button>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="main">{children}</main>

      <footer className="footer">
        <div className="container">
          <p>嘉州文脉 · 乐山乡土文化智能数字地图平台</p>
          <div className="footer-links">
            <Link to="/library">分类资源库</Link>
            <Link to="/contribute">文脉共建</Link>
            <Link to="/study">乡土研学</Link>
            <Link to="/search">全域检索</Link>
            <Link to="/admin">编辑部入口</Link>
          </div>
          <p className="footer-dim">
            内容以《乐山市志》及各区县地方志、官方非遗资料为准 · AI 输出为辅助解读
          </p>
        </div>
      </footer>

      <AIWidget />
      {showSeal && <div className="seal-stamp">印</div>}
    </>
  )
}
