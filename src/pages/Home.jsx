import HomeDesktop from './HomeDesktop'
import HomeMobile from './HomeMobile'
import { useIsMobile } from '../hooks/useViewport'

// 首页分流器：桌面沉浸门户首屏 / 手机大图卡片流，两套完全独立组件。
export default function Home() {
  const isMobile = useIsMobile()
  return isMobile ? <HomeMobile /> : <HomeDesktop />
}
