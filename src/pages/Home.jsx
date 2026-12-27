import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CASES } from '../content'
import { useShop } from '../shop/context'
import { WALK } from '../shop/path'

const stepAt = (p) => {
  if (p < 0.13) return 'street'
  if (p >= WALK.bell) return 'bell'
  if (p >= WALK.lastCard + 0.02 && p < WALK.bell - 0.01) return 'sam'
  return p > WALK.doorOpen ? 'walk' : ''
}

export default function Home() {
  const { active, go, ring, pick } = useShop()
  const [step, setStep] = useState('street')
  // Keeps the last name on the tag while it slides away.
  const [shown, setShown] = useState(0)
  if (active >= 0 && active !== shown) setShown(active)
  const floor = useRef(null)
  const current = CASES[shown]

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
  const onClick = (event) => {
    const hit = pick(event.clientX, event.clientY)
    if (hit === 'bell') ringBell()
    else if (CASES[hit]?.url) window.open(CASES[hit].url, '_blank', 'noopener')
  }
  const onMove = (event) => {
    if (event.pointerType === 'touch') return
    const hit = pick(event.clientX, event.clientY)
    floor.current.style.cursor = hit === 'bell' || CASES[hit]?.url ? 'pointer' : ''
  }
  const panel = (name) => `panel panel-${name}${step === name ? ' is-shown' : ''}`

  return (
    <div className="walk" ref={floor} onClick={onClick} onPointerMove={onMove}>
      <h1 className="sr-only">Sam de Smit, Shopify developer</h1>

      <div className={panel('street')}>
        <p className="line"><span>I build Shopify stores.</span></p>
        <p className="line"><span>This one is mine.</span></p>
        <p className="hint">It’s wet out. Scroll to come in</p>
      </div>

      <div className={`tag${step === 'walk' && active >= 0 ? ' is-shown' : ''}`}>
        <span className="tag-number">{String(shown + 1).padStart(2, '0')}</span>
        <span className="tag-name" key={current.title}>{current.title}</span>
        {current.url && <a href={current.url} target="_blank" rel="noopener noreferrer">Visit</a>}
      </div>

      <div className={panel('sam')}>
        <p className="line"><span>Hey, I’m Sam.</span></p>
        <p className="panel-text">Senior Shopify developer and forward deployed engineer at Strix NL.</p>
        <Link className="button" to="/about">More about me</Link>
      </div>

      <div className={panel('bell')}>
        <p className="line"><span>Ring for service</span></p>
        <button type="button" className="button" onClick={(e) => { e.stopPropagation(); ringBell() }}>Ring the bell</button>
      </div>
    </div>
  )
}
