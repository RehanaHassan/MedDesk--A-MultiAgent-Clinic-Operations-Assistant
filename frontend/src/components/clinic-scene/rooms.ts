import type { Material, Object3D } from 'three'

import {
  bed, bench, cabinets, chair, cooler, cross, dentalChair, desk, drip, hangingLamp, labBench, plant, playCorner,
  reception, seats, shelves, tree,
} from './furniture'
import { Kit } from './kit'
import { LOOKS, Person, type Stop } from './people'

export type ClinicWorld = {
  objects: Object3D[]
  /** The camera: which way it looks, what it looks at, and how much it shows (half height and least half width). */
  view: { turn: number; tilt: number; target: [number, number, number]; height: number; width: number }
  /** Where the lamps that light the dark hang. */
  lamps: [number, number, number][]
  sun: [number, number, number]
  update: (time: number) => void
}

const QUARTER = Math.PI / 2
const TRIM = '#00705a'

/** Moves things around closed walks and lets everyone else breathe. */
function cast(objects: Object3D[]) {
  const idle: Person[] = []
  const walkers: { person: Person; stops: Stop[]; delay: number }[] = []
  return {
    still: (person: Person) => {
      objects.push(person.root)
      idle.push(person)
      return person
    },
    walks: (person: Person, delay: number, stops: Stop[]) => {
      objects.push(person.root)
      walkers.push({ person, stops, delay })
    },
    update: (time: number, waving?: Person) => {
      const wave = time % 7 < 2
      idle.forEach((person) => person.idle(time, person === waving && wave))
      walkers.forEach(({ person, stops, delay }) => person.walk(time + delay, stops))
    },
  }
}

/** Looking down into the clinic: nine rooms that run past every edge of the panel. */
export function clinicRooms(solid: Material, glass: Material): ClinicWorld {
  const k = new Kit()
  const objects: Object3D[] = []
  const people = cast(objects)
  const centres = [-16, -8, 0, 8, 16]
  const floors = ['#f6ead2', '#cfe9df', '#ffd9c7', '#d5e4f7', '#ffe9b0']
  centres.forEach((x, i) =>
    centres.forEach((z, j) => {
      const color = x === 0 && z === 0 ? floors[0] : floors[(i * 2 + j * 3 + 1) % 5]
      k.box(8, 0.2, 8, color, x, -0.2, z)
      for (let a = -3; a <= 3; a += 2) for (let b = -3; b <= 3; b += 2) if ((a + b) % 4 === 0) k.box(1.96, 0.012, 1.96, '#fffaf0', x + a, 0, z + b)
    }),
  )
  // Walls have a doorway in the middle of every room side. The ones nearer the viewer are cut low.
  for (const line of [-12, -4, 4, 12]) {
    const height = line < 0 ? 2.1 : 0.45
    for (const c of centres)
      for (const side of [-2.5, 2.5]) {
        k.box(3, height, 0.2, '#ffffff', c + side, 0, line)
        k.box(3.04, 0.1, 0.26, TRIM, c + side, height, line)
        k.box(0.2, height, 3, '#eef5f2', line, 0, c + side)
        k.box(0.26, 0.1, 3.04, TRIM, line, height, c + side)
      }
  }
  // Reception and waiting room, in the middle
  k.at(-2.4, 0, -2.2, 0, reception)
  k.at(-3.4, 0, 2.5, QUARTER, () => seats(k, 2))
  k.at(2.6, 0, -3.4, 0, () => seats(k, 2))
  k.at(-2.5, 1.55, -3.85, 0, () => cross(k, 0.75))
  k.box(2.6, 0.03, 2.6, '#ff8a66', 1.9, 0, 1.6)
  k.box(2.1, 0.04, 2.1, '#ffc9b5', 1.9, 0, 1.6)
  k.tube(0.6, 0.6, 0.1, '#b87a45', 1.9, 0.5, 1.6)
  k.tube(0.1, 0.25, 0.5, '#8a5a30', 1.9, 0, 1.6)
  k.at(1.9, 0.6, 1.6, 0, () => plant(k, 0.45))
  k.at(3.4, 0, 3.3, 0, () => plant(k, 1.1))
  k.at(3.5, 0, -1.8, 0, cooler)
  // Doctor's room, behind on the left
  k.at(-10, 0, -1.9, 0, desk)
  k.at(-10, 0, 0.6, Math.PI, () => chair(k, '#3fb6a8'))
  k.at(-6, 0, -2.4, 0, bed)
  k.at(-5, 0, 2.8, 0, () => plant(k))
  k.at(-6.1, 0, 2.9, 0, () => cabinets(k, 1))
  // Dentist, behind on the right
  k.at(2.2, 0, -10, -0.5, dentalChair)
  k.at(-2.3, 0, -11.4, 0, labBench)
  k.at(-3.2, 0, -6, 0, () => plant(k, 1.1))
  k.at(2.7, 0, -5, 0, () => cabinets(k, 2))
  // Pharmacy, at the back
  k.at(-10.2, 0, -11.5, 0, () => shelves(k, 3))
  k.at(-5.9, 0, -11.5, 0, () => shelves(k, 2.6))
  k.at(-10.2, 0, -6.2, 0, reception)
  k.at(-5.2, 0, -5.2, 0, () => plant(k))
  // Ward, in front on the right
  for (const z of [-2.7, 2.6]) k.at(6, 0, z, 0, bed)
  k.at(9.8, 0, -2.7, 0, bed)
  k.at(7, 0, -3.3, 0, drip)
  k.at(7, 0, 2, 0, drip)
  // Children's corner, in front on the left
  k.at(-2.2, 0, 6.4, 0, playCorner)
  k.at(2.6, 0, 5.2, 0, () => seats(k, 2))
  k.at(2.4, 0, 9.6, 0, () => plant(k, 1.2))
  k.at(-2.6, 0, 10, 0, () => shelves(k, 2.4))
  // Garden courtyard, at the front
  k.box(8, 0.03, 8, '#6fb98f', 8, 0, 8)
  k.box(1.8, 0.04, 8, '#f6ead2', 8, 0, 8)
  k.at(5.7, 0, 5.9, 0, () => tree(k, 0.8))
  k.at(10.4, 0, 6, 0, () => tree(k, 0.95))
  k.at(5.8, 0, 10, QUARTER, bench)
  // Far corners, seen on wide panels
  k.at(8, 0, -10.6, 0, labBench)
  k.at(6, 0, -5.4, 0, () => cabinets(k, 2))
  k.at(-10, 0, 5.5, 0, () => seats(k, 2))
  k.at(-6, 0, 9, 0, desk)
  k.at(-5.2, 0, 5.2, 0, () => plant(k, 1.1))
  k.at(-2.4, 2.6, -1.4, 0, hangingLamp)
  objects.push(...k.meshes(solid, glass))

  const receptionist = people.still(new Person(LOOKS.receptionist, solid, -2.2, 0, -3, 0, 'work'))
  people.still(new Person(LOOKS.doctorA, solid, -10, 0, -2.8, 0, 'work'))
  people.still(new Person(LOOKS.elder, solid, -10, 0.1, 0.6, Math.PI, 'sit'))
  people.still(new Person(LOOKS.blue, solid, -3.4, 0.1, 3, QUARTER, 'sit'))
  people.still(new Person(LOOKS.pink, solid, 3.1, 0.1, -3.4, 0, 'sit'))
  people.still(new Person(LOOKS.doctorB, solid, 1.2, 0, -9.4, 1.9, 'work'))
  people.still(new Person(LOOKS.nurse, solid, 7.2, 0, -1.6, -1.2, 'work'))
  people.still(new Person(LOOKS.nurse, solid, -10.2, 0, -7.1, 0, 'work'))
  people.still(new Person({ ...LOOKS.yellow, top: '#5b6bd6' }, solid, -1, 0, 7.2, -2, 'work')).root.scale.setScalar(0.7)
  people.walks(new Person(LOOKS.yellow, solid), 9, [
    { x: 0.2, z: 9 }, { x: 0.2, z: 0.4 }, { x: -1.9, z: -0.9, wait: 3 }, { x: 0, z: 0 }, { x: -8, z: 0, wait: 2 }, { x: -0.4, z: 0.4 }, { x: -0.4, z: 9, wait: 1 },
  ])
  people.walks(new Person(LOOKS.pink, solid), 22, [
    { x: 8, z: 11 }, { x: 8, z: 0.4 }, { x: 0.4, z: 0.2 }, { x: 0.2, z: -7.6, wait: 3 }, { x: -0.3, z: -0.3 }, { x: 8.4, z: -0.2 }, { x: 8.5, z: 11 },
  ])
  people.walks(new Person(LOOKS.doctorB, solid), 4, [
    { x: 0, z: -8 }, { x: -8, z: -8, wait: 2 }, { x: -8, z: 0.3 }, { x: -0.3, z: 0.2 }, { x: 0, z: -4 },
  ])
  return {
    objects,
    view: { turn: Math.PI / 4, tilt: 0.66, target: [-0.6, 0, -0.6], height: 7.6, width: 5.4 },
    lamps: [[-2.4, 2.6, -1], [-8, 2.8, -1], [1, 2.8, -8], [7, 2.8, 1]],
    sun: [7, 13, 9],
    update: (time) => people.update(time, receptionist),
  }
}
