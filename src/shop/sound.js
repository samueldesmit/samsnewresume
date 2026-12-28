import { audio } from './ding'
import { createEnvelope } from './envelope'
import { CHANCES, LENGTHS } from './song'

const curve = (() => {
  const c = new Float32Array(1025)
  for (let i = 0; i < c.length; i++) c[i] = Math.tanh((i / 512 - 1) * 2) / Math.tanh(2)
  return c
})()

// The electronics. One unit of signal is one octave, or a gate that is open.
export function createSound(song) {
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
  const fm = gain(300)
  const toneOut = gain(0.32)
  const [soft, sharp] = ['triangle', 'sawtooth'].map((type) => {
    const o = ctx.createOscillator()
    const g = gain(0.5)
    o.type = type
    noteIn.connect(o.detune)
    fm.connect(o.detune)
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
  const mod = gain(2600)
  filterIn.connect(low)
  mod.connect(low.detune)

  // The amp is closed until something opens it; a little smoothing stops clicks.
  const amp = gain(0)
  const level = filter('lowpass', 120, -3)
  level.connect(amp.gain)
  const loud = gain(1)
  amp.connect(loud)
  const env1 = createEnvelope(ctx)
  const env2 = createEnvelope(ctx)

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
  const wall = filter('lowpass', 20000)
  let far = 0
  const limit = ctx.createDynamicsCompressor()
  limit.threshold.value = -14
  limit.ratio.value = 12
  const scope = ctx.createAnalyser()
  scope.fftSize = 1024
  // The kick pushes the synth aside for a moment, so both fit.
  const duck = gain(1)
  const drums = gain(0.8)
  drums.connect(limit)
  speaker.connect(filter('highpass', 30)).connect(duck).connect(limit).connect(scope).connect(wall).connect(master).connect(ctx.destination)

  const outs = { 'seq.note': note, 'seq.gate': gate, 'osc.out': toneOut, 'lfo.out': lfo, 'noise.out': rainOut, 'filter.out': low, 'amp.out': loud, 'env1.out': env1.output, 'env2.out': env2.output, 'echo.out': echoOut }
  const ins = { 'osc.note': noteIn, 'osc.fm': fm, 'filter.in': filterIn, 'filter.mod': mod, 'amp.in': amp, 'amp.level': level, 'env1.gate': env1.input, 'env2.gate': env2.input, 'echo.in': echoIn, 'main.in': speaker }

  const knobs = {
    // The octave knob clicks from C1 to C5, so the synth is never out of tune.
    'osc.octave': (v) => [soft, sharp].forEach(({ o }) => set(o.frequency, 32.703 * 2 ** Math.round(v * 4))),
    'osc.shape': (v) => { set(soft.g.gain, 1 - v); set(sharp.g.gain, v * 0.8) },
    'osc.fm': (v) => set(fm.gain, v ** 3 * 2400),
    'filter.depth': (v) => set(mod.gain, v * v * 6000),
    'lfo.speed': (v) => set(lfo.frequency, between(v, 0.08, 14)),
    'noise.colour': (v) => set(rain.frequency, between(v, 200, 12000)),
    'filter.open': (v) => set(low.frequency, between(v, 90, 7000)),
    'filter.bite': (v) => set(low.Q, v * 20),
    'amp.loud': (v) => set(loud.gain, v * v * 2.8),
    ...Object.fromEntries([env1, env2].flatMap((env, i) => [
      [`env${i + 1}.attack`, (v) => env.set('attack', between(v, 0.001, 1.2))],
      [`env${i + 1}.decay`, (v) => env.set('decay', between(v, 0.03, 3))],
      [`env${i + 1}.hold`, (v) => env.set('hold', v)],
    ])),
    'echo.time': (v) => set(delay.delayTime, between(v, 0.04, 0.8)),
    'echo.more': (v) => { set(more.gain, v * 0.8); set(wet.gain, 0.25 + v * 0.6) },
    'drum.volume': (v) => set(drums.gain, v * v * 2),
    'main.volume': (v) => set(speaker.gain, v * v * 1.6),
  }

  // Drums, each made from a few nodes that clean up after themselves.
  const knob = (id) => song.knobs[id] ?? 0.5
  const fall = (at, volume, length, to = drums) => {
    const g = ctx.createGain()
    g.gain.setValueAtTime(volume, at)
    g.gain.exponentialRampToValueAtTime(0.0005, at + length)
    g.connect(to)
    return g
  }
  const beep = (at, type, from, to, sweep, volume, length) => {
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(from, at)
    if (to !== from) o.frequency.exponentialRampToValueAtTime(to, at + sweep)
    o.connect(fall(at, volume, length))
    o.start(at)
    o.stop(at + length)
  }
  const hiss = (at, type, hz, q, volume, length) => {
    const n = ctx.createBufferSource()
    n.buffer = buffer
    const f = filter(type, hz, q)
    n.connect(f).connect(fall(at, volume, length))
    n.start(at, Math.random())
    n.stop(at + length)
  }
  const hit = (track, at, volume = 1) => {
    const pitch = 2 ** ((knob('drum.tune') - 0.5) * 1.6)
    const long = 0.4 + knob('drum.decay') * 1.3
    const v = volume
    if (track === 0) {
      beep(at, 'sine', 170 * pitch, 46 * pitch, 0.09, v, 0.36 * long)
      hiss(at, 'lowpass', 3000, 0, v * 0.25, 0.012)
      duck.gain.setTargetAtTime(0.4, at, 0.004)
      duck.gain.setTargetAtTime(1, at + 0.05, 0.07)
    } else if (track === 1) {
      beep(at, 'triangle', 240 * pitch, 170 * pitch, 0.05, v * 0.5, 0.13 * long)
      hiss(at, 'highpass', 1700, 0, v * 0.42, 0.19 * long)
    } else if (track === 2) {
      for (const d of [0, 0.011, 0.023]) hiss(at + d, 'bandpass', 1500 * pitch, 3, v * 0.7, 0.02)
      hiss(at + 0.032, 'bandpass', 1500 * pitch, 2, v * 0.75, 0.17 * long)
    } else if (track === 3) hiss(at, 'highpass', 8200, 0, v * 0.26, 0.05 * long)
    else if (track === 4) hiss(at, 'highpass', 7200, 0, v * 0.24, 0.27 * long)
    else {
      // The counter bell, tuned to the key of the sequencer.
      const root = 1046.5 * 2 ** (song.key / 12)
      beep(at, 'sine', root, root, 0, v * 0.16, 0.9 * long)
      beep(at, 'sine', root * 2.0, root * 2.0, 0, v * 0.08, 0.5 * long)
    }
  }

  // Everything runs on one clock of sixteenths, planned a little ahead on the
  // time of the sound card.
  let timer
  let next = 0
  let tick = 0
  let band = false
  const played = []
  const playStep = (index, at, length) => {
    const step = song.steps[index]
    if (!step.gate || Math.random() > CHANCES[step.chance]) {
      gate.offset.setValueAtTime(0, at)
      return false
    }
    const pitch = (song.semis(step.height) + (song.key > 6 ? song.key - 12 : song.key)) / 12
    const tied = step.length === 3
    // After a tied step the note slides instead of jumping.
    if (song.steps[(index + 7) % 8].length === 3 && song.steps[(index + 7) % 8].gate) note.offset.setTargetAtTime(pitch, at, 0.035)
    else note.offset.setValueAtTime(pitch, at)
    const part = length / step.ratchet
    for (let i = 0; i < step.ratchet; i++) {
      gate.offset.setValueAtTime(1, at + i * part)
      if (!tied || i < step.ratchet - 1) gate.offset.setValueAtTime(0, at + (i + Math.min(0.8, LENGTHS[step.length])) * part)
    }
    return true
  }
  const plan = () => {
    if (next < ctx.currentTime) next = ctx.currentTime + 0.04
    while (next < ctx.currentTime + 0.12) {
      const sixteenth = 60 / between(knob('seq.tempo'), 60, 190) / 4
      const at = next + (tick % 2 ? sixteenth * knob('seq.swing') * 0.6 : 0)
      const every = song.speed[1]
      const event = { at, tick, step: Math.floor(tick / every) % 8, on: false, kick: false }
      if (tick % every === 0) event.on = playStep(event.step, at, sixteenth * every)
      else event.on = played.at(-1)?.on ?? false
      if (band) {
        song.drums.forEach((row, track) => {
          const times = row[tick % 16]
          for (let i = 0; i < times; i++) hit(track, at + (i * sixteenth) / times, i ? 0.7 : tick % 4 ? 0.8 : 1)
        })
        event.kick = song.drums[0][tick % 16] > 0
      }
      played.push(event)
      if (played.length > 24) played.shift()
      next += sixteenth
      tick++
    }
  }

  return {
    wave: new Uint8Array(512),
    plug: (from, to) => outs[from].connect(ins[to]),
    unplug: (from, to) => outs[from].disconnect(ins[to]),
    turn: (name, value) => knobs[name]?.(value),
    // The drums join in once somebody has opened the drum machine.
    band: () => (band = true),
    hit: (track) => hit(track, ctx.currentTime + 0.005),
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
    outside(v) {
      if (Math.abs(v - far) < 0.01 && (v || !far)) return
      far = v
      set(wall.frequency, between(1 - v, 420, 20000))
    },
    level: (name) => ({ env1, env2 })[name].level(),
    now: () => played.findLast?.((p) => p.at <= ctx.currentTime),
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
