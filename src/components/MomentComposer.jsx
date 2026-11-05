import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { X, ImagePlus, Send } from 'lucide-react'
import counties from '../data/counties.json'
import { uploadFiles, social } from '../api/client'
import './MomentComposer.css'

export default function MomentComposer({ onClose, onPosted }) {
  const [text, setText] = useState('')
  const [files, setFiles] = useState([])
  const [previews, setPreviews] = useState([])
  const [county, setCounty] = useState('')
  const [siteName, setSiteName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const fileRef = useRef(null)

  // blob 预览地址只在弹窗真正卸载时统一释放；删单张时若立刻 revoke 会让其余预览破图
  const previewsRef = useRef([])
  useEffect(() => { previewsRef.current = previews }, [previews])
  useEffect(() => () => previewsRef.current.forEach((p) => URL.revokeObjectURL(p)), [])

  const pickFiles = (e) => {
    const fs = Array.from(e.target.files || []).slice(0, 9)
    if (!fs.length) return
    setFiles(fs)
    setPreviews(fs.map((f) => URL.createObjectURL(f)))
    e.target.value = ''
  }
  const removeImg = (i) => {
    setPreviews((prev) => prev.filter((_, idx) => idx !== i))
    setFiles((prev) => prev.filter((_, idx) => idx !== i))
  }
  const submit = async () => {
    if (!text.trim() && files.length === 0) {
      setErr('写点感受或加张图吧')
      return
    }
    setBusy(true)
    setErr('')
    try {
      const urls = files.length ? await uploadFiles(files) : []
      await social.create({
        content: text.trim(),
        images: urls,
        county: county || null,
        siteName: siteName.trim() || null,
      })
      onPosted && onPosted()
      onClose && onClose()
    } catch (e) {
      setErr(e.message || '发布失败')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AnimatePresence>
      <motion.div
        className="mc-mask"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="mc"
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 30, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mc-head">
            <h3>发布研学动态</h3>
            <button className="mc-x" onClick={onClose}>
              <X size={18} />
            </button>
          </div>

          <textarea
            className="mc-text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder="分享你的真实研学感受、见闻与收获…"
            maxLength={500}
          />

          <div className="mc-imgs">
            {previews.map((p, i) => (
              <div className="mc-img" key={i}>
                <img src={p} alt="" />
                <button onClick={() => removeImg(i)}>
                  <X size={12} />
                </button>
              </div>
            ))}
            {previews.length < 9 && (
              <button className="mc-add" onClick={() => fileRef.current?.click()}>
                <ImagePlus size={20} />
                <span>添加图片</span>
              </button>
            )}
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={pickFiles} />

          <div className="mc-row">
            <select value={county} onChange={(e) => setCounty(e.target.value)}>
              <option value="">关联区县（可选）</option>
              {counties.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <input
              value={siteName}
              onChange={(e) => setSiteName(e.target.value)}
              placeholder="关联景点/路线（可选）"
              maxLength={50}
            />
          </div>

          {err && <p className="mc-err">{err}</p>}
          <p className="mc-hint">发布后需经编辑部审核，通过后会公开显示在研学圈。</p>

          <div className="mc-actions">
            <button className="mc-cancel" onClick={onClose}>
              取消
            </button>
            <button className="mc-submit" onClick={submit} disabled={busy}>
              <Send size={14} /> {busy ? '发布中…' : '发布动态'}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
