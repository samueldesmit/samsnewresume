// A page title whose letters come up one by one from behind the awning.
export default function Title({ children }) {
  return (
    <h1 className="title" aria-label={children}>
      {[...children].map((letter, i) => (
        <span key={i} aria-hidden="true"><span style={{ '--i': i }}>{letter === ' ' ? '\u00a0' : letter}</span></span>
      ))}
    </h1>
  )
}
