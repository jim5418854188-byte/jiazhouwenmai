import { useEffect, useState } from 'react'
import DesktopShell, { DesktopFooter } from './DesktopShell'
import MobileShell, { MobileTabs } from './MobileShell'
import AIWidget from './AIWidget'
import { useIsMobile } from '../hooks/useViewport'
import { readTrip } from '../utils/trip'

// 只切换导航外壳。主内容和悬浮助手保持同一个挂载点，旋转手机或调整窗口不会丢失问答、草稿和创作进度。
export default function Layout({ children }) {
  const isMobile = useIsMobile()
  const [tripCount, setTripCount] = useState(() => readTrip().length)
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

  return (
    <>
      {isMobile ? <MobileShell tripCount={tripCount} /> : <DesktopShell tripCount={tripCount} />}
      <main className={isMobile ? 'main m-main' : 'main'}>{children}</main>
      {isMobile ? <MobileTabs tripCount={tripCount} /> : <DesktopFooter />}
      <AIWidget />
    </>
  )
}
