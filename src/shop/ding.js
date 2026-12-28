let context

// One audio context for the bell and the synth. Only call this after a click.
export function audio() {
  const Audio = window.AudioContext || window.webkitAudioContext
  if (!Audio) return null
  context ??= new Audio()
  context.resume?.()
  return context
}

// The counter bell, made with a few decaying sine waves.
export function ding() {
  const context = audio()
  if (!context) return
  const now = context.currentTime
  for (const [hz, volume, length] of [[2093, 0.14, 1.9], [4190, 0.07, 1.2], [5640, 0.045, 0.7], [7900, 0.02, 0.35]]) {
    const tone = context.createOscillator()
    const gain = context.createGain()
    tone.frequency.value = hz
    gain.gain.setValueAtTime(volume, now)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + length)
    tone.connect(gain).connect(context.destination)
    tone.start(now)
    tone.stop(now + length)
  }
}

// Short sounds for the slingshot, each from one or two nodes.
let hiss
function burst(context, at, type, hz, q, volume, length) {
  if (!hiss) {
    hiss = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const data = hiss.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  const source = context.createBufferSource()
  const filter = context.createBiquadFilter()
  const gain = context.createGain()
  source.buffer = hiss
  Object.assign(filter, { type })
  filter.frequency.value = hz
  filter.Q.value = q
  gain.gain.setValueAtTime(volume, at)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  source.connect(filter).connect(gain).connect(context.destination)
  source.start(at, Math.random() * 0.5)
  source.stop(at + length)
}
function tone(context, at, type, from, to, volume, length) {
  const o = context.createOscillator()
  const gain = context.createGain()
  o.type = type
  o.frequency.setValueAtTime(from, at)
  o.frequency.exponentialRampToValueAtTime(to, at + length)
  gain.gain.setValueAtTime(volume, at)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  o.connect(gain).connect(context.destination)
  o.start(at)
  o.stop(at + length)
}
export function noise(kind) {
  const context = audio()
  if (!context) return
  const now = context.currentTime
  if (kind === 'shot') {
    tone(context, now, 'triangle', 420, 90, 0.16, 0.13)
    burst(context, now, 'highpass', 2500, 0, 0.05, 0.05)
  } else if (kind === 'break') {
    burst(context, now, 'highpass', 2600, 0, 0.26, 0.22)
    // Pieces that land a moment later.
    for (let i = 0; i < 6; i++) {
      const hz = 2200 + Math.random() * 4200
      tone(context, now + i * 0.045 + Math.random() * 0.05, 'sine', hz, hz * 0.96, 0.05, 0.12 + Math.random() * 0.1)
    }
  } else if (kind === 'thud') {
    tone(context, now, 'sine', 160, 60, 0.3, 0.14)
    burst(context, now, 'lowpass', 900, 0, 0.2, 0.08)
  } else {
    tone(context, now, 'sine', 1500, 1300, 0.05, 0.05)
    burst(context, now, 'bandpass', 2400, 3, 0.09, 0.04)
  }
}
