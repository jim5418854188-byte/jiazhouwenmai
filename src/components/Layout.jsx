import { NavLink, Link } from 'react-router-dom'
import { useState } from 'react'
import { Stamp, Menu, X } from 'lucide-react'
import AIWidget from './AIWidget'
import ThemeToggle from './ThemeToggle'
import './Layout.css'

const navItems = [
  { to: '/', label: '首页', end: true },
  { to: '/fengwu', label: '风物志' },
  { to: '/travel', label: '嘉州畅游' },
  { to: '/map', label: '文化地图' },
  { to: '/study', label: '乡土研学' },
  { to: '/library', label: '资源库' },
  { to: '/search', label: '全域检索' },
  { to: '/figures', label: '名人谱' },
  { to: '/timeline', label: '嘉州通史' },
  { to: '/ai', label: '文脉智能体' },
]

export default function Layout({ children }) {
  const [name, setName] = useState('')
  const [showSeal, setShowSeal] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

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
            <span className="brand-seal">嘉</span>
            <span className="brand-text">嘉州文脉</span>
          </Link>

          {/* 桌面端导航 */}
          <nav className="nav-links">
            {navItems.map(({ to, label, end }) => (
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
            {name ? (
              <span className="guest-name">
                <Stamp size={14} /> {name}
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
          </div>

          {/* 移动端汉堡 */}
          <button className="menu-toggle" onClick={() => setMenuOpen(v => !v)}
            aria-label="菜单">
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      {/* 移动端抽屉菜单 */}
      <div className={'mobile-menu' + (menuOpen ? ' open' : '')}>
        {navItems.map(({ to, label, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMenuOpen(false)}
            className={({ isActive }) => 'mobile-link' + (isActive ? ' active' : '')}
          >
            {label}
          </NavLink>
        ))}
      </div>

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
