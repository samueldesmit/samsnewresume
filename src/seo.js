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
    description: 'Sam de Smit is a senior Shopify developer at Strix NL: custom themes, migrations to Shopify, B2B and automation, close to the client from prototype to launch.',
  },
  '/work': {
    title: 'Shopify webshops I worked on | Sam de Smit',
    description: 'Shopify webshops built by or with Sam de Smit, including Marc Inbane, Royal Delft, Jollein, Idyl, Chocolatemakers and Gray Label.',
  },
  '/switchless': {
    title: 'Switchless, my own product | Sam de Smit',
    description: 'Switchless is a 3D-printed cover that replaces your light switch, so smart lamps always have power. Designed, printed and sold by Sam de Smit.',
  },
  '/contact': {
    title: 'Contact | Sam de Smit, Shopify developer',
    description: 'Get in touch with Sam de Smit about Shopify theme development, a redesign or technical support for your webshop.',
  },
  '/prive': {
    title: 'Privé | Sam de Smit',
    description: '',
    index: false,
    hydrate: false,
  },
}

export const NOT_FOUND = {
  title: 'Page not found | Sam de Smit',
  description: 'This page does not exist.',
  index: false,
  hydrate: false,
}

export const normalizePath = (pathname) => pathname.replace(/\/+$/, '') || '/'
export const getPage = (pathname) => {
  const path = normalizePath(pathname)
  return PAGES[path.startsWith('/prive/') ? '/prive' : path] || NOT_FOUND
}
