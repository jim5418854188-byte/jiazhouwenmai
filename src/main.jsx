import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { startAppearanceClock } from './utils/season'
import { installViewportLock } from './utils/lockViewport'
// v4 统一设计系统：放在页面 CSS 之后，统一字体/间距/卡片/按钮；
// 不定义任何颜色，全部引用 index.css 的冷暖主题变量。
import './styles/design-system.css'
// 预览版视觉外壳：门户顶栏 + 沉浸式大佛首屏 + 花瓣/玻璃条 + 圆形宫格 + 杂志卡 + 底部Tab。
// 只定义结构与动效，颜色全引用现有冷暖变量；放在页面/设计系统之后以覆盖旧版式。
import './styles/portal-preview.css'
// 全功能页预览版视觉覆盖层：门户式标题 / 悬浮卡 / 胶囊标签 / 玻璃统计条 /
// 轴线时间轴 / 四步流程 / 动态流 / 抽屉 / 表单字段，覆盖 17 个功能页。
// 只改外观不改结构，颜色全引用现有冷暖变量。注意：无障碍深色覆盖层之前。
import './styles/portal-pages.css'
// 手机端秩序整理层：必须放在 App（各页面 CSS）之后导入，
// 才能在同特异性下覆盖页面级样式；内部用 ≤600px 媒体查询，桌面端零影响。
import './styles/mobile-tidy.css'
// 页面视觉层：逐页对齐比赛预览版 desktop.html 的设计语言（pv-* 类名，作用域 .pv）。
// 必须最后导入，确保这一版版式优先于历史页面样式。
import './styles/preview-ui.css'
// 四季主题色（春樱 / 夏荷 / 秋赭 / 冬雪）：只覆盖颜色变量，必须最后导入——
// 与 index.css 的 :root[data-theme] 同特异性，靠导入顺序取胜。
import './styles/seasons.css'
// 暗色结构补丁：只收拾顶栏/舆图/旧模块里写死浅色的部件，必须跟在外观色板之后。
import './styles/modes.css'

// 自动模式心跳：每分钟核对钟点/月份，该换明暗就换、该换季就换（只装一次）。
startAppearanceClock()

// 手机端锁定视口缩放：防止双指放大后内容撑宽被裁切（地图/画布手势放行，只装一次）。
installViewportLock()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
