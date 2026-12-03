import { NavLink, Link, useNavigate, useLocation } from 'react-router-dom'
import { useEffect, useState } from 'react'
import {
  Stamp, ShieldCheck, Menu, X, Compass, Sparkles, Users, Library, Search,
  ScrollText, Store, PenLine, LogOut,
  Home as HomeIcon, Map as MapIcon, GraduationCap, Bot, User,
} from 'lucide-react'
import AIWidget from './AIWidget'
import AppearanceSwitch from './AppearanceSwitch'
import { useAuth } from '../context/AuthContext'
import { assetUrl } from '../api/client'
import { readTrip } from '../utils/trip'
import './MobileShell.css'

// 手机底部固定 5 Tab：预览版 mobile.html 的 5 入口
const bottomTabs = [
  { to: '/', label: '首页', ic: '◈', icon: HomeIcon, end: true },
  { to: '/map', label: '地图', ic: '◎', icon: MapIcon },
  { to: '/study', label: '研学', ic: '◉', icon: GraduationCap },
  { to: '/ai', label: '智能体', ic: '✦', icon: Bot },
  { to: '/profile', label: '我的', ic: '◇', icon: User },
]
const tabPaths = new Set(bottomTabs.map((t) => t.to))

// 底部 Tab 以外的全部入口，收进顶栏右上角的「三横线」菜单
const menuItems = [
  { to: '/fengwu', label: '风物志', icon: Compass },
  { to: '/plan', label: '活化方案', icon: Sparkles },
  { to: '/circle', label: '研学圈', icon: Users },
  { to: '/library', label: '资源库', icon: Library },
  { to: '/search', label: '全域检索', icon: Search },
  { to: '/timeline', label: '嘉州通史', icon: ScrollText },
  { to: '/shops', label: '嘉州好店', icon: Store },
  { to: '/contribute', label: '文脉共建', icon: PenLine },
].filter((m) => !tabPaths.has(m.to))

const adminItems = [
  { to: '/admin', label: '管理后台', icon: ShieldCheck },
  { to: '/admin/review', label: '线索审核', icon: Stamp },
]

export default function MobileShell({ children }) {
  // 记住"菜单是在哪个路径下打开的"：换页后自动收起，不额外跑 effect
  const [menuPath, setMenuPath] = useState(null)
  const [tripCount, setTripCount] = useState(() => readTrip().length)
  const navigate = useNavigate()
  const location = useLocation()
  const { session, openEntrance, logout } = useAuth()

  const isAdmin = session?.role === 'admin'
  const menuOpen = menuPath === location.pathname
  const closeMenu = () => setMenuPath(null)
  const toggleMenu = () => setMenuPath(menuOpen ? null : location.pathname)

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
  // 菜单打开时锁背景滚动
  useEffect(() => {
    if (!menuOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [menuOpen])

  const onSealClick = () => {
    if (session || localStorage.getItem('jz-visit-name')) navigate('/profile')
    else openEntrance()
  }

  return (
    <>
      {/* 菜单遮罩放在顶栏外，避免遮住顶栏按钮（顶栏保持可点） */}
      {menuOpen && <div className="m-menu-backdrop" onClick={closeMenu} />}

      {/* 手机顶栏：品牌 + 主题 + 头像 + 更多功能（三横线） */}
      <header className="m-appbar">
        <Link to="/" className="m-brand" aria-label="嘉州文脉首页">
          <img src="/images/brand-logo.jpg" alt="嘉州文脉" />
          <b>嘉州文脉</b>
        </Link>
        <div className="m-appbar-tools">
          <AppearanceSwitch compact />
          <button type="button" className="m-icon-btn m-seal" onClick={onSealClick}
            title={session ? '我的主页' : '登录'} aria-label={session ? '我的主页' : '登录'}>
            {session?.avatarUrl
              ? <img className="m-avatar" src={assetUrl(session.avatarUrl)} alt="" />
              : <Stamp size={18} strokeWidth={1.7} />}
            {(session || localStorage.getItem('jz-visit-name')) && tripCount > 0 && (
              <span className="m-seal-dot" title={`我的行程 ${tripCount} 站`} />
            )}
          </button>

          <div className="m-menu">
            <button
              type="button"
              className={'m-icon-btn m-menu-btn' + (menuOpen ? ' open' : '')}
              onClick={toggleMenu}
              aria-label={menuOpen ? '收起功能菜单' : '展开全部功能'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X size={18} strokeWidth={1.9} /> : <Menu size={18} strokeWidth={1.9} />}
            </button>

            {menuOpen && (
              <div className="m-menu-pop" role="menu">
                  <div className="m-menu-head">全部功能</div>
                  <div className="m-menu-grid">
                    {menuItems.map(({ to, label, icon: Icon }) => (
                      <NavLink key={to} to={to}
                        className={({ isActive }) => 'm-menu-item' + (isActive ? ' active' : '')}
                        onClick={closeMenu}>
                        <Icon size={15} strokeWidth={1.8} /> {label}
                      </NavLink>
                    ))}
                  </div>

                  {isAdmin && (
                    <>
                      <div className="m-menu-head">编辑部</div>
                      <div className="m-menu-grid">
                        {adminItems.map(({ to, label, icon: Icon }) => (
                          <NavLink key={to} to={to} end
                            className={({ isActive }) => 'm-menu-item' + (isActive ? ' active' : '')}
                            onClick={closeMenu}>
                            <Icon size={15} strokeWidth={1.8} /> {label}
                          </NavLink>
                        ))}
                      </div>
                    </>
                  )}

                  <div className="m-menu-foot">
                    {session ? (
                      <button type="button" onClick={() => { closeMenu(); logout() }}>
                        <LogOut size={14} /> 退出登录
                      </button>
                    ) : (
                      <button type="button" onClick={() => { closeMenu(); openEntrance() }}>
                        登录 / 注册
                      </button>
                    )}
                  </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="main m-main">{children}</main>

      {/* 手机底部固定 5 Tab */}
      <nav className="m-tabbar" aria-label="底部导航">
        {bottomTabs.map(({ to, label, ic, end }) => (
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
