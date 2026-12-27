import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="page page-404">
      <h1 className="page-title">Nobody's home</h1>
      <p className="page-lead">This page does not exist. Someone probably turned off the light and left.</p>
      <Link to="/" className="button">Back to the front door</Link>
    </div>
  )
}
