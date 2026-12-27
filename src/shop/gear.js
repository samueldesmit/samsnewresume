import * as THREE from 'three'
import { createToon } from './materials'

// Shared parts for everything on the counter you can play: cases, printed
// fronts, knobs, pads and screens. Sizes are in metres.
const HALF = Math.PI / 2
export const INK = '#1c1d48'
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

export function mesh(geometry, material, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geometry, material)
  m.position.set(x, y, z)
  parent.add(m)
  return m
}

export function nearest(list, p, reach) {
  let best = null
  for (const it of list) {
    const d = Math.hypot(it.x - p.x, it.y - p.y)
    if (d < reach) [best, reach] = [it, d]
  }
  return best
}

export function createPaints(shared) {
  const indoor = () => ({ uIndoor: { value: 1 } })
  const made = {}
  const paint = (name) => (made[name] ??= createToon(name, shared, null, indoor()))
  paint.printed = (texture) => createToon('sign', shared, null, indoor(), texture)
  // Lit from within, for the step that is playing.
  paint.lit = createToon('ochre', shared, null, { ...indoor(), uSelf: { value: 1 }, uGlow: { value: new THREE.Color(1, 0.62, 0.03) } })
  return paint
}

// A picture that is drawn on a canvas. draw(c, X, Y, k) works in metres.
export function createPicture(w, h, pixels) {
  const canvas = document.createElement('canvas')
  canvas.width = pixels
  canvas.height = Math.round((pixels * h) / w)
  const c = canvas.getContext('2d')
  const k = pixels / w
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return {
    texture,
    draw(paint) {
      paint(c, (x) => (x + w / 2) * k, (y) => (h / 2 - y) * k, k)
      texture.needsUpdate = true
    },
  }
}
export const TITLE = (px) => `900 expanded ${px}px Anybody, sans-serif`
export const LABEL = (px) => `700 ${px}px "Schibsted Grotesk", sans-serif`

// A case with wooden cheeks that leans back; `face` has z towards the player.
export function createCase({ w, h, tilt, x, y, z, margin = 0.115, drop = 0.075 }, paint, front) {
  const group = new THREE.Group()
  const face = new THREE.Group()
  const [s, c] = [Math.sin(tilt), Math.cos(tilt)]
  const lift = 0.05 + (h / 2) * c
  const profile = (edge, out) => {
    const p = new THREE.Shape()
    p.moveTo(edge * s + out * 1.5, 0)
    p.lineTo(edge * s + out * c, lift - edge * c + out * s)
    p.lineTo(-edge * s + out * c, lift + edge * c + out * s)
    p.lineTo(-edge * s - 0.1, lift + edge * c - 0.004)
    p.lineTo(-edge * s - 0.15, 0)
    return p
  }
  face.position.set(0, lift, 0)
  face.rotation.x = -tilt
  group.position.set(x, y, z)
  group.add(face)
  const cheek = new THREE.ExtrudeGeometry(profile(h / 2 + 0.02, 0.02), { depth: 0.026, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }).rotateY(-HALF)
  mesh(cheek, paint('wood'), group, -w / 2 - 0.002)
  mesh(cheek, paint('wood'), group, w / 2 + 0.028)
  mesh(new THREE.ExtrudeGeometry(profile(h / 2 + 0.004, 0), { depth: w, bevelEnabled: false }).rotateY(-HALF), paint('iron'), group, w / 2)
  mesh(new THREE.PlaneGeometry(w, h), paint.printed(front), face, 0, 0, 0.001)

  const plane = new THREE.Plane()
  const spot = new THREE.Vector3()
  const normal = new THREE.Vector3()
  let box = null
  return {
    group,
    face,
    locate(ray, height) {
      face.updateWorldMatrix(true, false)
      normal.set(0, 0, 1).transformDirection(face.matrixWorld)
      plane.setFromNormalAndCoplanarPoint(normal, spot.set(0, 0, height).applyMatrix4(face.matrixWorld))
      return ray.intersectPlane(plane, spot) ? face.worldToLocal(spot) : null
    },
    hit(ray) {
      box ??= new THREE.Box3().setFromObject(group)
      return ray.intersectsBox(box)
    },
    // The camera stands square to the front, just far enough to see all of it.
    view(camera, pos, look) {
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
      const away = Math.max((h * 0.5 + margin) / half, (w * 0.5 + 0.02) / (half * camera.aspect))
      face.updateWorldMatrix(true, false)
      look.set(0, -drop, 0).applyMatrix4(face.matrixWorld)
      pos.set(0, 0, away).applyMatrix4(face.matrixWorld)
    },
  }
}

// Knobs read their value from the song every frame, so two knobs with the same
// id always turn together. `stops` makes a knob click.
export function createKnobs(list, face, paint, song, size = 1) {
  const cap = new THREE.CylinderGeometry(0.0205 * size, 0.024 * size, 0.024 * size, 28).rotateX(HALF)
  const mark = new THREE.BoxGeometry(0.004 * size, 0.017 * size, 0.003 * size)
  for (const n of list) {
    song.knobs[n.id] ??= n.value
    n.body = new THREE.Group()
    n.body.position.set(n.x, n.y, 0.013 * size)
    face.add(n.body)
    mesh(cap, paint('rubber'), n.body)
    mesh(mark, paint('cream'), n.body, 0, 0.0105 * size, 0.0125 * size)
  }
  return {
    list,
    print(c, X, Y, k) {
      c.font = LABEL(0.0125 * size * k)
      c.fillStyle = c.strokeStyle = INK
      c.lineWidth = 0.0022 * size * k
      for (const n of list) {
        c.fillText(n.name, X(n.x), Y(n.y - 0.037 * size))
        const marks = n.stops ? n.stops - 1 : 10
        for (let i = 0; i <= marks; i++) {
          const a = -2.35 + (i / marks) * 4.7
          c.beginPath()
          c.moveTo(X(n.x + Math.sin(a) * 0.029 * size), Y(n.y + Math.cos(a) * 0.029 * size))
          c.lineTo(X(n.x + Math.sin(a) * 0.033 * size), Y(n.y + Math.cos(a) * 0.033 * size))
          c.stroke()
        }
      }
    },
    update(speed) {
      for (const n of list) {
        let v = song.knobs[n.id]
        if (n.stops) v = Math.min(n.stops - 1, Math.floor(v * n.stops)) / (n.stops - 1)
        n.body.rotation.z += (2.35 - v * 4.7 - n.body.rotation.z) * speed
      }
    },
  }
}

// A square button. Its material says what it is doing.
export function createPad(face, w, h, x, y, material, depth = 0.01) {
  const bevel = Math.min(w, h) * 0.12
  const shape = new THREE.Shape()
  const [a, b] = [w / 2 - bevel, h / 2 - bevel]
  shape.moveTo(-a, -h / 2).lineTo(a, -h / 2).quadraticCurveTo(w / 2, -h / 2, w / 2, -b).lineTo(w / 2, b).quadraticCurveTo(w / 2, h / 2, a, h / 2).lineTo(-a, h / 2).quadraticCurveTo(-w / 2, h / 2, -w / 2, b).lineTo(-w / 2, -b).quadraticCurveTo(-w / 2, -h / 2, -a, -h / 2)
  const pad = mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), material, face, x, y, 0)
  return { x, y, w, h, body: pad, down: 0 }
}
export const inside = (list, p) => list.find((b) => Math.abs(b.x - p.x) <= b.w / 2 + 0.002 && Math.abs(b.y - p.y) <= b.h / 2 + 0.002)
