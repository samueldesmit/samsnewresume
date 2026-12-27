import { Link } from 'react-router-dom'
import prints from '../assets/switchless/prints.webp'
import Feature from '../components/Feature'
import LightSwitch from '../components/LightSwitch'
import { FEATURED } from '../content'

export default function Home() {
  return (
    <>
      <section className="hero">
        <h1>Sam <br />de Smit</h1>
        <div className="hero-switch">
          <LightSwitch />
          <p className="hero-hint">
            <span className="when-on">Leaving? Get the light.</span>
            <span className="when-off">Bit dark in here.</span>
          </p>
        </div>
        <div className="hero-intro">
          <p className="hero-lead">
            I build Shopify stores, close to the people who run them. From the first prototype to the day after launch.
          </p>
          <p>Senior Shopify developer and forward deployed engineer at Strix NL.</p>
        </div>
      </section>

      <section className="section">
        <h2 className="section-title">Recent work</h2>
        {FEATURED.map((project) => <Feature key={project.id} project={project} />)}
        <p className="section-more"><Link to="/work" className="button">See all work</Link></p>
      </section>

      <section className="promo">
        <img src={prints} width="1800" height="1350" loading="lazy" alt="Switchless covers and base plates in black and white on a wooden table" />
        <div className="promo-text">
          <h2>I also make a thing that replaces light switches</h2>
          <p>
            Switchless is my own product. I designed it, I print it at home and I built the shop around it.
          </p>
          <Link to="/switchless" className="button">Meet Switchless</Link>
        </div>
      </section>
    </>
  )
}
