import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
// 手机端秩序整理层：必须放在 App（各页面 CSS）之后导入，
// 才能在同特异性下覆盖页面级样式；内部用 ≤600px 媒体查询，桌面端零影响。
import './styles/mobile-tidy.css'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
