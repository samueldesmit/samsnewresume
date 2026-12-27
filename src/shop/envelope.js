// An attack and decay envelope that runs on the audio thread, so it starts on
// any signal that rises: a gate, the wobble, or another envelope. With hold on
// it waits at the top for as long as the gate stays open.
const CODE = `
registerProcessor('attack-decay', class extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [['attack', 0.005], ['decay', 0.2], ['hold', 0]].map(([name, defaultValue]) => ({ name, defaultValue, minValue: 0, maxValue: 10, automationRate: 'k-rate' }))
  }
  constructor() {
    super()
    this.level = 0
    this.rising = false
    this.high = false
  }
  process([input], [output], { attack, decay, hold }) {
    const gate = input[0]
    const out = output[0]
    const up = 1 / (Math.max(attack[0], 0.001) * sampleRate)
    const down = Math.exp(-4.6 / (Math.max(decay[0], 0.01) * sampleRate))
    for (let i = 0; i < out.length; i++) {
      const g = gate ? gate[i] : 0
      if (!this.high && g > 0.5) this.high = this.rising = true
      else if (this.high && g < 0.4) this.high = false
      if (this.rising) {
        this.level += up
        if (this.level >= 1) { this.level = 1; this.rising = false }
      } else if (!(hold[0] > 0.5 && this.high)) this.level *= down
      out[i] = this.level
    }
    return true
  }
})`

const ready = new WeakMap()

export function createEnvelope(ctx) {
  const input = ctx.createGain()
  const output = ctx.createGain()
  const meter = ctx.createAnalyser()
  meter.fftSize = 32
  output.connect(meter)
  const values = { attack: 0.005, decay: 0.2, hold: 0 }
  const samples = new Float32Array(32)
  let node = null
  if (!ready.has(ctx)) {
    const url = URL.createObjectURL(new Blob([CODE], { type: 'text/javascript' }))
    ready.set(ctx, ctx.audioWorklet ? ctx.audioWorklet.addModule(url).finally(() => URL.revokeObjectURL(url)) : Promise.reject(new Error('no worklet')))
  }
  ready.get(ctx).then(
    () => {
      node = new AudioWorkletNode(ctx, 'attack-decay', { channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [1] })
      for (const [name, value] of Object.entries(values)) node.parameters.get(name).value = value
      input.connect(node).connect(output)
    },
    () => {
      // Very old browsers: a smoothed gate comes close enough.
      const smooth = ctx.createBiquadFilter()
      smooth.frequency.value = 12
      smooth.Q.value = -3
      input.connect(smooth).connect(output)
    },
  )
  return {
    input,
    output,
    set(name, value) {
      values[name] = value
      if (node) node.parameters.get(name).value = value
    },
    level() {
      meter.getFloatTimeDomainData(samples)
      return samples[31]
    },
  }
}
