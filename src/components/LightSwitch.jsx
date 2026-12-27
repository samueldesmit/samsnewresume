import { setLight, useLight } from '../light'

export default function LightSwitch({ small = false }) {
  const on = useLight()

  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Light"
      className={small ? 'switch switch-small' : 'switch'}
      onClick={(e) => setLight(!on, e.currentTarget)}
    >
      <span className="switch-rocker">
        <span className="switch-led" />
      </span>
    </button>
  )
}
