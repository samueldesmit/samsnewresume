import * as THREE from 'three'
import { createToon } from './materials'
import { FULL, RACK, START } from './rack'
import { createSound } from './sound'

// Sizes in metres. The face has its middle at 0,0 with z towards the player.
const W = 0.8
const H = 0.52
const TILT = 0.36
const CELL = { w: W / 4, h: H / 2 }
const PIXELS = 2560
const CABLES = ['red', 'ochre', 'blue', 'cream', 'leaf', 'terra']
const HALF = Math.PI / 2
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

// Where every knob and jack sits.
const knobs = []
const jacks = []
RACK.forEach((m, i) => {
  const cx = ((i % 4) - 1.5) * CELL.w
  const top = (i < 4 ? 1 : 0) * CELL.h
  m.at = { x: cx, y: top }
  const wide = m.id === 'main'
  m.knobs.forEach(([name, value], k) => {
    const x = cx + (wide ? -0.052 : m.knobs.length > 1 ? (k - 0.5) * 0.094 : 0)
    knobs.push({ id: `${m.id}.${name}`, name, x, y: top - 0.09, value })
  })
  for (const kind of ['in', 'out']) {
    for (const [name, x, row] of m[`${kind}s`] ?? []) jacks.push({ id: `${m.id}.${name}`, name, kind, x: cx + x * 0.094, y: top - (row ? 0.215 : 0.155) })
  }
})
const jackOf = (id) => jacks.find((j) => j.id === id)

// The printed front: colours, names, and a dark label for every output.
function print() {
  const canvas = document.createElement('canvas')
  canvas.width = PIXELS
  canvas.height = Math.round((PIXELS * H) / W)
  const c = canvas.getContext('2d')
  const k = PIXELS / W
  const X = (x) => (x + W / 2) * k
  const Y = (y) => (H / 2 - y) * k
  c.fillStyle = '#fff3dc'
  c.fillRect(0, 0, canvas.width, canvas.height)
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (const m of RACK) {
    const left = X(m.at.x - CELL.w / 2)
    const top = Y(m.at.y)
    c.fillStyle = m.colour
    c.fillRect(left, top, CELL.w * k, 0.036 * k)
    c.fillStyle = m.colour === '#f6b63c' ? '#1c1d48' : '#fffaf1'
    c.font = `900 expanded ${0.02 * k}px Anybody, sans-serif`
    c.fillText(m.title.toUpperCase(), X(m.at.x), top + 0.0195 * k)
    c.strokeStyle = '#1c1d48'
    c.lineWidth = 0.0022 * k
    c.strokeRect(left, top, CELL.w * k, CELL.h * k)
  }
  c.font = `700 ${0.0125 * k}px "Schibsted Grotesk", sans-serif`
  for (const n of knobs) {
    c.fillStyle = '#1c1d48'
    c.fillText(n.name, X(n.x), Y(n.y - 0.037))
    for (let i = 0; i <= 10; i++) {
      const a = -2.35 + (i / 10) * 4.7
      c.beginPath()
      c.moveTo(X(n.x + Math.sin(a) * 0.029), Y(n.y + Math.cos(a) * 0.029))
      c.lineTo(X(n.x + Math.sin(a) * 0.033), Y(n.y + Math.cos(a) * 0.033))
      c.stroke()
    }
  }
  for (const j of jacks) {
    const y = Y(j.y - 0.0275)
    if (j.kind === 'out') {
      c.fillStyle = '#1c1d48'
      c.beginPath()
      c.roundRect(X(j.x) - 0.022 * k, y - 0.0085 * k, 0.044 * k, 0.0165 * k, 0.004 * k)
      c.fill()
    }
    c.fillStyle = j.kind === 'out' ? '#fffaf1' : '#1c1d48'
    c.fillText(j.name, X(j.x), y)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

export function createSynth(shared, calm) {
  const indoor = { uIndoor: { value: 1 } }
  const paint = Object.fromEntries([...new Set([...CABLES, 'wood', 'iron', 'steel', 'cream', 'rubber'])].map((n) => [n, createToon(n, shared, null, indoor)]))
  const front = print()
  const group = new THREE.Group()
  const face = new THREE.Group()
  const mesh = (geometry, material, parent, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geometry, material)
    m.position.set(x, y, z)
    parent.add(m)
    return m
  }

  // Case: a wooden box that leans back on the counter.
  const lift = 0.05 + (H / 2) * Math.cos(TILT)
  face.position.set(0, lift, 0)
  face.rotation.x = -TILT
  group.add(face)
  const side = new THREE.Shape()
  const [s, c] = [Math.sin(TILT), Math.cos(TILT)]
  const edge = H / 2 + 0.02
  side.moveTo(edge * s + 0.03, 0)
  side.lineTo(edge * s + 0.02 * c, lift - edge * c + 0.02 * s)
  side.lineTo(-edge * s + 0.02 * c, lift + edge * c + 0.02 * s)
  side.lineTo(-edge * s - 0.1, lift + edge * c)
  side.lineTo(-edge * s - 0.16, 0)
  const cheek = new THREE.ExtrudeGeometry(side, { depth: 0.026, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }).rotateY(-HALF)
  mesh(cheek, paint.wood, group, -W / 2 - 0.002)
  mesh(cheek, paint.wood, group, W / 2 + 0.028)
  mesh(new THREE.BoxGeometry(W, H, 0.09), paint.iron, face, 0, 0, -0.047)
  mesh(new THREE.BoxGeometry(W, lift * 1.6, 0.1), paint.iron, group, 0, lift * 0.8, -0.13)
  mesh(new THREE.BoxGeometry(W, 0.05, 0.12), paint.iron, group, 0, 0.025, 0.02)
  mesh(new THREE.PlaneGeometry(W, H), createToon('sign', shared, null, indoor, front), face, 0, 0, 0.001)

  const cap = new THREE.CylinderGeometry(0.0205, 0.024, 0.024, 28).rotateX(HALF)
  const mark = new THREE.BoxGeometry(0.004, 0.017, 0.003)
  for (const n of knobs) {
    n.body = new THREE.Group()
    n.body.position.set(n.x, n.y, 0.013)
    face.add(n.body)
    mesh(cap, paint.rubber, n.body)
    mesh(mark, paint.cream, n.body, 0, 0.0105, 0.0125)
  }
  const nut = new THREE.TorusGeometry(0.0125, 0.0036, 10, 28)
  const hole = new THREE.CircleGeometry(0.0115, 24)
  const halo = new THREE.RingGeometry(0.0175, 0.022, 32)
  const dark = new THREE.MeshBasicMaterial({ color: '#15153a' })
  for (const j of jacks) {
    mesh(nut, paint.steel, face, j.x, j.y, 0.003)
    mesh(hole, dark, face, j.x, j.y, 0.002)
    j.halo = mesh(halo, new THREE.MeshBasicMaterial({ color: '#f23d2b', transparent: true, opacity: 0, depthWrite: false }), face, j.x, j.y, 0.0025)
  }

  // Lights: the eight steps, the wobble, and a scope on the speaker.
  const lamp = (x, y) => mesh(new THREE.SphereGeometry(0.0048, 14, 10), new THREE.MeshBasicMaterial({ color: '#8c3b46' }), face, x, y, 0.003)
  const seq = RACK[0].at
  const lights = Array.from({ length: 8 }, (_, i) => lamp(seq.x + (i - 3.5) * 0.0205, seq.y - 0.158))
  const screen = document.createElement('canvas')
  screen.width = 256
  screen.height = 176
  const pen = screen.getContext('2d')
  const picture = new THREE.CanvasTexture(screen)
  picture.colorSpace = THREE.SRGBColorSpace
  const main = RACK[7].at
  mesh(new THREE.BoxGeometry(0.094, 0.068, 0.006), paint.iron, face, main.x + 0.04, main.y - 0.09, 0.002)
  mesh(new THREE.PlaneGeometry(0.086, 0.06), new THREE.MeshBasicMaterial({ map: picture }), face, main.x + 0.04, main.y - 0.09, 0.0056)

  // Cables
  const cables = []
  let colour = 0
  const plugShape = new THREE.CylinderGeometry(0.0085, 0.0085, 0.03, 16).rotateX(HALF).translate(0, 0, 0.017)
  const tip = new THREE.Vector3()
  const makeCable = (from, to) => {
    const material = paint[CABLES[colour++ % CABLES.length]]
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

  let sound = null
  let hand = null
  let hover = null
  let on = false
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
    if (cables.some((k) => k !== cable && k.from === cable.from && k.to === cable.to)) return removeCable(cable)
    cable.speed += 0.5
    cable.moving = true
    sound?.plug(cable.from.id, cable.to.id)
  }
  const unplug = (cable) => sound?.unplug(cable.from.id, cable.to.id)
  const patch = (list) => {
    while (cables.length) {
      if (cables[0].from && cables[0].to) unplug(cables[0])
      removeCable(cables[0])
    }
    hand = null
    colour = 0
    for (const [from, to] of list) plug(makeCable(jackOf(from), jackOf(to)))
    tell()
  }

  const plane = new THREE.Plane()
  const spot = new THREE.Vector3()
  const normal = new THREE.Vector3()
  const locate = (ray, z) => {
    face.updateWorldMatrix(true, false)
    normal.set(0, 0, 1).transformDirection(face.matrixWorld)
    plane.setFromNormalAndCoplanarPoint(normal, spot.set(0, 0, z).applyMatrix4(face.matrixWorld))
    return ray.intersectPlane(plane, spot) ? face.worldToLocal(spot) : null
  }
  const nearest = (list, p, reach) => {
    let best = null
    for (const it of list) {
      const d = Math.hypot(it.x - p.x, it.y - p.y)
      if (d < reach) [best, reach] = [it, d]
    }
    return best
  }
  const fits = (j) => hand?.cable && j.kind === (hand.cable.from ? 'in' : 'out')
  const turn = (n, value) => {
    n.value = clamp(value)
    n.body.rotation.z = 2.35 - n.value * 4.7
    sound?.turn(n.id, n.value)
  }

  knobs.forEach((n) => turn(n, n.value))
  patch(START)

  return {
    group,
    // The camera stands square to the front, just far enough to see all of it.
    view(camera, pos, look) {
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      const away = Math.max((H * 0.5 + 0.115) / half, (W * 0.5 + 0.02) / (half * camera.aspect))
      face.updateWorldMatrix(true, false)
      look.set(0, camera.aspect > 1 ? -0.075 : -0.09, 0).applyMatrix4(face.matrixWorld)
      pos.set(0, 0, away).applyMatrix4(face.matrixWorld)
    },
    listen(f) {
      listeners.add(f)
      return () => listeners.delete(f)
    },
    // Must be called from a click, or the browser keeps it silent.
    start() {
      if (!sound) {
        sound = createSound()
        if (sound) {
          knobs.forEach((n) => sound.turn(n.id, n.value))
          cables.forEach((k) => sound.plug(k.from.id, k.to.id))
        }
      }
      on = true
      sound?.start()
      tell()
    },
    stop() {
      if (hand?.cable) removeCable(hand.cable)
      hand = hover = null
      on = false
      sound?.stop()
    },
    fill: () => {
      sound?.wake()
      patch(FULL)
    },
    clear: () => patch([]),
    down(ray, y) {
      sound?.wake()
      const p = locate(ray, 0.015)
      if (!p) return false
      const j = nearest(jacks, p, 0.034)
      const n = nearest(knobs, p, 0.034)
      if (n && (!j || Math.hypot(n.x - p.x, n.y - p.y) < Math.hypot(j.x - p.x, j.y - p.y))) {
        hand = { knob: n, y, value: n.value }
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
      const p = locate(ray, hand?.cable ? 0.03 : 0.015)
      if (hand?.knob) return turn(hand.knob, hand.value + (hand.y - y) / 170)
      if (!p) return
      hover = nearest(jacks, p, 0.034)
      if (hand?.cable) {
        if (hover && !fits(hover)) hover = null
        hand.cable.end.set(clamp(p.x, -0.6, 0.6), clamp(p.y, -0.5, 0.5), 0.03)
      }
      return hover || nearest(knobs, p, 0.03)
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
    update(dt, time) {
      for (const cable of [...cables]) if (cable.moving) drawCable(cable, Math.min(dt, 0.02))
      if (!on) return
      for (const j of jacks) {
        const want = hover === j ? 1 : fits(j) ? 0.35 + 0.25 * Math.sin(time * 6) : 0
        j.halo.material.opacity += (want - j.halo.material.opacity) * 0.25
      }
      const now = sound?.step()
      lights.forEach((l, i) => l.material.color.set(now?.step === i ? (now.on ? '#ffd23c' : '#e2574a') : '#8c3b46'))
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
      const wave = sound?.look()
      // Start where the wave rises, so it stands still.
      let from = 0
      if (wave) while (from < 250 && !(wave[from] < 128 && wave[from + 1] >= 128)) from++
      for (let x = 0; x <= 256; x += 4) pen.lineTo(x, 88 - (wave ? wave[(from % 250) + x] - 128 : 0) * 1.25)
      pen.stroke()
      picture.needsUpdate = true
    },
    // For the automatic check: the loudness right now, and where a jack is.
    level: () => Math.max(0, ...(sound?.look() ?? []).map?.((v) => Math.abs(v - 128)) ?? [0]),
    where: (id) => { const j = jackOf(id) ?? knobs.find((n) => n.id === id); return face.localToWorld(new THREE.Vector3(j.x, j.y, 0.02)) },
    destroy() {
      sound?.destroy()
      front.dispose()
      picture.dispose()
    },
  }
}
