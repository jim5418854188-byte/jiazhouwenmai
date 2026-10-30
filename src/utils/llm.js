// ============================================================
// 大模型调用（默认 DeepSeek，兼容 OpenAI 接口格式）
// API key 仅保存在浏览器 localStorage，不上传、不入库。
// ============================================================

export async function chatLLM(apiKey, baseUrl, model, messages) {
  const endpoint = (baseUrl || 'https://api.deepseek.com').replace(/\/$/, '') + '/chat/completions'

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || 'deepseek-chat',
      messages,
      temperature: 0.4,
      stream: false,
    }),
  })

  if (!res.ok) {
    let detail = ''
    try { detail = (await res.json())?.error?.message || '' } catch { /* ignore */ }
    throw new Error(`接口返回 ${res.status}：${detail || res.statusText}`)
  }

  const data = await res.json()
  return data.choices?.[0]?.message?.content || ''
}
