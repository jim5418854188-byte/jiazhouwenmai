import { useEffect, useState } from 'react'
import { Sun, Moon } from 'lucide-react'

const KEY = 'jz-theme'

/**
 * 冷暖主题切换：宣纸暖赭（暖，默认）/ 青白水墨（冷）
 * 开关造型来自 Uiverse「Switch by anandita-3217」（https://uiverse.io/anandita-3217/fresh-parrot-42）
 * 配色已按本站中式古典调改过（具体色值见 Layout.css 里 .uv-switch 的变量）：
 *   未选中 = 赭褐暖穹 + 朱砂暖阳 + 宣纸白云 → 暖色主题（宣纸暖赭，本站默认）
 *   选中   = 碧水青穹 + 宣纸白月 + 米白星子闪烁 → 冷色主题（青白水墨）
 * 选择存 localStorage（jz-theme），index.html 里有同款读取脚本防首帧闪色
 * 兼容：老访客本地存的 dark / light 一律按暖色处理
 *
 * compact=true：手机端图标栏形态——圆形太阳/月亮按钮，点击切冷暖；
 * 与桌面开关共享同一套 state / localStorage，只是外观不同。
 */
export default function ThemeToggle({ compact = false }) {
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme === 'cool' ? 'cool' : 'warm',
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(KEY, theme)
    } catch { /* 隐私模式下存不进就当次有效 */ }
  }, [theme])

  // 桌面开关与手机图标两个实例共存：任一处切换都同步另一处
  useEffect(() => {
    const onSync = (e) => setTheme(e.detail)
    window.addEventListener('jz-theme-sync', onSync)
    return () => window.removeEventListener('jz-theme-sync', onSync)
  }, [])

  const isCool = theme === 'cool'
  const apply = (v) => {
    setTheme(v)
    window.dispatchEvent(new CustomEvent('jz-theme-sync', { detail: v }))
  }
  const next = () => apply(isCool ? 'warm' : 'cool')

  if (compact) {
    return (
      <button
        type="button"
        className="theme-icon-btn"
        onClick={next}
        title={isCool ? '换上宣纸暖赭（暖色）' : '换上青白水墨（冷色）'}
        aria-label={isCool ? '切换到暖色主题' : '切换到冷色主题'}
      >
        {isCool ? <Moon size={19} strokeWidth={1.7} /> : <Sun size={19} strokeWidth={1.7} />}
      </button>
    )
  }

  return (
    <label
      className="uv-switch"
      title={isCool ? '换上宣纸暖赭（暖色）' : '换上青白水墨（冷色）'}
    >
      <input
        type="checkbox"
        checked={isCool}
        onChange={(e) => apply(e.target.checked ? 'cool' : 'warm')}
        aria-label={isCool ? '切换到暖色主题' : '切换到冷色主题'}
      />
      <span className="uv-slider" />
      <span className="uv-clouds-stars" />
    </label>
  )
}
