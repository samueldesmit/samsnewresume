import Title from '../components/Title'
import Footer from '../components/Footer'
import { CASES } from '../content'

export default function Work() {
  return (
    <div className="sheet">
      <Title>Work</Title>
      <p className="lead">Shopify stores I built or helped build.</p>
      <ul className="shelf">
        {CASES.map((c) => {
          const Card = c.url ? 'a' : 'div'
          return (
            <li key={c.title}>
              <Card className="product" {...(c.url && { href: c.url, target: '_blank', rel: 'noopener noreferrer' })}>
                <span className="print"><img src={c.img} alt="" loading="lazy" width="400" height="300" /></span>
                <h2>{c.title}</h2>
                <p>{c.desc}</p>
              </Card>
            </li>
          )
        })}
      </ul>
      <Footer />
    </div>
  )
}
