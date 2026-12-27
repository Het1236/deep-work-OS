'use client'
// Background sound made on this device. Nothing is downloaded or played from another site.
export const SOUNDS = [['none', 'Silence'], ['brown', 'Deep hum'], ['rain', 'Rain'], ['white', 'White noise']] as const
export type Sound = typeof SOUNDS[number][0]
let ctx: AudioContext | null = null, source: AudioBufferSourceNode | null = null

export function playSound(kind: Sound) {
  try { source?.stop() } catch { /* already stopped */ }
  source = null
  if (kind === 'none') { void ctx?.suspend(); return }
  ctx ??= new AudioContext(); void ctx.resume()
  const n = ctx.sampleRate * 6, buffer = ctx.createBuffer(1, n, ctx.sampleRate), out = buffer.getChannelData(0)
  let low = 0, drop = 0
  for (let i = 0; i < n; i++) {
    const w = Math.random() * 2 - 1
    if (kind === 'white') out[i] = w * .5
    else if (kind === 'brown') { low = (low + .02 * w) / 1.02; out[i] = low * 3.5 }
    else { low = low * .72 + w * .28; if (Math.random() < .0012) drop = .6 + Math.random() * .4; drop *= .994; out[i] = low * .55 + w * drop * .5 }
  }
  // Blend the end into the start so the loop has no click.
  const f = Math.floor(ctx.sampleRate * .3); for (let i = 0; i < f; i++) out[n - f + i] = out[n - f + i] * (1 - i / f) + out[i] * (i / f)
  const gain = ctx.createGain(); gain.gain.value = kind === 'brown' ? .3 : .09
  source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true; source.loopStart = f / ctx.sampleRate; source.loopEnd = n / ctx.sampleRate
  source.connect(gain).connect(ctx.destination); source.start()
}
export function chime() {
  try {
    ctx ??= new AudioContext(); void ctx.resume()
    ;[523, 659, 784].forEach((hz, i) => { const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * .22; o.frequency.value = hz; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + 1); o.connect(g).connect(ctx!.destination); o.start(t); o.stop(t + 1.05) })
  } catch { /* sound is a bonus */ }
}
