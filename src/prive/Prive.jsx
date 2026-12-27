import { Link, Route, Routes } from 'react-router-dom'
import Games from './Games'
import NotFound from '../pages/NotFound'
import SlakkieSprint from './SlakkieSprint'
import Wekker from './Wekker'
import ZingRacer from './ZingRacer'

function Overview() {
  return (
    <div className="page-games">
      <h1 className="page-title">Privé</h1>
      <div className="contact-links">
        <Link to="/prive/games" className="contact-link">Games</Link>
        <Link to="/prive/wekker" className="contact-link">Wekker</Link>
      </div>
    </div>
  )
}

// Loaded as its own chunk under /prive/assets, so the code and images sit
// behind the same login as the pages (netlify/edge-functions/prive.js).
export default function Prive() {
  return (
    <Routes>
      <Route index element={<Overview />} />
      <Route path="wekker" element={<Wekker />} />
      <Route path="games" element={<Games />} />
      <Route path="games/slakkie-sprint" element={<SlakkieSprint />} />
      <Route path="games/zingracer" element={<ZingRacer />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
