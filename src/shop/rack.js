// The modules in the synth. Two rows of four; jacks are [name, x, row], with x
// from -1 (left) to 1 (right). Knob values run from 0 to 1.
export const RACK = [
  { id: 'seq', title: 'Steps', colour: '#f23d2b', knobs: [['tempo', 0.48], ['tune', 0.2]], outs: [['note', -0.5, 1], ['gate', 0.5, 1]] },
  { id: 'osc', title: 'Tone', colour: '#f6b63c', knobs: [['octave', 0.3], ['shape', 0.6]], ins: [['note', -0.5, 1]], outs: [['out', 0.5, 1]] },
  { id: 'lfo', title: 'Wobble', colour: '#46b3a3', knobs: [['speed', 0.35]], outs: [['out', 0, 1]] },
  { id: 'noise', title: 'Rain', colour: '#3a6fd6', knobs: [['colour', 0.5]], outs: [['out', 0, 1]] },
  { id: 'filter', title: 'Filter', colour: '#46b3a3', knobs: [['open', 0.5], ['bite', 0.45]], ins: [['in', -0.5, 0], ['mod', -0.5, 1]], outs: [['out', 0.5, 1]] },
  { id: 'amp', title: 'Amp', colour: '#f23d2b', knobs: [['snap', 0.55]], ins: [['in', -0.5, 0], ['gate', -0.5, 1]], outs: [['out', 0.5, 1]] },
  { id: 'echo', title: 'Echo', colour: '#3a6fd6', knobs: [['time', 0.45], ['more', 0.45]], ins: [['in', -0.5, 1]], outs: [['out', 0.5, 1]] },
  { id: 'main', title: 'Speaker', colour: '#f6b63c', knobs: [['volume', 0.6]], ins: [['in', 0, 1]] },
]

// How the shopkeeper left it: everything is patched except the speaker.
export const START = [['seq.note', 'osc.note'], ['seq.gate', 'amp.gate'], ['osc.out', 'filter.in'], ['filter.out', 'amp.in']]
export const BASIC = [...START, ['amp.out', 'main.in']]
export const FULL = [...START, ['lfo.out', 'filter.mod'], ['amp.out', 'echo.in'], ['echo.out', 'main.in']]
