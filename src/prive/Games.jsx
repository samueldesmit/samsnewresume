import { Link } from 'react-router-dom'
import slakkieSprint from './game-slakkie-sprint.jpg'
import zingRacer from './game-zingracer.jpg'

const GAMES = [
  { title: 'Slakkie Sprint', to: '/prive/games/slakkie-sprint', img: slakkieSprint, desc: 'Spring als slak over blokken, kevers en egels. Kies de stem van Fender, Mat of Lewis. Hoe ver kom jij? Met eindbaas en highscores.' },
  { title: 'ZingRacer', to: '/prive/games/zingracer', img: zingRacer, desc: 'Kies een auto en zing het merk. Hoe hoger je zingt, hoe harder hij gaat. Je hebt je microfoon nodig.' },
]

export default function Games() {
  return (
    <div className="page page-games">
      <h1 className="page-title">Games</h1>
      <p className="page-lead">Zelfgemaakte spelletjes. Speelbaar in de browser, op de computer en op de tablet.</p>
      <div className="cases-grid">
        {GAMES.map(g => (
          <Link key={g.title} to={g.to} className="case-card">
            <div className="case-img-wrap">
              <img src={g.img} alt={g.title} loading="lazy" />
            </div>
            <div className="case-info">
              <h2>{g.title}</h2>
              <p>{g.desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
