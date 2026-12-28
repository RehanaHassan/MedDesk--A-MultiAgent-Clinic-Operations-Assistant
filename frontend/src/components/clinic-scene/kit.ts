import {
  BoxGeometry,
  BufferAttribute,
  Color,
  CylinderGeometry,
  Matrix4,
  Mesh,
  Quaternion,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const UP = new Vector3(0, 1, 0)

/** Collects simple coloured shapes and merges them into one mesh, so a whole scene costs
 * one draw call. `y` is always the bottom of a shape. */
export class Kit {
  private solid: BufferGeometry[] = []
  private glass: BufferGeometry[] = []
  private frame = new Matrix4()

  box(w: number, h: number, d: number, color: string, x = 0, y = 0, z = 0, turn = 0) {
    this.solid.push(this.place(new BoxGeometry(w, h, d), color, x, y + h / 2, z, turn))
  }

  tube(top: number, bottom: number, h: number, color: string, x = 0, y = 0, z = 0) {
    this.solid.push(this.place(new CylinderGeometry(top, bottom, h, 18), color, x, y + h / 2, z))
  }

  /** `y` is the centre of the ball. */
  ball(r: number, color: string, x = 0, y = 0, z = 0, stretch = 1) {
    this.solid.push(this.place(new SphereGeometry(r, 16, 12).scale(1, stretch, 1), color, x, y, z))
  }

  /** Windows and lamps: they take the shared glass material, which glows in the dark. */
  window(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
    this.glass.push(this.place(new BoxGeometry(w, h, d), '#ffffff', x, y + h / 2, z))
  }

  /** Draws with the origin moved to (x, y, z) and turned. */
  at(x: number, y: number, z: number, turn: number, draw: (kit: Kit) => void) {
    const outer = this.frame
    this.frame = outer.clone().multiply(
      new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, turn), new Vector3(1, 1, 1)),
    )
    draw(this)
    this.frame = outer
  }

  meshes(solid: Material, glass: Material): Mesh[] {
    return [this.merge(this.solid, solid), this.merge(this.glass, glass)].filter((mesh) => mesh !== null)
  }

  private merge(parts: BufferGeometry[], material: Material): Mesh | null {
    if (parts.length === 0) return null
    const mesh = new Mesh(mergeGeometries(parts), material)
    parts.forEach((part) => part.dispose())
    mesh.castShadow = parts === this.solid
    mesh.receiveShadow = true
    return mesh
  }

  private place(geometry: BufferGeometry, color: string, x: number, y: number, z: number, turn = 0) {
    if (turn) geometry.rotateY(turn)
    geometry.translate(x, y, z).applyMatrix4(this.frame)
    const { r, g, b } = new Color(color)
    const count = geometry.getAttribute('position').count
    const colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3)
    return geometry.setAttribute('color', new BufferAttribute(colors, 3))
  }
}
