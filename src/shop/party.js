import * as THREE from 'three'
import gsap from 'gsap'
import { createPaints, createPicture, mesh, TITLE } from './gear'

// The big red button on the counter, with a sign that says what it does.
export function createPartyButton(shared) {
  const paint = createPaints(shared)
  const group = new THREE.Group()
  group.position.set(0.305, 1.066, -7.08)
  group.rotation.y = -0.08
  const [w, h] = [0.23, 0.075]
  const sign = createPicture(w, h, 768)
  sign.draw((c, X, Y, k) => {
    c.fillStyle = '#f6b63c'
    c.fillRect(0, 0, w * k, h * k)
    c.fillStyle = '#1c1d48'
    c.font = TITLE(0.046 * k)
    c.fillText('PARTY', X(0), Y(-0.002), 0.21 * k)
  })
  mesh(new THREE.BoxGeometry(w, 0.034, 0.17), paint('ochre'), group, 0, 0.017)
  mesh(new THREE.BoxGeometry(w, h + 0.07, 0.014), paint('ochre'), group, 0, (h + 0.07) / 2, -0.078)
  mesh(new THREE.PlaneGeometry(w, h), paint.printed(sign.texture), group, 0, 0.066 + h / 2, -0.0705)
  mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.012, 40), paint('iron'), group, 0, 0.04, 0.012)
  const cap = mesh(new THREE.SphereGeometry(0.054, 36, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.72, 1), paint('red'), group, 0, 0.044, 0.012)
  const box = new THREE.Box3().setFromObject(group)
  return {
    group,
    box: box.clone().expandByScalar(0.015),
    press: () => gsap.timeline().to(cap.position, { y: 0.022, duration: 0.07 }).to(cap.position, { y: 0.044, duration: 0.3, ease: 'back.out(2)' }),
    destroy: () => sign.texture.dispose(),
  }
}
