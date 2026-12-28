// The root keeps both renderers and the HTML controls in the same fullscreen layer.
export function fullscreen(doc:Document, button:HTMLElement, resize:()=>void) {
  const root=doc.documentElement
  const enabled=doc.fullscreenEnabled && typeof root.requestFullscreen==='function'
    && typeof doc.exitFullscreen==='function'
  let attempted=false, busy=false
  function sync() {
    const active=!!doc.fullscreenElement
    button.hidden=!enabled || (!active && matchMedia('(display-mode: fullscreen)').matches)
    button.setAttribute('aria-pressed',String(active))
    button.setAttribute('aria-label',active?'全画面を終了':'全画面にする')
  }
  async function toggle() {
    if (busy || button.hidden) return
    attempted=busy=true
    try {
      if (doc.fullscreenElement) await doc.exitFullscreen()
      else await root.requestFullscreen({navigationUI:'hide'})
    } catch {
      // Embedded browsers may expose the methods but deny the request.
    } finally {
      busy=false
      sync()
    }
  }
  sync()
  button.addEventListener('click',toggle)
  doc.addEventListener('fullscreenchange',()=>{sync();resize()})
  return () => {
    if (attempted) return
    attempted=true
    if (!doc.fullscreenElement) void toggle()
  }
}
