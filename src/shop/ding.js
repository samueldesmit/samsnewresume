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
