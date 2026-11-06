// 上传前客户端压缩：把手机照片压到最大边 1600px / JPEG 0.82，显著降低带宽与服务器磁盘占用。
// 压缩失败或浏览器不支持时原样返回，不阻断发布流程。
export async function compressImage(file, maxSide = 1600, quality = 0.82) {
  if (!file || !/^image\//.test(file.type) || file.type === 'image/gif') return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const w = Math.max(1, Math.round(bitmap.width * scale))
    const h = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff' // JPEG 无透明通道，先铺白底避免透明区域变黑
    ctx.fillRect(0, 0, w, h)
    ctx.drawImage(bitmap, 0, 0, w, h)
    bitmap.close?.()
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
    if (!blob) return file
    const name = (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg'
    return new File([blob], name, { type: 'image/jpeg' })
  } catch {
    return file
  }
}

export async function compressImages(files, maxSide, quality) {
  return Promise.all(Array.from(files || []).map((f) => compressImage(f, maxSide, quality)))
}
