import { audio } from './ding'

const SCALE = [0, 3, 5, 7, 10]
const curve = (() => {
  const c = new Float32Array(1025)
  for (let i = 0; i < c.length; i++) c[i] = Math.tanh((i / 512 - 1) * 2) / Math.tanh(2)
  return c
})()

// Eight steps in a minor pentatonic scale; every knob position is another tune.
export function tune(value) {
  let seed = 11 + Math.round(value * 40) * 7919
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  return Array.from({ length: 8 }, (_, i) => ({
    note: (SCALE[Math.floor(random() * 5)] + 12 * Math.floor(random() * 2.3)) / 12,
    on: i === 0 || random() > 0.24,
  }))
}

// The electronics. One unit of signal is one octave, or a gate that is open.
export function createSound() {
  const ctx = audio()
  if (!ctx) return null
  const gain = (value) => { const g = ctx.createGain(); g.gain.value = value; return g }
  const constant = () => { const c = ctx.createConstantSource(); c.offset.value = 0; c.start(); return c }
  const shaper = () => { const s = ctx.createWaveShaper(); s.curve = curve; return s }
  const filter = (type, hz, q = 0) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; return f }
  const set = (param, value) => param.setTargetAtTime(value, ctx.currentTime, 0.02)
  const between = (v, low, high) => low * (high / low) ** v
  const sources = []

  const note = constant()
  const gate = constant()
  sources.push(note, gate)

  // Tone: a triangle that turns into a saw
  const noteIn = gain(1200)
  const toneOut = gain(0.32)
  const [soft, sharp] = ['triangle', 'sawtooth'].map((type) => {
    const o = ctx.createOscillator()
    const g = gain(0.5)
    o.type = type
    noteIn.connect(o.detune)
    o.connect(g).connect(toneOut)
    o.start()
    sources.push(o)
    return { o, g }
  })

  const lfo = ctx.createOscillator()
  lfo.type = 'sine'
  lfo.start()
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const noise = ctx.createBufferSource()
  noise.buffer = buffer
  noise.loop = true
  noise.start()
  sources.push(lfo, noise)
  const rain = filter('lowpass', 2000)
  const rainOut = gain(0.3)
  noise.connect(rain).connect(rainOut)

  const filterIn = shaper()
  const low = filter('lowpass', 900, 8)
  const mod = gain(1800)
  filterIn.connect(low)
  mod.connect(low.detune)

  const amp = gain(0)
  const envelope = filter('lowpass', 12, -3)
  envelope.connect(amp.gain)

  const echoIn = gain(1)
  const echoOut = gain(1)
  const delay = ctx.createDelay(1)
  const more = gain(0.4)
  const wet = gain(0.6)
  const soften = shaper()
  echoIn.connect(echoOut)
  echoIn.connect(delay)
  delay.connect(wet).connect(echoOut)
  delay.connect(soften).connect(more).connect(delay)

  const speaker = gain(0.6)
  const master = gain(0)
  const limit = ctx.createDynamicsCompressor()
  limit.threshold.value = -14
  limit.ratio.value = 12
  const scope = ctx.createAnalyser()
  scope.fftSize = 1024
  speaker.connect(filter('highpass', 30)).connect(limit).connect(scope).connect(master).connect(ctx.destination)

  const outs = { 'seq.note': note, 'seq.gate': gate, 'osc.out': toneOut, 'lfo.out': lfo, 'noise.out': rainOut, 'filter.out': low, 'amp.out': amp, 'echo.out': echoOut }
  const ins = { 'osc.note': noteIn, 'filter.in': filterIn, 'filter.mod': mod, 'amp.in': amp, 'amp.gate': envelope, 'echo.in': echoIn, 'main.in': speaker }

  let steps = tune(0.2)
  let length = 0.2
  const knobs = {
    'seq.tempo': (v) => (length = 60 / between(v, 60, 200) / 2),
    'seq.tune': (v) => (steps = tune(v)),
    'osc.pitch': (v) => [soft, sharp].forEach(({ o }) => set(o.frequency, between(v, 41, 440))),
    'osc.shape': (v) => { set(soft.g.gain, 1 - v); set(sharp.g.gain, v * 0.8) },
    'lfo.speed': (v) => set(lfo.frequency, between(v, 0.08, 14)),
    'noise.colour': (v) => set(rain.frequency, between(v, 200, 12000)),
    'filter.open': (v) => set(low.frequency, between(v, 90, 7000)),
    'filter.bite': (v) => set(low.Q, v * 20),
    'amp.snap': (v) => set(envelope.frequency, between(v, 2.5, 45)),
    'echo.time': (v) => set(delay.delayTime, between(v, 0.04, 0.8)),
    'echo.more': (v) => { set(more.gain, v * 0.8); set(wet.gain, 0.25 + v * 0.6) },
    'main.volume': (v) => set(speaker.gain, v * v * 1.6),
  }

  // Steps are planned a little ahead, on the clock of the sound card.
  let timer
  let next = 0
  let index = 0
  const played = []
  const plan = () => {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.03
    while (next < ctx.currentTime + 0.12) {
      const step = steps[index % 8]
      if (step.on) {
        note.offset.setValueAtTime(step.note, next)
        gate.offset.setValueAtTime(1, next)
        gate.offset.setValueAtTime(0, next + length * 0.5)
      }
      played.push({ at: next, step: index % 8, on: step.on })
      if (played.length > 16) played.shift()
      next += length
      index++
    }
  }

  return {
    wave: new Uint8Array(512),
    plug: (from, to) => outs[from].connect(ins[to]),
    unplug: (from, to) => outs[from].disconnect(ins[to]),
    turn: (name, value) => knobs[name](value),
    // Browsers may pause the sound; every touch asks for it again.
    wake: () => ctx.state !== 'running' && ctx.resume?.(),
    start() {
      ctx.resume?.()
      clearInterval(timer)
      timer = setInterval(plan, 25)
      plan()
      master.gain.cancelScheduledValues(ctx.currentTime)
      set(master.gain, 0.8)
    },
    stop() {
      clearInterval(timer)
      gate.offset.cancelScheduledValues(ctx.currentTime)
      gate.offset.setValueAtTime(0, ctx.currentTime)
      master.gain.setTargetAtTime(0, ctx.currentTime, 0.08)
    },
    step: () => played.findLast?.((p) => p.at <= ctx.currentTime),
    look() {
      scope.getByteTimeDomainData(this.wave)
      return this.wave
    },
    destroy() {
      clearInterval(timer)
      sources.forEach((s) => s.stop())
      master.disconnect()
    },
  }
}
