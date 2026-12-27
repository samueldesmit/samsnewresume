import portrait from '../assets/sam.webp'

const EXPERIENCE = [
  { company: 'Strix NL', role: 'Senior Shopify developer & forward deployed engineer', desc: 'Working directly with Dutch and international brands, from intake and prototype to launch. I build the theme, migrate the data, set up the store and connect it to the systems around it.' },
  { company: 'Endeavour', role: 'Shopify developer', desc: 'Custom themes, checkout extensions and Shopify Functions, from first build to ongoing development.' },
  { company: 'surf&turf', role: 'Shopify developer', desc: 'Custom Shopify themes and tailor-made storefront features, for brands such as Idyl and Gray Label.' },
]

const SKILLS = [
  { title: 'What I do', items: ['Forward deployed engineering', 'Rapid prototyping', 'Custom themes', 'Checkout extensions', 'Shopify Functions', 'Migrations to Shopify', 'B2B', 'International stores', 'Bundles and promotions', 'Integrations', 'Workflow automation', 'AI-assisted development'] },
  { title: 'My toolkit', items: ['Shopify Plus', 'Liquid', 'Shopify CLI', 'Shopify Flow', 'GraphQL', 'Matrixify', 'JavaScript', 'React', 'Tailwind', 'HTML', 'CSS / Sass', 'Git', 'Claude Code', 'Cursor', 'MCP', 'n8n', 'Make.com', 'Klaviyo', 'Figma'] },
]

export default function About() {
  return (
    <div className="page">
      <div className="about-hero">
        <div>
          <h1 className="page-title">About</h1>
          <p className="page-lead">
            Hey, I'm Sam, a senior Shopify developer at Strix NL. I work as a forward deployed engineer: close to the
            client, from the first conversation and a working prototype to the launch and everything after it.
          </p>
          <p className="about-text">
            I build custom themes, checkout extensions and Shopify Functions, move stores to Shopify and set up what a
            brand needs to sell, such as B2B, multiple markets, bundles and automations. I use AI every day to build
            faster, and I check the result myself. Before Strix I built Shopify stores at surf&turf, which later became
            Endeavour.
          </p>
          <p className="about-text">I speak Dutch and English.</p>
        </div>
        <img src={portrait} width="900" height="900" alt="Sam de Smit" />
      </div>

      <section className="experience">
        <h2 className="section-title">Experience</h2>
        {EXPERIENCE.map((job) => (
          <div key={job.company} className="job">
            <h3>{job.company}</h3>
            <div>
              <p className="job-role">{job.role}</p>
              <p>{job.desc}</p>
            </div>
          </div>
        ))}
      </section>

      <div className="skills">
        {SKILLS.map((group) => (
          <section key={group.title}>
            <h2 className="section-title">{group.title}</h2>
            <ul>
              {group.items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
