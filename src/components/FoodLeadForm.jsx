import { useState } from 'react'
import { Plus } from 'lucide-react'
import { api } from '../api/client'
import counties from '../data/counties.json'
import './FoodLeadForm.css'

export default function FoodLeadForm({ onSubmitted }) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')

  async function submit(e) {
    e.preventDefault()
    if (saving) return
    const form = e.currentTarget
    const body = Object.fromEntries(new FormData(form))
    setSaving(true)
    setError('')
    setSent('')
    try {
      await api.post('/api/daily-board/leads', body)
      setSent('「' + body.name.trim() + '」已送交编辑部核对。')
      form.reset()
      onSubmitted?.()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <details className="food-lead">
      <summary><Plus size={15} /> 推荐一家乐山小店</summary>
      <form onSubmit={submit} onChange={() => { setError(''); setSent('') }}>
        <div className="lead-note">看到值得一试的店？粘贴小红书或抖音作品链接，编辑核对后再推荐。请勿填写个人信息或复制原帖。</div>
        <label className="lead-name">店名<input name="name" required minLength={2} maxLength={32} placeholder="请写明分店" /></label>
        <label>所在区县<select name="county" required defaultValue="">
          <option value="" disabled>请选择</option>
          {counties.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
        <label>餐饮品类<input name="category" required maxLength={20} placeholder="如甜皮鸭" /></label>
        <label className="lead-wide">地址<input name="area" minLength={3} maxLength={60} required placeholder="街道、门牌号或具体位置" /></label>
        <label className="lead-date">作品发布日期（可选）<input name="publishedAt" type="date" /></label>
        <label style={{ gridColumn: '1/-1' }}>作品链接<input name="source" type="url" maxLength={2048} required placeholder="https://…" /></label>
        <div className="lead-bottom">
          <button disabled={saving} type="submit">{saving ? '提交中…' : '提交线索'}</button>
          {error && <span role="alert">{error}</span>}
          {sent && <span role="status">{sent}</span>}
        </div>
      </form>
    </details>
  )
}
