import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import gsap from 'gsap'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { FilmShader } from './film'
import { createGlass, createGlow, createPhoto, createSky, createToon } from './materials'
import { ding, noise } from './ding'
import { createPartyButton } from './party'
import { WALK } from './path'
import { createSlingshot, cutLoose } from './slingshot'
import { createStudio } from './studio'

// Model coordinates are Blender's: x to the right, y into the shop, z up.
const at = (x, y, z) => new THREE.Vector3(x, z, -y)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const range = (v, a, b) => clamp((v - a) / (b - a))
const ease = (t) => t * t * (3 - 2 * t)

const LAMP = new THREE.Color('#ffd68a')
// How strong the baked lamp light (models/light.py) counts in each part.
const GAIN = { inside: 4.2, outside: 1.6, ground: 6 }
const BAKES = ['inside', 'outside', 'ground']
// The photos stand on the shelves, two by two between the uprights: eight on
// the left near the door, eight on the right near the counter. Heights are the
// tops of the two middle shelves; you read them down, up, down, up.
const PHOTO = { w: 0.72, h: 0.54, x: 4.06 }
const BAYS = [[-1, 2.017], [-1, 3.85], [1, 3.85], [1, 5.683]]
const PLACES = BAYS.flatMap(([side, y]) => [[-0.42, 1], [-0.42, 0], [0.42, 0], [0.42, 1]].map(([dy, top]) => ({ side, y: y + dy, z: (top ? 1.676 : 1.026) + PHOTO.h / 2 + 0.015 })))

// Where you can walk with the keys: x and z from, x and z to.
const FLOOR = [[-3.4, -6.3, 3.4, -1.4], [-0.5, -1.6, 0.5, 1.4], [-4.4, 1.25, 4.4, 18.5]]

const STREET = [
  { p: 0, pos: at(1.2, -18, 1.75), look: at(-3, 0, 4.7) },
  { p: 0.15, pos: at(0.4, -8.2, 1.6), look: at(0, 0, 2.75) },
  { p: 0.29, pos: at(0, -2.7, 1.6), look: at(0, 1, 1.75) },
  { p: 0.345, pos: at(-0.5, 0.7, 1.6), look: at(-3, 3.4, 1.6) },
  { p: WALK.left[0], pos: at(-1.8, 1.6, 1.6), look: at(-4, 1.95, 1.6) },
  { p: 0.47, pos: at(-1.9, 2.65, 1.6), look: at(-4, 2.95, 1.6) },
  { p: WALK.left[1], pos: at(-1.8, 3.9, 1.6), look: at(-4, 4.3, 1.6) },
  { p: 0.605, pos: at(0, 3.7, 1.6), look: at(0.5, 8.5, 1.45) },
  { p: WALK.right[0], pos: at(1.8, 3.15, 1.6), look: at(4, 3.5, 1.6) },
  { p: 0.735, pos: at(1.9, 4.35, 1.6), look: at(4, 4.75, 1.6) },
  { p: WALK.right[1], pos: at(1.75, 5.25, 1.6), look: at(4, 5.6, 1.6) },
  { p: 0.88, pos: at(-0.1, 5.3, 1.66), look: at(-0.95, 9, 1.12) },
  { p: 1, pos: at(0.3, 6.1, 1.5), look: at(-0.12, 7.1, 1.12) },
]

// Where the camera stands on the other pages.
const VIEWS = {
  '/work': { pos: at(1.5, 5.4, 1.75), look: at(-4.2, 3.1, 1.2) },
  '/about': { pos: at(-0.2, 5.55, 1.75), look: at(-1.05, 7.4, 1.22) },
  '/contact': { pos: at(0.05, 6.32, 1.4), look: at(-0.24, 7.02, 1.13) },
  '/closed': { pos: at(0.35, -2.3, 1.75), look: at(0, 0, 1.75), closed: true },
}

export async function createShop({ canvas, cases, onProgress, onActive, onWalk, onMusic }) {
  const renderer = new THREE.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false

  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(42, 1, 0.05, 120)

  // Loading
  const total = cases.length + 8
  let loaded = 0
  const step = (value) => {
    onProgress?.(++loaded / total)
    return value
  }
  const textures = new THREE.TextureLoader()
  const [gltf, bakes, painted, ...photos] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/media/shop.glb').then(step),
    Promise.all(BAKES.flatMap((n) => ['light', 'shade'].map((kind) => textures.loadAsync(`/media/light/${n}-${kind}.avif`).then(step)))),
    textures.loadAsync('/media/sky.avif').then(step),
    ...cases.map((c) => textures.loadAsync(c.img).then(step)),
  ])
  // Names and the synth are printed in the fonts of the site.
  await Promise.race([
    Promise.all(['900 expanded 80px Anybody', '700 20px "Schibsted Grotesk"'].map((f) => document.fonts.load(f))).catch(() => {}),
    new Promise((done) => setTimeout(done, 2500)),
  ])

  // Every part gets its own cel paint; the lamp light was baked in Blender.
  const light = {}
  BAKES.forEach((name, i) => {
    const [map, shade] = [bakes[i * 2], bakes[i * 2 + 1]]
    for (const t of [map, shade]) t.flipY = false
    map.colorSpace = THREE.SRGBColorSpace
    light[name] = { map, shade, gain: GAIN[name], indoor: name === 'inside' }
  })
  painted.colorSpace = THREE.SRGBColorSpace
  painted.wrapS = THREE.MirroredRepeatWrapping
  painted.generateMipmaps = false
  painted.minFilter = THREE.LinearFilter
  const shared = { tSky: { value: painted }, tMirror: { value: null }, uSize: { value: [1, 1] }, uTime: { value: 0 }, uLamps: { value: 0 }, uTint: { value: new THREE.Color(1, 1, 1) } }
  const glow = createGlow(LAMP.clone())
  const lit = createGlow(new THREE.Color('#ffd27a'))
  const glass = createGlass()
  const made = new Map()
  const partOf = (o) => {
    for (let n = o; n; n = n.parent) {
      if (/^(inside|item)/.test(n.name)) return 'inside'
      if (/^(outside|door)/.test(n.name)) return 'outside'
      if (/^ground/.test(n.name)) return 'ground'
      if (/^bell/.test(n.name)) return 'bell'
    }
    return ''
  }
  const materialFor = (o) => {
    const name = o.material.name.replace(/\.\d+$/, '')
    if (name === 'glow') return glow
    if (name === 'lit') return lit
    if (name === 'glass') return glass
    const part = partOf(o)
    const key = `${part}:${name}`
    if (!made.has(key)) made.set(key, createToon(name, shared, light[part], part === 'bell' ? { uIndoor: { value: 1 } } : {}))
    return made.get(key)
  }
  const root = gltf.scene
  root.updateMatrixWorld(true)
  root.traverse((o) => {
    if (!o.isMesh) return
    o.material = materialFor(o)
    o.castShadow = o.material !== glass
    o.receiveShadow = o.material !== glass
  })
  scene.add(root)

  // The other side of the street: the same houses, seen when you look back.
  const across = (x, z) => {
    for (const o of root.children.filter((c) => /^far/.test(c.name))) {
      const copy = o.clone()
      copy.traverse((m) => (m.castShadow = m.receiveShadow = false))
      const turn = new THREE.Group()
      turn.add(copy)
      turn.position.set(x, 0, z)
      turn.rotation.y = Math.PI
      scene.add(turn)
    }
  }
  across(0, 27)
  across(-10.1, 27.3)

  // The synth, the sequencer and the drum computer on the counter
  const studio = createStudio(shared, calm, onMusic)
  scene.add(studio.group)

  // Moving parts get a pivot of their own.
  const box = new THREE.Box3()
  const pivot = (object, place) => {
    box.setFromObject(object)
    const group = new THREE.Group()
    group.position.copy(place(box))
    scene.add(group)
    group.updateMatrixWorld(true)
    group.attach(object)
    group.userData.home = group.position.clone()
    group.userData.radius = box.getSize(new THREE.Vector3()).length() / 2
    return group
  }
  const centre = (b) => b.getCenter(new THREE.Vector3())
  const named = (test) => root.children.filter((o) => test.test(o.name)).sort((a, b) => a.name.localeCompare(b.name))

  const door = pivot(named(/^door/)[0], (b) => new THREE.Vector3(b.min.x, b.min.y, (b.min.z + b.max.z) / 2))
  const bell = pivot(named(/^bell/)[0], (b) => new THREE.Vector3((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2))
  const letters = named(/^letter/).map((o) => {
    const group = pivot(o, centre)
    const material = createToon('cream', shared)
    group.traverse((m) => m.isMesh && (m.material = material))
    group.userData.lamp = material.userData.uniforms.uSelf
    group.userData.push = 0
    return group
  })
  const covered = ({ x, y, z }) => Math.abs(x) > 3.9 && y > 1 && y < 2.25 && BAYS.some(([side, by]) => side === Math.sign(x) && Math.abs(by + z) < 0.92)
  const items = named(/^item/).map((o) => {
    const group = pivot(o, centre)
    group.userData.t = 0
    // Towards the aisle for the shelves, towards the street for the window.
    const { x, z } = group.position
    group.userData.out = z > -1 ? new THREE.Vector3(0, 0.05, 0) : new THREE.Vector3(-Math.sign(x) * 0.17, 0.03, 0)
    return group
  }).filter((group) => {
    // The pottery makes room for the photos.
    group.visible = !covered(group.position)
    return group.visible
  })

  // Photos
  const cardGeometry = new THREE.PlaneGeometry(PHOTO.w, PHOTO.h)
  const spotGeometry = new THREE.PlaneGeometry(0.84, 0.65)
  const frameGeometry = new THREE.BoxGeometry(PHOTO.w + 0.036, PHOTO.h + 0.034, 0.024)
  // A red frame for the photo you are at, like the button next to its name.
  const [plain, chosen] = ['cream', 'red'].map((name) => createToon(name, shared, null, { uIndoor: { value: 1 } }))
  const cards = photos.map((texture, i) => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    // Fill the 4:3 card.
    const ratio = texture.image.width / texture.image.height / (4 / 3)
    texture.repeat.set(Math.min(1, 1 / ratio), Math.min(1, ratio))
    texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2)
    const { side, y, z } = PLACES[i]
    const group = new THREE.Group()
    group.position.copy(at(side * PHOTO.x, y, z))
    group.rotation.set(-0.05, -side * Math.PI / 2, 0, 'YXZ')
    const mesh = new THREE.Mesh(cardGeometry, createPhoto(texture, cases[i].title))
    mesh.position.z = 0.0135
    const frame = new THREE.Mesh(frameGeometry, plain)
    group.add(frame, mesh)
    scene.add(group)
    // What the pointer feels: the whole spot on the shelf. It never moves, so
    // a photo that comes forward cannot slip away from under the pointer.
    const spot = new THREE.Mesh(spotGeometry)
    spot.position.copy(group.position).setX(side * (PHOTO.x - 0.08))
    spot.rotation.set(0, group.rotation.y, 0)
    spot.updateMatrixWorld()
    return { group, mesh, frame, spot, side, t: 0, knock: 0 }
  })

  const button = createPartyButton(shared)
  scene.add(button.group)
  // Coloured lamps on the beat, until you press it again.
  const party = () => {
    button.press()
    noise('thud')
    state.party = !state.party
    if (state.party) return studio.music(true)
    shared.uTint.value.setRGB(1, 1, 1)
    setPower()
  }

  // The clock tells the real time.
  const loose = cutLoose(named(/^inside/)[0], scene)
  const iron = createToon('iron', shared, null, { uIndoor: { value: 1 } })
  const [hours, minutes] = [[0.2, 0.026], [0.3, 0.017]].map(([long, wide], i) => {
    const hand = new THREE.Mesh(new THREE.BoxGeometry(wide, long, 0.012).translate(0, long / 2 - 0.03, 0), iron)
    hand.position.copy(at(0, 9.485 - i * 0.014, 2.5))
    scene.add(hand)
    return hand
  })
  const setClock = () => {
    const now = new Date()
    const m = now.getMinutes() + now.getSeconds() / 60
    minutes.rotation.z = (-m / 60) * Math.PI * 2
    hours.rotation.z = (-((now.getHours() % 12) + m / 60) / 12) * Math.PI * 2
  }

  // Things that answer when a marble hits them.
  const around = (p, w, h = w, d = w) => new THREE.Box3().setFromCenterAndSize(p, new THREE.Vector3(w, h, d))
  const zones = [
    ...[[-1.5, 6.7], [0, 6.7], [1.5, 6.7], [0, 2.2], [0, 4.4]].map(([x, y]) => ({ name: 'lamp', box: around(at(x, y, 2.45), 0.56, 0.34) })),
    ...cards.map((c, i) => ({ name: `card:${i}`, box: new THREE.Box3().setFromObject(c.group).expandByScalar(0.02) })),
    ...letters.map((l, i) => ({ name: `letter:${i}`, box: new THREE.Box3().setFromObject(l).expandByScalar(0.03) })),
    ...studio.boxes().map(({ name, box }) => ({ name, box })),
    { name: 'party', box: button.box },
    { name: 'bell', box: new THREE.Box3().setFromObject(bell).expandByScalar(0.03) },
  ]
  const sling = createSlingshot({
    scene, camera, shared, calm, zones,
    targets: [...items, ...loose],
    onChange: () => (renderer.shadowMap.needsUpdate = true),
    onHit(name) {
      const [what, i] = name.split(':')
      if (what === 'bell') {
        ding()
        ring()
        sling.tidy()
      } else if (what === 'party') party()
      else if (what === 'lamp') {
        // Out go the lights, and on again with the next one.
        state.dark = !state.dark
        noise('break')
        gsap.killTweensOf(power)
        gsap.to(power, { lamps: state.dark ? 0 : 1, duration: 0.12, onUpdate: setPower, onComplete: setPower })
      } else if (what === 'card') {
        noise('thud')
        gsap.killTweensOf(cards[i], 'knock')
        gsap.timeline().to(cards[i], { knock: 1, duration: 0.09 }).to(cards[i], { knock: 0, duration: 1.1, ease: 'elastic.out(1, 0.35)' })
      } else if (what === 'letter') {
        noise('tick')
        const m = letters[i].userData.lamp
        letters[i].userData.push = 2.4
        gsap.killTweensOf(m)
        gsap.timeline().to(m, { value: 0.1, duration: 0.05 }).to(m, { value: 0.7, duration: 0.08 }).to(m, { value: 0.1, duration: 0.3 }).to(m, { value: 1, duration: 0.2 })
      } else {
        // A machine: music, or something new when it was playing already.
        noise('thud')
        if (studio.playing()) studio.controls.fill(name)
        else studio.music(true)
      }
    },
  })

  const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 24), createSky(shared))
  scene.add(sky)

  // One low sun from the right, for hard painted shadows.
  const sun = new THREE.DirectionalLight(0xffffff, 1)
  sun.position.set(12, 13, 15)
  sun.target.position.set(0, 3, 0)
  sun.castShadow = true
  sun.shadow.mapSize.set(4096, 4096)
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 15, bottom: -12, near: 1, far: 50 })
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.02
  scene.add(sun, sun.target)

  const power = { lamps: 0 }
  const ring = () => {
    gsap.timeline()
      .to(bell.scale, { y: 0.9, duration: 0.07, ease: 'power2.out' })
      .to(bell.scale, { y: 1, duration: 0.3, ease: 'power2.out' })
  }
  const setPower = () => {
    shared.uLamps.value = power.lamps
    glow.color.copy(LAMP).multiplyScalar(0.35 + power.lamps * 1.5)
  }

  // The film
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.2, 0.6, 0.95)
  const film = new ShaderPass(FilmShader)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloom)
  composer.addPass(film)

  // The mirror image in the wet street, seen from below the ground.
  const puddles = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 })
  const below = new THREE.PerspectiveCamera()
  shared.tMirror.value = puddles.texture

  const state = { view: '/', scroll: 0, pointer: new THREE.Vector2(), px: 0, py: 0, drawn: false, active: -1, portrait: 0, quality: 1, slow: 0, time: 0, yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, dragging: false, focus: 0, touring: false, gaze: 0, mouse: false, onPage: false, onTag: false, pointed: -1, rush: 0, locked: false, dark: false, party: false, tick: 0 }
  // Walking around with the keys. `w` is how much of the camera it has.
  const roam = { on: false, w: 0, pos: new THREE.Vector3(), yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, keys: [0, 0], speed: new THREE.Vector2(), synced: 0 }
  const pos = new THREE.Vector3()
  const look = new THREE.Vector3()
  const near = { pos: new THREE.Vector3(), look: new THREE.Vector3() }
  const UP = new THREE.Vector3(0, 1, 0)
  const turned = new THREE.Quaternion()
  const tilt = new THREE.Euler(0, 0, 0, 'YXZ')
  const facing = new THREE.Vector3()
  const to = new THREE.Vector3()

  function resize() {
    const w = canvas.clientWidth || window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, w * h > 2.4e6 ? 1.25 : 1.75) * state.quality
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h, false)
    composer.setPixelRatio(dpr)
    composer.setSize(w, h)
    puddles.setSize(Math.round(w * dpr * 0.5), Math.round(h * dpr * 0.5))
    shared.uSize.value = [w * dpr, h * dpr]
    film.uniforms.uPixel.value = [1 / (w * dpr), 1 / (h * dpr)]
    film.uniforms.uLine.value = Math.max(0.75, dpr * 0.62)
    film.uniforms.uAspect.value = w / h
    camera.aspect = w / h
    state.portrait = range(camera.aspect, 1.25, 0.5)
    camera.fov = 42 + state.portrait * 16
    camera.updateProjectionMatrix()
  }

  // The walk itself, by scroll position.
  function along(s, pos, look) {
    let i = 0
    while (i < STREET.length - 2 && s > STREET[i + 1].p) i++
    const [a, b] = [STREET[i], STREET[i + 1]]
    const t = range(s, a.p, b.p)
    // Catmull-Rom, so the walk has no corners.
    const a0 = STREET[Math.max(0, i - 1)]
    const b1 = STREET[Math.min(STREET.length - 1, i + 2)]
    const h = b.p - a.p
    for (const [out, key] of [[pos, 'pos'], [look, 'look']]) {
      for (const axis of ['x', 'y', 'z']) {
        const m0 = i === 0 ? 0 : ((b[key][axis] - a0[key][axis]) / (b.p - a0.p)) * h
        const m1 = i === STREET.length - 2 ? 0 : ((b1[key][axis] - a[key][axis]) / (b1.p - a.p)) * h
        const t2 = t * t
        const t3 = t2 * t
        out[axis] = (2 * t3 - 3 * t2 + 1) * a[key][axis] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[key][axis] + (t3 - t2) * m1
      }
    }
  }

  function place() {
    const view = VIEWS[state.view]
    if (view) {
      pos.copy(view.pos)
      look.copy(view.look)
      // On a phone the subject sits in the top half, above the text.
      if (state.view === '/contact') look.x += 0.24 * state.portrait
    } else {
      const s = state.scroll
      along(s, pos, look)
      const far = 1 - ease(range(s, 0, 0.24))
      pos.z += far * state.portrait * 5.5
      // On a phone the walk stays in the middle, except along the shelves.
      const shelves = range(s, 0.3, WALK.left[0]) * range(s, 0.88, WALK.right[1])
      pos.x *= 1 - state.portrait * 0.8 * (1 - shelves)
      // Your eyes go to the photo that is next.
      look.y += state.gaze
      look.x += far * state.portrait * 2.7
      look.y -= far * state.portrait * 0.6
      // On a phone the synth and the bell do not fit side by side.
      look.x -= state.portrait * 0.75 * range(s, 0.82, 0.88) * range(s, 0.95, 0.89)
    }
    if (state.focus > 0) {
      studio.view(camera, near.pos, near.look)
      pos.lerp(near.pos, state.focus)
      look.lerp(near.look, state.focus)
    }
    // The camera leans a little with the mouse, less when something is close.
    const lean = clamp(pos.distanceTo(look) / 9, 0.05, 1) * (1 - state.focus)
    camera.position.set(pos.x + state.px * 0.7 * lean, pos.y + state.py * 0.3 * lean, pos.z)
    camera.lookAt(look)
    camera.quaternion.premultiply(turned.setFromAxisAngle(UP, state.yaw * (1 - state.focus)))
    camera.rotateX(state.pitch * (1 - state.focus))
    if (roam.w > 0) {
      camera.position.lerp(roam.pos, roam.w)
      camera.quaternion.slerp(turned.setFromEuler(tilt.set(roam.pitch, roam.yaw, 0)), roam.w)
    }
  }

  // The scroll position that belongs to a spot on the floor, so the page
  // follows when you walk and scrolling takes over where you are.
  const trail = Array.from({ length: 401 }, (_, i) => {
    const spot = { p: i / 400, pos: new THREE.Vector3(), look: new THREE.Vector3() }
    along(spot.p, spot.pos, spot.look)
    return spot
  })
  const nearestStep = ({ x, z }) => {
    let best = null
    for (const { p, pos: q } of trail) {
      if (z < 0 !== q.z < 0) continue
      const d = Math.hypot(q.x - x, q.z - z) + Math.abs(p - state.scroll) * 2
      if (!best || d < best.d) best = { p, d }
    }
    return best.p
  }
  const onFloor = (x, z) => FLOOR.some(([x0, z0, x1, z1]) => x >= x0 && x <= x1 && z >= z0 && z <= z1)
  function startRoam() {
    gsap.killTweensOf(roam)
    tilt.setFromQuaternion(camera.quaternion)
    roam.pos.copy(camera.position)
    // Step back onto the floor if the walk was just outside it.
    if (!onFloor(roam.pos.x, roam.pos.z)) {
      const [x0, z0, x1, z1] = FLOOR[roam.pos.z < -1.4 ? 0 : roam.pos.z < 1.25 ? 1 : 2]
      roam.pos.x = clamp(roam.pos.x, x0, x1)
      roam.pos.z = clamp(roam.pos.z, z0, z1)
    }
    roam.yaw = roam.toYaw = tilt.y
    roam.pitch = roam.toPitch = tilt.x
    roam.speed.set(0, 0)
    roam.synced = state.scroll
    roam.on = true
    roam.w = 1
  }
  function stopRoam(instant) {
    roam.keys = [0, 0]
    if (!roam.w) return
    roam.on = false
    state.yaw = state.toYaw = state.pitch = state.toPitch = 0
    gsap.killTweensOf(roam)
    gsap.to(roam, { w: 0, duration: instant || calm ? 0 : 1.1, ease: 'power2.inOut' })
  }
  function walk(dt) {
    const [ahead, aside] = roam.keys
    if ((ahead || aside) && !roam.on && state.view === '/' && !state.touring && state.focus < 0.02) startRoam()
    if (!roam.on) return
    const pace = roam.pos.z > 0.5 ? 7 : 4
    const k = 1 - Math.exp(-dt * 9)
    const size = pace / (Math.hypot(ahead, aside) || 1)
    const [sin, cos] = [Math.sin(roam.yaw), Math.cos(roam.yaw)]
    roam.speed.x += ((aside * cos - ahead * sin) * size - roam.speed.x) * k
    roam.speed.y += ((-aside * sin - ahead * cos) * size - roam.speed.y) * k
    // Near the front you drift towards the door, and your eyes come down.
    if (roam.speed.y * (roam.pos.z > 0 ? -1 : 1) > 0.5 && roam.pos.z < 7 && roam.pos.z > -2.6 && Math.abs(roam.pos.x) < 2.4) roam.speed.x -= roam.pos.x * 28 * dt
    if (ahead && !state.dragging && !state.locked) roam.toPitch *= Math.exp(-dt * 0.9)
    // One direction at a time, so you slide along the shelves.
    const x = roam.pos.x + roam.speed.x * dt
    if (onFloor(x, roam.pos.z)) roam.pos.x = x
    const z = roam.pos.z + roam.speed.y * dt
    if (onFloor(roam.pos.x, z)) roam.pos.z = z
    roam.pos.y += (1.6 - roam.pos.y) * (1 - Math.exp(-dt * 3))
    const turn = calm ? 1 : 1 - Math.exp(-dt * (state.dragging ? 16 : 6))
    roam.yaw += (roam.toYaw - roam.yaw) * turn
    roam.pitch += (roam.toPitch - roam.pitch) * turn
    if (!ahead && !aside) return
    const p = nearestStep(roam.pos)
    if (Math.abs(p - roam.synced) > 0.002) {
      roam.synced = p
      onWalk?.(p)
    }
  }

  const ray = new THREE.Raycaster()
  const sphere = new THREE.Sphere()
  const mouse = new THREE.Vector2()
  // From pixels to the picture; a scrollbar is not part of it.
  const toPicture = (v, x, y) => v.set((x / (canvas.clientWidth || window.innerWidth)) * 2 - 1, 1 - (y / (canvas.clientHeight || window.innerHeight)) * 2)
  const aim = (x, y) => {
    // Without a place it is the middle: that is where you look with a locked mouse.
    ray.setFromCamera(x == null ? mouse.set(0, 0) : toPicture(mouse, x, y), camera)
    return ray.ray
  }
  const touched = (group, grow = 1) => {
    sphere.set(group.userData.home, group.userData.radius * grow)
    return ray.ray.intersectsSphere(sphere)
  }

  const spots = cards.map((c) => c.spot)
  // The photo under the pointer, unless the counter or a wall is in front.
  const pointedCard = () => {
    if (camera.position.z > -0.3) return -1
    const hit = ray.intersectObjects(spots, false)[0]
    return hit && hit.distance < 7.5 ? spots.indexOf(hit.object) : -1
  }

  function update(dt) {
    const k = 1 - Math.exp(-dt * 5)
    state.px += (state.pointer.x - state.px) * k
    state.py += (state.pointer.y - state.py) * k
    // Looking around: free inside, about half a turn on the street.
    if (pos.z > 0) state.toYaw = clamp(state.toYaw, -1.5, 1.5)
    const glide = calm ? 1 : 1 - Math.exp(-dt * (state.dragging ? 16 : 5))
    state.yaw += (state.toYaw - state.yaw) * glide
    state.pitch += (state.toPitch - state.pitch) * glide
    walk(dt)
    place()

    const view = VIEWS[state.view]
    const open = view ? (view.closed ? 0 : 1) : ease(range(state.scroll, WALK.doorOpens, WALK.doorOpen))
    const angle = open * 1.62
    if (Math.abs(door.rotation.y - angle) > 0.001 || !state.drawn) {
      door.rotation.y = angle
      renderer.shadowMap.needsUpdate = true
    }

    const inside = camera.position.z < 0
    camera.updateMatrixWorld()
    ray.setFromCamera(state.pointer, camera)
    for (const l of letters) {
      const push = !inside && touched(l, 0.75) ? 1 : 0
      l.userData.push += (push - l.userData.push) * k
      l.position.z = l.userData.home.z - l.userData.push * 0.1
    }
    // Photos rest while they rush by, and keep still while you reach for the tag.
    const showCards = !view && state.focus < 0.5
    state.rush = roam.on && (roam.keys[0] || roam.keys[1]) ? 0.12 : Math.max(0, state.rush - dt)
    if (!showCards || state.dragging || !state.mouse || sling.isArmed() || (state.rush > 0 && !state.locked)) state.pointed = -1
    else if (!state.onTag) state.pointed = state.onPage ? pointedCard() : -1
    const { pointed } = state
    let nearest = null
    if (pointed < 0 && !sling.isArmed() && !state.dragging && !state.touring) for (const it of items) {
      if (!touched(it, 0.8)) continue
      const d = it.userData.home.distanceToSquared(camera.position)
      if (d < 36 && (!nearest || d < nearest.d)) nearest = { it, d }
    }
    for (const it of items) {
      const u = it.userData
      if (u.gone) continue
      u.t += ((nearest?.it === it ? 1 : 0) - u.t) * k
      it.position.copy(u.home).addScaledVector(u.out, u.t)
      it.rotation.y = u.t * 0.7
    }

    // The photo you are at: the one you point at, or else by scroll, or the one
    // you look at when you walk.
    let active = -1
    if (showCards && roam.on) {
      camera.getWorldDirection(facing)
      let best = 0.93
      cards.forEach((c, i) => {
        to.copy(c.group.position).sub(camera.position)
        const far = to.length()
        const straight = to.dot(facing) / far
        if (camera.position.z < -0.3 && far < 3.2 && straight > best) [best, active] = [straight, i]
      })
    } else if (showCards) {
      for (const [i, [a, b]] of [WALK.left, WALK.right].entries()) {
        if (state.scroll > a - 0.012 && state.scroll < b + 0.008) active = i * 8 + Math.min(7, Math.floor(range(state.scroll, a, b) * 8))
      }
    }
    // No name tag while you look the other way.
    if (state.touring || Math.cos(state.yaw) < 0.8) active = -1
    const gaze = active >= 0 && !roam.on ? (cards[active].group.position.y - 1.62) * 0.3 : 0
    state.gaze += (gaze - state.gaze) * (calm ? 1 : 1 - Math.exp(-dt * 4))
    if (pointed >= 0) active = pointed
    cards.forEach((c, i) => {
      // The one you are at comes forward on its shelf.
      const quick = calm ? 1 : 1 - Math.exp(-dt * 9)
      c.t += ((active === i ? 1 : 0) - c.t) * quick
      c.group.position.x = c.side * (PHOTO.x - 0.16 * c.t)
      c.frame.material = active === i ? chosen : plain
      c.group.rotation.x = -0.05 - c.knock * 0.4
      const h = c.mesh.material.userData.hover
      // The photo stays clear when you aim with your eyes.
      h.value += ((pointed === i && !state.locked ? 1 : 0) - h.value) * quick
    })
    studio.update(dt, state.time)
    studio.outside(view ? 0 : range(camera.position.z, -0.6, 1.6))
    sling.update(dt, state.pointer)
    if ((state.tick -= dt) < 0) {
      state.tick = 1
      setClock()
    }
    // The lamps dance along with the kick.
    if (studio.beat() > 0.01 && !calm) glow.color.copy(LAMP).multiplyScalar(0.35 + power.lamps * (1.5 + studio.beat() * 1.2))
    // The party: coloured lamps, and the room on the beat.
    if (state.party) {
      const hue = (state.time * 0.11) % 1
      shared.uTint.value.setHSL(hue, 1, 0.68)
      if (!calm) shared.uLamps.value = power.lamps * (0.7 + 0.5 * studio.beat())
      glow.color.setHSL(hue, 1, 0.6).multiplyScalar(0.5 + power.lamps * (1 + studio.beat()))
    }
    if (active !== state.active) {
      state.active = active
      onActive?.(active)
    }
  }

  // Only the street needs the wet ground, so it stays out of its own mirror.
  const streets = []
  root.traverse((o) => o.isMesh && ['ground', 'road'].includes(o.name.split('_')[0]) && streets.push(o))
  const showStreet = (on) => streets.forEach((o) => (o.visible = on))

  function render() {
    camera.getWorldDirection(facing)
    if (camera.position.z > 0.4 || facing.z > 0.1) {
      below.copy(camera, false)
      below.position.y = -camera.position.y
      below.up.set(0, 1, 0)
      below.lookAt(below.position.x + facing.x, below.position.y - facing.y, below.position.z + facing.z)
      showStreet(false)
      renderer.setRenderTarget(puddles)
      renderer.clear()
      renderer.render(scene, below)
      renderer.setRenderTarget(null)
      showStreet(true)
    }
    film.uniforms.uRain.value = range(camera.position.z, 0.3, 3)
    film.uniforms.uDrift.value = camera.position.x * 0.12
    film.uniforms.uTime.value = shared.uTime.value = state.time
    composer.render()
    state.drawn = true
  }

  let last = 0
  let running = false
  const frame = () => {
    if (!running) return
    const now = performance.now()
    const dt = (now - last) / 1000
    // A slow device gets fewer pixels instead of fewer frames.
    state.slow = dt > 0.024 && dt < 0.2 ? state.slow + 1 : Math.max(0, state.slow - 0.5)
    if (state.slow > 30 && state.quality > 0.5) {
      state.slow = 0
      state.quality -= 0.17
      resize()
    }
    if (!calm) state.time += Math.min(0.05, dt)
    update(Math.min(0.05, dt))
    last = now
    render()
  }

  const onPointer = (e) => {
    state.mouse = e.pointerType !== 'touch'
    if (!state.mouse) return
    if (state.locked) {
      state.pointer.set(0, 0)
      state.onPage = true
      state.onTag = false
      return
    }
    toPicture(state.pointer, e.clientX, e.clientY)
    state.onTag = Boolean(e.target.closest?.('.tag'))
    state.onPage = Boolean(e.target.closest?.('.walk')) && !e.target.closest('a, button, .panel')
  }
  const onLeave = () => (state.mouse = false)
  window.addEventListener('pointermove', onPointer, { passive: true })
  document.documentElement.addEventListener('pointerleave', onLeave)
  window.addEventListener('resize', resize)
  resize()
  update(0)
  scene.updateMatrixWorld(true)
  // Build the shaders in the background, so the counter keeps running.
  await renderer.compileAsync(scene, camera)
  setPower()
  update(0)
  render()
  gsap.ticker.add(frame)

  return {
    setView(path) {
      state.view = path === '/' || VIEWS[path] ? path : '/closed'
      state.drawn = false
      stopRoam(true)
      sling.arm(false)
      state.yaw = state.pitch = state.toYaw = state.toPitch = 0
    },
    setScroll(p) {
      if (roam.on) {
        // The page follows your feet; only your own scrolling takes over.
        if (Math.abs(p - roam.synced) > 0.0015) stopRoam()
        state.scroll = p
        return
      }
      // Walking on turns you back to the way ahead.
      if (Math.abs(p - state.scroll) > 0.0004 && !state.dragging) {
        state.toYaw = Math.round(state.toYaw / (Math.PI * 2)) * Math.PI * 2
        state.toPitch = 0
      }
      if (Math.abs(p - state.scroll) > 0.0006) state.rush = 0.12
      state.scroll = p
    },
    setRunning(on) {
      if (on && !running) last = performance.now()
      running = on
    },
    // Lamps first, then the letters on the sign one by one.
    lightsOn(instant) {
      gsap.killTweensOf(power)
      gsap.to(power, { lamps: 1, duration: instant ? 0 : 0.9, ease: 'power2.inOut', onUpdate: setPower, onComplete: setPower })
      letters.forEach((l, i) => {
        const m = l.userData.lamp
        gsap.killTweensOf(m)
        if (instant) return void (m.value = 1)
        const tl = gsap.timeline({ delay: 0.5 + i * 0.11 })
        tl.to(m, { value: 0.8, duration: 0.05 }).to(m, { value: 0.15, duration: 0.07 }).to(m, { value: 1, duration: 0.25 })
      })
    },
    ring,
    // Look with the mouse itself, like in a game. Straight away, no easing.
    lock(on) {
      state.locked = on
      if (!on) return
      state.mouse = true
      state.onPage = true
      state.pointer.set(0, 0)
    },
    look(dx, dy) {
      if (!roam.on) {
        if (state.view !== '/' || state.touring || state.focus > 0.02) return
        startRoam()
      }
      const [x, y] = [dx, dy].map((d) => clamp(d, -160, 160) * 0.0021)
      roam.yaw = roam.toYaw = roam.yaw - x
      roam.pitch = roam.toPitch = clamp(roam.pitch - y, -1.2, 1.2)
    },
    // The slingshot: take it or put it back, pull it, and shoot at a place on
    // the screen (or straight ahead).
    sling: {
      listen: sling.listen,
      arm: sling.arm,
      pull: sling.pull,
      fire: (x, y) => sling.fire(aim(x, y)),
    },
    music: studio.music,
    pause: studio.pause,
    party,
    // Drag to look around, in pixels.
    turn(dx, dy) {
      state.dragging = true
      const reach = camera.fov / 42 / window.innerHeight
      if (roam.on) {
        roam.toYaw += dx * reach * 1.3
        roam.toPitch = clamp(roam.toPitch + dy * reach * 0.8, -0.7, 0.7)
        return
      }
      state.toYaw += dx * reach * 1.3
      state.toPitch = clamp(state.toPitch + dy * reach * 0.8, -0.7, 0.7)
    },
    letGo(vx = 0) {
      state.dragging = false
      ;(roam.on ? roam : state).toYaw += clamp((vx / window.innerHeight) * 9, -0.7, 0.7)
    },
    // The keys that are down: forward or back, and right or left.
    walk(ahead, aside) {
      roam.keys = [ahead, aside]
    },
    // Walk up to a machine ('synth', 'sequencer', 'drums' or 'all'), or step back.
    play(name) {
      const on = Boolean(name)
      state.touring = on
      if (on) {
        stopRoam()
        sling.arm(false)
      }
      gsap.to(state, { focus: on ? 1 : 0, duration: calm ? 0 : 1.3, ease: 'power3.inOut', overwrite: 'auto' })
      if (on) {
        state.toPitch = 0
        state.toYaw = Math.round(state.toYaw / (Math.PI * 2)) * Math.PI * 2
        studio.start(name)
      } else studio.stop()
    },
    synth: {
      ...studio.controls,
      down: (x, y) => studio.controls.down(aim(x, y), y),
      move: (x, y) => studio.controls.move(aim(x, y), y),
      where(id) {
        const p = studio.where(id).project(camera)
        return [((p.x + 1) / 2) * (canvas.clientWidth || window.innerWidth), ((1 - p.y) / 2) * (canvas.clientHeight || window.innerHeight)]
      },
    },
    // What is under a click: 'bell', a machine, the index of a photo, or null.
    pick(clientX, clientY) {
      aim(clientX, clientY)
      if (camera.position.distanceTo(bell.position) < 2.4 && touched(bell)) return 'bell'
      if (sling.hit(ray.ray)) return 'slingshot'
      if (camera.position.distanceTo(button.group.position) < 4.5 && ray.ray.intersectsBox(button.box)) return 'party'
      const card = pointedCard()
      if (card >= 0) return card
      return camera.position.z < -3.2 ? studio.hit(ray.ray) : null
    },
    resize,
    destroy() {
      gsap.ticker.remove(frame)
      window.removeEventListener('pointermove', onPointer)
      document.documentElement.removeEventListener('pointerleave', onLeave)
      window.removeEventListener('resize', resize)
      scene.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose?.()
      })
      studio.destroy()
      button.destroy()
      cards.forEach((c) => c.mesh.material.userData.label.value.dispose())
      photos.forEach((t) => t.dispose())
      composer.dispose()
      bloom.dispose()
      puddles.dispose()
      for (const t of [...bakes, painted]) t.dispose()
      renderer.dispose()
    },
  }
}
