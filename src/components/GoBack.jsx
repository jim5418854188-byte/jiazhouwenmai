import { useNavigate } from 'react-router-dom'

/**
 * 真正「返回上一步」。
 * 应用内点进来的（React Router 会在 history.state 里记 idx）→ navigate(-1) 回到来源页；
 * 直接打开链接 / 新标签页没有上一步 → 退到 fallback，避免跳出站点。
 */
export function useGoBack(fallback = '/') {
  const navigate = useNavigate()
  return () => {
    const idx = window.history?.state?.idx
    if (typeof idx === 'number' && idx > 0) navigate(-1)
    else navigate(fallback)
  }
}

export default function GoBack({ to = '/', className = '', children = '返回上一步', ...rest }) {
  const goBack = useGoBack(to)
  return (
    <button type="button" className={`go-back ${className}`.trim()} onClick={goBack} {...rest}>
      {children}
    </button>
  )
}
