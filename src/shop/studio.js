import * as THREE from 'three'
import gsap from 'gsap'
import { createDrums } from './drums'
import { clamp, createPaints, mesh } from './gear'
import { createSequencer } from './sequencer'
import { createSong } from './song'
import { createSound } from './sound'
import { createSynth } from './synth'

// The three machines on the counter, with one song and one clock.
export function createStudio(shared, calm) {
  const paint = createPaints(shared)
  const song = createSong()
  const deck = {
    sound: null,
    drumming: false,
    turn(id, value) {
      song.knobs[id] = clamp(value)
      if (id === 'seq.tune') song.melody(song.knobs[id])
      deck.sound?.turn(id, song.knobs[id])
    },
  }
  const y = 1.066
  const units = {
    drums: createDrums({ x: -1.855, y, z: -7.28 }, paint, song, deck, calm),
    synth: createSynth({ x: -1.1, y, z: -7.3 }, paint, song, deck, calm),
    sequencer: createSequencer({ x: -0.428, y, z: -7.34 }, paint, song, deck, calm),
  }
  song.melody(song.knobs['seq.tune'])

  const group = new THREE.Group()
  const shade = new THREE.MeshBasicMaterial({ color: '#7a5aa8', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })
  for (const [name, u] of Object.entries(units)) {
    group.add(u.group)
    // The shadow of the synth is baked into the counter already.
    if (name !== 'synth') mesh(new THREE.PlaneGeometry(name === 'drums' ? 0.56 : 0.46, 0.37).rotateX(-Math.PI / 2), shade, group, u.group.position.x + 0.01, y + 0.0015, u.group.position.z - 0.005)
  }

  let open = null
  let now = null
  let beat = 0
  let heard = null
  const listeners = new Set()
  const tell = () => listeners.forEach((f) => f({ device: open, live: units.synth.live() }))
  units.synth.listen(tell)

  // The camera glides from one machine to the next, a little back on the way.
  const from = { pos: new THREE.Vector3(), look: new THREE.Vector3() }
  const seen = { pos: new THREE.Vector3(), look: new THREE.Vector3() }
  const glide = { t: 1 }

  const show = (name) => {
    if (open === name) return
    const first = !open
    if (open) units[open].leave()
    open = name
    from.pos.copy(seen.pos)
    from.look.copy(seen.look)
    gsap.killTweensOf(glide)
    glide.t = first || calm ? 1 : 0
    if (glide.t < 1) gsap.to(glide, { t: 1, duration: 0.95, ease: 'power3.inOut' })
    if (name === 'sequencer') units.synth.ensure()
    if (name === 'drums') {
      deck.drumming = true
      deck.sound?.band()
    }
    tell()
  }

  return {
    group,
    hit: (ray) => Object.keys(units).find((n) => units[n].hit(ray)) ?? null,
    view(camera, pos, look) {
      units[open ?? 'synth'].view(camera, pos, look)
      if (glide.t < 1) {
        const away = Math.sin(glide.t * Math.PI) * 0.12
        pos.lerpVectors(from.pos, pos, glide.t)
        look.lerpVectors(from.look, look, glide.t)
        pos.z += away
        pos.y += away * 0.4
      }
      seen.pos.copy(pos)
      seen.look.copy(look)
    },
    // Must be called from a click, or the browser keeps it silent.
    start(name) {
      if (!deck.sound) {
        deck.sound = createSound(song)
        if (deck.sound) {
          Object.entries(song.knobs).forEach(([id, value]) => deck.sound.turn(id, value))
          units.synth.wire()
          if (deck.drumming) deck.sound.band()
        }
      }
      show(name)
      deck.sound?.start()
    },
    stop() {
      if (!open) return
      units[open].leave()
      open = null
      deck.sound?.stop()
    },
    beat: () => beat,
    controls: {
      show,
      listen(f) {
        listeners.add(f)
        tell()
        return () => listeners.delete(f)
      },
      // The two buttons under each machine.
      fill() {
        deck.sound?.wake()
        if (open === 'synth') units.synth.fill()
        if (open === 'sequencer') song.melody()
        if (open === 'drums') song.nextBeat()
      },
      clear() {
        if (open === 'synth') units.synth.clear()
        if (open === 'sequencer') song.wipeMelody()
        if (open === 'drums') song.wipeBeat()
      },
      down(ray, y) {
        deck.sound?.wake()
        if (!open || glide.t < 0.8) return false
        if (units[open].down(ray, y)) return true
        const other = Object.keys(units).find((n) => n !== open && units[n].hit(ray))
        if (other) show(other)
        return false
      },
      move: (ray, y) => open && units[open].move(ray, y),
      up: () => open && units[open].up(),
      // For the automatic check.
      level: () => (deck.sound ? Math.max(...Array.from(deck.sound.look(), (v) => Math.abs(v - 128))) : 0),
      song,
    },
    where: (id) => Object.values(units).map((u) => u.where(id)).find(Boolean),
    update(dt, time) {
      now = open ? deck.sound?.now() ?? null : null
      if (now && now.tick !== heard) {
        heard = now.tick
        if (now.kick) beat = 1
      }
      beat *= Math.exp(-dt * 9)
      for (const [name, u] of Object.entries(units)) {
        u.update(dt, time, now, open === name)
        if (!calm) u.group.scale.y = 1 + beat * (name === 'drums' ? 0.014 : 0.006)
      }
    },
    destroy() {
      deck.sound?.destroy()
      Object.values(units).forEach((u) => u.destroy())
    },
  }
}
