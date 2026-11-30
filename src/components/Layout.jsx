import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Stamp, Menu, X, ShieldCheck, ChevronDown } from 'lucide-react'
import AIWidget from './AIWidget'
import ThemeToggle from './ThemeToggle'
import { useAuth } from '../context/AuthContext'
import { assetUrl } from '../api/client'
import { readTrip } from '../utils/trip'
import './Layout.css'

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

// 登录用户额外可见的入口
const userNavItems = [
  { to: '/profile', label: '我的' },
]

// 管理员入口放进「管理」下拉，不再占用主导航位（14 项会把末尾入口挤到被主题开关遮挡）
const adminNavItems = [
  { to: '/admin', label: '管理后台', icon: ShieldCheck },
  { to: '/admin/review', label: '线索审核', icon: Stamp },
]

export default function Layout({ children }) {
  const [name, setName] = useState('')
  const [showSeal, setShowSeal] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [tripCount, setTripCount] = useState(() => readTrip().length)
  const navigate = useNavigate()
  const location = useLocation()
  const { session, openEntrance, logout } = useAuth()

  const isAdmin = session?.role === 'admin'
  // 主导航最多 12 项（登录态）；管理入口走下拉，手机端菜单里单独补回
  const navList = session ? [...navItems, ...userNavItems] : navItems

  // 「我的」入口的行程角标：加/删点位会派发事件，跨标签页用 storage + focus 兜底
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

  // 路由变化 / Esc 关闭手机功能菜单与管理下拉
  useEffect(() => { setMenuOpen(false); setAdminOpen(false) }, [location.pathname])
  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])
  // 菜单展开时收起 AI 悬浮球，避免它压在功能项上
  useEffect(() => {
    document.body.classList.toggle('jz-menu-open', menuOpen)
    return () => document.body.classList.remove('jz-menu-open')
  }, [menuOpen])

  const submitName = (e) => {
    e.preventDefault()
    const v = e.target.guestName.value.trim()
    if (v) {
      setName(v)
      setShowSeal(true)
      setTimeout(() => setShowSeal(false), 1200)
    }
  }

  // 印章图标：未登录进登录门，已登录进个人中心
  const onSealClick = () => {
    setMenuOpen(false)
    if (session) navigate('/profile')
    else if (name) navigate('/profile')  // 访客题过名也不强推登录门
    else openEntrance()
  }

  return (
    <>
      {/* 手机菜单的遮罩：放在 navbar 外，避免 navbar 的 backdrop-filter 影响 fixed 定位 */}
      {menuOpen && <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />}

      <header className="navbar">
        <div className="container navbar-inner">
          <Link to="/" className="brand" onClick={() => setMenuOpen(false)}>
            {/* 品牌标识：嘉州文脉标志（圆形徽标 + 乐山 + 嘉州文脉），原件 public/images/brand-logo.jpg */}
            <img className="brand-logo" src="/images/brand-logo.jpg" alt="嘉州文脉 · 乐山" />
          </Link>

          {/* 桌面导航：一排描边标签（手机端隐藏，改由汉堡菜单承载） */}
          <nav className="nav-links">
            {navList.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
              >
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
            <ThemeToggle />
          </div>

          {/* 管理员入口收进下拉：主导航不再放两项，避免末尾被主题开关/身份区挤掉 */}
          {isAdmin && (
            <div className="admin-menu">
              <button
                type="button"
                className={'admin-menu-trigger' + (adminOpen ? ' open' : '')}
                onClick={() => setAdminOpen((v) => !v)}
                aria-expanded={adminOpen}
                aria-label="管理入口"
              >
                <ShieldCheck size={14} /> 管理 <ChevronDown size={12} className="admin-menu-caret" />
              </button>
              {adminOpen && (
                <>
                  <div className="admin-menu-backdrop" onClick={() => setAdminOpen(false)} />
                  <div className="admin-menu-pop">
                    {adminNavItems.map(({ to, label, icon: Icon }) => (
                      <NavLink
                        key={to}
                        to={to}
                        className={({ isActive }) => 'admin-menu-item' + (isActive ? ' active' : '')}
                        onClick={() => setAdminOpen(false)}
                      >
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
                  {session.avatarUrl ? (
                    <img className="nav-avatar" src={assetUrl(session.avatarUrl)} alt="" />
                  ) : (
                    <Stamp size={14} />
                  )}{' '}
                  {session.name}
                </span>
                <button type="button" className="seal-btn" onClick={logout}>退出</button>
              </>
            ) : (
              <>
                {name ? (
                  <span
                    className="guest-name seal-done"
                    title="点击重新题名"
                    onClick={() => setName('')}
                    style={{ cursor: 'pointer' }}
                  >
                    <Stamp size={14} /> 访客 · {name}
                  </span>
                ) : (
                  <form className="seal-form" onSubmit={submitName}>
                    <input
                      name="guestName"
                      className="seal-input"
                      placeholder="题名留印"
                      maxLength={12}
                    />
                    <button type="submit" className="seal-btn">钤印</button>
                  </form>
                )}
                <button type="button" className="login-btn" onClick={openEntrance}>登录</button>
              </>
            )}
          </div>

          {/* 手机端图标栏：印章（登录/我的）+ 主题太阳 + 汉堡菜单，仅窄屏显示 */}
          <div className="mobile-actions">
            <button
              type="button"
              className="icon-circle seal-circle"
              onClick={onSealClick}
              title={session || name ? '我的主页' : '登录'}
              aria-label={session || name ? '我的主页' : '登录'}
            >
              {session?.avatarUrl
                ? <img className="nav-avatar" src={assetUrl(session.avatarUrl)} alt="" />
                : <Stamp size={18} strokeWidth={1.7} />}
              {(session || name) && tripCount > 0 && (
                <span className="seal-trip-dot" title={`我的行程 ${tripCount} 站`} />
              )}
            </button>
            <ThemeToggle compact />
            <button
              type="button"
              className={'icon-circle menu-circle' + (menuOpen ? ' open' : '')}
              onClick={() => setMenuOpen((v) => !v)}
              title={menuOpen ? '关闭功能菜单' : '展开功能菜单'}
              aria-label={menuOpen ? '关闭功能菜单' : '展开功能菜单'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={19} strokeWidth={1.8} /> : <Menu size={19} strokeWidth={1.8} />}
            </button>
          </div>
        </div>

        {/* 手机端弹出的功能菜单：全部导航项 + 身份操作 */}
        {menuOpen && (
          <nav className="mobile-menu">
            <div className="mobile-menu-head">功能导航</div>
            <div className="mobile-menu-grid">
              {[...navList, ...(isAdmin ? adminNavItems : [])].map(({ to, label, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  className={({ isActive }) => 'mobile-menu-item' + (isActive ? ' active' : '')}
                  onClick={() => setMenuOpen(false)}
                >
                  {label}
                  {to === '/profile' && tripCount > 0 && (
                    <span className="nav-trip-badge">{tripCount > 9 ? '9+' : tripCount}</span>
                  )}
                </NavLink>
              ))}
            </div>
            <div className="mobile-menu-foot">
              {session ? (
                <button type="button" className="mobile-menu-auth" onClick={() => { logout(); setMenuOpen(false) }}>
                  退出登录 · {session.name}
                </button>
              ) : (
                <button type="button" className="mobile-menu-auth" onClick={() => { setMenuOpen(false); openEntrance() }}>
                  登录 / 注册
                </button>
              )}
            </div>
          </nav>
        )}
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

      {/* 全局悬浮文脉智能体（/ai 整页内自动隐藏，避免重复入口） */}
      <AIWidget />

      {showSeal && <div className="seal-stamp">印</div>}
    </>
  )
}
