export default function Feature({ project, eager = false }) {
  const { id, title, intro, did, images, links } = project

  return (
    <article className="feature" id={id}>
      <div className={images.length > 1 ? 'feature-media feature-media-trio' : 'feature-media'}>
        {images.map((image) => (
          <img key={image.src} {...image} loading={eager ? 'eager' : 'lazy'} />
        ))}
      </div>
      <div className="feature-text">
        <h3>{title}</h3>
        <p className="feature-intro">{intro}</p>
        <ul className="feature-did">
          {did.map((item) => <li key={item}>{item}</li>)}
        </ul>
        <p className="feature-links">
          {links.map((link) => (
            <a key={link.href} href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>
          ))}
        </p>
      </div>
    </article>
  )
}
