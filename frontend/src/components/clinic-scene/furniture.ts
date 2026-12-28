import type { Kit } from './kit'

/** Furniture stands on the floor at the origin, with its back to -z. */

const INK = '#14211d'
const WOOD = '#b87a45'
const BOTTLES = ['#ff6b4a', '#ffc65c', '#5b6bd6', '#3fb6a8', '#d94f8a', '#ffffff']

export function chair(k: Kit, color = '#ffc65c') {
  k.box(0.8, 0.14, 0.8, color, 0, 0.5)
  k.box(0.8, 0.9, 0.14, color, 0, 0.5, -0.4)
  for (const x of [-0.3, 0.3]) for (const z of [-0.3, 0.3]) k.box(0.07, 0.5, 0.07, INK, x, 0, z)
}

export function seats(k: Kit, count: number) {
  const colors = ['#ffc65c', '#ff6b4a', '#3fb6a8']
  for (let i = 0; i < count; i++) k.at((i - (count - 1) / 2) * 1.05, 0, 0, 0, () => chair(k, colors[i % 3]))
}

export function plant(k: Kit, size = 1) {
  k.tube(0.32 * size, 0.24 * size, 0.5 * size, '#e07a4f')
  for (let i = 0; i < 7; i++) {
    const angle = i * 0.9
    const color = i % 2 ? '#1c8566' : '#0b6b55'
    k.ball(0.2 * size, color, Math.cos(angle) * 0.24 * size, (0.95 + (i % 3) * 0.25) * size, Math.sin(angle) * 0.24 * size, 2)
  }
}

function screen(k: Kit) {
  k.box(0.1, 0.16, 0.1, INK)
  k.box(0.7, 0.45, 0.06, INK, 0, 0.14)
}

export function reception(k: Kit) {
  k.box(2.6, 1.05, 0.7, '#0b8a70')
  k.box(2.6, 0.2, 0.04, '#ffc65c', 0, 0.5, 0.36)
  k.box(2.8, 0.1, 0.9, '#ffffff', 0, 1.05)
  k.at(-0.7, 1.15, 0, 0, screen)
  k.tube(0.1, 0.08, 0.2, '#ff6b4a', 0.8, 1.15)
  k.ball(0.2, '#1c8566', 0.8, 1.5)
}

export function desk(k: Kit) {
  k.box(1.9, 0.1, 0.9, WOOD, 0, 0.9)
  for (const x of [-0.85, 0.85]) k.box(0.1, 0.9, 0.8, '#8a5a30', x)
  k.at(0.4, 1, 0, 0, screen)
  k.box(0.4, 0.04, 0.3, '#ffffff', -0.45, 1, 0.1, 0.2)
}

export function bed(k: Kit) {
  k.box(1.1, 0.45, 2.3, '#dbe9e3', 0, 0.2)
  k.box(1.14, 0.2, 2.3, '#ffffff', 0, 0.65)
  k.box(1.18, 0.1, 1.4, '#7cc5ad', 0, 0.8, 0.45)
  k.box(0.8, 0.16, 0.45, '#ffffff', 0, 0.85, -0.8)
  k.box(1.2, 1.2, 0.1, '#0b8a70', 0, 0, -1.18)
}

export function drip(k: Kit) {
  k.tube(0.22, 0.26, 0.08, INK)
  k.tube(0.03, 0.03, 1.9, '#9db3ab')
  k.box(0.26, 0.4, 0.1, '#8fd3ea', 0.12, 1.5)
}

export function shelves(k: Kit, width = 3) {
  k.box(width, 2.1, 0.12, '#d8e8e1', 0, 0, -0.24)
  for (const x of [-width / 2, width / 2]) k.box(0.08, 2.1, 0.55, '#0b8a70', x)
  for (let row = 0; row < 4; row++) {
    const y = 0.1 + row * 0.55
    k.box(width, 0.07, 0.55, '#ffffff', 0, y)
    if (row === 3) continue
    const count = Math.floor(width / 0.3)
    for (let i = 0; i < count; i++) {
      const color = BOTTLES[(i * 5 + row * 2) % BOTTLES.length]
      const x = (i - (count - 1) / 2) * 0.29
      if ((i + row) % 3) k.tube(0.09, 0.09, 0.3, color, x, y + 0.07)
      else k.box(0.2, 0.26, 0.24, color, x, y + 0.07)
    }
  }
}

export function labBench(k: Kit) {
  k.box(2.8, 0.9, 0.7, '#ffffff')
  k.box(2.9, 0.08, 0.8, '#5b6bd6', 0, 0.9)
  k.box(0.3, 0.06, 0.4, INK, -0.8, 0.98)
  k.box(0.1, 0.5, 0.1, INK, -0.8, 1, -0.12)
  k.box(0.14, 0.34, 0.14, '#ffffff', -0.8, 1.2, 0.05)
  const flasks = ['#ff6b4a', '#3fb6a8', '#ffc65c', '#d94f8a']
  flasks.forEach((color, i) => k.tube(0.05, 0.13, 0.32, color, 0.1 + i * 0.34, 0.98))
}

export function dentalChair(k: Kit) {
  k.tube(0.3, 0.45, 0.4, '#9db3ab')
  k.box(0.75, 0.2, 1.5, '#ff8a66', 0, 0.4, 0.2)
  k.box(0.75, 1, 0.2, '#ff8a66', 0, 0.5, -0.55)
  k.tube(0.05, 0.05, 2, '#ffffff', 0.7, 0, -0.5)
  k.box(0.7, 0.08, 0.08, '#ffffff', 0.4, 2, -0.5)
  k.window(0.35, 0.1, 0.35, 0.1, 1.9, -0.5)
}

export function playCorner(k: Kit) {
  k.tube(1.6, 1.6, 0.04, '#ffd98a')
  k.tube(1.15, 1.15, 0.05, '#ff9f86')
  k.box(0.45, 0.45, 0.45, '#5b6bd6', -0.6, 0.05, -0.3, 0.3)
  k.box(0.45, 0.45, 0.45, '#ffc65c', -0.05, 0.05, -0.5, -0.2)
  k.box(0.4, 0.4, 0.4, '#3fb6a8', -0.35, 0.5, -0.4, 0.5)
  k.ball(0.3, '#d94f8a', 0.7, 0.33, 0.3)
}

export function cabinets(k: Kit, count = 3) {
  for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * 0.85
    k.box(0.8, 1.6, 0.6, i % 2 ? '#ffc65c' : '#ff8a66', x)
    for (let row = 0; row < 4; row++) k.box(0.3, 0.05, 0.05, '#ffffff', x, 0.25 + row * 0.38, 0.32)
  }
}

export function cooler(k: Kit) {
  k.box(0.5, 1, 0.5, '#ffffff')
  k.tube(0.22, 0.22, 0.55, '#8fd3ea', 0, 1)
}

export function cross(k: Kit, size = 1, color = '#ff6b4a') {
  k.box(1.2 * size, 0.38 * size, 0.14, color, 0, -0.19 * size)
  k.box(0.38 * size, 1.2 * size, 0.15, color, 0, -0.6 * size)
}

export function hangingLamp(k: Kit) {
  k.tube(0.02, 0.02, 0.5, INK, 0, 0.2)
  k.tube(0.1, 0.32, 0.2, '#ffc65c')
  k.window(0.3, 0.06, 0.3, 0, -0.05)
}

export function tree(k: Kit, size = 1) {
  k.tube(0.13 * size, 0.18 * size, 1.3 * size, '#7a5238')
  k.ball(0.85 * size, '#0c6a50', 0, 1.9 * size)
  k.ball(0.6 * size, '#1c8566', 0.45 * size, 2.3 * size, 0.25 * size)
  k.ball(0.55 * size, '#1c8566', -0.5 * size, 1.75 * size, 0.35 * size)
}

export function bench(k: Kit) {
  k.box(1.8, 0.1, 0.5, WOOD, 0, 0.45)
  k.box(1.8, 0.4, 0.08, WOOD, 0, 0.65, -0.25)
  for (const x of [-0.7, 0.7]) k.box(0.1, 0.45, 0.45, INK, x)
}
