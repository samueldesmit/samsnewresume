import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import SynthPanel from '../components/SynthPanel'
import { CASES } from '../content'
import { useShop } from '../shop/context'
import { MACHINES, ROOMY, WALK } from '../shop/path'

const stepAt = (p) => {
  if (p < 0.13) return 'street'
  if (p >= WALK.bell) return 'bell'
  if (p >= WALK.right[1] + 0.02 && p < WALK.bell - 0.01) return 'sam'
  return p > WALK.doorOpen ? 'walk' : ''
}

export default function Home() {
  const { active, go, ring, pick, shop, playing, play } = useShop()
  const [step, setStep] = useState('street')
  // Keeps the last name on the tag while it slides away.
  const [shown, setShown] = useState(0)
  if (active >= 0 && active !== shown) setShown(active)
  const floor = useRef(null)
  const drag = useRef(null)
  const [looked, setLooked] = useState(false)
  const current = CASES[shown]
  // Your eyes on the mouse, and the slingshot from the counter.
  const [locked, setLocked] = useState(false)
  const [sling, setSling] = useState({ armed: false, hit: 0, total: 0 })
  const { armed } = sling

  useEffect(() => {
    const onScroll = () => {
      const length = document.documentElement.scrollHeight - window.innerHeight
      setStep(stepAt(length > 0 ? window.scrollY / length : 0))
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const ringBell = () => {
    ring()
    setTimeout(() => go('/contact'), 420)
  }
  // Where they fit, you get all three machines at once.
  const makeMusic = (name) => play(window.matchMedia(ROOMY).matches ? 'all' : name)
  // The mouse is yours to look with, until Escape.
  useEffect(() => {
    const onLock = () => {
      const on = document.pointerLockElement === floor.current
      shop.current?.lock(on)
      setLocked(on)
    }
    // Scrolling takes over the walk, so it gives the mouse back.
    const onWheel = () => document.pointerLockElement && document.exitPointerLock()
    document.addEventListener('pointerlockchange', onLock)
    window.addEventListener('wheel', onWheel, { passive: true })
    return () => {
      document.removeEventListener('pointerlockchange', onLock)
      window.removeEventListener('wheel', onWheel)
      if (document.pointerLockElement) document.exitPointerLock()
    }
  }, [shop])
  const grabMouse = () => {
    if (document.pointerLockElement || !window.matchMedia('(pointer: fine)').matches) return
    // The browser may say no, just after Escape for instance. Dragging still works.
    floor.current.requestPointerLock?.()?.catch?.(() => {})
  }
  const takeSling = () => {
    shop.current?.sling.listen(setSling)
    shop.current?.sling.arm(true)
  }

  // Q puts the slingshot back.
  useEffect(() => {
    const onKey = (event) => event.code === 'KeyQ' && !event.metaKey && shop.current?.sling.arm(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shop])

  // Leave the synth when the page goes away.
  useEffect(() => () => play(false), [play])

  // Arrow keys look around too.
  useEffect(() => {
    if (playing) return
    const onKey = (event) => {
      const way = { ArrowLeft: 1, ArrowRight: -1 }[event.key]
      if (!way || event.metaKey || event.altKey || event.ctrlKey) return
      shop.current?.turn(way * window.innerHeight * 0.3, 0)
      shop.current?.letGo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [playing, shop])

  // And W, A, S and D walk. By place on the keyboard, so it works on any layout.
  useEffect(() => {
    if (playing) return
    const down = new Set()
    const tell = () => {
      const is = (key) => (down.has(key) ? 1 : 0)
      shop.current?.walk(is('KeyW') - is('KeyS'), is('KeyD') - is('KeyA'))
    }
    const onKey = (event) => {
      if (!['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(event.code)) return
      if (event.type === 'keyup') down.delete(event.code)
      else if (event.metaKey || event.altKey || event.ctrlKey) return
      else {
        if (!event.repeat) grabMouse()
        down.add(event.code)
        setLooked(true)
      }
      tell()
    }
    const onBlur = () => {
      down.clear()
      tell()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
      window.removeEventListener('blur', onBlur)
    }
  }, [playing, shop])

  const onDown = (event) => {
    if (event.button || event.target !== floor.current) return
    const { clientX: x, clientY: y } = event
    drag.current = { x, y, startX: x, startY: y, speed: 0, moved: false, held: playing && shop.current?.synth.down(x, y) }
    if (armed) shop.current?.sling.pull(true)
    if (drag.current.held) floor.current.setPointerCapture(event.pointerId)
  }
  const onMove = (event) => {
    const { clientX: x, clientY: y } = event
    const d = drag.current
    if (playing) {
      const over = shop.current?.synth.move(x, y)
      floor.current.style.cursor = d?.held ? 'grabbing' : over ? 'grab' : ''
      return
    }
    if (locked) return shop.current?.look(event.movementX, event.movementY)
    if (!d) {
      if (event.pointerType === 'touch') return
      if (armed) return void (floor.current.style.cursor = 'crosshair')
      const hit = event.target === floor.current ? pick(x, y) : null
      floor.current.style.cursor = hit === 'bell' || hit === 'slingshot' || hit === 'party' || MACHINES.includes(hit) || CASES[hit]?.url ? 'pointer' : 'grab'
      return
    }
    if (!d.moved && Math.hypot(x - d.startX, y - d.startY) > 6) {
      d.moved = true
      floor.current.setPointerCapture(event.pointerId)
      floor.current.style.cursor = 'grabbing'
      if (step !== 'street') setLooked(true)
    }
    if (d.moved) {
      shop.current?.turn(x - d.x, event.pointerType === 'touch' ? 0 : y - d.y)
      d.speed = d.speed * 0.6 + (x - d.x) * 0.4
    }
    Object.assign(d, { x, y })
  }
  const onUp = (event) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (playing) return shop.current?.synth.up()
    if (armed) shop.current?.sling.pull(false)
    if (d.moved) return shop.current?.letGo(event.type === 'pointerup' ? d.speed : 0)
    if (event.type !== 'pointerup') return
    const spot = locked ? [] : [event.clientX, event.clientY]
    if (armed) return shop.current?.sling.fire(...spot)
    const hit = pick(...spot)
    if (hit === 'bell') {
      document.exitPointerLock?.()
      ringBell()
    } else if (hit === 'slingshot') takeSling()
    else if (hit === 'party') shop.current?.party()
    else if (MACHINES.includes(hit)) makeMusic(hit)
    else if (CASES[hit]?.url) window.open(CASES[hit].url, '_blank', 'noopener')
  }
  const panel = (name) => `panel panel-${name}${step === name && !playing && !armed ? ' is-shown' : ''}`

  return (
    <div className="walk" ref={floor} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <h1 className="sr-only">Sam de Smit, Shopify developer</h1>

      <div className={panel('street')}>
        <p className="line"><span>I build Shopify stores.</span></p>
        <p className="line"><span>This one is mine.</span></p>
        <p className="hint">It’s wet out. Scroll to come in</p>
      </div>

      <div className={`tag${step === 'walk' && active >= 0 && !playing && !armed ? ' is-shown' : ''}`}>
        <span className="tag-number">{String(shown + 1).padStart(2, '0')}</span>
        <span className="tag-name" key={current.title}>{current.title}</span>
        {current.url && <a href={current.url} target="_blank" rel="noopener noreferrer">Visit</a>}
      </div>

      <div className={panel('sam')}>
        <p className="line"><span>Hey, I’m Sam.</span></p>
        <p className="panel-text">Senior Shopify developer and forward deployed engineer at Strix NL.</p>
        <Link className="button" to="/about">More about me</Link>
        <button type="button" className="button button-lamp" onClick={() => makeMusic('synth')}>Play some music</button>
      </div>

      {locked && <span className={`aim${active >= 0 && !armed ? ' is-on' : ''}`} aria-hidden="true" />}
      {armed && (
        <div className="tag tag-sling is-shown" role="status">
          <span className="tag-number">{sling.hit}/{sling.total}</span>
          <span className="tag-name">{sling.hit === 0 ? 'Click to shoot' : sling.hit === sling.total ? 'You broke it, you bought it' : 'Hit the bell to tidy up'}</span>
          <button type="button" onClick={() => shop.current?.sling.arm(false)}>Put it back<span className="look-keys"> (Q)</span></button>
        </div>
      )}

      <p className={`look${locked && !armed ? ' is-brief' : ''}${step === 'walk' && active < 0 && !looked && !playing && !armed ? ' is-shown' : ''}`}>{locked ? 'Mouse to look, click to pick, Esc to stop' : <>Drag to look around<span className="look-keys">, W A S D to walk</span></>}</p>

      {playing && <SynthPanel />}

      <div className={panel('bell')}>
        <p className="line"><span>Ring for service</span></p>
        <button type="button" className="button" onClick={ringBell}>Ring the bell</button>
      </div>
    </div>
  )
}
