// Canvas effects: dust drifting in the lantern light, and the marigold petal shower.
// Both stop their rAF loops when not needed and expose stop() for teardown.

export function createDust(canvas: HTMLCanvasElement, isPaused: () => boolean) {
  const g = canvas.getContext('2d')!
  let running = false, alive = true
  const size = () => {
    canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio
    g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
  }
  size()
  const P = Array.from({ length: 80 }, () => ({
    x: innerWidth * (0.25 + Math.random() * 0.5), y: Math.random() * innerHeight, r: 0.4 + Math.random() * 1.5,
    a: 0.08 + Math.random() * 0.3, vx: (Math.random() - 0.5) * 0.1, vy: -0.02 - Math.random() * 0.06, t: Math.random() * 6.28,
  }))
  function tick() {
    if (!alive || isPaused()) { running = false; return }   // fully stop; start() resumes
    g.clearRect(0, 0, innerWidth, innerHeight)
    for (const p of P) {
      p.t += 0.01; p.x += p.vx + Math.sin(p.t) * 0.07; p.y += p.vy
      if (p.y < -5) { p.y = innerHeight; p.x = innerWidth * (0.25 + Math.random() * 0.5) }
      const gr = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 3)
      gr.addColorStop(0, `rgba(255,215,160,${p.a * (0.6 + 0.4 * Math.sin(p.t * 3))})`); gr.addColorStop(1, 'rgba(255,215,160,0)')
      g.fillStyle = gr; g.beginPath(); g.arc(p.x, p.y, p.r * 3, 0, 6.283); g.fill()
    }
    requestAnimationFrame(tick)
  }
  return {
    start() { if (!running && alive) { running = true; requestAnimationFrame(tick) } },
    resize: size,
    stop() { alive = false; g.clearRect(0, 0, innerWidth, innerHeight) },
  }
}

const MARIGOLD = ['#ff8a00', '#ffa31a', '#ffb627', '#f9c80e', '#e8590c', '#ff9f1c']

export function createPetals(canvas: HTMLCanvasElement) {
  const px = canvas.getContext('2d')!
  type Petal = { x: number; y: number; vy: number; vx: number; rot: number; vr: number; sw: number; s: number; col: string }
  let PET: Petal[] = [], running = false, alive = true
  function tick() {
    if (!alive) return
    px.clearRect(0, 0, innerWidth, innerHeight)
    for (const p of PET) {
      p.sw += 0.035; p.x += p.vx + Math.sin(p.sw) * 0.9; p.y += p.vy; p.rot += p.vr
      if (p.y > innerHeight + 30) continue
      px.save(); px.translate(p.x, p.y); px.rotate(p.rot); px.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(p.sw)))   // tumbling petal
      const gr = px.createRadialGradient(-p.s * 0.3, 0, 0, 0, 0, p.s)
      gr.addColorStop(0, '#ffe08a'); gr.addColorStop(0.45, p.col); gr.addColorStop(1, '#b8420a')
      px.fillStyle = gr; px.beginPath(); px.ellipse(0, 0, p.s, p.s * 0.58, 0, 0, 6.283); px.fill(); px.restore()
    }
    PET = PET.filter(p => p.y <= innerHeight + 30)
    if (PET.length) requestAnimationFrame(tick); else { running = false; px.clearRect(0, 0, innerWidth, innerHeight) }
  }
  return {
    burst() {
      canvas.width = innerWidth * devicePixelRatio; canvas.height = innerHeight * devicePixelRatio
      px.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
      for (let k = 0; k < 160; k++) PET.push({
        x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.7, vy: 1.7 + Math.random() * 2.6, vx: (Math.random() - 0.5) * 0.9,
        rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.12, sw: Math.random() * 6.28, s: 5 + Math.random() * 7,
        col: MARIGOLD[Math.floor(Math.random() * MARIGOLD.length)],
      })
      if (!running) { running = true; requestAnimationFrame(tick) }
    },
    stop() { alive = false; PET = []; px.clearRect(0, 0, innerWidth, innerHeight) },
  }
}
