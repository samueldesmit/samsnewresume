import * as THREE from 'three'
import gsap from 'gsap'
import { noise } from './ding'
import { clamp, createPaints, mesh } from './gear'

// The slingshot on the counter, and everything in the shop that can take a hit.
const HOME = new THREE.Vector3(0.86, 1.078, -7.02)
const SPEED = 17
const UP = new THREE.Vector3(0, 1, 0)
const random = (a, b) => a + Math.random() * (b - a)

// New meshes from some triangles of a mesh, in world space around `centre`.
function carve(source, triangles, centre) {
  const { geometry } = source
  const { index } = geometry
  const out = new THREE.BufferGeometry()
  const v = new THREE.Vector3()
  const normals = new THREE.Matrix3().getNormalMatrix(source.matrixWorld)
  for (const [name, from] of Object.entries(geometry.attributes)) {
    const size = from.itemSize
    const to = new Float32Array(triangles.length * 3 * size)
    let n = 0
    for (const t of triangles) for (let c = 0; c < 3; c++) {
      const i = index ? index.getX(t * 3 + c) : t * 3 + c
      if (name === 'position' || name === 'normal') {
        v.fromBufferAttribute(from, i)
        if (name === 'position') v.applyMatrix4(source.matrixWorld).sub(centre)
        else v.applyMatrix3(normals).normalize()
        v.toArray(to, n)
      } else for (let k = 0; k < size; k++) to[n + k] = from.getComponent(i, k)
      n += size
    }
    out.setAttribute(name, new THREE.BufferAttribute(to, size))
  }
  const m = new THREE.Mesh(out, source.material)
  m.receiveShadow = source.receiveShadow
  m.position.copy(centre)
  return m
}
const countOf = (m) => (m.geometry.index ?? m.geometry.attributes.position).count / 3
const middles = (m) => {
  const { index, attributes } = m.geometry
  const v = new THREE.Vector3()
  return Array.from({ length: countOf(m) }, (_, t) => {
    const p = [0, 1, 2].map((c) => v.fromBufferAttribute(attributes.position, index ? index.getX(t * 3 + c) : t * 3 + c).applyMatrix4(m.matrixWorld).clone())
    const up = p[1].clone().sub(p[0]).cross(v.copy(p[2]).sub(p[0])).y
    return { t, up, wide: Math.max(p[0].distanceTo(p[1]), p[1].distanceTo(p[2])), at: p[0].add(p[1]).add(p[2]).divideScalar(3) }
  })
}

// Some things are part of the big model of the room. This cuts them loose:
// the pottery on the back wall, the parcels, the paper roll and the clock hands.
function regionOf({ x, y, z }, up) {
  if (z < -9.45 && z > -9.497 && Math.hypot(x, y - 2.5) < 0.33) return 'hands'
  if (z < -9.2 && z > -9.56 && Math.abs(x) > 1.2 && Math.abs(x) < 3.8) {
    const row = y > 2.0255 && y < 2.6 ? 1 : y > 1.3755 && y < 1.95 ? 0 : -1
    const side = Math.sign(x)
    if (row >= 0) return `pot:${side}:${row}:${Math.round((x - side * 2.5 + 1.05) / 0.42)}`
  }
  if (z < -7.05 && z > -7.7 && y > 1.0665 && y < 1.7) {
    if (x > 1.27 && x < 1.86) {
      // Where two parcels touch, a face that looks up is the lid of the lower one.
      const above = (level) => (Math.abs(y - level) < 0.004 ? up < 0 : y > level)
      return `parcel:${above(1.52) ? 2 : above(1.34) ? 1 : 0}`
    }
    if (x > 0.5 && x < 1.27 && z < -7.4) return 'roll'
  }
  return null
}
export function cutLoose(room, scene) {
  const parts = new Map()
  room.updateWorldMatrix(true, true)
  room.traverse((m) => {
    if (!m.isMesh) return
    const keep = []
    const found = new Map()
    for (const { t, up, wide, at } of middles(m)) {
      const region = wide < 0.85 ? regionOf(at, up) : null
      if (!region) keep.push(t)
      else found.set(region, [...(found.get(region) ?? []), t])
    }
    if (!found.size) return
    for (const [region, triangles] of found) parts.set(region, [...(parts.get(region) ?? []), [m, triangles]])
    m.userData.keep = keep
  })
  const loose = []
  for (const [region, list] of parts) {
    if (region === 'hands') continue
    const pieces = list.map(([m, triangles]) => carve(m, triangles, new THREE.Vector3()))
    const box = new THREE.Box3()
    pieces.forEach((p) => box.expandByObject(p))
    const group = new THREE.Group()
    box.getCenter(group.position)
    for (const p of pieces) {
      p.geometry.translate(-group.position.x, -group.position.y, -group.position.z)
      group.add(p)
    }
    group.name = region
    group.userData.home = group.position.clone()
    scene.add(group)
    loose.push(group)
  }
  room.traverse((m) => {
    const { keep } = m.userData
    if (!keep) return
    const { index } = m.geometry
    m.geometry.setIndex(keep.flatMap((t) => [0, 1, 2].map((c) => (index ? index.getX(t * 3 + c) : t * 3 + c))))
    delete m.userData.keep
  })
  return loose
}

// Boxes and books fly off in one piece; everything on a potter's wheel breaks.
const isSolid = (group) => {
  if (/^(parcel|roll)/.test(group.name)) return true
  if (/^pot/.test(group.name)) return false
  const counts = []
  let name = ''
  group.traverse((m) => {
    if (/^item/.test(m.name)) name ||= m.name
    if (m.isMesh) counts.push(countOf(m))
  })
  return /^item_74/.test(name) || counts.some((n) => n % 108 === 0 || (n === 504 && !/^item_75/.test(name)))
}

function createSling(paint) {
  const group = new THREE.Group()
  const tube = (points, r) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 16, r, 8), paint('wood'), group)
  tube([[0, -0.13, 0], [0.002, -0.05, 0], [0, 0.005, 0]], 0.0125)
  for (const s of [-1, 1]) {
    tube([[0, -0.006, 0], [s * 0.03, 0.02, 0], [s * 0.05, 0.055, 0], [s * 0.052, 0.098, 0]], 0.0095)
    mesh(new THREE.TorusGeometry(0.0105, 0.004, 8, 16).rotateX(Math.PI / 2), paint('red'), group, s * 0.052, 0.082)
  }
  const bandShape = new THREE.CylinderGeometry(0.0032, 0.0032, 1, 8).translate(0, 0.5, 0)
  const bands = [-1, 1].map((s) => mesh(bandShape, paint('red'), group, s * 0.052, 0.082))
  const pouch = mesh(new THREE.BoxGeometry(0.03, 0.018, 0.007), paint('leather'), group)
  const stone = mesh(new THREE.SphereGeometry(0.0085, 14, 10), paint('blue'), group)
  const to = new THREE.Vector3()
  group.userData.pull = (draw, loaded) => {
    pouch.position.set(-draw * 0.076, 0.07 - draw * 0.006, 0.012 + draw * 0.12)
    stone.position.copy(pouch.position).add(to.set(0, 0, -0.008))
    stone.visible = loaded
    for (const b of bands) {
      to.copy(pouch.position).sub(b.position)
      b.scale.y = to.length()
      b.quaternion.setFromUnitVectors(UP, to.normalize())
    }
  }
  group.userData.pull(0, false)
  return group
}

export function createSlingshot({ scene, camera, shared, targets, zones, onHit, onChange, calm }) {
  const paint = createPaints(shared)
  const onCounter = createSling(paint)
  onCounter.position.copy(HOME)
  onCounter.rotation.set(-Math.PI / 2, 0, 0.6)
  const inHand = createSling(paint)
  inHand.visible = false
  scene.add(onCounter, inHand)
  const spot = new THREE.Box3().setFromObject(onCounter).expandByScalar(0.035)

  const things = targets.map((group) => {
    const box = new THREE.Box3().setFromObject(group)
    const size = box.getSize(new THREE.Vector3())
    return { group, box: box.clone().expandByScalar(0.02), size, solid: isSolid(group), rest: group.quaternion.clone(), gone: false }
  })
  const box = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1))
  // What a marble bounces off: counter, floor, walls, ceiling, back of the
  // shelves, the shop front and its windows.
  const walls = [
    box(-2.3, 0, -7.75, 2.3, 1.066, -6.87), box(-60, -0.3, -12, 60, 0.005, 40), box(-4.7, 3.4, -10, 4.7, 4, 0),
    box(-4.8, 0, -10, -4.42, 4, 0), box(4.42, 0, -10, 4.8, 4, 0), box(-4.6, 0, -10, 4.6, 4, -9.55),
    box(-4.7, 0, -0.12, -0.85, 4, 0.02), box(0.85, 0, -0.12, 4.7, 4, 0.02), box(-0.85, 2.65, -0.12, 0.85, 4, 0.02), box(-20, 4, -0.3, 20, 12, 0.05),
  ]

  const state = { armed: false, draw: 0, drawing: false, last: 0, rise: 0, kick: 0 }
  const marbles = []
  const shards = []
  const marbleShape = new THREE.SphereGeometry(0.014, 14, 10)
  const ray = new THREE.Ray()
  const point = new THREE.Vector3()
  const offset = new THREE.Vector3()
  const spin = new THREE.Quaternion()
  const gone = () => things.filter((t) => t.gone).length
  const listeners = new Set()
  const tell = () => {
    const news = { armed: state.armed, hit: gone(), total: things.length }
    listeners.forEach((f) => f(news))
  }

  function shatter(thing, way) {
    const { group } = thing
    group.updateWorldMatrix(true, true)
    const parts = []
    group.traverse((m) => m.isMesh && parts.push(m))
    const all = parts.flatMap((m) => middles(m).map((t) => ({ ...t, m })))
    const seeds = Array.from({ length: 13 }, () => all[Math.floor(Math.random() * all.length)].at)
    const piles = seeds.map(() => new Map())
    for (const { t, at, m } of all) {
      let best = 0
      seeds.forEach((s, i) => s.distanceToSquared(at) < seeds[best].distanceToSquared(at) && (best = i))
      piles[best].set(m, [...(piles[best].get(m) ?? []), t])
    }
    const out = Math.abs(thing.group.userData.home.x) > 3.9 ? -Math.sign(thing.group.userData.home.x) : 0
    piles.forEach((pile, i) => {
      for (const [m, triangles] of pile) {
        const body = carve(m, triangles, seeds[i])
        const v = seeds[i].clone().sub(thing.group.userData.home).multiplyScalar(5).addScaledVector(way, 0.8)
        v.x += out * random(1, 2.4) + random(-0.4, 0.4)
        v.y += random(0.6, 2.2)
        v.z += random(-0.5, 0.5) + (out ? 0 : -way.z * 1.4)
        scene.add(body)
        shards.push({ body, v, axis: new THREE.Vector3().randomDirection(), turn: random(4, 14), age: random(-0.8, 0) })
      }
    })
    group.visible = false
  }

  function knockOff(thing, way) {
    const { home } = thing.group.userData
    const out = Math.abs(home.x) > 3.9 ? -Math.sign(home.x) : 0
    thing.fall = { v: way.clone().multiplyScalar(out ? 0.5 : 1.8).add(new THREE.Vector3(out * random(1.6, 2.4), random(1.2, 2), random(-0.3, 0.3))), axis: new THREE.Vector3().randomDirection(), turn: random(3, 7) }
  }

  function strike(thing, way) {
    if (thing.gone) return
    thing.gone = thing.group.userData.gone = true
    gsap.killTweensOf([thing.group.position, thing.group.scale, thing.group.quaternion])
    if (thing.solid) knockOff(thing, way)
    else shatter(thing, way)
    noise(thing.solid ? 'thud' : 'break')
    // Take away the lowest parcel and the rest comes down too.
    const [, layer] = thing.group.name.split('parcel:')
    if (layer) things.filter((t) => t.group.name.startsWith('parcel:') && t.group.name.at(-1) > layer).forEach((t) => strike(t, way))
    onChange()
    tell()
  }

  function fly(marble, dt) {
    marble.age += dt
    if (marble.age > 0.35) marble.v.y -= 7 * dt
    const speed = marble.v.length()
    let left = speed * dt
    ray.origin.copy(marble.body.position)
    ray.direction.copy(marble.v).divideScalar(speed || 1)
    let first = null
    const check = (b, what) => {
      if (b.containsPoint(ray.origin) || !ray.intersectBox(b, point)) return
      const d = point.distanceTo(ray.origin)
      if (d <= left && (!first || d < first.d)) first = { d, what, box: b, at: point.clone() }
    }
    for (const t of things) if (!t.gone) check(t.box, t)
    for (const z of zones) check(z.box, z)
    for (const w of walls) check(w, null)
    if (!first) return void marble.body.position.addScaledVector(marble.v, dt)
    marble.body.position.copy(first.at).addScaledVector(ray.direction, -0.012)
    // Bounce off the side that was hit.
    const { at, box: b } = first
    const sides = [['x', at.x - b.min.x, b.max.x - at.x], ['y', at.y - b.min.y, b.max.y - at.y], ['z', at.z - b.min.z, b.max.z - at.z]]
    const [axis] = sides.reduce((x, y) => (Math.min(y[1], y[2]) < Math.min(x[1], x[2]) ? y : x))
    const way = ray.direction.clone()
    marble.v[axis] *= -1
    marble.v.multiplyScalar(0.35)
    if (first.what?.group) strike(first.what, way)
    else if (first.what) onHit(first.what.name)
    else if (speed > 2) noise('tick')
  }

  return {
    things,
    listen(f) {
      listeners.add(f)
      tell()
      return () => listeners.delete(f)
    },
    isArmed: () => state.armed,
    hit: (r) => !state.armed && camera.position.distanceTo(HOME) < 4 && r.intersectsBox(spot),
    arm(on) {
      if (state.armed === on) return
      state.armed = on
      state.drawing = false
      onCounter.visible = !on
      inHand.visible = on
      state.draw = 0
      state.rise = 0
      tell()
    },
    pull: (on) => (state.drawing = on && state.armed),
    fire(r) {
      state.drawing = false
      const now = performance.now()
      if (!state.armed || now - state.last < 160) return
      state.last = now
      const body = new THREE.Mesh(marbleShape, paint('blue'))
      body.position.copy(r.origin).addScaledVector(r.direction, 0.3)
      scene.add(body)
      marbles.push({ body, v: r.direction.clone().multiplyScalar(SPEED), age: 0 })
      state.kick = 1
      noise('shot')
    },
    // Everything back in its place, one after the other.
    tidy() {
      for (const { body } of shards.splice(0)) {
        scene.remove(body)
        body.geometry.dispose()
      }
      things.filter((t) => t.gone).forEach((t, i) => {
        const { group } = t
        const delay = calm ? 0 : Math.min(1.2, i * 0.03)
        t.gone = t.fall = false
        if (t.solid) {
          gsap.to(group.position, { ...group.userData.home, duration: calm ? 0 : 0.7, delay, ease: 'power2.inOut', overwrite: true, onComplete: () => (group.userData.gone = false) })
          gsap.to(group.quaternion, { x: t.rest.x, y: t.rest.y, z: t.rest.z, w: t.rest.w, duration: calm ? 0 : 0.7, delay, overwrite: true })
        } else {
          group.visible = true
          group.userData.gone = false
          if (!calm) gsap.fromTo(group.scale, { x: 0.01, y: 0.01, z: 0.01 }, { x: 1, y: 1, z: 1, duration: 0.45, delay, ease: 'back.out(1.6)', overwrite: true })
        }
      })
      gsap.delayedCall(2, onChange)
      tell()
    },
    update(dt, pointer) {
      for (let i = marbles.length - 1; i >= 0; i--) {
        fly(marbles[i], dt)
        if (marbles[i].age < 2.5) continue
        scene.remove(marbles[i].body)
        marbles.splice(i, 1)
      }
      for (let i = shards.length - 1; i >= 0; i--) {
        const s = shards[i]
        const p = s.body.position
        s.age += dt
        s.v.y -= 9.8 * dt
        p.addScaledVector(s.v, dt)
        p.x = clamp(p.x, -4.3, 4.3)
        p.z = clamp(p.z, -9.45, 1.5)
        if (p.y < 0.025) {
          p.y = 0.025
          s.v.set(s.v.x * 0.55, Math.abs(s.v.y) > 0.6 ? -s.v.y * 0.32 : 0, s.v.z * 0.55)
          s.turn *= 0.45
        }
        if (s.turn > 0.05) s.body.quaternion.premultiply(spin.setFromAxisAngle(s.axis, s.turn * dt))
        if (s.age > 5) s.body.scale.setScalar(Math.max(0.001, 1 - (s.age - 5) / 0.5))
        if (s.age < 5.5) continue
        scene.remove(s.body)
        s.body.geometry.dispose()
        shards.splice(i, 1)
      }
      for (const t of things) {
        if (!t.fall) continue
        const { group, fall, size } = t
        const p = group.position
        fall.v.y -= 9.8 * dt
        p.addScaledVector(fall.v, dt)
        p.x = clamp(p.x, -3.75, 3.75)
        p.z = clamp(p.z, -9.3, 1.2)
        group.quaternion.premultiply(spin.setFromAxisAngle(fall.axis, fall.turn * dt))
        // Counter or floor: it comes to rest on one of its sides.
        const onTop = Math.abs(p.x) < 2.2 && p.z < -6.95 && p.z > -7.65
        const ground = onTop && p.y > 0.95 ? 1.066 : 0.012
        if (fall.v.y > 0 || p.y > ground + Math.max(size.y, size.z) / 2) continue
        const [lie, half] = [[new THREE.Euler(0, 0, 0), size.y], [new THREE.Euler(Math.PI / 2, 0, 0), size.z], [new THREE.Euler(0, 0, Math.PI / 2), size.x]][Math.floor(Math.random() * 3)]
        const q = new THREE.Quaternion().setFromAxisAngle(UP, random(-1, 1)).multiply(new THREE.Quaternion().setFromEuler(lie))
        const time = calm ? 0 : 0.32
        gsap.to(group.quaternion, { x: q.x, y: q.y, z: q.z, w: q.w, duration: time, ease: 'power2.out' })
        gsap.to(p, { x: clamp(p.x + fall.v.x * 0.12, -3.7, 3.7), y: ground + half / 2, z: p.z + fall.v.z * 0.12, duration: time, ease: 'bounce.out' })
        t.fall = null
        onChange()
      }
      if (!state.armed) return
      // In your hand: low on the right, with a little weight.
      state.rise += (1 - state.rise) * (1 - Math.exp(-dt * 7))
      state.draw += ((state.drawing ? 1 : 0) - state.draw) * (1 - Math.exp(-dt * (state.drawing ? 14 : 40)))
      state.kick = state.kick * Math.exp(-dt * 12)
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.5
      offset.set(Math.min(0.17, half * camera.aspect * 0.5) + pointer.x * 0.03, -half * 0.66 - (1 - state.rise) * 0.25 + pointer.y * 0.02, -0.5 - state.kick * 0.03)
      inHand.position.copy(offset).applyQuaternion(camera.quaternion).add(camera.position)
      inHand.quaternion.copy(camera.quaternion).multiply(spin.setFromEuler(new THREE.Euler(-0.12 + state.kick * 0.25, 0.22, -0.1)))
      inHand.userData.pull(state.draw, performance.now() - state.last > 200)
    },
  }
}
