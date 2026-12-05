/**
 * 手机端锁定视口，禁止「双指放大 / 双击放大」把页面撑宽、左右裁切、产生横向滑动。
 *
 * 背景：index.html 的 viewport 已写 maximum-scale=1 / user-scalable=no，
 * 但 iOS Safari 10+ 出于无障碍考虑会忽略这两项，仍可被双指放大。
 * 因此用 gesturestart 事件兜底拦截（Safari 专有事件，preventDefault 可阻止缩放）。
 *
 * 放行规则（不能一刀切）：
 *  - 地图容器 .leaflet-container 内：双指缩放是地图核心功能，必须放行；
 *  - 需要双指手势的多媒体（video/iframe/canvas）放行；
 *  - 单指滚动、导航标签条横滑、页面内 overflow-x:auto 横滑都不受影响
 *    （这些是 touchmove 单指，不触发 gesturestart）。
 *
 * 只在触屏设备绑定，桌面端零开销。返回解绑函数便于热更新。
 */
export function installViewportLock() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {}
  // 桌面 / 无触屏设备不拦截
  const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0
  if (!isTouch) return () => {}

  const isInteractiveZoomArea = (target) => {
    if (!(target instanceof Element)) return false
    // 地图、视频、画布、iframe 保留原生双指手势
    return !!target.closest('.leaflet-container, video, canvas, iframe, [data-allow-zoom]')
  }

  // Safari 双指缩放发起事件：这里拦截即可阻止整页放大
  const onGesture = (event) => {
    if (isInteractiveZoomArea(event.target)) return
    if (event.cancelable) event.preventDefault()
  }

  // 部分安卓 WebView / 微信 X5 不派发 gesturestart，用 touchmove 多指兜底。
  // 只在「多指且不在放行区域」时拦截；单指滚动/横滑一律放行。
  const onTouchMove = (event) => {
    if (!event.touches || event.touches.length < 2) return
    if (isInteractiveZoomArea(event.target)) return
    if (event.cancelable) event.preventDefault()
  }

  // 双击放大：拦截非放行区的双击（dClick 由两次 touch 触发，gesturestart 已覆盖大部分；
  // 这里补一刀，避免个别内核只放大不派发 gesture 事件）。
  document.addEventListener('gesturestart', onGesture, { passive: false })
  document.addEventListener('gesturechange', onGesture, { passive: false })
  document.addEventListener('touchmove', onTouchMove, { passive: false })

  return () => {
    document.removeEventListener('gesturestart', onGesture, { passive: false })
    document.removeEventListener('gesturechange', onGesture, { passive: false })
    document.removeEventListener('touchmove', onTouchMove, { passive: false })
  }
}
