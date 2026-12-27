import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer className="footer">
      <p className="footer-line">Working on a Shopify project, or just want to talk shop?</p>
      <div className="footer-links">
        <Link to="/contact" className="button">Send me a message</Link>
        <a href="https://linkedin.com/in/samueldesmit" target="_blank" rel="noopener noreferrer">LinkedIn</a>
        <a href="https://github.com/samueldesmit" target="_blank" rel="noopener noreferrer">GitHub</a>
      </div>
    </footer>
  )
}
