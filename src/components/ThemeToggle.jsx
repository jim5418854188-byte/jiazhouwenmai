import { useEffect, useState } from 'react'

const KEY = 'jz-theme'

/**
 * 明暗主题切换：黛青夜山（暗）/ 青白宣纸（亮）
 * 开关造型来自 Uiverse「Switch by anandita-3217」（https://uiverse.io/anandita-3217/fresh-parrot-42）
 * 配色按本站中式古典调改过（具体色值见 Layout.css 里 .uv-switch 的变量）：
 *   未选中 = 碧水青天 + 暗金日 + 宣纸白云 → 亮色主题（青白宣纸）
 *   选中   = 墨青夜穹 + 宣纸白月 + 米白星子闪烁 → 暗色主题（黛青夜山，本站默认）
 * 选择存 localStorage（jz-theme），index.html 里有同款读取脚本防首帧闪色
 */
export default function ThemeToggle() {
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme || 'dark',
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(KEY, theme)
    } catch { /* 隐私模式下存不进就当次有效 */ }
  }, [theme])

  const isDark = theme === 'dark'
  return (
    <label
      className="uv-switch"
      title={isDark ? '换上青白宣纸（亮色）' : '换上黛青夜山（暗色）'}
    >
      <input
        type="checkbox"
        checked={isDark}
        onChange={(e) => setTheme(e.target.checked ? 'dark' : 'light')}
        aria-label={isDark ? '切换到亮色主题' : '切换到暗色主题'}
      />
      <span className="uv-slider" />
      <span className="uv-clouds-stars" />
    </label>
  )
}
