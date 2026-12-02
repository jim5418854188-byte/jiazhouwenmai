// 轻量富文本：把大模型返回的 Markdown 片段渲染成 React 节点。
// 只处理 **加粗**、`代码`、行首 # 标题与换行；不解析 HTML，不使用 dangerouslySetInnerHTML。
// 目的：不让答案里出现裸的 ** 星号，同时保持换行排版。
import { Fragment } from 'react'

function inline(text, keyBase) {
  const out = []
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g
  let last = 0
  let m
  let i = 0
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const token = m[0]
    if (token.startsWith('**')) {
      out.push(<strong key={`${keyBase}-b${i++}`}>{token.slice(2, -2)}</strong>)
    } else {
      out.push(<code key={`${keyBase}-c${i++}`}>{token.slice(1, -1)}</code>)
    }
    last = m.index + token.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export default function RichText({ text, className }) {
  const raw = String(text ?? '')
  if (!raw) return null
  const lines = raw.split('\n')
  return (
    <span className={className}>
      {lines.map((line, idx) => {
        const bullet = /^\s*[-•]\s+/.test(line)
        const t = line
          .replace(/^\s*#{1,6}\s*/, '')
          .replace(/^\s*[-•]\s+/, '')
          .trim()
        return (
          <Fragment key={idx}>
            {idx > 0 && <br />}
            {bullet && <span className="rt-bullet">· </span>}
            {inline(t, idx)}
          </Fragment>
        )
      })}
    </span>
  )
}
