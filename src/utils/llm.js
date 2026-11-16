// ============================================================
// 大模型调用：统一走后端 /api/ai/chat 代理
// key 只存服务端 server/.env 的 DEEPSEEK_API_KEY，绝不进前端包。
// 前端不再持有任何密钥，访客开箱即用。
// ============================================================

export async function chatLLM(messages) {
  const res = await fetch('/api/ai/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages }),
  })

  let data = {}
  try { data = await res.json() } catch { /* ignore */ }

  if (!res.ok) {
    const err = new Error(data.error || `接口返回 ${res.status}`)
    err.code = data.code || ''
    throw err
  }
  return data.text || ''
}

// 探测后端是否已配置模型（设置弹窗显示状态；失败静默当作未配置）
export async function fetchAIStatus() {
  try {
    const res = await fetch('/api/ai/status')
    if (!res.ok) return { configured: false, model: '' }
    return await res.json()
  } catch {
    return { configured: false, model: '' }
  }
}
