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
import { WALK } from './path'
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
const FIRST_CARD = 2.3
const CARD_GAP = 0.2

const STREET = [
  { p: 0, pos: at(1.2, -18, 1.75), look: at(-3, 0, 4.7) },
  { p: 0.15, pos: at(0.4, -8.2, 1.6), look: at(0, 0, 2.75) },
  { p: 0.29, pos: at(0, -2.7, 1.6), look: at(0, 1, 1.75) },
  { p: WALK.firstCard, pos: at(0, 0.8, 1.6), look: at(0, 5, 1.62) },
  { p: WALK.lastCard, pos: at(0, 4.35, 1.6), look: at(0, 8.4, 1.5) },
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

export async function createShop({ canvas, cases, onProgress, onActive }) {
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
  const shared = { tSky: { value: painted }, tMirror: { value: null }, uSize: { value: [1, 1] }, uTime: { value: 0 }, uLamps: { value: 0 } }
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
  const studio = createStudio(shared, calm)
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
  const items = named(/^item/).map((o) => {
    const group = pivot(o, centre)
    group.userData.t = 0
    // Towards the aisle for the shelves, towards the street for the window.
    const { x, z } = group.position
    group.userData.out = z > -1 ? new THREE.Vector3(0, 0.05, 0) : new THREE.Vector3(-Math.sign(x) * 0.17, 0.03, 0)
    return group
  })

  // Photos
  const cardGeometry = new THREE.PlaneGeometry(1, 0.75, 12, 12)
  const cordGeometry = new THREE.BoxGeometry(0.006, 1, 0.006).translate(0, 0.5, 0)
  const cordMaterial = createToon('iron', shared, null, { uIndoor: { value: 1 } })
  const cards = photos.map((texture, i) => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    // Fill the 4:3 card.
    const ratio = texture.image.width / texture.image.height / (4 / 3)
    texture.repeat.set(Math.min(1, 1 / ratio), Math.min(1, ratio))
    texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2)
    const group = new THREE.Group()
    const mesh = new THREE.Mesh(cardGeometry, createPhoto(texture, cases[i].title))
    group.add(mesh)
    for (const x of [-0.4, 0.4]) {
      const cord = new THREE.Mesh(cordGeometry, cordMaterial)
      cord.position.set(x, 0.37, 0)
      cord.scale.y = 3
      group.add(cord)
    }
    scene.add(group)
    return { group, mesh, side: i % 2 ? 1 : -1, y: FIRST_CARD + i * CARD_GAP }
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

  const state = { view: '/', scroll: 0, speed: 0, pointer: new THREE.Vector2(), px: 0, py: 0, drawn: false, active: -1, portrait: 0, quality: 1, slow: 0, time: 0, yaw: 0, pitch: 0, toYaw: 0, toPitch: 0, dragging: false, focus: 0, touring: false }
  const pos = new THREE.Vector3()
  const look = new THREE.Vector3()
  const near = { pos: new THREE.Vector3(), look: new THREE.Vector3() }
  const UP = new THREE.Vector3(0, 1, 0)
  const turned = new THREE.Quaternion()
  const facing = new THREE.Vector3()

  function resize() {
    const w = window.innerWidth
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
    state.spread = 0.36 - state.portrait * 0.2
    for (const c of cards) c.group.scale.setScalar(0.42 - state.portrait * 0.09)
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
      const far = 1 - ease(range(s, 0, 0.24))
      pos.z += far * state.portrait * 5.5
      pos.x *= 1 - state.portrait * 0.8
      look.x += far * state.portrait * 2.7
      look.y -= far * state.portrait * 0.6
      // On a phone the synth and the bell do not fit side by side.
      look.x -= state.portrait * 0.75 * range(s, 0.82, 0.88) * range(s, 0.95, 0.89)
    }
    if (!view) pos.x += Math.sin(range(state.scroll, WALK.firstCard, WALK.lastCard) * Math.PI * 8) * 0.05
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
  }

  const ray = new THREE.Raycaster()
  const sphere = new THREE.Sphere()
  const mouse = new THREE.Vector2()
  const aim = (x, y) => {
    ray.setFromCamera(mouse.set((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2), camera)
    return ray.ray
  }
  const touched = (group, grow = 1) => {
    sphere.set(group.position, group.userData.radius * grow)
    return ray.ray.intersectsSphere(sphere)
  }

  // The photo under the pointer, unless the counter or a wall is in front.
  const pointedCard = () => {
    const hit = ray.intersectObjects(cards.filter((c) => c.group.visible).map((c) => c.mesh), false)[0]
    return hit && hit.distance < 3 ? cards.findIndex((c) => c.mesh === hit.object) : -1
  }

  function update(dt) {
    const k = 1 - Math.exp(-dt * 5)
    state.px += (state.pointer.x - state.px) * k
    state.py += (state.pointer.y - state.py) * k
    state.speed *= Math.exp(-dt * 6)
    // Looking around: free inside, about half a turn on the street.
    if (pos.z > 0) state.toYaw = clamp(state.toYaw, -1.5, 1.5)
    const glide = calm ? 1 : 1 - Math.exp(-dt * (state.dragging ? 16 : 5))
    state.yaw += (state.toYaw - state.yaw) * glide
    state.pitch += (state.toPitch - state.pitch) * glide
    place()

    const view = VIEWS[state.view]
    const open = view ? (view.closed ? 0 : 1) : ease(range(state.scroll, WALK.doorOpens, WALK.doorOpen))
    const angle = open * 1.62
    if (Math.abs(door.rotation.y - angle) > 0.001 || !state.drawn) {
      door.rotation.y = angle
      renderer.shadowMap.needsUpdate = true
    }

    const inside = camera.position.z < 0
    ray.setFromCamera(state.pointer, camera)
    for (const l of letters) {
      const push = !inside && touched(l, 0.75) ? 1 : 0
      l.userData.push += (push - l.userData.push) * k
      l.position.z = l.userData.home.z - l.userData.push * 0.1
    }
    let nearest = null
    if (!state.dragging && !state.touring) for (const it of items) {
      if (!touched(it, 0.8)) continue
      const d = it.userData.home.distanceToSquared(camera.position)
      if (d < 36 && (!nearest || d < nearest.d)) nearest = { it, d }
    }
    for (const it of items) {
      const u = it.userData
      u.t += ((nearest?.it === it ? 1 : 0) - u.t) * k
      it.position.copy(u.home).addScaledVector(u.out, u.t)
      it.rotation.y = u.t * 0.7
    }

    let active = -1
    let best = 9
    const showCards = !view && state.focus < 0.5
    const pointed = showCards && !state.dragging && state.mouse ? pointedCard() : -1
    cards.forEach((c, i) => {
      const ahead = camera.position.z - c.group.position.z
      c.group.visible = showCards
      if (!c.group.visible) return
      // Each photo hangs near the middle, turns to you and swings out of the way.
      const aside = ease(range(ahead, 0.92, 0.3))
      const facing = ease(range(ahead, 1.9, 1.05))
      // Once you are past, it turns around for when you look back.
      const past = ease(range(ahead, 0.02, -0.5))
      c.group.position.copy(at(c.side * (state.spread + aside * 0.52 + (1 - facing) * 0.16), c.y, 1.62 + (c.side > 0 ? 0.03 : -0.02)))
      c.group.rotation.y = -c.side * (0.1 + (1 - facing) * 0.3 + aside * 0.7 * (1 - past) + past * (Math.PI - 0.2))
      c.group.rotation.x = clamp(state.speed * 0.5, -0.5, 0.5) * (0.7 + (i % 3) * 0.2)
      c.mesh.material.userData.bend.value = clamp(state.speed * 0.25, -0.18, 0.18)
      const h = c.mesh.material.userData.hover
      h.value += ((pointed === i ? 1 : 0) - h.value) * (calm ? 1 : 1 - Math.exp(-dt * 9))
      const d = Math.abs(ahead - 1.05)
      if (ahead > 0.5 && d < best) [best, active] = [d, i]
    })
    if (view || state.scroll < WALK.doorOpen + 0.02 || state.scroll > WALK.lastCard + 0.02) active = -1
    studio.update(dt, state.time)
    // The lamps dance along with the kick.
    if (studio.beat() > 0.01 && !calm) glow.color.copy(LAMP).multiplyScalar(0.35 + power.lamps * (1.5 + studio.beat() * 1.2))
    // No name tag while you look the other way.
    if (state.touring || Math.cos(state.yaw) < 0.8) active = -1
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
    state.pointer.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
  }
  window.addEventListener('pointermove', onPointer, { passive: true })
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
      state.yaw = state.pitch = state.toYaw = state.toPitch = 0
    },
    setScroll(p) {
      // Walking on turns you back to the way ahead.
      if (Math.abs(p - state.scroll) > 0.0004 && !state.dragging) {
        state.toYaw = Math.round(state.toYaw / (Math.PI * 2)) * Math.PI * 2
        state.toPitch = 0
      }
      state.speed += (p - state.scroll) * 14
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
    ring() {
      gsap.timeline()
        .to(bell.scale, { y: 0.9, duration: 0.07, ease: 'power2.out' })
        .to(bell.scale, { y: 1, duration: 0.3, ease: 'power2.out' })
    },
    // Drag to look around, in pixels.
    turn(dx, dy) {
      state.dragging = true
      const reach = camera.fov / 42 / window.innerHeight
      state.toYaw += dx * reach * 1.3
      state.toPitch = clamp(state.toPitch + dy * reach * 0.8, -0.7, 0.7)
    },
    letGo(vx = 0) {
      state.dragging = false
      state.toYaw += clamp((vx / window.innerHeight) * 9, -0.7, 0.7)
    },
    // Walk up to a machine ('synth', 'sequencer', 'drums' or 'all'), or step back.
    play(name) {
      const on = Boolean(name)
      state.touring = on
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
        return [((p.x + 1) / 2) * window.innerWidth, ((1 - p.y) / 2) * window.innerHeight]
      },
    },
    // What is under a click: 'bell', a machine, the index of a photo, or null.
    pick(clientX, clientY) {
      aim(clientX, clientY)
      if (camera.position.distanceTo(bell.position) < 2.4 && touched(bell)) return 'bell'
      const card = pointedCard()
      if (card >= 0) return card
      return camera.position.z < -3.2 ? studio.hit(ray.ray) : null
    },
    resize,
    destroy() {
      gsap.ticker.remove(frame)
      window.removeEventListener('pointermove', onPointer)
      window.removeEventListener('resize', resize)
      scene.traverse((o) => {
        o.geometry?.dispose()
        o.material?.dispose?.()
      })
      studio.destroy()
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
