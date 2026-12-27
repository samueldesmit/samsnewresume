import { useSyncExternalStore } from 'react'

// The light of the whole site: <html data-light="on|off">. The first value is
// set by the inline script in index.html, before anything is painted.
const listeners = new Set()
const root = () => document.documentElement

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useLight = () =>
  useSyncExternalStore(subscribe, () => root().dataset.light !== 'off', () => true)

function apply(on) {
  root().dataset.light = on ? 'on' : 'off'
  try {
    localStorage.setItem('light', on ? 'on' : 'off')
  } catch {
    // Private mode: the light still works, it is just not remembered.
  }
  listeners.forEach((listener) => listener())
}

// Lets the light spread over the page from the switch that was pressed.
export async function setLight(on, from) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || reduced) return apply(on)

  const box = from.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))

  try {
    await document.startViewTransition(() => apply(on)).ready
    root().animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(0.3, 0, 0.1, 1)', pseudoElement: '::view-transition-new(root)' },
    )
  } catch {
    // The transition was skipped (for example by a second click); the light is already set.
  }
}
