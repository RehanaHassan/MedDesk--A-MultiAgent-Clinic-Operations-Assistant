import { useEffect, useRef } from 'react'
import {
  Color,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  OrthographicCamera,
  PCFShadowMap,
  PointLight,
  Scene,
  WebGLRenderer,
} from 'three'

import { clinicRooms } from './rooms'

const DAY = {
  sky: new Color('#a9dccb'),
  sun: new Color('#fff0d6'),
  glass: new Color('#a9dcea'),
  glow: new Color('#000000'),
}
const NIGHT = {
  sky: new Color('#072f35'),
  sun: new Color('#8fb4ff'),
  glass: new Color('#ffcf7a'),
  glow: new Color('#ffb04d'),
}

type ClinicSceneProps = { evening?: boolean; dim?: boolean }

/** The moving 3D clinic beside the auth forms. `dim` turns the lights down, for the password.
 * It is decoration: without WebGL the panel just keeps its plain colour. */
export default function ClinicScene({ evening = false, dim = false }: ClinicSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const lightRef = useRef({ evening, dim })
  const redrawRef = useRef<() => void>(undefined)

  useEffect(() => {
    lightRef.current = { evening, dim }
    redrawRef.current?.()
  }, [evening, dim])

  useEffect(() => {
    const canvas = canvasRef.current
    const panel = canvas?.parentElement
    if (!canvas || !panel) return
    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({ canvas, antialias: true })
    } catch {
      return
    }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFShadowMap

    const solid = new MeshStandardMaterial({ vertexColors: true, roughness: 0.85 })
    const glass = new MeshStandardMaterial({ roughness: 0.4 })
    const world = clinicRooms(solid, glass)
    const { view } = world
    const stage = new Scene()
    const sky = new Color()
    stage.background = sky
    stage.add(...world.objects)

    const ambient = new HemisphereLight('#ffffff', '#bfe0d2')
    const sun = new DirectionalLight()
    sun.position.set(...world.sun)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 0.1, far: 60 })
    sun.shadow.normalBias = 0.04
    const lamps = world.lamps.map((position) => {
      const lamp = new PointLight('#ffc27a', 0, 11, 1.4)
      lamp.position.set(...position)
      return lamp
    })
    stage.add(ambient, sun, ...lamps)

    const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 120)
    const pointer = { x: 0, y: 0 }
    const look = { x: 0, y: 0 }
    // How dark it is, and how far the lamps are turned down: both 0 to 1.
    const wanted = () => {
      const light = lightRef.current
      return { dark: light.dim ? 0.95 : light.evening ? 0.8 : 0, hush: light.dim ? 1 : 0 }
    }
    let { dark, hush } = wanted()
    let time = 14
    let last = 0
    let frame = 0

    const draw = () => {
      world.update(time)
      const turn = view.turn + look.x * 0.09
      const tilt = view.tilt - look.y * 0.05
      const [x, y, z] = view.target
      camera.position.set(
        x + Math.sin(turn) * Math.cos(tilt) * 45,
        y + Math.sin(tilt) * 45,
        z + Math.cos(turn) * Math.cos(tilt) * 45,
      )
      camera.lookAt(x, y, z)
      sky.lerpColors(DAY.sky, NIGHT.sky, dark)
      ambient.intensity = MathUtils.lerp(1.5, 0.45, dark)
      sun.intensity = MathUtils.lerp(2.3, 0.55, dark)
      sun.color.lerpColors(DAY.sun, NIGHT.sun, dark)
      glass.color.lerpColors(DAY.glass, NIGHT.glass, dark)
      glass.emissive.lerpColors(DAY.glow, NIGHT.glow, dark)
      lamps.forEach((lamp) => (lamp.intensity = dark * (1 - hush * 0.5) * 16))
      renderer.render(stage, camera)
    }
    const animate = (now: number) => {
      const passed = Math.min(0.05, (now - last) / 1000)
      last = now
      time += passed
      const ease = 1 - Math.exp(-passed * 4)
      const aim = wanted()
      hush += (aim.hush - hush) * ease
      dark += (aim.dark - dark) * ease
      look.x += (pointer.x - look.x) * ease
      look.y += (pointer.y - look.y) * ease
      draw()
      frame = requestAnimationFrame(animate)
    }
    const drawStill = () => {
      ;({ dark, hush } = wanted())
      draw()
    }
    if (still) redrawRef.current = drawStill

    const resize = () => {
      const { width, height } = panel.getBoundingClientRect()
      if (!width || !height) return
      renderer.setSize(width, height, false)
      // Zoom in on wide or short panels rather than show more, so the scene always fills them.
      const halfHeight = Math.min(view.height, (view.width * 1.25 * height) / width)
      const halfWidth = (halfHeight * width) / height
      Object.assign(camera, { left: -halfWidth, right: halfWidth, top: halfHeight, bottom: -halfHeight })
      camera.updateProjectionMatrix()
      if (still) drawStill()
    }
    const observer = new ResizeObserver(resize)
    observer.observe(panel)
    resize()

    const move = (event: PointerEvent) => {
      pointer.x = (event.clientX / window.innerWidth) * 2 - 1
      pointer.y = (event.clientY / window.innerHeight) * 2 - 1
    }
    if (!still) {
      window.addEventListener('pointermove', move)
      frame = requestAnimationFrame(animate)
    }

    return () => {
      cancelAnimationFrame(frame)
      redrawRef.current = undefined
      window.removeEventListener('pointermove', move)
      observer.disconnect()
      stage.traverse((object) => {
        if (object instanceof Mesh) object.geometry.dispose()
      })
      solid.dispose()
      glass.dispose()
      sun.shadow.map?.dispose()
      renderer.dispose()
    }
  }, [])

  return <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
}
