import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
// v4 统一设计系统：放在页面 CSS 之后，统一字体/间距/卡片/按钮；
// 不定义任何颜色，全部引用 index.css 的冷暖主题变量。
import './styles/design-system.css'
// 手机端秩序整理层：必须放在 App（各页面 CSS）之后导入，
// 才能在同特异性下覆盖页面级样式；内部用 ≤600px 媒体查询，桌面端零影响。
import './styles/mobile-tidy.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
