// The modules in the synth. The top row is the path of the sound, from left to
// right; the bottom row makes the control voltages that move it.
// Knobs are [name, value, label, small]; jacks are [name, x, row, label], with
// x from -1 (left) to 1 (right).
const SOUND = '#f23d2b'
const CONTROL = '#3a6fd6'
export const RACK = [
  { id: 'osc', title: 'VCO', colour: SOUND, knobs: [['octave', 0.3, 'octave'], ['shape', 0.6, 'wave'], ['fm', 0.35, 'fm amount', true]], ins: [['fm', -0.5, 0, 'fm'], ['note', -0.5, 1, 'v/oct']], outs: [['out', 0.5, 1, 'out']] },
  { id: 'filter', title: 'VCF', colour: SOUND, knobs: [['open', 0.34, 'cutoff'], ['bite', 0.45, 'reso'], ['depth', 0.68, 'cv amount', true]], ins: [['in', -0.5, 0, 'in'], ['mod', -0.5, 1, 'cv']], outs: [['out', 0.5, 1, 'out']] },
  { id: 'amp', title: 'VCA', colour: SOUND, knobs: [['loud', 0.6, 'level']], ins: [['in', -0.5, 0, 'in'], ['level', -0.5, 1, 'cv']], outs: [['out', 0.5, 1, 'out']] },
  { id: 'echo', title: 'Delay', colour: SOUND, knobs: [['time', 0.45, 'time'], ['more', 0.45, 'feedback']], ins: [['in', -0.5, 1, 'in']], outs: [['out', 0.5, 1, 'out']] },
  { id: 'main', title: 'Output', colour: SOUND, knobs: [['volume', 0.6, 'volume']], ins: [['in', 0, 1, 'in']] },
  { id: 'seq', title: 'Seq', colour: CONTROL, knobs: [['tempo', 0.48, 'tempo'], ['tune', 0.2, 'melody']], outs: [['note', -0.5, 1, 'cv'], ['gate', 0.5, 1, 'gate']] },
  { id: 'env1', title: 'Env 1', colour: CONTROL, knobs: [['attack', 0.05, 'attack'], ['decay', 0.52, 'decay']], hold: 0, ins: [['gate', -0.5, 1, 'gate']], outs: [['out', 0.5, 1, 'out']] },
  { id: 'env2', title: 'Env 2', colour: CONTROL, knobs: [['attack', 0.12, 'attack'], ['decay', 0.45, 'decay']], hold: 1, ins: [['gate', -0.5, 1, 'gate']], outs: [['out', 0.5, 1, 'out']] },
  { id: 'lfo', title: 'LFO', colour: CONTROL, knobs: [['speed', 0.35, 'rate']], outs: [['out', 0, 1, 'out']] },
  { id: 'noise', title: 'Noise', colour: SOUND, knobs: [['colour', 0.5, 'colour']], outs: [['out', 0, 1, 'out']] },
]

// The colour of a cable says what runs through it: sound, pitch, a gate, or a
// slow voltage from an envelope or the LFO.
export const cableColour = (from) => ({ 'seq.note': 'blue', 'seq.gate': 'ochre', 'env1.out': 'leaf', 'env2.out': 'leaf', 'lfo.out': 'cream' })[from] ?? 'red'

// VCO into VCF into VCA. The gate opens both envelopes: one for the VCF, one
// for the VCA. Only the last cable, to the output, is left for you.
export const START = [
  ['osc.out', 'filter.in'], ['filter.out', 'amp.in'], ['seq.note', 'osc.note'],
  ['seq.gate', 'env1.gate'], ['seq.gate', 'env2.gate'], ['env1.out', 'filter.mod'], ['env2.out', 'amp.level'],
]
export const BASIC = [...START, ['amp.out', 'main.in']]
// Nothing moves the pitch here: vibrato is only there if you patch it yourself.
export const FULL = [...START, ['amp.out', 'echo.in'], ['echo.out', 'main.in']]
