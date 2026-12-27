import Title from '../components/Title'
import { useEffect, useRef, useState } from 'react'
import Footer from '../components/Footer'
import sam from '../assets/sam.webp'

const EXPERIENCE = [
  { company: 'Strix NL', role: 'Senior Shopify developer & forward deployed engineer', desc: 'Working directly with Dutch and international brands, from intake and prototype to launch. I build the theme, migrate the data, set up the store and connect it to the systems around it.' },
  { company: 'Endeavour', role: 'Shopify developer', desc: 'Custom themes, checkout extensions and Shopify Functions, from first build to ongoing development.' },
  { company: 'surf&turf', role: 'Shopify developer', desc: 'Custom Shopify themes and tailor-made storefront features, for brands such as Idyl and Gray Label.' },
]

const EXPERTISE = ['Forward deployed engineering', 'Rapid prototyping', 'Custom themes', 'Checkout extensions', 'Shopify Functions', 'Migrations to Shopify', 'B2B', 'International stores', 'Bundles and promotions', 'Integrations', 'Workflow automation', 'AI-assisted development']

const TOOLKIT = ['Shopify Plus', 'Liquid', 'Shopify CLI', 'Shopify Flow', 'GraphQL', 'Matrixify', 'JavaScript', 'React', 'Tailwind', 'HTML', 'CSS / Sass', 'Git', 'Claude Code', 'Cursor', 'MCP', 'n8n', 'Make.com', 'Klaviyo', 'Figma']

// The receipt prints once it comes into view.
function Receipt() {
  const ref = useRef(null)
  const [printed, setPrinted] = useState(false)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setPrinted(true)
      observer.disconnect()
    }, { rootMargin: '0px 0px -25% 0px' })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div className={`printer${printed ? ' is-printed' : ''}`} ref={ref}>
      <div className="receipt">
        <p className="receipt-name">Sam de Smit</p>
        <h2>What I do</h2>
        <ul>{EXPERTISE.map((t) => <li key={t}>{t}</li>)}</ul>
        <h2>My toolkit</h2>
        <ul className="receipt-tools">{TOOLKIT.map((t) => <li key={t}>{t}</li>)}</ul>
        <p className="receipt-end">Thank you, come again</p>
      </div>
    </div>
  )
}

export default function About() {
  return (
    <div className="sheet">
      <Title>About</Title>
      <div className="about">
        <div className="about-story">
          <p className="lead">
            Hey, I’m Sam de Smit, a senior Shopify developer at Strix NL. I work as a
            forward deployed engineer: close to the client, from the first conversation
            and a working prototype to the launch and everything after it.
          </p>
          <div className="about-row">
            <span className="print about-photo"><img src={sam} alt="Sam de Smit" width="480" height="480" /></span>
            <div className="about-text">
              <p>
                I build custom themes, checkout extensions and Shopify Functions, move
                stores to Shopify and set up what a brand needs to sell, such as B2B,
                multiple markets, bundles and automations. I use AI every day to build
                faster, and I check the result myself.
              </p>
              <p>
                Before Strix I built Shopify stores at surf&turf, which later became
                Endeavour. I speak Dutch and English.
              </p>
              <p>
                On the side I design and 3D print <a href="https://switchless.nl/" target="_blank" rel="noopener noreferrer">Switchless</a>.
              </p>
            </div>
          </div>
          <h2 className="subtitle">Experience</h2>
          <ol className="jobs">
            {EXPERIENCE.map((e) => (
              <li key={e.company}>
                <h3>{e.company}</h3>
                <div>
                  <p className="jobs-role">{e.role}</p>
                  <p>{e.desc}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
        <Receipt />
      </div>
      <Footer />
    </div>
  )
}
