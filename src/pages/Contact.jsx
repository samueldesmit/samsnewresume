import Title from '../components/Title'
import { useState } from 'react'
import { useShop } from '../shop/context'

export default function Contact() {
  const { ring } = useShop()
  const [message, setMessage] = useState('')

  const onSubmit = async (event) => {
    event.preventDefault()
    const formData = new FormData(event.target)

    formData.append('access_key', '02967982-1b6a-4f40-94bc-b2a3c0e6ee73')

    const object = Object.fromEntries(formData)
    const json = JSON.stringify(object)

    try {
      const res = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: json,
      }).then((res) => res.json())

      if (res.success) {
        ring()
        setMessage('Got it, thanks! I will get back to you.')
        event.target.reset()
      } else {
        setMessage('That did not work. Try again, or message me on LinkedIn.')
      }
    } catch {
      setMessage('That did not work. Try again, or message me on LinkedIn.')
    }
  }

  return (
    <div className="sheet sheet-contact">
      <Title>Contact</Title>
      <p className="lead">
        Working on a Shopify project, or just want to talk shop? Send me a message.
      </p>

      <form className="contact-form" onSubmit={onSubmit}>
        <div className="form-row">
          <div className="form-group">
            <label htmlFor="name">Name</label>
            <input
              id="name"
              name="name"
              type="text"
              placeholder="Your name"
              required
            />
          </div>
          <div className="form-group">
            <label htmlFor="contact-email">Email</label>
            <input
              id="contact-email"
              name="email"
              type="email"
              placeholder="Your email address"
              required
            />
          </div>
        </div>
        <div className="form-group">
          <label htmlFor="message">Message</label>
          <textarea
            id="message"
            name="message"
            placeholder="Tell me about your project..."
            rows="6"
            required
          />
        </div>
        <button type="submit" className="button">Send message</button>
      </form>

      <p className="form-message" role="status">{message}</p>

      <div className="contact-links">
        <a href="https://linkedin.com/in/samueldesmit" target="_blank" rel="noopener noreferrer">
          LinkedIn
        </a>
        <a href="https://github.com/samueldesmit" target="_blank" rel="noopener noreferrer">
          GitHub
        </a>
      </div>
    </div>
  )
}
