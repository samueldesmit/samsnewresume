import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import gsap from 'gsap'
import { createCardMaterial, createFlat, createPrintMaterial, createTone } from './print'
import portrait from '../assets/sam.webp'
import { WALK } from './path'

// Model coordinates are Blender's: x to the right, y into the shop, z up.
const at = (x, y, z) => new THREE.Vector3(x, z, -y)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const range = (v, a, b) => clamp((v - a) / (b - a))
const ease = (t) => t * t * (3 - 2 * t)

const TONES = { white: 0.95, light: 0.62, mid: 0.34, dark: 0.045, spot: 0.4 }
const LAMP = new THREE.Color(1, 0.74, 0.16)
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
  const total = cases.length + 2
  let loaded = 0
  const step = (value) => {
    onProgress?.(++loaded / total)
    return value
  }
  const textures = new THREE.TextureLoader()
  const [gltf, sam, ...photos] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/media/shop.glb').then(step),
    textures.loadAsync(portrait).then(step),
    ...cases.map((c) => textures.loadAsync(c.img).then(step)),
  ])

  // Materials: plain tones, the print pass turns them into ink.
  const wet = { tMirror: { value: null }, uSize: { value: [1, 1] }, uTime: { value: 0 } }
  const materials = Object.fromEntries(Object.entries(TONES).map(([name, value]) => [name, createTone({ value })]))
  materials.brick = createTone({ value: 0.34, pattern: 'brick' })
  materials.bricklight = createTone({ value: 0.66, pattern: 'brick' })
  materials.brickdark = createTone({ value: 0.075, pattern: 'brick' })
  materials.wet = createTone({ value: 0.34, pattern: 'wet', uniforms: wet })
  materials.glow = createFlat(LAMP.clone().multiplyScalar(0.05))
  materials.glass = materials.white

  const root = gltf.scene
  root.updateMatrixWorld(true)
  root.traverse((o) => {
    if (!o.isMesh) return
    o.material = materials[o.material.name.replace(/\.\d+$/, '')] || materials.mid
    o.castShadow = o.receiveShadow = true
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
  // The bell is the only shiny thing in the shop.
  const shiny = createTone({ value: 0.25, shine: 70 })
  bell.traverse((o) => o.isMesh && o.material === materials.white && (o.material = shiny))
  const letters = named(/^letter/).map((o) => {
    const group = pivot(o, centre)
    const material = createTone({ value: 0.9, emissive: LAMP, emissiveIntensity: 0 })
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
  const cards = photos.map((texture, i) => {
    texture.colorSpace = THREE.NoColorSpace
    texture.anisotropy = 4
    const group = new THREE.Group()
    const mesh = new THREE.Mesh(cardGeometry, createCardMaterial(texture, texture.image.width / texture.image.height))
    group.add(mesh)
    for (const x of [-0.4, 0.4]) {
      const cord = new THREE.Mesh(cordGeometry, materials.dark)
      cord.position.set(x, 0.37, 0)
      cord.scale.y = 3
      group.add(cord)
    }
    scene.add(group)
    return { group, mesh, side: i % 2 ? 1 : -1, y: FIRST_CARD + i * CARD_GAP }
  })

  // Sky, moon and ground
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(160, 60),
    createFlat(new THREE.Color(), 'vec3 c = vec3(mix(0.3, 0.03, smoothstep(0.02, 0.34, vUv.y)));'),
  )
  sky.position.set(0, 29, -16)
  // The same night on the other side of the street, seen from inside.
  const night = sky.clone()
  night.position.set(0, 29, 34)
  const moon = new THREE.Mesh(new THREE.CircleGeometry(1.5, 64), createFlat(new THREE.Color(1, 1, 1)))
  moon.position.set(-10.6, 16.4, -15)
  moon.lookAt(STREET[0].pos)
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 60), materials.wet)
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, -0.121, 33.4)
  ground.receiveShadow = true
  // Sam, on the wall behind the counter.
  sam.colorSpace = THREE.SRGBColorSpace
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.02), createTone({ value: 0.5, map: sam }))
  const crop = (0.82 / 1.02) * (sam.image.height / sam.image.width)
  sam.repeat.set(crop, 1)
  sam.offset.set((1 - crop) / 2, 0)
  picture.position.copy(at(0, 9.52, 1.72))
  scene.add(sky, night, moon, ground, picture)

  // Light: a cool street, and lamps inside that can be switched on.
  scene.add(new THREE.AmbientLight(0xffffff, 0.62))
  const moonlight = new THREE.DirectionalLight(0xffffff, 2)
  moonlight.position.set(9, 15, 13)
  moonlight.target.position.set(0, 3, 0)
  moonlight.castShadow = true
  moonlight.shadow.mapSize.set(2048, 2048)
  Object.assign(moonlight.shadow.camera, { left: -17, right: 17, top: 15, bottom: -12, near: 1, far: 50 })
  moonlight.shadow.bias = -0.0008
  moonlight.shadow.normalBias = 0.02
  scene.add(moonlight, moonlight.target)
  const lamps = [at(0, 2.2, 2.24), at(0, 4.4, 2.24), at(0, 6.7, 2.24)].map((p) => {
    const light = new THREE.PointLight(LAMP, 0, 9, 1.2)
    light.position.copy(p)
    // The lamps hang still, so their shadows are drawn once.
    light.castShadow = true
    light.shadow.mapSize.set(1024, 1024)
    light.shadow.camera.near = 0.12
    light.shadow.bias = -0.004
    light.shadow.radius = 2
    light.shadow.autoUpdate = false
    light.shadow.needsUpdate = true
    scene.add(light)
    return light
  })
  // Light that bounces off the counter and the floor, without shadows.
  const bounce = [at(0, 1.4, 1.1), at(0, 4.2, 1.1), at(0, 8.5, 1.9)].map((p) => {
    const light = new THREE.PointLight(LAMP, 0, 8, 0.9)
    light.position.copy(p)
    scene.add(light)
    return light
  })
  const power = { lamps: 0 }
  const setPower = () => {
    lamps.forEach((l) => (l.intensity = power.lamps * 3.2))
    bounce.forEach((l) => (l.intensity = power.lamps * 1.15))
    materials.glow.uniforms.uColor.value.copy(LAMP).multiplyScalar(0.05 + power.lamps * 0.95)
  }

  // Printing
  const target = new THREE.WebGLRenderTarget(1, 1, { count: 2, type: THREE.HalfFloatType, samples: 4 })
  const print = createPrintMaterial()
  print.uniforms.tScene.value = target.textures[0]
  print.uniforms.tInfo.value = target.textures[1]
  // The mirror image in the wet street, seen from below the ground.
  const puddles = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  const below = new THREE.PerspectiveCamera()
  const waterline = [new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.1)]
  wet.tMirror.value = puddles.texture
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), print)
  sheet.frustumCulled = false
  const sheetScene = new THREE.Scene().add(sheet)
  const sheetCamera = new THREE.Camera()

  const state = { view: '/', scroll: 0, speed: 0, pointer: new THREE.Vector2(), px: 0, py: 0, drawn: false, active: -1, portrait: 0, quality: 1, slow: 0, time: 0 }
  const pos = new THREE.Vector3()
  const look = new THREE.Vector3()

  function resize() {
    const w = window.innerWidth
    const h = canvas.clientHeight || window.innerHeight
    const dpr = Math.min(window.devicePixelRatio || 1, w * h > 2.4e6 ? 1.25 : 1.75) * state.quality
    renderer.setPixelRatio(dpr)
    renderer.setSize(w, h, false)
    target.setSize(Math.round(w * dpr), Math.round(h * dpr))
    puddles.setSize(Math.round(w * dpr * 0.5), Math.round(h * dpr * 0.5))
    wet.uSize.value = print.uniforms.uSize.value = [w * dpr, h * dpr]
    print.uniforms.uDpr.value = dpr
    print.uniforms.uTexel.value = [1 / (w * dpr), 1 / (h * dpr)]
    print.uniforms.uLine.value = (w < 700 ? 4.2 : 5) * dpr
    camera.aspect = w / h
    state.portrait = range(camera.aspect, 1.25, 0.5)
    camera.fov = 42 + state.portrait * 16
    camera.updateProjectionMatrix()
    print.uniforms.uFocal.value = 0.5 / Math.tan((camera.fov * Math.PI) / 360)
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
      c.mesh.material.uniforms.uBend.value = clamp(state.speed * 0.25, -0.18, 0.18)
      const d = Math.abs(ahead - 1.05)
      if (ahead > 0.5 && d < best) [best, active] = [d, i]
    })
    if (view || state.scroll < WALK.doorOpen + 0.02 || state.scroll > WALK.lastCard + 0.02) active = -1
    if (active !== state.active) {
      state.active = active
      onActive?.(active)
    }
  }

  function render() {
    const outside = camera.position.z > 0.4
    if (outside) {
      const y = 2 * -0.12
      below.copy(camera, false)
      below.position.y = y - camera.position.y
      below.up.set(0, 1, 0)
      below.lookAt(look.x, y - look.y, look.z)
      renderer.clippingPlanes = waterline
      materials.wet.visible = false
      renderer.setRenderTarget(puddles)
      renderer.render(scene, below)
      renderer.clippingPlanes = []
      materials.wet.visible = true
    }
    print.uniforms.uRain.value = range(camera.position.z, 0.3, 3)
    print.uniforms.uTime.value = wet.uTime.value = state.time
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
    renderer.setRenderTarget(null)
    renderer.render(sheetScene, sheetCamera)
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
        if (instant) return void (m.emissiveIntensity = 1)
        const tl = gsap.timeline({ delay: 0.5 + i * 0.11 })
        tl.to(m, { emissiveIntensity: 0.8, duration: 0.05 }).to(m, { emissiveIntensity: 0.15, duration: 0.07 }).to(m, { emissiveIntensity: 1, duration: 0.25 })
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
      target.dispose()
      puddles.dispose()
      sam.dispose()
      print.dispose()
      renderer.dispose()
    },
  }
}
