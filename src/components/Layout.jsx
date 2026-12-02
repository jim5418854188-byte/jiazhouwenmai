import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Stamp, ShieldCheck, ChevronDown, Home as HomeIcon, Map as MapIcon, GraduationCap, Bot, User } from 'lucide-react'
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

// 手机底部固定 Tab：预览版标志性 5 入口，全功能仍由上方横滑标签条承载
const bottomTabs = [
  { to: '/', label: '首页', ic: '◈', icon: HomeIcon, end: true },
  { to: '/map', label: '地图', ic: '◎', icon: MapIcon },
  { to: '/study', label: '研学', ic: '◉', icon: GraduationCap },
  { to: '/ai', label: '智能体', ic: '✦', icon: Bot },
  { to: '/profile', label: '我的', ic: '◇', icon: User },
]

// 管理员入口放进「管理」下拉，不再占用主导航位（14 项会把末尾入口挤到被主题开关遮挡）
const adminNavItems = [
  { to: '/admin', label: '管理后台', icon: ShieldCheck },
  { to: '/admin/review', label: '线索审核', icon: Stamp },
]

export default function Layout({ children }) {
  const [name, setName] = useState('')
  const [showSeal, setShowSeal] = useState(false)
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

  // 手机端改为常驻横滑标签条，不再有弹出菜单；路由变化时只收起管理下拉
  useEffect(() => { setAdminOpen(false) }, [location.pathname])
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') setAdminOpen(false) }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // 手机标签条当前项自动滚入视野，避免入口藏在横滑深处
  useEffect(() => {
    const strip = document.querySelector('.mobile-tabstrip')
    const active = strip?.querySelector('.active')
    if (!strip || !active) return
    const target = active.offsetLeft - strip.clientWidth / 2 + active.clientWidth / 2
    strip.scrollTo({ left: Math.max(0, target), behavior: 'smooth' })
  }, [location.pathname])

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
    if (session) navigate('/profile')
    else if (name) navigate('/profile')  // 访客题过名也不强推登录门
    else openEntrance()
  }

  return (
    <>
      <header className="navbar">
        <div className="container navbar-inner">
          <Link to="/" className="brand">
            {/* 品牌标识：嘉州文脉标志（圆形徽标 + 乐山 + 嘉州文脉），原件 public/images/brand-logo.jpg */}
            <img className="brand-logo" src="/images/brand-logo.jpg" alt="嘉州文脉 · 乐山" />
            {/* 门户式品牌副题：中文名 + 英文小字（预览版顶栏样式） */}
            <span className="brand-word">
              <b>嘉州文脉</b>
              <small>JIAZHOU WENMAI</small>
            </span>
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
            <span className="nav-badge">◈ 乡土文化智能数字地图</span>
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

          {/* 手机端图标区：印章（登录/我的）+ 主题切换；功能导航由下方常驻横滑标签条承载 */}
          <div className="mobile-actions">
            {session && (
              <button type="button" className="mobile-logout" onClick={logout} title="退出登录">
                退出
              </button>
            )}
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
          </div>
        </div>

        {/* 手机端常驻横滑标签条：全部功能一眼可见，不用点开汉堡再找 */}
        <nav className="mobile-tabstrip" aria-label="功能导航">
          {[...navList, ...(isAdmin ? adminNavItems : [])].map(({ to, label, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => 'mobile-tab' + (isActive ? ' active' : '')}
            >
              {label}
              {to === '/profile' && tripCount > 0 && (
                <span className="nav-trip-badge">{tripCount > 9 ? '9+' : tripCount}</span>
              )}
            </NavLink>
          ))}
        </nav>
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

      {/* 手机底部固定 Tab：预览版标志性 5 入口（桌面隐藏） */}
      <nav className="pv-tabbar" aria-label="底部导航">
        {bottomTabs.map(({ to, label, ic, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => 'pv-tab' + (isActive ? ' active' : '')}
          >
            <span className="pv-tab-ic" aria-hidden="true">{ic}</span>
            <span>{label}</span>
            {to === '/profile' && tripCount > 0 && (
              <span className="nav-trip-badge">{tripCount > 9 ? '9+' : tripCount}</span>
            )}
          </NavLink>
        ))}
      </nav>

      {/* 全局悬浮文脉智能体（/ai 整页内自动隐藏，避免重复入口） */}
      <AIWidget />

      {showSeal && <div className="seal-stamp">印</div>}
    </>
  )
}
