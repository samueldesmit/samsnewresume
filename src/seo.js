export const SITE = 'https://samueldesmit.com'

// Title and description per page. `index: false` keeps a page out of Google and
// out of the sitemap; `hydrate: false` is for pages whose first render differs
// per visitor.
export const PAGES = {
  '/': {
    title: 'Sam de Smit | Shopify developer and consultant',
    description: 'Sam de Smit is a Shopify developer and consultant from the Netherlands who helps brands build, optimize and scale their online stores.',
  },
  '/about': {
    title: 'About | Sam de Smit, Shopify developer',
    description: 'Custom theme development, app integrations, conversion optimization and workflow automation on Shopify. Read more about Sam de Smit and the toolkit behind the work.',
  },
  '/work': {
    title: 'Shopify webshops I worked on | Sam de Smit',
    description: 'Shopify webshops built by or with Sam de Smit, including Marc Inbane, Royal Delft, Jollein, Idyl, Chocolatemakers and Gray Label.',
  },
  '/contact': {
    title: 'Contact | Sam de Smit, Shopify developer',
    description: 'Get in touch with Sam de Smit about Shopify theme development, a redesign or technical support for your webshop.',
  },
  '/wekker': {
    title: 'Wekker | Sam de Smit',
    description: 'A DIY e-ink alarm clock with an ESP32 and a 3D-printed case.',
    index: false,
    hydrate: false,
  },
  '/games': {
    title: 'Games | Sam de Smit',
    description: 'Zelfgemaakte spelletjes, speelbaar in de browser.',
    index: false,
  },
  '/games/slakkie-sprint': {
    title: 'Slakkie Sprint | Sam de Smit',
    description: 'Spring als slak over blokken, kevers en egels.',
    index: false,
  },
  '/games/zingracer': {
    title: 'ZingRacer | Sam de Smit',
    description: 'Kies een auto en zing het merk. Hoe hoger je zingt, hoe harder hij gaat.',
    index: false,
  },
}

export const NOT_FOUND = {
  title: 'Page not found | Sam de Smit',
  description: 'This page does not exist.',
  index: false,
  hydrate: false,
}

export const normalizePath = (pathname) => pathname.replace(/\/+$/, '') || '/'
export const getPage = (pathname) => PAGES[normalizePath(pathname)] || NOT_FOUND
