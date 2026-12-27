import profilePic from '../assets/sam_profile_picture.png'

const EXPERIENCE = [
  { company: 'Strix NL', role: 'Senior Shopify developer & forward deployed engineer', desc: 'Working directly with Dutch and international brands, from intake and prototype to launch. I build the theme, migrate the data, set up the store and connect it to the systems around it.' },
  { company: 'Endeavour', role: 'Shopify developer', desc: 'Custom themes, checkout extensions and Shopify Functions, from first build to ongoing development.' },
  { company: 'surf&turf', role: 'Shopify developer', desc: 'Custom Shopify themes and tailor-made storefront features, for brands such as Idyl and Gray Label.' },
]

const EXPERTISE = ['Forward deployed engineering', 'Prototypes and demo stores', 'Custom themes', 'Checkout extensions', 'Shopify Functions', 'Migrations to Shopify', 'B2B', 'International stores', 'Bundles and promotions', 'Integrations', 'Workflow automation', 'AI-assisted development']

const TOOLKIT = ['Shopify Plus', 'Liquid', 'Shopify CLI', 'Shopify Flow', 'GraphQL', 'Matrixify', 'Javascript', 'React', 'Tailwind', 'HTML', 'CSS / Sass', 'Git', 'Claude Code', 'Cursor', 'MCP', 'N8N', 'Make.com', 'Klaviyo', 'Figma']

export default function About() {
  return (
    <div className="page-about">
      <div className="about-intro">
        <h1 className="page-title">About</h1>
        <div className="about-hero">
          <div>
            <p className="about-text">
              Hey, I'm Sam de Smit, a senior Shopify developer at Strix NL. I work as a
              forward deployed engineer: close to the client, from the first conversation
              and a working prototype to the launch and everything after it.
            </p>
            <p className="about-text">
              I build custom themes, checkout extensions and Shopify Functions, move
              stores to Shopify and set up what a brand needs
              to sell, such as B2B, multiple markets, bundles and automations. I use AI
              every day to build faster, and I check the result myself. Before Strix I
              built Shopify stores at surf&turf, which later became Endeavour.
            </p>
          </div>
          <img src={profilePic} alt="Sam de Smit" className="about-photo" />
        </div>
      </div>

      <div className="about-grid">
        <div>
          <h2 className="section-label">Experience</h2>
          <div className="experience-list">
            {EXPERIENCE.map(e => (
              <div key={e.company}>
                <h3 className="experience-company">{e.company}</h3>
                <p className="experience-role">{e.role}</p>
                <p className="experience-desc">{e.desc}</p>
              </div>
            ))}
          </div>
        </div>
        <div>
          <h2 className="section-label">What I do</h2>
          <div className="tag-list">
            {EXPERTISE.map(t => <span key={t} className="tag">{t}</span>)}
          </div>
        </div>
        <div>
          <h2 className="section-label">My Toolkit</h2>
          <div className="tag-list">
            {TOOLKIT.map(t => <span key={t} className="tag">{t}</span>)}
          </div>
        </div>
      </div>

      <div className="about-details">
        <div className="detail-item">
          <span className="detail-label">Date of birth</span>
          <span className="detail-value">03 December 1992</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">Nationality</span>
          <span className="detail-value">Dutch</span>
        </div>
        <div className="detail-item">
          <span className="detail-label">Languages</span>
          <span className="detail-value">Dutch, English</span>
        </div>
      </div>
    </div>
  )
}
