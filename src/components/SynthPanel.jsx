import { useEffect, useRef, useState } from 'react'
import { useShop } from '../shop/context'
import { MACHINES } from '../shop/path'

const TEXT = {
  drums: { name: 'Drums', hint: 'Pick a drum, tap the steps', fill: 'Next beat', clear: 'Clear' },
  synth: { name: 'Synth', hint: 'Turn a knob, or move a cable', silent: 'Drag a cable from VCA out to Output', fill: 'Patch it', clear: 'Unplug all' },
  sequencer: { name: 'Sequencer', hint: 'Move the faders, it stays in key', fill: 'New melody', clear: 'Clear' },
}

// What you see while you play: the three machines, a hint and a few buttons.
export default function SynthPanel() {
  const { shop, play } = useShop()
  const [{ device, live }, setState] = useState({ device: 'synth', live: false })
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

  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') play(false)
      const way = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
      const next = way && MACHINES[MACHINES.indexOf(device) + way]
      if (next) shop.current?.synth.show(next)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [device, shop, play])

  return (
    <div className="synth-panel">
      <p className="synth-hint" role="status">{!live && text.silent ? text.silent : text.hint}</p>
      <div className="synth-buttons synth-tabs">
        {MACHINES.map((name) => (
          <button type="button" className="button" key={name} aria-pressed={device === name} onClick={() => show(name)}>{TEXT[name].name}</button>
        ))}
      </div>
      <div className="synth-buttons">
        <button type="button" className="button" onClick={() => shop.current?.synth.fill()}>{text.fill}</button>
        <button type="button" className="button" onClick={() => shop.current?.synth.clear()}>{text.clear}</button>
        <button type="button" className="button button-lamp" ref={back} onClick={() => play(false)}>Back to shop</button>
      </div>
    </div>
  )
}
