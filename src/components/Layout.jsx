import { NavLink, Link } from 'react-router-dom'
import { useState } from 'react'
import { Stamp } from 'lucide-react'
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
            {/* 品牌标识：自绘的乐山大佛坐像剪影（原创图形，可自由使用，无版权风险）。
                乐山市官方城市 LOGO 配套《城市形象标识应用规范》，不可擅自取用，故不采用。 */}
            <span className="brand-seal" aria-hidden="true">
              <svg className="brand-mark" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                <circle cx="12" cy="7" r="3.2" fill="currentColor" />
                <path
                  d="M12 10.2c-4.7 0-7.7 3.9-8.1 8.8h16.2c-.4-4.9-3.4-8.8-8.1-8.8z"
                  fill="currentColor"
                />
                <rect x="3.3" y="19.3" width="17.4" height="2.3" rx="1.15" fill="currentColor" opacity=".8" />
              </svg>
            </span>
            <span className="brand-text">嘉州文脉</span>
          </Link>

          {/* 桌面端 / 移动端通用导航：移动端为可横向滑动的标签条 */}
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
