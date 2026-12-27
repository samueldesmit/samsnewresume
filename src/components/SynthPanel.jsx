import { useEffect, useRef, useState } from 'react'
import { useShop } from '../shop/context'

// What you see while you play: one hint and three buttons.
export default function SynthPanel() {
  const { shop, play } = useShop()
  const [live, setLive] = useState(false)
  const back = useRef(null)

  useEffect(() => {
    const synth = shop.current?.synth
    if (!synth) return
    const stop = synth.listen(setLive)
    const onKey = (event) => event.key === 'Escape' && play(false)
    const onHide = () => document.hidden && play(false)
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', onHide)
    back.current?.focus({ preventScroll: true })
    return () => {
      stop()
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', onHide)
    }
  }, [shop, play])

  return (
    <div className="synth-panel">
      <p className="synth-hint" role="status">{live ? 'Turn a knob, or move a cable' : 'Drag a cable from Amp to Speaker'}</p>
      <div className="synth-buttons">
        <button type="button" className="button" onClick={() => shop.current?.synth.fill()}>Patch it</button>
        <button type="button" className="button" onClick={() => shop.current?.synth.clear()}>Unplug all</button>
        <button type="button" className="button button-lamp" ref={back} onClick={() => play(false)}>Back to shop</button>
      </div>
    </div>
  )
}
