import { useImperativeHandle, useRef } from 'react'
import gsap from 'gsap'

const STRIPES = 12
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

// The striped awning that covers the page while the shop loads and between
// pages. It is down in the prerendered HTML, so nothing flashes before it.
export default function Awning({ ref }) {
  const root = useRef(null)
  const label = useRef(null)
  const count = useRef(null)

  useImperativeHandle(ref, () => {
    const stripes = () => [...root.current.querySelectorAll('.awning-stripe')].filter((s) => s.offsetWidth)
    const move = (vars, quick) =>
      new Promise((done) => {
        gsap.killTweensOf(stripes())
        gsap.to(stripes(), {
          duration: calm() ? 0.01 : quick ? 0.6 : 1.05,
          ease: 'power3.inOut',
          stagger: calm() ? 0 : { each: 0.028, from: 'start' },
          onComplete: done,
          ...vars,
        })
      })
    return {
      progress(value) {
        count.current.textContent = String(Math.round(value * 100)).padStart(2, '0')
      },
      async up() {
        label.current.classList.add('is-gone')
        await move({ yPercent: -103 })
        root.current.style.visibility = 'hidden'
      },
      async down() {
        root.current.style.visibility = 'visible'
        gsap.set(stripes(), { yPercent: -103 })
        await move({ yPercent: 0 }, true)
      },
    }
  })

  return (
    <div className="awning" ref={root} aria-hidden="true">
      {Array.from({ length: STRIPES }, (_, i) => <div key={i} className="awning-stripe" />)}
      <div className="awning-label" ref={label}>
        <span className="awning-count" ref={count}>00</span>
        <span>Opening up</span>
      </div>
    </div>
  )
}
