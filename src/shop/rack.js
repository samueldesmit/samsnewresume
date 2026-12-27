// The modules in the synth. Two rows of five; jacks are [name, x, row], with x
// from -1 (left) to 1 (right). Knob values run from 0 to 1.
export const RACK = [
  { id: 'seq', title: 'Steps', colour: '#f23d2b', knobs: [['tempo', 0.48], ['tune', 0.2]], outs: [['note', -0.5, 1], ['gate', 0.5, 1]] },
  { id: 'env1', title: 'Env 1', colour: '#7a5ac8', knobs: [['attack', 0.05], ['decay', 0.52]], hold: 0, ins: [['gate', -0.5, 1]], outs: [['out', 0.5, 1]] },
  { id: 'osc', title: 'Tone', colour: '#f6b63c', knobs: [['octave', 0.3], ['shape', 0.6]], ins: [['note', -0.5, 1]], outs: [['out', 0.5, 1]] },
  { id: 'lfo', title: 'Wobble', colour: '#46b3a3', knobs: [['speed', 0.35]], outs: [['out', 0, 1]] },
  { id: 'noise', title: 'Rain', colour: '#3a6fd6', knobs: [['colour', 0.5]], outs: [['out', 0, 1]] },
  { id: 'filter', title: 'Filter', colour: '#46b3a3', knobs: [['open', 0.36], ['bite', 0.45]], ins: [['in', -0.5, 0], ['mod', -0.5, 1]], outs: [['out', 0.5, 1]] },
  { id: 'env2', title: 'Env 2', colour: '#7a5ac8', knobs: [['attack', 0.12], ['decay', 0.45]], hold: 1, ins: [['gate', -0.5, 1]], outs: [['out', 0.5, 1]] },
  { id: 'amp', title: 'Amp', colour: '#f23d2b', knobs: [['loud', 0.6]], ins: [['in', -0.5, 0], ['level', -0.5, 1]], outs: [['out', 0.5, 1]] },
  { id: 'echo', title: 'Echo', colour: '#3a6fd6', knobs: [['time', 0.45], ['more', 0.45]], ins: [['in', -0.5, 1]], outs: [['out', 0.5, 1]] },
  { id: 'main', title: 'Speaker', colour: '#f6b63c', knobs: [['volume', 0.6]], ins: [['in', 0, 1]] },
]

// How the shopkeeper left it: everything is patched except the speaker.
export const START = [
  ['seq.note', 'osc.note'], ['seq.gate', 'env1.gate'], ['seq.gate', 'env2.gate'], ['env1.out', 'filter.mod'],
  ['osc.out', 'filter.in'], ['filter.out', 'amp.in'], ['env2.out', 'amp.level'],
]
export const BASIC = [...START, ['amp.out', 'main.in']]
export const FULL = [...START, ['lfo.out', 'filter.mod'], ['amp.out', 'echo.in'], ['echo.out', 'main.in']]
