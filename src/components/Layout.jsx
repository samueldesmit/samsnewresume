import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import gsap from 'gsap'
import Lenis from 'lenis'
import Nav from './Nav'
import Awning from './Awning'
import { ShopContext } from '../shop/context'
import { ding } from '../shop/ding'
import { CASES } from '../content'
import { getPage, normalizePath } from '../seo'

const useBrowserLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect
const wait = (ms) => new Promise((done) => setTimeout(done, ms))

export default function Layout() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const path = normalizePath(pathname)
  const isPrivate = path.startsWith('/prive')

  const canvas = useRef(null)
  const awning = useRef(null)
  const shop = useRef(null)
  const lenis = useRef(null)
  const where = useRef(path)
  const busy = useRef(true)
  const [active, setActive] = useState(-1)
  const [playing, setPlaying] = useState(false)
  // '' until you have made some, then 'on' or 'off'.
  const [music, setMusicState] = useState('')
  const [failed, setFailed] = useState(false)

  // Smooth scrolling
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const instance = new Lenis({ autoRaf: false, lerp: 0.085 })
    const raf = (time) => instance.raf(time * 1000)
    gsap.ticker.add(raf)
    lenis.current = instance
    return () => {
      gsap.ticker.remove(raf)
      instance.destroy()
      lenis.current = null
    }
  }, [])

  // The page scrolls along when you walk through the shop with the keys.
  const follow = useCallback((p) => {
    const y = p * (document.documentElement.scrollHeight - window.innerHeight)
    if (lenis.current) lenis.current.scrollTo(y, { immediate: true, force: true })
    else window.scrollTo(0, y)
  }, [])

  // Load the shop. The home page waits for it, other pages open right away.
  useEffect(() => {
    let cancelled = false
    const start = where.current
    const shown = { value: 0 }
    const count = (value) => gsap.to(shown, { value, duration: 0.5, overwrite: true, onUpdate: () => awning.current?.progress(shown.value) })

    const load = start.startsWith('/prive')
      ? Promise.resolve(null)
      : import('../shop/scene')
          .then(({ createShop }) => createShop({ canvas: canvas.current, cases: CASES, onProgress: (v) => !cancelled && count(v), onActive: setActive, onWalk: follow, onMusic: (on) => setMusicState(on ? 'on' : 'off') }))
          .then((instance) => {
            if (cancelled) return instance.destroy()
            shop.current = instance
            instance.setView(where.current)
          })
          .catch(() => !cancelled && setFailed(true))

    const open = async () => {
      if (start === '/') await Promise.all([Promise.race([load, wait(12000)]), wait(900)])
      else await Promise.race([document.fonts?.ready, wait(1500)])
      if (cancelled) return
      if (start === '/') {
        count(1)
        await wait(550)
      }
      if (cancelled) return
      busy.current = false
      document.documentElement.classList.add('is-open')
      if (start === '/') setTimeout(() => shop.current?.lightsOn(false), 550)
      await awning.current?.up()
    }
    open()
    if (start !== '/') load.then(() => !cancelled && shop.current?.lightsOn(true))

    return () => {
      cancelled = true
      shop.current?.destroy()
      shop.current = null
    }
  }, [follow])

  // Walk with the scroll position, and rest when the shop is out of sight.
  useEffect(() => {
    // On the pages the menu steps aside while you read down.
    let lastY = 0
    let hidden = false
    const menu = () => {
      const y = window.scrollY
      if (Math.abs(y - lastY) < 6) return
      const hide = where.current !== '/' && y > lastY && y > 80
      lastY = y
      if (hide !== hidden) document.documentElement.classList.toggle('is-reading', (hidden = hide))
    }
    const follow = () => {
      menu()
      if (!shop.current) return
      const home = where.current === '/'
      const length = document.documentElement.scrollHeight - window.innerHeight
      if (home) shop.current.setScroll(length > 0 ? Math.min(1, Math.max(0, window.scrollY / length)) : 0)
      const visible = !where.current.startsWith('/prive') && (home || window.scrollY < canvas.current.clientHeight)
      shop.current.setRunning(visible)
    }
    gsap.ticker.add(follow)
    return () => gsap.ticker.remove(follow)
  }, [])

  useBrowserLayoutEffect(() => {
    where.current = path
    document.title = getPage(path).title
    lenis.current?.resize()
    lenis.current?.scrollTo(0, { immediate: true, force: true })
    window.scrollTo(0, 0)
    shop.current?.setView(path)
    shop.current?.resize()
  }, [path])

  const go = useCallback(async (to) => {
    if (busy.current || normalizePath(to) === where.current) return
    busy.current = true
    await awning.current.down()
    navigate(to)
    await wait(140)
    await awning.current.up()
    busy.current = false
  }, [navigate])

  // Every link inside the site goes through the awning.
  const onClick = (event) => {
    const link = event.target.closest?.('a[href^="/"]')
    if (!link || link.target || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (normalizePath(link.pathname) === where.current) lenis.current ? lenis.current.scrollTo(0, { duration: 1.6 }) : window.scrollTo(0, 0)
    else go(link.pathname)
  }

  const ring = useCallback(() => {
    ding()
    shop.current?.ring()
  }, [])
  const pick = useCallback((x, y) => shop.current?.pick(x, y) ?? null, [])
  // Playing the synth holds the page still.
  const play = useCallback((name) => {
    const on = Boolean(name)
    if (on && !shop.current) return
    if (on) document.exitPointerLock?.()
    shop.current?.play(name)
    setPlaying(on)
    document.documentElement.classList.toggle('is-playing', on)
    if (on) lenis.current?.stop()
    else lenis.current?.start()
  }, [])
  const setMusic = useCallback((on) => shop.current?.music(on), [])
  // The music waits while you are in another tab, and stops on private pages.
  useEffect(() => {
    const onHide = () => shop.current?.pause(document.hidden)
    document.addEventListener('visibilitychange', onHide)
    return () => document.removeEventListener('visibilitychange', onHide)
  }, [])
  useEffect(() => {
    if (isPrivate) shop.current?.music(false)
  }, [isPrivate])
  const value = useMemo(() => ({ active, go, ring, pick, shop, playing, play, music, setMusic }), [active, go, ring, pick, playing, play, music, setMusic])

  const place = path === '/' ? 'home' : path === '/contact' ? 'contact' : 'page'

  return (
    <ShopContext value={value}>
      <div className={`app at-${isPrivate ? 'private' : place}`} onClickCapture={onClick}>
        <a className="skip" href="#content">Skip to content</a>
        <div className={`stage${failed ? ' has-poster' : ''}`} aria-hidden="true">
          <canvas ref={canvas} />
        </div>
        <Nav />
        {music && !playing && !isPrivate && (
          <button type="button" className={`music${music === 'on' ? ' is-on' : ''}`} onClick={() => setMusic(music !== 'on')}>
            <span className="music-bars" aria-hidden="true"><i /><i /><i /></span>
            {music === 'on' ? 'Stop the music' : 'Play the music'}
          </button>
        )}
        <main id="content">
          <Outlet />
        </main>
        <Awning ref={awning} />
      </div>
    </ShopContext>
  )
}
