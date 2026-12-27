import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import gsap from 'gsap'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { FilmShader } from './film'
import { createGlow, createPhoto, createSky, dress, SURFACE_OF } from './materials'
import { WALK } from './path'

// Model coordinates are Blender's: x to the right, y into the shop, z up.
const at = (x, y, z) => new THREE.Vector3(x, z, -y)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const range = (v, a, b) => clamp((v - a) / (b - a))
const ease = (t) => t * t * (3 - 2 * t)

const LAMP = new THREE.Color('#ffb566')
const SIGN = new THREE.Color('#ffd9a3')
// Baked light is stored divided by 1.25 (see models/light.py).
const BAKED = Math.PI * 1.25
const EXPOSURE = { inside: 14.5, outside: 1.5, ground: 9 }
const BAKES = ['inside', 'outside', 'ground']
const FIRST_CARD = 2.3
const CARD_GAP = 0.2

const STREET = [
  { p: 0, pos: at(1.2, -18, 1.75), look: at(-3, 0, 4.7) },
  { p: 0.15, pos: at(0.4, -8.2, 1.6), look: at(0, 0, 2.75) },
  { p: 0.29, pos: at(0, -2.7, 1.6), look: at(0, 1, 1.75) },
  { p: WALK.firstCard, pos: at(0, 0.8, 1.6), look: at(0, 5, 1.62) },
  { p: WALK.lastCard, pos: at(0, 4.35, 1.6), look: at(0, 8.4, 1.5) },
  { p: 0.88, pos: at(0.1, 5.35, 1.66), look: at(-0.45, 9, 1.5) },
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
  const total = cases.length + 7
  let loaded = 0
  const step = (value) => {
    onProgress?.(++loaded / total)
    return value
  }
  const textures = new THREE.TextureLoader()
  const [gltf, bakes, ...photos] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/media/shop.glb').then(step),
    Promise.all(BAKES.flatMap((n) => ['light', 'shade'].map((kind) => textures.loadAsync(`/media/light/${n}-${kind}.avif`).then(step)))),
    ...cases.map((c) => textures.loadAsync(c.img).then(step)),
  ])

  // Materials come with the model; here they get their baked light and surface.
  const light = {}
  BAKES.forEach((name, i) => {
    const [map, shade] = [bakes[i * 2], bakes[i * 2 + 1]]
    for (const t of [map, shade]) t.flipY = false
    map.colorSpace = THREE.SRGBColorSpace
    light[name] = { map, shade }
  })
  const wet = { tMirror: { value: null }, uSize: { value: [1, 1] }, uTime: { value: 0 } }
  const glow = createGlow(LAMP.clone().multiplyScalar(0.05))
  const lit = createGlow(new THREE.Color('#e0a25c').multiplyScalar(0.55))
  const glass = new THREE.MeshStandardMaterial({ color: 0x0a1216, roughness: 0.04, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })
  const made = new Map()
  const bakeOf = (o) => {
    for (let n = o; n; n = n.parent) {
      if (/^(inside|item)/.test(n.name)) return 'inside'
      if (/^(outside|door)/.test(n.name)) return 'outside'
      if (/^ground/.test(n.name)) return 'ground'
    }
    return ''
  }
  const materialFor = (o) => {
    const name = o.material.name.replace(/\.\d+$/, '')
    if (name === 'glow') return glow
    if (name === 'lit') return lit
    if (name === 'glass') return glass
    const bake = bakeOf(o)
    const key = `${bake}:${name}`
    if (!made.has(key)) {
      const m = o.material.clone()
      m.side = THREE.DoubleSide
      if (bake) {
        m.lightMap = light[bake].map
        m.aoMap = light[bake].shade
        m.lightMapIntensity = 0
        m.userData.exposure = EXPOSURE[bake] * BAKED
      }
      m.userData.inside = bake === 'inside' || /^bell/.test(o.parent?.name || o.name)
      made.set(key, dress(m, SURFACE_OF[name], wet))
    }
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
    const material = new THREE.MeshStandardMaterial({ color: 0xd9cfbd, roughness: 0.5, emissive: SIGN, emissiveIntensity: 0 })
    group.traverse((m) => m.isMesh && (m.material = material))
    group.userData.material = material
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
  const cordMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.8 })
  const cards = photos.map((texture, i) => {
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8
    // Fill the 4:3 card.
    const ratio = texture.image.width / texture.image.height / (4 / 3)
    texture.repeat.set(Math.min(1, 1 / ratio), Math.min(1, ratio))
    texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2)
    const group = new THREE.Group()
    const mesh = new THREE.Mesh(cardGeometry, createPhoto(texture))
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

  // Sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 24), createSky())
  scene.add(sky)
  scene.fog = new THREE.FogExp2(0x2a3f50, 0.011)

  // The night: a cool sky and one soft lamp from across the street. All lamp
  // light in and around the shop is baked.
  const heaven = new THREE.HemisphereLight(0x8fb0d0, 0x39444d, 1.15)
  const moonlight = new THREE.DirectionalLight(0xa9c4e6, 1.35)
  moonlight.position.set(9, 15, 13)
  moonlight.target.position.set(0, 3, 0)
  moonlight.castShadow = true
  moonlight.shadow.mapSize.set(2048, 2048)
  Object.assign(moonlight.shadow.camera, { left: -17, right: 17, top: 15, bottom: -12, near: 1, far: 50 })
  moonlight.shadow.bias = -0.0008
  moonlight.shadow.normalBias = 0.02
  moonlight.shadow.radius = 5
  const lantern = new THREE.PointLight(LAMP, 0, 7.5, 1.6)
  lantern.position.copy(at(5.75, -3.3, 4.5))
  const counterLamp = new THREE.PointLight(LAMP, 0, 4, 1.6)
  counterLamp.position.copy(at(0.5, 6.2, 2.2))
  scene.add(heaven, moonlight, moonlight.target, lantern, counterLamp)

  const power = { lamps: 0 }
  const setPower = () => {
    const p = power.lamps
    lantern.intensity = p * 20
    counterLamp.intensity = p * 3
    glow.color.copy(LAMP).multiplyScalar(0.05 + p * 2.6)
    for (const m of made.values()) if (m.lightMap) m.lightMapIntensity = p * m.userData.exposure
  }

  // What shiny things reflect: the lit shop inside, the street outside.
  const studio = new THREE.PMREMGenerator(renderer)
  const setReflections = () => {
    const rooms = [at(0, 4.9, 1.75), at(0, -4.5, 1.9)].map((position) => studio.fromScene(scene, 0.01, 0.1, 100, { position }).texture)
    for (const m of made.values()) {
      m.envMap = rooms[m.userData.inside ? 0 : 1]
      m.envMapIntensity = m.userData.inside ? 0.85 : 0.9
    }
    glass.envMap = rooms[1]
    glass.envMapIntensity = 1.6
    for (const l of letters) l.userData.material.envMap = rooms[1]
    studio.dispose()
  }

  // The film
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }))
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.24, 0.5, 1)
  const film = new ShaderPass(FilmShader)
  composer.addPass(new RenderPass(scene, camera))
  composer.addPass(bloom)
  composer.addPass(film)

  // The mirror image in the wet street, seen from below the ground.
  const puddles = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 })
  const below = new THREE.PerspectiveCamera()
  wet.tMirror.value = puddles.texture

  const state = { view: '/', scroll: 0, speed: 0, pointer: new THREE.Vector2(), px: 0, py: 0, drawn: false, active: -1, portrait: 0, quality: 1, slow: 0, time: 0 }
  const pos = new THREE.Vector3()
  const look = new THREE.Vector3()

  function resize() {
    const w = window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, w * h > 2.4e6 ? 1.25 : 1.75) * state.quality
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h, false)
    composer.setPixelRatio(dpr)
    composer.setSize(w, h)
    puddles.setSize(Math.round(w * dpr * 0.5), Math.round(h * dpr * 0.5))
    wet.uSize.value = [w * dpr, h * dpr]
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
    }
    if (!view) pos.x += Math.sin(range(state.scroll, WALK.firstCard, WALK.lastCard) * Math.PI * 8) * 0.05
    // The camera leans a little with the mouse, less when something is close.
    const lean = clamp(pos.distanceTo(look) / 9, 0.05, 1)
    camera.position.set(pos.x + state.px * 0.7 * lean, pos.y + state.py * 0.3 * lean, pos.z)
    camera.lookAt(look)
  }

  const ray = new THREE.Raycaster()
  const sphere = new THREE.Sphere()
  const touched = (group, grow = 1) => {
    sphere.set(group.position, group.userData.radius * grow)
    return ray.ray.intersectsSphere(sphere)
  }

  function update(dt) {
    const k = 1 - Math.exp(-dt * 5)
    state.px += (state.pointer.x - state.px) * k
    state.py += (state.pointer.y - state.py) * k
    state.speed *= Math.exp(-dt * 6)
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
    for (const it of items) {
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
    const showCards = !view
    cards.forEach((c, i) => {
      const ahead = camera.position.z - c.group.position.z
      c.group.visible = showCards && ahead > 0.12
      if (!c.group.visible) return
      // Each photo hangs near the middle, turns to you and swings out of the way.
      const aside = ease(range(ahead, 0.92, 0.3))
      const facing = ease(range(ahead, 1.9, 1.05))
      c.group.position.copy(at(c.side * (state.spread + aside * 0.52 + (1 - facing) * 0.16), c.y, 1.62 + (c.side > 0 ? 0.03 : -0.02)))
      c.group.rotation.y = -c.side * (0.1 + (1 - facing) * 0.3 + aside * 0.7)
      c.group.rotation.x = clamp(state.speed * 0.5, -0.5, 0.5) * (0.7 + (i % 3) * 0.2)
      c.mesh.material.userData.bend.value = clamp(state.speed * 0.25, -0.18, 0.18)
      const d = Math.abs(ahead - 1.05)
      if (ahead > 0.5 && d < best) [best, active] = [d, i]
    })
    if (view || state.scroll < WALK.doorOpen + 0.02 || state.scroll > WALK.lastCard + 0.02) active = -1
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
    if (camera.position.z > 0.4) {
      below.copy(camera, false)
      below.position.y = -camera.position.y
      below.up.set(0, 1, 0)
      below.lookAt(look.x, -look.y, look.z)
      showStreet(false)
      renderer.setRenderTarget(puddles)
      renderer.clear()
      renderer.render(scene, below)
      renderer.setRenderTarget(null)
      showStreet(true)
    }
    film.uniforms.uRain.value = range(camera.position.z, 0.3, 3)
    film.uniforms.uDrift.value = camera.position.x * 0.12
    film.uniforms.uTime.value = wet.uTime.value = sky.material.uniforms.uTime.value = state.time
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
    if (e.pointerType === 'touch') return
    state.pointer.set((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2)
  }
  window.addEventListener('pointermove', onPointer, { passive: true })
  window.addEventListener('resize', resize)
  resize()
  update(0)
  scene.updateMatrixWorld(true)
  // Build the shaders in the background, so the counter keeps running.
  await renderer.compileAsync(scene, camera)
  power.lamps = 1
  setPower()
  cards.forEach((c) => (c.group.visible = false))
  setReflections()
  power.lamps = 0
  setPower()
  update(0)
  render()
  gsap.ticker.add(frame)

  return {
    setView(path) {
      state.view = path === '/' || VIEWS[path] ? path : '/closed'
      state.drawn = false
    },
    setScroll(p) {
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
        const m = l.userData.material
        gsap.killTweensOf(m)
        if (instant) return void (m.emissiveIntensity = 0.95)
        const tl = gsap.timeline({ delay: 0.5 + i * 0.11 })
        tl.to(m, { emissiveIntensity: 0.8, duration: 0.05 }).to(m, { emissiveIntensity: 0.2, duration: 0.07 }).to(m, { emissiveIntensity: 0.95, duration: 0.25 })
      })
    },
    ring() {
      gsap.timeline()
        .to(bell.scale, { y: 0.9, duration: 0.07, ease: 'power2.out' })
        .to(bell.scale, { y: 1, duration: 0.3, ease: 'power2.out' })
    },
    // What is under a click: 'bell', the index of a photo, or null.
    pick(clientX, clientY) {
      ray.setFromCamera(new THREE.Vector2((clientX / window.innerWidth) * 2 - 1, 1 - (clientY / window.innerHeight) * 2), camera)
      if (camera.position.distanceTo(bell.position) < 2.4 && touched(bell)) return 'bell'
      const hit = ray.intersectObjects(cards.filter((c) => c.group.visible).map((c) => c.mesh), false)[0]
      return hit && hit.distance < 3 ? cards.findIndex((c) => c.mesh === hit.object) : null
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
      photos.forEach((t) => t.dispose())
      composer.dispose()
      bloom.dispose()
      puddles.dispose()
      bakes.forEach((t) => t.dispose())
      renderer.dispose()
    },
  }
}
