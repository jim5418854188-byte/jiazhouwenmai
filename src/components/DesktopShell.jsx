import { NavLink, Link, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Stamp, ShieldCheck, ChevronDown, Search } from 'lucide-react'
import AIWidget from './AIWidget'
import AppearanceSwitch from './AppearanceSwitch'
import { useAuth } from '../context/AuthContext'
import { assetUrl } from '../api/client'
import { readTrip } from '../utils/trip'
import './Layout.css'

// 桌面门户顶栏：纯文字横排（无胶囊），激活项文字提亮 + 短下划线
const navItems = [
  { to: '/', label: '概览', end: true },
  { to: '/map', label: '地图' },
  { to: '/library', label: '资源库' },
  { to: '/study', label: '研学' },
  { to: '/ai', label: '智能体' },
  { to: '/plan', label: '活化方案' },
  { to: '/shops', label: '好店' },
  { to: '/timeline', label: '通史' },
  { to: '/fengwu', label: '风物志' },
  { to: '/contribute', label: '共建' },
  { to: '/circle', label: '研学圈' },
]
// 个人中心内的两个锚点：同页时直接滚动，跨页时交给 ProfilePage 的 hash 处理
const profileAnchors = [
  { hash: 'pf-export', label: '导出' },
  { hash: 'pf-trip', label: '行程' },
]
const adminNavItems = [
  { to: '/admin', label: '管理后台', icon: ShieldCheck },
  { to: '/admin/review', label: '线索审核', icon: Stamp },
]

export default function DesktopShell({ children }) {
  const [name, setName] = useState('')
  const [showSeal, setShowSeal] = useState(false)
  const [sealOpen, setSealOpen] = useState(false)
  // 菜单「开在哪一页」：换页自动收起，无需在 effect 里 setState
  const [adminPath, setAdminPath] = useState('')
  const [tripCount, setTripCount] = useState(() => readTrip().length)
  const location = useLocation()
  const { session, openEntrance, logout } = useAuth()

  const isAdmin = session?.role === 'admin'
  const adminOpen = adminPath === location.pathname
  const openAdmin = (v) => setAdminPath(v ? location.pathname : '')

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
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setAdminPath('') }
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

  // 锚点：已在个人中心就地滚动（不刷新路由），否则正常跳转由 ProfilePage 兜底滚动
  const jumpAnchor = (hash) => (e) => {
    if (location.pathname !== '/profile') return
    e.preventDefault()
    document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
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
            {navItems.map(({ to, label, end }) => (
              <NavLink key={to} to={to} end={end}
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>
                {label}
              </NavLink>
            ))}
            {profileAnchors.map(({ hash, label }) => (
              <Link key={hash} to={`/profile#${hash}`} className="nav-link" onClick={jumpAnchor(hash)}>
                {label}
              </Link>
            ))}
            <NavLink to="/profile"
              className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}>
              我的
              {tripCount > 0 && (
                <span className="nav-trip-badge" title={`我的行程 ${tripCount} 站`}>
                  {tripCount > 9 ? '9+' : tripCount}
                </span>
              )}
            </NavLink>
          </nav>

          <div className="navbar-tools">
            <Link to="/search" className="nav-icon" title="全域检索" aria-label="全域检索">
              <Search size={16} />
            </Link>
            <AppearanceSwitch />
          </div>

          {isAdmin && (
            <div className="admin-menu">
              <button type="button"
                className={'admin-menu-trigger' + (adminOpen ? ' open' : '')}
                onClick={() => openAdmin(!adminOpen)}
                aria-expanded={adminOpen} aria-label="管理入口">
                <ShieldCheck size={14} /> 管理 <ChevronDown size={12} className="admin-menu-caret" />
              </button>
              {adminOpen && (
                <>
                  <div className="admin-menu-backdrop" onClick={() => setAdminPath('')} />
                  <div className="admin-menu-pop">
                    {adminNavItems.map(({ to, label, icon: Icon }) => (
                      <NavLink key={to} to={to}
                        className={({ isActive }) => 'admin-menu-item' + (isActive ? ' active' : '')}
                        onClick={() => setAdminPath('')}>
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
                  <div className="seal-wrap">
                    <button type="button" className="seal-icon" title="题名留印" aria-label="题名留印"
                      onClick={() => setSealOpen((v) => !v)}>
                      <Stamp size={15} />
                    </button>
                    {sealOpen && (
                      <form className="seal-pop" onSubmit={(e) => { submitName(e); setSealOpen(false) }}>
                        <input autoFocus name="guestName" className="seal-input" placeholder="题名留印，钤印留念" maxLength={12} />
                        <button type="submit" className="seal-btn">钤印</button>
                      </form>
                    )}
                  </div>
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
