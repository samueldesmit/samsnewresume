import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import App from './App.jsx'

export { SITE, PAGES, NOT_FOUND } from './seo'

// eslint-disable-next-line react-refresh/only-export-components
export function render(url) {
  return renderToString(
    <StaticRouter location={url}>
      <App />
    </StaticRouter>,
  )
}
