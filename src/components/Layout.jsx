import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Nav from './Nav'
import NetworkCanvas from './NetworkCanvas'
import { getPage } from '../seo'

export default function Layout() {
  const { pathname } = useLocation()
  const isHome = pathname === '/'

  useEffect(() => {
    document.title = getPage(pathname).title
  }, [pathname])

  return (
    <div className="app">
      <NetworkCanvas dimmed={!isHome} />
      <Nav />
      <main className="page-content">
        <Outlet />
      </main>
    </div>
  )
}
