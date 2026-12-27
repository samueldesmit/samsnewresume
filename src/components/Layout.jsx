import { useEffect } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router-dom'
import Footer from './Footer'
import Nav from './Nav'
import { getPage } from '../seo'

export default function Layout() {
  const { pathname } = useLocation()
  const navigation = useNavigationType()

  useEffect(() => {
    document.title = getPage(pathname).title
    if (navigation !== 'POP') window.scrollTo(0, 0)
  }, [pathname, navigation])

  const showFooter = pathname !== '/contact' && !pathname.startsWith('/prive')

  return (
    <div className="app">
      <a className="skip" href="#content">Skip to content</a>
      <Nav />
      <main id="content">
        <Outlet />
      </main>
      {showFooter && <Footer />}
    </div>
  )
}
