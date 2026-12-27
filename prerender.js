import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { build } from 'vite'

const escape = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

// Writes every route as a real HTML file after the build, with its own title,
// description and canonical, plus a sitemap and a 404 page. It is a Vite plugin
// so it also runs when the host calls `vite build` directly.
export default function prerender() {
  let config

  return {
    name: 'prerender',
    apply: (_, { command, isSsrBuild }) => command === 'build' && !isSsrBuild,
    configResolved(resolved) {
      config = resolved
    },
    async closeBundle() {
      const out = path.resolve(config.root, config.build.outDir)
      const ssrDir = path.resolve(config.root, 'node_modules/.prerender')

      await build({
        root: config.root,
        logLevel: 'warn',
        build: { ssr: 'src/entry-server.jsx', outDir: ssrDir, emptyOutDir: true, copyPublicDir: false },
      })

      const entry = pathToFileURL(path.join(ssrDir, 'entry-server.js')).href
      const { render, SITE, PAGES, NOT_FOUND } = await import(`${entry}?t=${Date.now()}`)
      const template = await readFile(path.join(out, 'index.html'), 'utf8')

      const person = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: 'Sam de Smit',
        alternateName: 'Samuel de Smit',
        url: `${SITE}/`,
        jobTitle: 'Senior Shopify developer',
        sameAs: ['https://www.linkedin.com/in/samueldesmit', 'https://github.com/samueldesmit'],
      })

      const write = async (route, page, file) => {
        const url = `${SITE}${route}`
        const indexed = page.index !== false
        const head = [
          `<title>${escape(page.title)}</title>`,
          ...(page.description ? [`<meta name="description" content="${escape(page.description)}" />`] : []),
          ...(indexed
            ? [
                `<link rel="canonical" href="${url}" />`,
                '<meta property="og:type" content="website" />',
                '<meta property="og:site_name" content="Sam de Smit" />',
                `<meta property="og:title" content="${escape(page.title)}" />`,
                `<meta property="og:description" content="${escape(page.description)}" />`,
                `<meta property="og:url" content="${url}" />`,
                `<meta property="og:image" content="${SITE}/og.jpg" />`,
                '<meta property="og:image:width" content="1200" />',
                '<meta property="og:image:height" content="630" />',
                '<meta name="twitter:card" content="summary_large_image" />',
              ]
            : ['<meta name="robots" content="noindex" />']),
          ...(route === '/' ? [`<script type="application/ld+json">${person}</script>`] : []),
        ].join('\n    ')

        const root = `<div id="root"${page.hydrate === false ? '' : ' data-hydrate'}>${render(route)}</div>`
        const html = template
          .replace(/<title>.*?<\/title>/, () => head)
          .replace('<div id="root"></div>', () => root)

        const target = path.join(out, file)
        await mkdir(path.dirname(target), { recursive: true })
        await writeFile(target, html)
      }

      for (const [route, page] of Object.entries(PAGES)) {
        await write(route, page, route === '/' ? 'index.html' : `${route.slice(1)}.html`)
      }
      await write('/404', NOT_FOUND, '404.html')

      const urls = Object.entries(PAGES)
        .filter(([, page]) => page.index !== false)
        .map(([route]) => `  <url><loc>${SITE}${route}</loc></url>`)
      await writeFile(
        path.join(out, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
      )

      await rm(ssrDir, { recursive: true, force: true })
    },
  }
}
