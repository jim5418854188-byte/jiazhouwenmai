import { useEffect, useState } from 'react'

const KEY = 'jz-theme'

/**
 * 冷暖主题切换：宣纸暖赭（暖，默认）/ 青白水墨（冷）
 * 开关造型来自 Uiverse「Switch by anandita-3217」（https://uiverse.io/anandita-3217/fresh-parrot-42）
 * 配色按本站中式古典调改过（具体色值见 Layout.css 里 .uv-switch 的变量）：
 *   未选中 = 赭褐暖穹 + 朱砂暖阳 + 宣纸白云 → 暖色主题（宣纸暖赭，本站默认）
 *   选中   = 碧水青穹 + 宣纸白月 + 米白星子闪烁 → 冷色主题（青白水墨）
 * 选择存 localStorage（jz-theme），index.html 里有同款读取脚本防首帧闪色
 * 兼容：老访客本地存的 dark / light 一律按暖色处理
 */
export default function ThemeToggle() {
  const [theme, setTheme] = useState(
    () => document.documentElement.dataset.theme === 'cool' ? 'cool' : 'warm',
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem(KEY, theme)
    } catch { /* 隐私模式下存不进就当次有效 */ }
  }, [theme])

  const isCool = theme === 'cool'
  return (
    <label
      className="uv-switch"
      title={isCool ? '换上宣纸暖赭（暖色）' : '换上青白水墨（冷色）'}
    >
      <input
        type="checkbox"
        checked={isCool}
        onChange={(e) => setTheme(e.target.checked ? 'cool' : 'warm')}
        aria-label={isCool ? '切换到暖色主题' : '切换到冷色主题'}
      />
      <span className="uv-slider" />
      <span className="uv-clouds-stars" />
    </label>
  )
}
