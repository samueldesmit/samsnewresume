import * as THREE from 'three'
import { BASIC, cableColour, FULL, RACK, START } from './rack'
import { clamp, createCase, createKnobs, createPad, createPicture, INK, inside, LABEL, mesh, nearest, TITLE } from './gear'

const W = 0.8
const H = 0.52
const CELL = { w: W / 5, h: H / 2 }
const HALF = Math.PI / 2

// Where every knob and jack sits.
const knobs = []
const jacks = []
RACK.forEach((m, i) => {
  const cx = ((i % 5) - 2) * CELL.w
  const top = (i < 5 ? 1 : 0) * CELL.h
  m.at = { x: cx, y: top }
  const wide = m.id === 'main'
  m.knobs.forEach(([name, value, label, small], k) => {
    const x = cx + (wide ? -0.044 : m.knobs.length > 1 && !small ? (k - 0.5) * 0.076 : 0)
    // A small knob sits across from the upper jack and sets how much it does.
    if (small) knobs.push({ id: `${m.id}.${name}`, name: label, small, x: cx + 0.038, y: top - 0.158, value })
    else knobs.push({ id: `${m.id}.${name}`, name: label, x, y: top - 0.09, value, stops: name === 'octave' ? 5 : 0 })
  })
  for (const kind of ['in', 'out']) {
    for (const [name, x, row, label] of m[`${kind}s`] ?? []) jacks.push({ id: `${m.id}.${name}`, name, label, kind, x: cx + x * 0.076, y: top - (row ? 0.215 : 0.155) })
  }
})
const jackOf = (id) => jacks.find((j) => j.id === id)

// The printed front: colours, names, and a dark label for every output.
const print = (sets) => (c, X, Y, k) => {
  c.fillStyle = '#fff3dc'
  c.fillRect(0, 0, W * k, H * k)
  for (const m of RACK) {
    const left = X(m.at.x - CELL.w / 2)
    const top = Y(m.at.y)
    c.fillStyle = m.colour
    c.fillRect(left, top, CELL.w * k, 0.036 * k)
    c.fillStyle = m.colour === '#f6b63c' ? INK : '#fffaf1'
    c.font = TITLE(0.0185 * k)
    c.fillText(m.title.toUpperCase(), X(m.at.x), top + 0.0195 * k)
    c.strokeStyle = INK
    c.lineWidth = 0.0022 * k
    c.strokeRect(left, top, CELL.w * k, CELL.h * k)
  }
  sets.forEach((dials) => dials.print(c, X, Y, k))
  c.font = LABEL(0.0115 * k)
  c.fillStyle = INK
  for (const m of RACK) if (m.hold !== undefined) c.fillText('hold', X(m.at.x - 0.034), Y(m.at.y - 0.158))
  c.font = LABEL(0.0125 * k)
  for (const j of jacks) {
    const y = Y(j.y - 0.0275)
    if (j.kind === 'out') {
      c.fillStyle = INK
      c.beginPath()
      c.roundRect(X(j.x) - 0.022 * k, y - 0.0085 * k, 0.044 * k, 0.0165 * k, 0.004 * k)
      c.fill()
    }
    c.fillStyle = j.kind === 'out' ? '#fffaf1' : INK
    c.fillText(j.label, X(j.x), y)
  }
}

export function createSynth(place, paint, song, deck, calm) {
  const front = createPicture(W, H, 2560)
  const unit = createCase({ w: W, h: H, tilt: 0.36, ...place }, paint, front.texture)
  const { face } = unit
  const sets = [createKnobs(knobs.filter((n) => !n.small), face, paint, song), createKnobs(knobs.filter((n) => n.small), face, paint, song, 0.6)]
  front.draw(print(sets))
  const nut = new THREE.TorusGeometry(0.0125, 0.0036, 10, 28)
  const hole = new THREE.CircleGeometry(0.0115, 24)
  const halo = new THREE.RingGeometry(0.0175, 0.022, 32)
  const dark = new THREE.MeshBasicMaterial({ color: '#15153a' })
  for (const j of jacks) {
    mesh(nut, paint('steel'), face, j.x, j.y, 0.003)
    mesh(hole, dark, face, j.x, j.y, 0.002)
    j.halo = mesh(halo, new THREE.MeshBasicMaterial({ color: '#f23d2b', transparent: true, opacity: 0, depthWrite: false }), face, j.x, j.y, 0.0025)
  }

  // Lights: the eight steps, the wobble, and a scope on the speaker.
  const lamp = (x, y) => mesh(new THREE.SphereGeometry(0.0048, 14, 10), new THREE.MeshBasicMaterial({ color: '#8c3b46' }), face, x, y, 0.003)
  const seq = RACK.find((m) => m.id === 'seq').at
  const lights = Array.from({ length: 8 }, (_, i) => lamp(seq.x + (i - 3.5) * 0.0172, seq.y - 0.158))
  const screen = document.createElement('canvas')
  screen.width = 256
  screen.height = 176
  const pen = screen.getContext('2d')
  const picture = new THREE.CanvasTexture(screen)
  picture.colorSpace = THREE.SRGBColorSpace
  const main = RACK.find((m) => m.id === 'main').at
  mesh(new THREE.BoxGeometry(0.076, 0.068, 0.006), paint('iron'), face, main.x + 0.036, main.y - 0.09, 0.002)
  mesh(new THREE.PlaneGeometry(0.068, 0.06), new THREE.MeshBasicMaterial({ map: picture }), face, main.x + 0.036, main.y - 0.09, 0.0056)

  // Envelopes: a hold button and a light that follows the level.
  const envelopes = RACK.filter((m) => m.hold !== undefined).map((m) => {
    song.knobs[`${m.id}.hold`] ??= m.hold
    return { id: m.id, light: lamp(m.at.x + 0.042, m.at.y - 0.158), ...createPad(face, 0.03, 0.017, m.at.x + 0.004, m.at.y - 0.158, paint('cream'), 0.007) }
  })
  const [dim, bright] = [new THREE.Color('#4b3a7c'), new THREE.Color('#ffd23c')]

  // Cables
  const cables = []
  const plugShape = new THREE.CylinderGeometry(0.0085, 0.0085, 0.03, 16).rotateX(HALF).translate(0, 0, 0.017)
  const tip = new THREE.Vector3()
  const makeCable = (from, to) => {
    const material = paint(cableColour(from?.id))
    const cable = { from, to, end: new THREE.Vector3(), sag: 0, speed: 0, moving: true, line: mesh(new THREE.BufferGeometry(), material, face), plugs: [0, 1].map(() => mesh(plugShape, material, face)) }
    cables.push(cable)
    return cable
  }
  const removeCable = (cable) => {
    cables.splice(cables.indexOf(cable), 1)
    cable.line.geometry.dispose()
    face.remove(cable.line, ...cable.plugs)
  }
  const drawCable = (cable, dt) => {
    const a = cable.from ? tip.set(cable.from.x, cable.from.y, 0).clone() : cable.end.clone()
    const b = cable.to ? tip.set(cable.to.x, cable.to.y, 0).clone() : cable.end.clone()
    // The cable drops and swings out, like a real one.
    const rest = 0.05 + a.distanceTo(b) * 0.15
    cable.speed += ((rest - cable.sag) * 130 - cable.speed * 11) * dt
    cable.sag = calm ? rest : cable.sag + cable.speed * dt
    if (cable.from && cable.to && Math.abs(cable.speed) < 0.002 && Math.abs(rest - cable.sag) < 0.0005) cable.moving = false
    cable.plugs[0].position.copy(a)
    cable.plugs[1].position.copy(b)
    const out = (p, z) => new THREE.Vector3(p.x, p.y, p.z + z)
    const middle = a.clone().lerp(b, 0.5)
    middle.y -= cable.sag
    middle.z += 0.062
    const curve = new THREE.CatmullRomCurve3([out(a, 0.03), out(a, 0.046), middle, out(b, 0.046), out(b, 0.03)], false, 'centripetal')
    cable.line.geometry.dispose()
    cable.line.geometry = new THREE.TubeGeometry(curve, 32, 0.0046, 8)
  }

  let hand = null
  let hover = null
  const listeners = new Set()
  const live = () => {
    // Is there a way from anything that makes sound to the speaker?
    const seen = new Set()
    const reach = (module) => {
      if (['osc', 'noise'].includes(module)) return true
      if (seen.has(module)) return false
      seen.add(module)
      return cables.some((k) => k.from && k.to?.id.startsWith(`${module}.`) && k.to.name === 'in' && reach(k.from.id.split('.')[0]))
    }
    return reach('main')
  }
  const tell = () => listeners.forEach((f) => f(live()))

  const plug = (cable) => {
    for (const part of [cable.line, ...cable.plugs]) part.material = paint(cableColour(cable.from.id))
    if (cables.some((k) => k !== cable && k.from === cable.from && k.to === cable.to)) return removeCable(cable)
    cable.speed += 0.5
    cable.moving = true
    deck.sound?.plug(cable.from.id, cable.to.id)
  }
  const unplug = (cable) => deck.sound?.unplug(cable.from.id, cable.to.id)
  const patch = (list) => {
    while (cables.length) {
      if (cables[0].from && cables[0].to) unplug(cables[0])
      removeCable(cables[0])
    }
    hand = null
    for (const [from, to] of list) plug(makeCable(jackOf(from), jackOf(to)))
    tell()
  }

  const fits = (j) => hand?.cable && j.kind === (hand.cable.from ? 'in' : 'out')
  patch(START)

  return {
    ...unit,
    live,
    listen(f) {
      listeners.add(f)
      f(live())
      return () => listeners.delete(f)
    },
    // Plug everything into a new sound engine.
    wire: () => cables.forEach((k) => k.from && k.to && deck.sound.plug(k.from.id, k.to.id)),
    leave() {
      if (hand?.cable) removeCable(hand.cable)
      hand = hover = null
      jacks.forEach((j) => (j.halo.material.opacity = 0))
    },
    // Used when you open the sequencer while nothing reaches the speaker.
    ensure: () => live() || patch(BASIC),
    fill: () => patch(FULL),
    clear: () => patch([]),
    down(ray, y) {
      const p = unit.locate(ray, 0.015)
      if (!p) return false
      const j = nearest(jacks, p, 0.034)
      const button = inside(envelopes, p)
      if (button) {
        button.down = 1
        deck.turn(`${button.id}.hold`, song.knobs[`${button.id}.hold`] ? 0 : 1)
        hand = {}
        return true
      }
      const n = nearest(knobs, p, 0.034)
      if (n && (!j || Math.hypot(n.x - p.x, n.y - p.y) < Math.hypot(j.x - p.x, j.y - p.y))) {
        hand = { knob: n, y, value: song.knobs[n.id] }
        return true
      }
      if (!j) return false
      // A plugged input comes loose; anything else starts a new cable.
      const old = j.kind === 'in' && cables.findLast((k) => k.to === j)
      if (old) {
        unplug(old)
        old.to = null
        hand = { cable: old }
      } else hand = { cable: makeCable(j.kind === 'out' ? j : null, j.kind === 'in' ? j : null) }
      hand.cable.moving = true
      hand.cable.end.set(p.x, p.y, 0.03)
      tell()
      return true
    },
    move(ray, y) {
      const p = unit.locate(ray, hand?.cable ? 0.03 : 0.015)
      if (hand?.knob) return deck.turn(hand.knob.id, hand.value + (hand.y - y) / 170)
      if (!p) return
      hover = nearest(jacks, p, 0.034)
      if (hand?.cable) {
        if (hover && !fits(hover)) hover = null
        hand.cable.end.set(clamp(p.x, -0.6, 0.6), clamp(p.y, -0.5, 0.5), 0.03)
      }
      return hover || inside(envelopes, p) || nearest(knobs, p, 0.03)
    },
    up() {
      if (hand?.cable) {
        const { cable } = hand
        if (hover && fits(hover)) {
          cable[cable.from ? 'to' : 'from'] = hover
          plug(cable)
        } else removeCable(cable)
        tell()
      }
      hand = null
    },
    update(dt, time, now, open) {
      sets.forEach((dials) => dials.update(calm ? 1 : 0.3))
      for (const cable of [...cables]) if (cable.moving) drawCable(cable, Math.min(dt, 0.02))
      lights.forEach((l, i) => l.material.color.set(now?.step === i ? (now.on ? '#ffd23c' : '#e2574a') : '#8c3b46'))
      for (const e of envelopes) {
        e.down *= 0.82
        e.body.position.z = -0.004 * e.down
        e.body.material = paint(song.knobs[`${e.id}.hold`] ? 'red' : 'cream')
        e.light.material.color.lerpColors(dim, bright, now ? clamp(deck.sound.level(e.id)) : 0)
      }
      if (!open) return
      for (const j of jacks) {
        const want = hover === j ? 1 : fits(j) ? 0.35 + 0.25 * Math.sin(time * 6) : 0
        j.halo.material.opacity += (want - j.halo.material.opacity) * 0.25
      }
      pen.fillStyle = '#12304a'
      pen.fillRect(0, 0, 256, 176)
      pen.strokeStyle = '#1f4d66'
      pen.lineWidth = 2
      pen.beginPath()
      for (let i = 1; i < 4; i++) { pen.moveTo(i * 64, 0); pen.lineTo(i * 64, 176) }
      pen.moveTo(0, 88)
      pen.lineTo(256, 88)
      pen.stroke()
      pen.strokeStyle = '#8dffc9'
      pen.lineWidth = 6
      pen.lineJoin = 'round'
      pen.beginPath()
      const wave = deck.sound?.look()
      // Start where the wave rises, so it stands still.
      let from = 0
      if (wave) while (from < 250 && !(wave[from] < 128 && wave[from + 1] >= 128)) from++
      for (let x = 0; x <= 256; x += 4) pen.lineTo(x, 88 - (wave ? wave[(from % 250) + x] - 128 : 0) * 1.25)
      pen.stroke()
      picture.needsUpdate = true
    },
    where(id) {
      const j = jackOf(id) ?? knobs.find((n) => n.id === id) ?? envelopes.find((e) => `${e.id}.hold` === id)
      return j && face.localToWorld(new THREE.Vector3(j.x, j.y, 0.02))
    },
    destroy() {
      front.texture.dispose()
      picture.dispose()
    },
  }
}
