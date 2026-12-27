import ananda from './assets/work/ananda.webp'
import chocolatemakers from './assets/work/chocolatemakers.webp'
import claro from './assets/work/claro.webp'
import eichholtz from './assets/work/eichholtz-miami.webp'
import grayLabel from './assets/work/gray-label.webp'
import handsOff from './assets/work/hands-off.webp'
import idyl from './assets/work/idyl.webp'
import jollein from './assets/work/jollein.webp'
import kassl from './assets/work/kassl-editions.webp'
import laminaat from './assets/work/laminaat-en-parket.webp'
import marcInbane from './assets/work/marc-inbane.webp'
import renske from './assets/work/renske.webp'
import royalDelft from './assets/work/royal-delft.webp'
import spriet from './assets/work/spriet.webp'
import alphaMen from './assets/work/the-alpha-men.webp'

export const FEATURED = [
  {
    id: 'marc-inbane',
    title: 'Marc Inbane',
    intro: 'Self-tan and skincare, sold to consumers and retailers in several countries. The whole operation moved to Shopify, not just the storefront.',
    did: [
      'Custom theme in four languages',
      'Tanning finder that picks the right product',
      'Bundles, gifts and promotions',
      'B2B shop on its own domain',
      'Migration of products, customers and order history',
    ],
    images: [{ src: marcInbane, alt: 'Marc Inbane self-tan products with a model', width: 1600, height: 1000 }],
    links: [{ label: 'marcinbane.com', href: 'https://www.marcinbane.com/' }],
  },
  {
    id: 'royal-delft',
    title: 'Royal Delft',
    intro: 'Delft Blue, made since 1653. A large catalogue that had to feel calm and easy to browse.',
    did: [
      'Custom theme in Dutch and English',
      'Catalogue moved over from WooCommerce',
      'Bundles, gift cards and wishlists',
      'Separate environment for business customers',
    ],
    images: [{ src: royalDelft, alt: 'Royal Delft vase against a dark blue wall', width: 1600, height: 1000 }],
    links: [{ label: 'royaldelft.com', href: 'https://royaldelft.com/' }],
  },
  {
    id: 'chocolate-impact-group',
    title: 'The Chocolate Impact Group',
    intro: 'Three chocolate brands under one roof, each with its own character. They now share one theme that changes its look per brand.',
    did: [
      'One codebase for three storefronts',
      'Custom app for chocolate bundles',
      'Joint B2B shop for wholesale orders',
      'Product and content migration',
    ],
    images: [
      { src: chocolatemakers, alt: 'Chocolatemakers bars on a green background', width: 1200, height: 688 },
      { src: handsOff, alt: 'Hands Off chocolate bites', width: 1200, height: 750 },
      { src: claro, alt: 'Claro chocolate bars in a basket with cocoa pods', width: 1200, height: 750 },
    ],
    links: [
      { label: 'chocolatemakers.com', href: 'https://chocolatemakers.com/' },
      { label: 'hands-off.com', href: 'https://hands-off.com/' },
      { label: 'clarochocolate.com', href: 'https://clarochocolate.com/' },
    ],
  },
]

export const MORE_WORK = [
  { title: 'Idyl', desc: 'Fine jewellery, with prices and shipping info per country', href: 'https://idyl.com/', img: idyl },
  { title: 'Gray Label', desc: 'Organic clothing for children', href: 'https://gray-label.com/', img: grayLabel },
  { title: 'Jollein', desc: 'Baby and children’s products, B2B and B2C', href: 'https://jollein.nl/', img: jollein },
  { title: 'Natuurlijk Renske', desc: 'Natural food for dogs and cats', href: 'https://natuurlijkrenske.nl/', img: renske },
  { title: 'Kassl Editions', desc: 'Coats and bags for an international audience', href: 'https://kassleditions.com/', img: kassl },
  { title: 'Eichholtz Miami', desc: 'Luxury furniture and lighting', href: 'https://eichholtzmiami.com/', img: eichholtz },
  { title: 'Laminaat en Parket', desc: 'Floors, with material samples', href: 'https://www.laminaatenparket.nl/', img: laminaat },
  { title: 'The Alpha Men', desc: 'Men’s grooming and lifestyle', href: 'https://thealphamen.nl/', img: alphaMen },
  { title: 'Spriet', desc: 'Nature activity boxes for children', href: 'https://hispriet.com/', img: spriet },
  { title: 'Ananda', desc: 'Wellness and lifestyle', href: 'https://ananda.nl/', img: ananda },
]
