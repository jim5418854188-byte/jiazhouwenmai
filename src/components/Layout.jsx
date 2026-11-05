import { NavLink, Link } from 'react-router-dom'
import { useState } from 'react'
import { Stamp } from 'lucide-react'
import AIWidget from './AIWidget'
import ThemeToggle from './ThemeToggle'
import { useAuth } from '../context/AuthContext'
import { assetUrl } from '../api/client'
import './Layout.css'

const navItems = [
  { to: '/', label: '首页', end: true },
  { to: '/fengwu', label: '风物志' },
  { to: '/travel', label: '嘉州畅游' },
  { to: '/map', label: '文化地图' },
  { to: '/study', label: '乡土研学' },
  { to: '/circle', label: '研学圈' },
  { to: '/library', label: '资源库' },
  { to: '/search', label: '全域检索' },
  { to: '/figures', label: '名人谱' },
  { to: '/timeline', label: '嘉州通史' },
  { to: '/ai', label: '文脉智能体' },
]

// 登录用户额外可见的入口
const userNavItems = [
  { to: '/profile', label: '我的' },
]

// 管理员额外可见的入口（登录后从顶部导航直达，避免找不到线索审核）
const adminNavItems = [
  { to: '/admin', label: '管理后台' },
  { to: '/admin/review', label: '线索审核' },
]

export default function Layout({ children }) {
  const [name, setName] = useState('')
  const [showSeal, setShowSeal] = useState(false)
  const { session, openEntrance, logout } = useAuth()

  const navList = session
    ? [...navItems, ...userNavItems, ...(session.role === 'admin' ? adminNavItems : [])]
    : navItems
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
          <Link to="/" className="brand">
            {/* 品牌标识：嘉州文脉标志（圆形徽标 + 乐山 + 嘉州文脉），原件 public/images/brand-logo.jpg */}
            <img className="brand-logo" src="/images/brand-logo.jpg" alt="嘉州文脉 · 乐山" />
          </Link>

          {/* 桌面端 / 移动端通用导航：移动端为可横向滑动的标签条 */}
          <nav className="nav-links">
            {navList.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
              >
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="navbar-tools">
            <ThemeToggle />
          </div>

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
        </div>
      </header>

      <main className="main">{children}</main>

      <footer className="footer">
        <div className="container">
          <p>嘉州文脉 · 乐山乡土文化智能数字地图平台</p>
          <div className="footer-links">
            <Link to="/library">分类资源库</Link>
            <Link to="/figures">乡土名人谱</Link>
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
