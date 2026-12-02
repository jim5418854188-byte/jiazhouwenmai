import { useEffect, useState } from 'react'

// 桌面 / 手机两套完全独立前端的分流依据。
// 900px 与预览版断点一致；SSR 不存在，直接读 matchMedia 即可。
const QUERY = '(max-width: 900px)'

export function useIsMobile() {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia(QUERY).matches
  )
  useEffect(() => {
    const mq = window.matchMedia(QUERY)
    const onChange = (e) => setIsMobile(e.matches)
    setIsMobile(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return isMobile
}
