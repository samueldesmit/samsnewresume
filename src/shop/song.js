// What is being played. The devices write here, the sound reads from here.
export const KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const SCALES = [
  ['Minor', [0, 2, 3, 5, 7, 8, 10]],
  ['Major', [0, 2, 4, 5, 7, 9, 11]],
  ['Dorian', [0, 2, 3, 5, 7, 9, 10]],
  ['Pentatonic', [0, 3, 5, 7, 10]],
  ['Blues', [0, 3, 5, 6, 7, 10]],
  ['Phrygian', [0, 1, 3, 5, 7, 8, 10]],
]
export const SPEEDS = [['1/4', 4], ['1/8', 2], ['1/16', 1]]
export const RANGE = 24
export const LENGTHS = [0.2, 0.5, 0.8, 1]
export const CHANCES = [1, 0.75, 0.5, 0.25]
export const DRUMS = ['Kick', 'Snare', 'Clap', 'Hat', 'Open', 'Ding']

const BEATS = [
  ['House', ['x...x...x...x...', '', '....x.......x...', 'x.x.x.x.x.x.x.2.', '..x...x...x...x.', '...........x....']],
  ['Boom bap', ['x......x..x.....', '....x.......x..x', '', 'x.x.x.x.x.x.x.x.', '..............x.', '']],
  ['Electro', ['x.....x...x..x..', '....x.......x...', '....x.......x...', 'xxxxxx2xxxxxxx3x', '', '..x..x......x...']],
  ['Half time', ['x.........x.....', '........x.......', '........x......2', 'x.x2x.x.x.3.x.x4', '......x.........', '']],
  ['Jungle', ['x.x.......xx....', '....x..x.x..x..x', '', 'x.x.x.x.x.x.x.x.', '......x.......x.', '...x............']],
]
const read = (rows) => rows.map((row) => Array.from({ length: 16 }, (_, i) => ({ '.': 0, x: 1 })[row[i] ?? '.'] ?? Number(row[i])))
const pick = (list, value) => list[Math.min(list.length - 1, Math.floor(value * list.length))]

export function createSong() {
  const song = {
    knobs: {},
    steps: Array.from({ length: 8 }, () => ({ height: 0, gate: true, ratchet: 1, length: 1, chance: 0 })),
    beat: 0,
    drums: read(BEATS[0][1]),
    track: 0,
    version: 0,
    get key() { return Math.min(11, Math.floor((song.knobs['seq.key'] ?? 0) * 12)) },
    get scale() { return pick(SCALES, song.knobs['seq.scale'] ?? 0) },
    get speed() { return pick(SPEEDS, song.knobs['seq.speed'] ?? 0.5) },
    get beatName() { return song.beat < 0 ? 'Your beat' : BEATS[song.beat][0] },
    // The nearest note that belongs to the scale, in semitones above the key.
    semis(height) {
      const wanted = height * RANGE
      let best = 0
      for (let octave = 0; octave <= RANGE; octave += 12) {
        for (const tone of song.scale[1]) {
          const n = octave + tone
          if (n <= RANGE && Math.abs(n - wanted) < Math.abs(best - wanted)) best = n
        }
      }
      return best
    },
    noteName: (height) => KEYS[(song.key + song.semis(height)) % 12],
    // A new melody: it wanders around the scale and comes home on step one.
    melody(value = Math.random()) {
      let seed = 11 + Math.round(value * 4000) * 7919
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
      for (let i = 0; i < 4; i++) random()
      let height = 0.25
      song.steps.forEach((step, i) => {
        height += (random() - 0.48) * 0.5
        if (height < 0 || height > 1) height = 0.2 + random() * 0.5
        step.height = i === 0 ? 0 : height
        step.gate = i === 0 || random() > 0.2
        step.ratchet = random() > 0.84 ? 2 + Math.floor(random() * 3) : 1
        step.length = Math.floor(random() * 3.4)
        step.chance = random() > 0.85 ? 2 : 0
      })
      song.version++
    },
    wipeMelody() {
      for (const step of song.steps) Object.assign(step, { height: 0, gate: false, ratchet: 1, length: 1, chance: 0 })
      song.version++
    },
    nextBeat() {
      song.beat = (song.beat + 1) % BEATS.length
      song.drums = read(BEATS[song.beat][1])
      song.version++
    },
    wipeBeat() {
      song.beat = -1
      song.drums = read(['', '', '', '', '', ''])
      song.version++
    },
    setDrum(track, step, value) {
      if (song.drums[track][step] === value) return
      song.drums[track][step] = value
      song.beat = -1
      song.version++
    },
  }
  return song
}
