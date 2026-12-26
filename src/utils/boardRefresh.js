// 以北京时间的整 5 分钟为界，包含 00:00。标签页在后台时暂停，重新可见时补同步。
export const SYNC_MINUTES = 5
const INTERVAL = SYNC_MINUTES * 60_000
export const boardDate = (now = Date.now()) => new Date(now + 8 * 3_600_000).toISOString().slice(0, 10)
const BUSINESS_INTERVAL = 30 * 60_000
const BATCH_KEY = 'jz-food-batch'

// 同一标签页里，从详情页返回时保留这批；整页重新加载时从下一批继续。
export function initialBatch(date) {
  try {
    const previous = JSON.parse(sessionStorage.getItem(BATCH_KEY))
    if (previous?.date === date && Number.isInteger(previous.batch) && previous.batch >= 0 && previous.batch <= 999999) {
      return previous.page === performance.timeOrigin ? previous.batch : (previous.batch + 1) % 1000000
    }
  } catch { /* 禁用存储时从首批开始 */ }
  return 0
}

export function rememberBatch({ date, batch }) {
  try {
    sessionStorage.setItem(BATCH_KEY, JSON.stringify({ date, batch, page: performance.timeOrigin }))
  } catch { /* 只依赖内存里的当前批次 */ }
}

export function nextBatch(current, date, reason, reading) {
  if (date !== current.date) return 0
  if (reason === 'manual' || (reason === 'auto' && !reading)) return (current.batch + 1) % 1000000
  return current.batch
}

export function watchBoard(sync) {
  let timer, controller
  function refresh(reason) {
    clearTimeout(timer)
    controller?.abort()
    if (document.hidden) return
    const now = Date.now()
    timer = setTimeout(() => refresh('auto'), INTERVAL - now % INTERVAL + 50)
    controller = new AbortController()
    sync({ date: boardDate(now), reason, signal: controller.signal })
  }
  const resume = () => refresh('resume')
  document.addEventListener('visibilitychange', resume)
  window.addEventListener('online', resume)
  refresh('open')
  return {
    refresh: () => refresh('manual'),
    stop() {
      controller?.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('online', resume)
    },
  }
}

// 从实际发起商户查询时起计时，避免临近整点打开页面时短时间内重复调用。
export function watchBusiness(element, date, load) {
  const controller = new AbortController()
  let observer, timer
  let visible = !('IntersectionObserver' in window)
  let next = 0
  function check() {
    clearTimeout(timer)
    const now = Date.now()
    if (controller.signal.aborted || !visible || document.hidden || date !== boardDate(now)) return
    // 快速连点换批时，等用户停下再查高德。
    timer = setTimeout(() => {
      if (controller.signal.aborted || document.hidden || date !== boardDate()) return
      next = Date.now() + BUSINESS_INTERVAL
      load(controller.signal)
      check()
    }, Math.max(650, next - now))
  }
  document.addEventListener('visibilitychange', check)
  if (visible) check()
  else {
    observer = new window.IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      check()
    })
    observer.observe(element)
  }
  return () => {
    controller.abort()
    clearTimeout(timer)
    observer?.disconnect()
    document.removeEventListener('visibilitychange', check)
  }
}
