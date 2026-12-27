import { useState } from 'react'
import Feature from '../components/Feature'
import { FEATURED, MORE_WORK } from '../content'

export default function Work() {
  const [active, setActive] = useState(0)

  return (
    <div className="page">
      <h1 className="page-title">Work</h1>
      <p className="page-lead">
        Shopify stores I built or helped build, at Strix NL and before that at Endeavour and surf&turf.
      </p>

      {FEATURED.map((project, i) => <Feature key={project.id} project={project} eager={i === 0} />)}

      <section className="index">
        <h2 className="section-title">More stores</h2>
        <div className="index-grid">
          <ul className="index-list">
            {MORE_WORK.map((item, i) => (
              <li key={item.title}>
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={i === active ? 'is-active' : ''}
                  onMouseEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                >
                  <img src={item.img} alt="" loading="lazy" />
                  <span className="index-name">{item.title}</span>
                  <span className="index-desc">{item.desc}</span>
                </a>
              </li>
            ))}
          </ul>
          <div className="index-preview" aria-hidden="true">
            {MORE_WORK.map((item, i) => (
              <img key={item.title} src={item.img} alt="" loading="lazy" className={i === active ? 'is-active' : ''} />
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
