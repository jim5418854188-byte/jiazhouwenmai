import DesktopShell from './DesktopShell'
import MobileShell from './MobileShell'
import { useIsMobile } from '../hooks/useViewport'

// 布局分流器：桌面与手机渲染两套完全独立的外壳，互不串样式。
// 功能页 children 共享同一套 React 实现（真连后端的数据逻辑只写一遍），
// 但导航/顶栏/底栏/首页各自独立，保证两端观感与排列各自可控。
export default function Layout({ children }) {
  const isMobile = useIsMobile()
  return isMobile ? <MobileShell>{children}</MobileShell> : <DesktopShell>{children}</DesktopShell>
}
