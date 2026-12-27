import * as THREE from 'three'
import { CHANCES, KEYS, LENGTHS, RANGE, SCALES, SPEEDS } from './song'
import { clamp, createCase, createKnobs, createPad, createPicture, INK, inside, LABEL, mesh, nearest, TITLE } from './gear'

const W = 0.42
const H = 0.352
const TOP = H / 2
const COL = 0.0455
const colX = (i) => -0.143 + i * COL
const TRAVEL = { top: TOP - 0.142, bottom: TOP - 0.218 }
const GATE_Y = TOP - 0.24
const GRID = { top: TOP - 0.258, row: 0.0275 }
const ROWS = ['ratchet', 'length', 'chance']
const COLOURS = ['#ffd23c', '#59d6c0', '#7fb0ff']

const knobs = [['key', 0.8, KEYS.length], ['scale', 0.05, SCALES.length], ['speed', 0.5, SPEEDS.length], ['swing', 0.1, 0]].map(([name, value, stops], i) => ({ id: `seq.${name}`, name, value, stops, x: 0.008 + i * 0.056, y: TOP - 0.058 }))

// Eight steps. A fader picks the note and always lands on one that fits the
// scale; below it a gate, and a glass field for ratchet, length and chance.
export function createSequencer(place, paint, song, deck, calm) {
  const front = createPicture(W, H, 1800)
  const unit = createCase({ w: W, h: H, tilt: 0.62, margin: 0.075, drop: 0.045, ...place }, paint, front.texture)
  const { face } = unit
  const dials = createKnobs(knobs, face, paint, song, 0.62)
  front.draw((c, X, Y, k) => {
    c.fillStyle = '#fff3dc'
    c.fillRect(0, 0, W * k, H * k)
    c.fillStyle = '#f23d2b'
    c.fillRect(0, 0, W * k, 0.024 * k)
    c.fillStyle = '#fffaf1'
    c.font = TITLE(0.0135 * k)
    c.fillText('SEQUENCER', X(0), 0.013 * k)
    dials.print(c, X, Y, k)
    c.strokeStyle = INK
    c.lineCap = 'round'
    for (let i = 0; i < 8; i++) {
      c.lineWidth = 0.0055 * k
      c.beginPath()
      c.moveTo(X(colX(i)), Y(TRAVEL.top))
      c.lineTo(X(colX(i)), Y(TRAVEL.bottom))
      c.stroke()
      c.lineWidth = 0.0008 * k
      for (let t = 0; t <= 8; t++) {
        const y = Y(TRAVEL.bottom + ((TRAVEL.top - TRAVEL.bottom) * t) / 8)
        c.beginPath()
        c.moveTo(X(colX(i) - 0.016), y)
        c.lineTo(X(colX(i) - 0.009), y)
        c.stroke()
      }
    }
    c.fillStyle = INK
    c.font = LABEL(0.0088 * k)
    c.fillText('note', X(-0.189), Y((TRAVEL.top + TRAVEL.bottom) / 2))
    c.fillText('gate', X(-0.189), Y(GATE_Y))
    ROWS.forEach((name, r) => c.fillText(name, X(-0.189), Y(GRID.top - (r + 0.5) * GRID.row)))
  })

  // Screens: the key, the note names, and the glass field.
  const screen = (w, h, pixels, x, y) => {
    const picture = createPicture(w, h, pixels)
    mesh(new THREE.BoxGeometry(w + 0.006, h + 0.006, 0.003), paint('iron'), face, x, y, 0.001)
    mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: picture.texture }), face, x, y, 0.0028)
    return picture
  }
  const wide = COL * 8
  const middle = colX(3.5)
  const sign = screen(0.15, 0.052, 512, -0.112, TOP - 0.058)
  const names = screen(wide, 0.019, 1024, middle, TOP - 0.119)
  const field = screen(wide, GRID.row * 3, 1400, middle, GRID.top - GRID.row * 1.5)

  const capShape = new THREE.BoxGeometry(0.026, 0.013, 0.014)
  const caps = song.steps.map((_, i) => {
    const cap = mesh(capShape, paint('red'), face, colX(i), 0, 0.009)
    mesh(new THREE.BoxGeometry(0.026, 0.002, 0.001), paint('cream'), cap, 0, 0, 0.0072)
    return cap
  })
  const gates = song.steps.map((_, i) => ({ ...createPad(face, 0.036, 0.021, colX(i), GATE_Y, paint('cream')), i }))

  let hand = null
  let drawn = ''
  const heightOf = (step) => song.semis(step.height) / RANGE
  const change = (f) => { f(); song.version++ }
  const slide = (p) => {
    const i = clamp(Math.round((p.x - colX(0)) / COL), 0, 7)
    // Sideways you draw a whole melody in one go.
    change(() => (song.steps[i].height = clamp((p.y - TRAVEL.bottom) / (TRAVEL.top - TRAVEL.bottom))))
  }
  const cellAt = (p) => {
    const i = Math.floor((p.x - (middle - wide / 2)) / COL)
    const r = Math.floor((GRID.top - p.y) / GRID.row)
    return i >= 0 && i < 8 && r >= 0 && r < 3 ? { i, r } : null
  }

  const redraw = (now) => {
    sign.draw((c, X, Y, k) => {
      c.fillStyle = '#12304a'
      c.fillRect(0, 0, 0.15 * k, 0.052 * k)
      c.fillStyle = '#8dffc9'
      c.font = TITLE(0.0185 * k)
      c.fillText(`${KEYS[song.key]} ${song.scale[0]}`, X(0), Y(0.009), 0.138 * k)
      c.font = LABEL(0.0105 * k)
      c.fillText(`${song.speed[0]} notes`, X(0), Y(-0.0135))
    })
    names.draw((c, X, Y, k) => {
      c.fillStyle = '#12304a'
      c.fillRect(0, 0, wide * k, 0.019 * k)
      c.font = TITLE(0.0118 * k)
      song.steps.forEach((step, i) => {
        c.fillStyle = now?.step === i && now.on ? '#ffd23c' : step.gate ? '#8dffc9' : '#3d6f80'
        c.fillText(song.noteName(step.height), X((i - 3.5) * COL), Y(-0.0005))
      })
    })
    field.draw((c, X, Y, k) => {
      c.fillStyle = '#15153a'
      c.fillRect(0, 0, wide * k, GRID.row * 3 * k)
      song.steps.forEach((step, i) => {
        const x = X((i - 4) * COL + 0.0025)
        const w = (COL - 0.005) * k
        const h = (GRID.row - 0.005) * k
        ROWS.forEach((_, r) => {
          const y = (r * GRID.row + 0.0025) * k
          c.globalAlpha = step.gate ? 1 : 0.35
          c.fillStyle = now?.step === i ? '#3a3c86' : '#262759'
          c.fillRect(x, y, w, h)
          c.fillStyle = COLOURS[r]
          if (r === 0) {
            const gap = 0.0022 * k
            const bar = (w * 0.8 - gap * (step.ratchet - 1)) / step.ratchet
            for (let n = 0; n < step.ratchet; n++) c.fillRect(x + w * 0.1 + n * (bar + gap), y + h * 0.22, bar, h * 0.56)
          } else if (r === 1) {
            const long = step.length === 3 ? w : w * 0.8 * LENGTHS[step.length]
            c.fillRect(step.length === 3 ? x : x + w * 0.1, y + h * 0.36, long + (step.length === 3 ? 0.005 * k : 0), h * 0.28)
          } else {
            c.font = LABEL(0.0118 * k)
            c.fillText(`${CHANCES[step.chance] * 100}%`, x + w / 2, y + h * 0.54)
          }
        })
        c.globalAlpha = 1
      })
    })
  }

  return {
    ...unit,
    down(ray, y) {
      const p = unit.locate(ray, 0.006)
      if (!p || Math.abs(p.x) > W / 2 || Math.abs(p.y) > H / 2) return false
      const n = nearest(knobs, p, 0.027)
      const gate = inside(gates, p)
      const cell = cellAt(p)
      if (n) hand = { knob: n, y, value: song.knobs[n.id] }
      else if (gate) {
        const on = !song.steps[gate.i].gate
        change(() => (song.steps[gate.i].gate = on))
        gate.down = 1
        hand = { gate: on }
      } else if (cell) {
        const step = song.steps[cell.i]
        change(() => {
          if (cell.r === 0) step.ratchet = (step.ratchet % 4) + 1
          else if (cell.r === 1) step.length = (step.length + 1) % 4
          else step.chance = (step.chance + 1) % 4
          step.gate = true
        })
        hand = {}
      } else if (p.x > colX(-0.5) && p.y < TRAVEL.top + 0.012 && p.y > TRAVEL.bottom - 0.01) {
        hand = { slide: true }
        slide(p)
      } else return false
      return true
    },
    move(ray, y) {
      const p = unit.locate(ray, 0.006)
      if (hand?.knob) return deck.turn(hand.knob.id, hand.value + (hand.y - y) / 170)
      if (!p) return null
      if (hand?.slide) return slide(p)
      const gate = inside(gates, p)
      if (hand?.gate !== undefined && gate && song.steps[gate.i].gate !== hand.gate) {
        change(() => (song.steps[gate.i].gate = hand.gate))
        gate.down = 1
      }
      return gate || cellAt(p) || nearest(knobs, p, 0.024) || (p.x > colX(-0.5) && p.x < colX(7.5) && p.y < TRAVEL.top + 0.01 && p.y > TRAVEL.bottom - 0.008)
    },
    up: () => (hand = null),
    leave: () => (hand = null),
    update(dt, time, now, open) {
      const speed = calm ? 1 : 0.3
      dials.update(speed)
      song.steps.forEach((step, i) => {
        const y = TRAVEL.bottom + heightOf(step) * (TRAVEL.top - TRAVEL.bottom)
        caps[i].position.y += (y - caps[i].position.y) * speed
        caps[i].material = now?.step === i && now.on ? paint.lit : paint(step.gate ? 'red' : 'stone')
        gates[i].down *= 0.8
        gates[i].body.position.z = -0.006 * gates[i].down
        gates[i].body.material = step.gate ? (now?.step === i && now.on ? paint.lit : paint('red')) : paint('cream')
      })
      const state = `${song.version}|${now?.step}|${now?.on}|${song.key}|${song.scale[0]}|${song.speed[0]}`
      if (state === drawn || (!open && drawn)) return
      drawn = state
      redraw(now)
    },
    where(id) {
      const [what, i] = id.split(':')
      const at = { fader: [colX(+i), TRAVEL.bottom], high: [colX(+i), TRAVEL.top], gate: [colX(+i), GATE_Y], ratchet: [colX(+i), GRID.top - GRID.row / 2] }[what]
      const n = at ? null : knobs.find((k) => k.id === id)
      return (at || n) && face.localToWorld(new THREE.Vector3(at?.[0] ?? n.x, at?.[1] ?? n.y, 0.006))
    },
    destroy: () => [front, sign, names, field].forEach((p) => p.texture.dispose()),
  }
}
