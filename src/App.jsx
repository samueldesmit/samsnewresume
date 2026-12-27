import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import Layout from './components/Layout'
import Home from './pages/Home'
import About from './pages/About'
import Work from './pages/Work'
import Contact from './pages/Contact'
import Switchless from './pages/Switchless'
import NotFound from './pages/NotFound'
import './App.css'

const Prive = lazy(() => import('./prive/Prive'))

function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="work" element={<Work />} />
        <Route path="switchless" element={<Switchless />} />
        <Route path="contact" element={<Contact />} />
        <Route path="prive/*" element={<Suspense fallback={null}><Prive /></Suspense>} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

export default App
