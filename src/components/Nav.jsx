import { NavLink, useLocation } from 'react-router-dom'
import LightSwitch from './LightSwitch'

export default function Nav() {
  const { pathname } = useLocation()
  const covered = pathname.startsWith('/switchless')

  return (
    <header className="nav">
      <NavLink to="/" className="nav-logo">Sam de Smit</NavLink>
      <nav className="nav-links" aria-label="Main">
        <NavLink to="/work">Work</NavLink>
        <NavLink to="/about">About</NavLink>
        <NavLink to="/switchless">Switchless</NavLink>
        <NavLink to="/contact">Contact</NavLink>
      </nav>
      {/* On the Switchless page the switch is covered by a Switchless plate. */}
      {pathname !== '/' && (covered ? <span className="switch switch-small switch-covered" aria-hidden="true" /> : <LightSwitch small />)}
    </header>
  )
}
