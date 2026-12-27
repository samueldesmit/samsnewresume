import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="footer">
      <Link className="footer-call" to="/contact">Ring the bell</Link>
      <div className="footer-links">
        <a href="https://www.linkedin.com/in/samueldesmit" target="_blank" rel="noopener noreferrer">LinkedIn</a>
        <a href="https://github.com/samueldesmit" target="_blank" rel="noopener noreferrer">GitHub</a>
      </div>
    </footer>
  )
}
