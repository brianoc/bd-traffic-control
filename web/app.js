// Fit the fixed 1200x780 console into the browser viewport without touching
// the logical surface size measured by host.js. Pointer mapping follows the
// CSS-transformed bounding box, so map clicks stay in register.
(function () {
  const W = 1200
  const H = 780
  const surface = document.getElementById('surface')
  const fsButton = document.getElementById('fullscreen')

  function fit() {
    if (!surface) return
    const vw = window.visualViewport?.width || window.innerWidth
    const vh = window.visualViewport?.height || window.innerHeight
    const scale = Math.min(vw / W, vh / H)
    surface.style.transform = `translate(-50%, -50%) scale(${scale})`
  }

  function syncFullscreenButton() {
    if (!fsButton) return
    fsButton.hidden = !!document.fullscreenElement || document.fullscreenEnabled === false
  }

  fit()
  window.addEventListener('resize', fit)
  window.addEventListener('orientationchange', fit)
  window.visualViewport?.addEventListener('resize', fit)
  document.addEventListener('fullscreenchange', function () {
    fit()
    syncFullscreenButton()
    setTimeout(fit, 120)
  })
  setTimeout(fit, 80)

  // Fullscreen + landscape lock. Chrome Android allows `requestFullscreen`
  // from a user gesture; a home-screen launch with manifest display
  // `fullscreen` is already fullscreen. The corner button is a second, direct
  // gesture for when the first tap was consumed or denied.
  let autoTried = false
  function enterFullscreen() {
    const root = document.documentElement
    if (!root || typeof root.requestFullscreen !== 'function') return Promise.resolve()
    if (document.fullscreenElement) return Promise.resolve()
    return root.requestFullscreen({ navigationUI: 'hide' }).then(function () {
      if (screen.orientation && typeof screen.orientation.lock === 'function') {
        screen.orientation.lock('landscape').catch(function () {})
      }
      setTimeout(fit, 120)
    }).catch(function () {})
  }

  function autoFullscreen() {
    if (autoTried || document.fullscreenElement) return
    autoTried = true
    enterFullscreen()
  }

  fsButton?.addEventListener('click', function (event) {
    event.stopPropagation()
    enterFullscreen()
  })
  window.addEventListener('pointerdown', autoFullscreen, { capture: true })
  window.addEventListener('keydown', autoFullscreen, { capture: true })
  syncFullscreenButton()

  // Optional `?debug` overlay: renderer, FPS, and CSS viewport size.
  if (location.search.includes('debug')) {
    const box = document.createElement('pre')
    box.style.cssText = 'position:fixed;left:8px;top:8px;z-index:50;margin:0;padding:6px 8px;border-radius:6px;background:#000a;color:#9fe;font:11px/1.35 ui-monospace,monospace;pointer-events:none'
    document.body.appendChild(box)
    let lastPaints = 0
    let last = performance.now()
    function tick(now) {
      if (now - last >= 500) {
        const paints = window.__trafficFrames || 0
        const fps = Math.round((paints - lastPaints) * 1000 / (now - last))
        const kind = document.getElementById('renderer')?.textContent || 'starting'
        const canvas = document.querySelector('#surface canvas')
        const res = canvas ? ` · canvas ${canvas.width}×${canvas.height}` : ''
        box.textContent = `${kind}\n${fps} fps\ndpr ${devicePixelRatio} · ${innerWidth}×${innerHeight}${res}`
        lastPaints = paints
        last = now
      }
      requestAnimationFrame(tick)
    }
    requestAnimationFrame(tick)
  }
})()
