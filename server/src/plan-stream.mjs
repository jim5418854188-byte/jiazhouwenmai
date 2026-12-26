// 仅收集模型返回的正文。流事件可能跨任意网络分块和 UTF-8 字符边界。
export async function planStream(body) {
  let text = '', pending = ''
  function read(line) {
    if (!line.startsWith('data:')) return
    const value = line.slice(5).trim()
    if (!value || value === '[DONE]') return
    const event = JSON.parse(value)
    if (event.error) throw new Error('角色生成失败')
    const fragment = event.choices?.[0]?.delta?.content
    if (typeof fragment === 'string') text += fragment
    if (text.length > 12000) throw new Error('角色输出过长')
  }
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    const lines = (pending + chunk).split('\n')
    pending = lines.pop()
    if (pending.length > 65536) throw new Error('角色响应格式错误')
    for (const line of lines) read(line)
  }
  if (pending) read(pending)
  return text
}
