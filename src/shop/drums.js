import * as THREE from 'three'
import { DRUMS } from './song'
import { createCase, createKnobs, createPad, createPicture, INK, inside, LABEL, mesh, nearest, TITLE } from './gear'

const W = 0.52
const H = 0.4
const TOP = H / 2
const LCD = { x: -0.108, y: TOP - 0.094, w: 0.28, h: 0.112 }
const PAINTS = ['red', 'ochre', 'terra', 'leaf', 'sage', 'blue']
const COLOURS = ['#f2503e', '#f6b63c', '#ee8559', '#5fce72', '#9fe0b4', '#6f9cf5']

// The tempo knob has the id of the one on the synth: there is one clock.
const knobs = [['seq', 'tempo', 0.48], ['drum', 'tune', 0.5], ['drum', 'decay', 0.45], ['drum', 'volume', 0.62]].map(([part, name, value], i) => ({ id: `${part}.${name}`, name, value, x: 0.11 + (i % 2) * 0.085, y: TOP - 0.06 - Math.floor(i / 2) * 0.063 }))

// Six drums on big pads, sixteen steps for the drum you picked, and a screen
// with the whole pattern.
export function createDrums(place, paint, song, deck, calm) {
  const front = createPicture(W, H, 2000)
  const unit = createCase({ w: W, h: H, tilt: 0.62, margin: 0.085, drop: 0.052, ...place }, paint, front.texture)
  const { face } = unit
  const dials = createKnobs(knobs, face, paint, song, 0.74)
  const pads = DRUMS.map((_, i) => ({ ...createPad(face, 0.07, 0.056, (i - 2.5) * 0.0815, TOP - 0.194, paint(PAINTS[i]), 0.014), i }))
  const stepAt = (i) => [((i % 8) - 3.5) * 0.0615 + (i % 8 > 3 ? 0.004 : -0.004), TOP - (i < 8 ? 0.287 : 0.337)]
  const steps = Array.from({ length: 16 }, (_, i) => ({ ...createPad(face, 0.052, 0.036, ...stepAt(i), paint('cream')), i }))
  const roll = createPad(face, 0.052, 0.02, stepAt(7)[0], TOP - 0.3765, paint('cream'), 0.007)
  front.draw((c, X, Y, k) => {
    c.fillStyle = '#ffe9c6'
    c.fillRect(0, 0, W * k, H * k)
    c.fillStyle = '#3a6fd6'
    c.fillRect(0, 0, W * k, 0.028 * k)
    c.fillStyle = '#fffaf1'
    c.font = TITLE(0.016 * k)
    c.fillText('DRUM COMPUTER', X(0), 0.0152 * k)
    dials.print(c, X, Y, k)
    c.fillStyle = INK
    c.font = LABEL(0.0118 * k)
    DRUMS.forEach((name, i) => c.fillText(name, X(pads[i].x), Y(TOP - 0.232)))
    c.font = LABEL(0.0108 * k)
    steps.forEach((s, i) => c.fillText(i % 4 ? '·' : i / 4 + 1, X(s.x), Y(s.y + 0.0245)))
    c.textAlign = 'right'
    c.fillText('roll: tap a step for 2, 3 or 4 hits', X(roll.x - 0.034), Y(roll.y))
    c.textAlign = 'center'
  })
  const lcd = createPicture(LCD.w, LCD.h, 1024)
  mesh(new THREE.BoxGeometry(LCD.w + 0.01, LCD.h + 0.01, 0.004), paint('iron'), face, LCD.x, LCD.y, 0.001)
  mesh(new THREE.PlaneGeometry(LCD.w, LCD.h), new THREE.MeshBasicMaterial({ map: lcd.texture }), face, LCD.x, LCD.y, 0.0034)
  const ring = mesh(new THREE.PlaneGeometry(0.078, 0.064), paint('rubber'), face, 0, pads[0].y, 0.0015)

  const GRID = { x: 0.046, y: 0.021, w: LCD.w - 0.052, h: LCD.h - 0.026 }
  const cell = { w: GRID.w / 16, h: GRID.h / 6 }
  let hand = null
  let rolling = false
  let drawn = ''

  const redraw = (step) => lcd.draw((c, X, Y, k) => {
    c.fillStyle = '#15153a'
    c.fillRect(0, 0, LCD.w * k, LCD.h * k)
    c.fillStyle = '#8dffc9'
    c.font = TITLE(0.0112 * k)
    c.textAlign = 'left'
    c.fillText(song.beatName, 0.006 * k, 0.0115 * k)
    DRUMS.forEach((name, t) => {
      const y = (GRID.y + t * cell.h) * k
      c.fillStyle = t === song.track ? COLOURS[t] : '#8f90c4'
      c.font = LABEL(0.0098 * k)
      c.fillText(name, 0.006 * k, y + (cell.h * k) / 2)
      for (let i = 0; i < 16; i++) {
        const x = (GRID.x + i * cell.w) * k
        const times = song.drums[t][i]
        const w = (cell.w - 0.002) * k
        const h = (cell.h - 0.002) * k
        c.fillStyle = i === step ? '#4a4c98' : i % 8 < 4 ? '#2b2c62' : '#222350'
        c.fillRect(x, y, w, h)
        c.fillStyle = i === step && times ? '#fff6d8' : COLOURS[t]
        const gap = 0.0012 * k
        const part = (w - gap * (times - 1)) / (times || 1)
        for (let n = 0; n < times; n++) c.fillRect(x + n * (part + gap), y, part, h)
      }
    })
    c.textAlign = 'center'
  })

  const cellAt = (p) => {
    const i = Math.floor((p.x - LCD.x + LCD.w / 2 - GRID.x) / cell.w)
    const t = Math.floor((LCD.y + LCD.h / 2 - p.y - GRID.y) / cell.h)
    return i >= 0 && i < 16 && t >= 0 && t < 6 ? { i, t } : null
  }
  // The first step you touch decides whether you are adding or removing.
  const touch = (track, i) => {
    const was = song.drums[track][i]
    hand ??= { value: was ? 0 : 1, done: new Set() }
    if (hand.done.has(`${track}:${i}`)) return
    hand.done.add(`${track}:${i}`)
    song.setDrum(track, i, rolling ? (was % 4) + 1 : hand.value)
  }

  return {
    ...unit,
    down(ray, y) {
      const p = unit.locate(ray, 0.008)
      if (!p || Math.abs(p.x) > W / 2 || Math.abs(p.y) > H / 2) return false
      const n = nearest(knobs, p, 0.034)
      const [pad, step, at] = [inside(pads, p), inside(steps, p), cellAt(p)]
      if (n) hand = { knob: n, y, value: song.knobs[n.id] }
      else if (pad) {
        song.track = pad.i
        song.version++
        pad.down = 1
        deck.sound?.hit(pad.i)
        hand = { pad: true }
      } else if (inside([roll], p)) {
        rolling = !rolling
        roll.down = 1
        hand = { pad: true }
      } else if (step) {
        touch(song.track, step.i)
        step.down = 1
      } else if (at) touch(at.t, at.i)
      else return false
      return true
    },
    move(ray, y) {
      const p = unit.locate(ray, 0.008)
      if (hand?.knob) return deck.turn(hand.knob.id, hand.value + (hand.y - y) / 170)
      if (!p) return null
      const [step, at] = [inside(steps, p), cellAt(p)]
      if (hand?.done) {
        if (step) touch(song.track, step.i)
        else if (at) touch(at.t, at.i)
      }
      return step || at || inside(pads, p) || inside([roll], p) || nearest(knobs, p, 0.03)
    },
    up: () => (hand = null),
    leave: () => (hand = null),
    update(dt, time, now, open) {
      dials.update(calm ? 1 : 0.3)
      const at = now && deck.drumming ? now.tick % 16 : -1
      ring.position.x += (pads[song.track].x - ring.position.x) * (calm ? 1 : 0.35)
      for (const b of [...pads, ...steps, roll]) {
        b.down *= 0.82
        b.body.position.z = -0.007 * b.down
      }
      if (at >= 0) pads.forEach((b, t) => song.drums[t][at] && (b.down = Math.max(b.down, 0.75)))
      steps.forEach((b, i) => (b.body.material = song.drums[song.track][i] ? (i === at ? paint.lit : paint(PAINTS[song.track])) : paint(i === at ? 'steel' : 'cream')))
      roll.body.material = rolling ? paint('red') : paint('cream')
      const state = `${song.version}|${at}`
      if (state === drawn || (!open && drawn)) return
      drawn = state
      redraw(at)
    },
    where(id) {
      const [what, i] = id.split(':')
      const b = { step: steps, pad: pads, roll: [roll] }[what]?.[+i || 0] ?? knobs.find((k) => k.id === id)
      return b && face.localToWorld(new THREE.Vector3(b.x, b.y, 0.008))
    },
    destroy: () => [front, lcd].forEach((p) => p.texture.dispose()),
  }
}
