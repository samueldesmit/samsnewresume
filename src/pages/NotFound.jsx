import Title from '../components/Title'
import { Link } from 'react-router-dom'

export default function NotFound() {
  return (
    <div className="sheet">
      <Title>Closed</Title>
      <p className="lead">This page is not on the shelf. The rest of the shop is open.</p>
      <Link to="/" className="button">Back to the shop</Link>
    </div>
  )
}
