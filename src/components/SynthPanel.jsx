import { useEffect, useRef, useState } from 'react'
import { useShop } from '../shop/context'
import { MACHINES, ROOMY } from '../shop/path'

const EVERY = ['all', ...MACHINES]

const TEXT = {
  all: { name: 'All', hint: 'Everything here works: turn, tap and plug', silent: 'Drag a cable from VCA out to Output' },
  drums: { name: 'Drums', hint: 'Pick a drum, tap the steps', fill: 'Next beat', clear: 'Clear' },
  synth: { name: 'Synth', hint: 'Turn a knob, or move a cable', silent: 'Drag a cable from VCA out to Output', fill: 'Patch it', clear: 'Unplug all' },
  sequencer: { name: 'Sequencer', hint: 'Move the faders, it stays in key', fill: 'New melody', clear: 'Clear' },
}

// What you see while you play: the three machines, a hint and a few buttons.
export default function SynthPanel() {
  const { shop, play } = useShop()
  const [{ device, live }, setState] = useState({ device: 'synth', live: false })
  const [roomy, setRoomy] = useState(() => window.matchMedia(ROOMY).matches)
  const views = roomy ? EVERY : MACHINES
  const back = useRef(null)
  const text = TEXT[device ?? 'synth']
  const show = (name) => shop.current?.synth.show(name)

  useEffect(() => {
    const synth = shop.current?.synth
    if (!synth) return
    const stop = synth.listen((state) => state.device && setState(state))
    const onHide = () => document.hidden && play(false)
    document.addEventListener('visibilitychange', onHide)
    back.current?.focus({ preventScroll: true })
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [shop, play])

  // A window that gets too small goes back to one machine at a time.
  useEffect(() => {
    const query = window.matchMedia(ROOMY)
    const onChange = () => setRoomy(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])
  useEffect(() => {
    if (!roomy && device === 'all') shop.current?.synth.show('synth')
  }, [roomy, device, shop])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') play(false)
      const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
      const next = way && views[views.indexOf(device) + way]
      if (next) shop.current?.synth.show(next)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [device, views, shop, play])

  return (
    <div className="synth-panel">
      <p className="synth-hint" role="status">{!live && text.silent ? text.silent : text.hint}</p>
      <div className="synth-buttons synth-tabs">
        {views.map((name) => (
          <button type="button" className="button" key={name} aria-pressed={device === name} onClick={() => show(name)}>{TEXT[name].name}</button>
        ))}
      </div>
      <div className="synth-buttons">
        {(device === 'all' ? MACHINES : [device]).map((name) => (
          <button type="button" className="button" key={name} onClick={() => shop.current?.synth.fill(name)}>{TEXT[name].fill}</button>
        ))}
        {text.clear && <button type="button" className="button" onClick={() => shop.current?.synth.clear()}>{text.clear}</button>}
        <button type="button" className="button button-lamp" ref={back} onClick={() => play(false)}>Back to shop</button>
      </div>
    </div>
  )
}
