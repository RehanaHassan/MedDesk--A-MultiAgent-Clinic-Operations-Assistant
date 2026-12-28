import { Group, type Material } from 'three'

import { Kit } from './kit'

export type Look = {
  skin: string
  top: string
  hair: string
  trousers?: string
  /** The hair colour is a headscarf. */
  scarf?: boolean
  /** A doctor, with a stethoscope. */
  doctor?: boolean
}

export type Pose = 'stand' | 'sit' | 'work'

/** A stop on a walk; `wait` is how many seconds to stand there. */
export type Stop = { x: number; z: number; wait?: number }

const SPEED = 1.25

export class Person {
  readonly root = new Group()
  private legs: Group[]
  private arms: Group[]
  private readonly baseY: number
  private readonly phase = Math.random() * 6
  private readonly pose: Pose

  constructor(look: Look, material: Material, x = 0, y = 0, z = 0, turn = 0, pose: Pose = 'stand') {
    this.pose = pose
    const part = (draw: (kit: Kit) => void, px = 0, py = 0) => {
      const group = new Group()
      const kit = new Kit()
      draw(kit)
      group.add(...kit.meshes(material, material))
      group.position.set(px, py, 0)
      this.root.add(group)
      return group
    }
    part((k) => {
      k.tube(0.23, 0.33, 0.75, look.top, 0, 0.45)
      k.ball(0.23, look.top, 0, 1.2)
      k.ball(0.27, look.skin, 0, 1.58)
      k.ball(0.285, look.hair, 0, 1.64, -0.05, 0.92)
      if (look.scarf) {
        k.ball(0.32, look.hair, 0, 1.52, -0.07, 1.12)
        k.tube(0.2, 0.36, 0.35, look.hair, 0, 1.02)
      }
      for (const eye of [-0.09, 0.09]) k.ball(0.032, '#14211d', eye, 1.6, 0.26)
      if (look.doctor) {
        k.box(0.05, 0.4, 0.04, '#14211d', -0.12, 0.95, 0.26)
        k.box(0.05, 0.4, 0.04, '#14211d', 0.12, 0.95, 0.26)
        k.ball(0.07, '#ff6b4a', 0.12, 0.92, 0.3)
      }
    })
    this.legs = [-0.13, 0.13].map((side) =>
      part((k) => k.tube(0.1, 0.1, 0.48, look.trousers ?? '#2b3f58', 0, -0.5), side, 0.5),
    )
    this.arms = [-0.29, 0.29].map((side) => {
      const arm = part(
        (k) => {
          k.tube(0.075, 0.075, 0.5, look.top, 0, -0.5)
          k.ball(0.085, look.skin, 0, -0.53)
        },
        side,
        1.15,
      )
      arm.rotation.z = Math.sign(side) * 0.18
      return arm
    })
    this.baseY = pose === 'sit' ? y + 0.12 : y
    this.root.position.set(x, this.baseY, z)
    this.root.rotation.y = turn
    if (pose === 'sit') this.legs.forEach((leg) => (leg.rotation.x = -1.45))
  }

  /** Small movements on the spot. */
  idle(time: number, waving = false) {
    const t = time + this.phase
    this.root.position.y = this.baseY + Math.abs(Math.sin(t * 1.6)) * 0.025
    if (this.pose === 'work') {
      this.arms[0].rotation.x = -0.95 + Math.sin(t * 5) * 0.12
      this.arms[1].rotation.x = -0.95 + Math.cos(t * 4) * 0.12
    }
    if (waving) {
      this.arms[1].rotation.x = 0
      this.arms[1].rotation.z = 2.5 + Math.sin(t * 10) * 0.35
    } else {
      this.arms[1].rotation.z = 0.18
    }
  }

  /** Puts the person where they are at `time` on a closed walk around `stops`. */
  walk(time: number, stops: Stop[]) {
    const legs = stops.map((from, i) => {
      const to = stops[(i + 1) % stops.length]
      return { from, to, wait: from.wait ?? 0, move: Math.hypot(to.x - from.x, to.z - from.z) / SPEED }
    })
    let t = time % legs.reduce((sum, leg) => sum + leg.wait + leg.move, 0)
    const leg = legs.find((candidate) => {
      const length = candidate.wait + candidate.move
      if (t < length) return true
      t -= length
      return false
    })
    if (!leg) return
    const moving = t >= leg.wait
    const along = moving && leg.move > 0 ? (t - leg.wait) / leg.move : 0
    const swing = moving ? Math.sin(time * 9) * 0.6 : 0
    this.root.position.set(
      leg.from.x + (leg.to.x - leg.from.x) * along,
      this.baseY + Math.abs(Math.sin(time * 9)) * (moving ? 0.05 : 0),
      leg.from.z + (leg.to.z - leg.from.z) * along,
    )
    if (moving) this.root.rotation.y = Math.atan2(leg.to.x - leg.from.x, leg.to.z - leg.from.z)
    this.legs[0].rotation.x = swing
    this.legs[1].rotation.x = -swing
    this.arms[0].rotation.x = -swing * 0.8
    this.arms[1].rotation.x = swing * 0.8
  }
}

export const LOOKS = {
  receptionist: { skin: '#d9a078', top: '#ff6b4a', hair: '#123f5c', scarf: true },
  doctorA: { skin: '#c68a5e', top: '#ffffff', hair: '#241811', doctor: true },
  doctorB: { skin: '#e2b28d', top: '#ffffff', hair: '#7a3b5e', scarf: true, doctor: true },
  nurse: { skin: '#b97f55', top: '#3fb6a8', hair: '#1a1210', trousers: '#2a8b80' },
  yellow: { skin: '#c98f66', top: '#ffc65c', hair: '#1a1210', trousers: '#0b6b55' },
  pink: { skin: '#e2b28d', top: '#d94f8a', hair: '#d94f8a', scarf: true, trousers: '#7d2450' },
  blue: { skin: '#e0ac84', top: '#5b6bd6', hair: '#2a1a12' },
  elder: { skin: '#d2a07a', top: '#8a6f5a', hair: '#e8e4de', trousers: '#5a4636' },
} satisfies Record<string, Look>
