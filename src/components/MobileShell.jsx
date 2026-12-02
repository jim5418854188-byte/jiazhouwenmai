import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { Stamp, ShieldCheck, ChevronDown, Home as HomeIcon, Map as MapIcon, GraduationCap, Bot, User } from 'lucide-react'
import AIWidget from './AIWidget'
import ThemeToggle from './ThemeToggle'
import { useAuth } from '../context/AuthContext'
import { assetUrl } from '../api/client'
import { readTrip } from '../utils/trip'
import './MobileShell.css'

// 手机顶部横滑标签条：覆盖全部功能，当前项自动滚入视野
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
  { to: '/ai', label: '智能体' },
]
const userNavItems = [{ to: '/profile', label: '我的' }]
const adminNavItems = [
  { to: '/admin', label: '管理后台', icon: ShieldCheck },
  { to: '/admin/review', label: '线索审核', icon: Stamp },
]
// 手机底部固定 Tab：预览版 mobile.html 的 5 入口
const bottomTabs = [
  { to: '/', label: '首页', ic: '◈', icon: HomeIcon, end: true },
  { to: '/map', label: '地图', ic: '◎', icon: MapIcon },
  { to: '/study', label: '研学', ic: '◉', icon: GraduationCap },
  { to: '/ai', label: '智能体', ic: '✦', icon: Bot },
  { to: '/profile', label: '我的', ic: '◇', icon: User },
]

export default function MobileShell({ children }) {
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
  // 横滑标签当前项自动滚入视野
  useEffect(() => {
    const strip = document.querySelector('.m-strip')
    const active = strip?.querySelector('.active')
    if (!strip || !active) return
    const target = active.offsetLeft - strip.clientWidth / 2 + active.clientWidth / 2
    strip.scrollTo({ left: Math.max(0, target), behavior: 'smooth' })
  }, [location.pathname])

  const onSealClick = () => {
    if (session || localStorage.getItem('jz-visit-name')) navigate('/profile')
    else openEntrance()
  }

  return (
    <>
      {/* 手机顶栏：品牌 + 印章 + 主题 + 管理 */}
      <header className="m-appbar">
        <Link to="/" className="m-brand" aria-label="嘉州文脉首页">
          <img src="/images/brand-logo.jpg" alt="嘉州文脉" />
          <b>嘉州文脉</b>
        </Link>
        <div className="m-appbar-tools">
          {session && (
            <button type="button" className="m-icon-btn m-logout" onClick={logout} title="退出登录" aria-label="退出登录">退出</button>
          )}
          {isAdmin && (
            <div className="m-admin">
              <button type="button" className={'m-icon-btn' + (adminOpen ? ' open' : '')}
                onClick={() => setAdminOpen((v) => !v)} aria-label="管理入口" aria-expanded={adminOpen}>
                <ShieldCheck size={17} />
              </button>
              {adminOpen && (
                <>
                  <div className="m-admin-backdrop" onClick={() => setAdminOpen(false)} />
                  <div className="m-admin-pop">
                    {adminNavItems.map(({ to, label, icon: Icon }) => (
                      <NavLink key={to} to={to}
                        className={({ isActive }) => 'm-admin-item' + (isActive ? ' active' : '')}
                        onClick={() => setAdminOpen(false)}>
                        <Icon size={15} /> {label}
                      </NavLink>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
          <ThemeToggle compact />
          <button type="button" className="m-icon-btn m-seal" onClick={onSealClick}
            title={session ? '我的主页' : '登录'} aria-label={session ? '我的主页' : '登录'}>
            {session?.avatarUrl
              ? <img className="m-avatar" src={assetUrl(session.avatarUrl)} alt="" />
              : <Stamp size={18} strokeWidth={1.7} />}
            {(session || localStorage.getItem('jz-visit-name')) && tripCount > 0 && (
              <span className="m-seal-dot" title={`我的行程 ${tripCount} 站`} />
            )}
          </button>
        </div>
      </header>

      {/* 手机全功能横滑标签条 */}
      <nav className="m-strip" aria-label="功能导航">
        {[...navList, ...(isAdmin ? adminNavItems : [])].map(({ to, label, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => 'm-strip-tab' + (isActive ? ' active' : '')}>
            {label}
            {to === '/profile' && tripCount > 0 && (
              <span className="m-strip-badge">{tripCount > 9 ? '9+' : tripCount}</span>
            )}
          </NavLink>
        ))}
      </nav>

      <main className="main m-main">{children}</main>

      {/* 手机底部固定 5 Tab */}
      <nav className="m-tabbar" aria-label="底部导航">
        {bottomTabs.map(({ to, label, ic, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}
            className={({ isActive }) => 'm-tab' + (isActive ? ' active' : '')}>
            <span className="m-tab-ic" aria-hidden="true">{ic}</span>
            <span>{label}</span>
            {to === '/profile' && tripCount > 0 && (
              <span className="m-strip-badge">{tripCount > 9 ? '9+' : tripCount}</span>
            )}
          </NavLink>
        ))}
      </nav>

      <AIWidget />
    </>
  )
}
