import baseplate from '../assets/switchless/baseplate.webp'
import dock from '../assets/switchless/dock.webp'
import mounting from '../assets/switchless/mounting.webp'
import parts from '../assets/switchless/parts.webp'

const VARIANTS = [
  { name: 'Pure', desc: 'A flat, quiet front. For people who want the wall to disappear.' },
  { name: 'Facet', desc: 'The same front with an angled edge that catches the light.' },
  { name: 'Dock', desc: 'Holds a Philips Hue dimmer with magnets, right where the switch used to be.' },
]

export default function Switchless() {
  return (
    <div className="page page-switchless">
      <div className="sw-hero">
        <div>
          <h1 className="page-title">Switchless</h1>
          <p className="page-lead">
            Smart lamps stop being smart the moment someone uses the light switch. So I made a cover that lets the switch retire.
          </p>
          <p className="sw-actions">
            <a className="button" href="https://switchless.nl/" target="_blank" rel="noopener noreferrer">Visit switchless.nl</a>
          </p>
          <p className="sw-note">The light switch at the top of this page has been replaced too.</p>
        </div>
        <video
          src="/media/switchless-mounting.mp4"
          poster={mounting}
          width="900"
          height="900"
          controls
          muted
          playsInline
          preload="none"
          aria-label="Animation of a light switch being replaced by a Switchless cover"
        />
      </div>

      <section className="sw-story">
        <img src={parts} width="1000" height="1333" loading="lazy" alt="The back of the covers and the base plates" />
        <div>
          <h2>Two parts and one click</h2>
          <p>
            A base plate goes on the screws that are already in the wall, and the cover clicks onto it. It keeps the
            switch in the on position, so the lamps always have power. You can take it off again without a trace.
          </p>
          <p>
            It fits the European 60 mm standard, whatever the brand of the switch.
          </p>
        </div>
      </section>

      <section className="sw-variants">
        <h2>Three versions, in white, black and cream</h2>
        <dl>
          {VARIANTS.map((variant) => (
            <div key={variant.name}>
              <dt>{variant.name}</dt>
              <dd>{variant.desc}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="sw-pair">
        <img src={baseplate} width="1000" height="1000" loading="lazy" alt="Base plate mounted on the inside of a light switch" />
        <img src={dock} width="1200" height="1200" loading="lazy" alt="Black Switchless Dock on the wall with a Hue dimmer in it" />
      </section>

      <section className="sw-made">
        <h2>From drawing to doorstep</h2>
        <p>
          I drew the model, tested it on my own walls and print every order myself in the Netherlands. The photos,
          the 3D animations, the website and the Etsy shop are mine as well. It is the project where I get to be the
          developer and the client at the same time.
        </p>
        <p className="sw-actions">
          <a className="button" href="https://switchless.nl/" target="_blank" rel="noopener noreferrer">Visit switchless.nl</a>
          <a href="https://www.etsy.com/nl/shop/Switchless" target="_blank" rel="noopener noreferrer">Shop on Etsy</a>
        </p>
        <p className="sw-note">Switchless is not affiliated with Signify. Philips Hue is a trademark of Signify.</p>
      </section>
    </div>
  )
}
