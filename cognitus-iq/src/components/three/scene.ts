import * as THREE from 'three'
import type { Cube } from '@/lib/engine/types'
import { VIEW, center } from './geometry'

const css = (n: string) => new THREE.Color(getComputedStyle(document.documentElement).getPropertyValue(n).trim())

export function buildScene(cubes: Cube[], front: boolean): THREE.Scene {
  const scene = new THREE.Scene()
  const group = new THREE.Group()
  const m = center(cubes)
  const face = (n: string) => new THREE.MeshBasicMaterial({ color: css(n), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })
  const [side, top, fr] = [face('--cube-side'), face('--cube-top'), face('--cube-front')]
  const box = new THREE.BoxGeometry(1, 1, 1)
  const edges = new THREE.EdgesGeometry(box)
  const line = new THREE.LineBasicMaterial({ color: css('--cube-edge') })
  for (const c of cubes) {
    const mesh = new THREE.Mesh(box, [side, side, top, top, fr, fr])
    mesh.position.set(...(c.map((v, i) => v + 0.5 - m[i]) as Cube))
    mesh.add(new THREE.LineSegments(edges, line))
    group.add(mesh)
  }
  if (front) {
    // seta no chão, do lado da frente (+z), apontando para a peça
    const maxZ = Math.max(...cubes.map((c) => c[2])) + 1 - m[2]
    const s = new THREE.Shape([[0, 0.55], [0.42, 0], [0.16, 0], [0.16, -0.5], [-0.16, -0.5], [-0.16, 0], [-0.42, 0]].map(([x, y]) => new THREE.Vector2(x, y)))
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: css('--band'), side: THREE.DoubleSide }))
    arrow.rotation.x = -Math.PI / 2
    arrow.position.set(0, -m[1], maxZ + 0.75)
    group.add(arrow)
  }
  scene.add(group)
  return scene
}

export function dispose(scene: THREE.Scene) {
  scene.traverse((o) => {
    if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
      o.geometry.dispose()
      for (const x of [o.material].flat()) x.dispose()
    }
  })
}

export function camera(span: number): THREE.OrthographicCamera {
  const c = new THREE.OrthographicCamera(-span, span, span, -span, 0.1, 100)
  c.position.set(...(VIEW.map((v) => v * 10) as Cube))
  c.lookAt(0, 0, 0)
  return c
}

let shared: THREE.WebGLRenderer | null | undefined

/** Imagem estática. Um único contexto WebGL atende todas as peças (navegadores limitam o número de contextos). */
export function snapshot(cubes: Cube[], span: number, front: boolean, px = 440): string | null {
  if (shared === undefined) {
    try { shared = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }) } catch { shared = null }
  }
  if (!shared) return null
  shared.setSize(px, px, false)
  const scene = buildScene(cubes, front)
  shared.render(scene, camera(span))
  const url = shared.domElement.toDataURL('image/png')
  dispose(scene)
  return url
}
