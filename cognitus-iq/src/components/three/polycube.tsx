'use client'

import { useEffect, useRef, useState } from 'react'
import type { Cube } from '@/lib/engine/types'
import { VIEW, center, spanOf } from './geometry'

/** Alternativa em SVG para navegadores sem WebGL: mesma câmera, do fundo para a frente. */
function Fallback({ cubes, span, front, label, className }: { cubes: Cube[]; span: number; front: boolean; label: string; className: string }) {
  const len = Math.hypot(...VIEW)
  const f = VIEW.map((v) => v / len)
  const rl = Math.hypot(f[2], f[0])
  const right = [f[2] / rl, 0, -f[0] / rl]
  const up = [f[1] * right[2] - f[2] * right[1], f[2] * right[0] - f[0] * right[2], f[0] * right[1] - f[1] * right[0]]
  const m = center(cubes)
  const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0)
  const pt = (p: number[]) => { const d = p.map((v, i) => v - m[i]); return `${dot(d, right).toFixed(3)},${(-dot(d, up)).toFixed(3)}` }
  const faces = [
    { c: 'var(--cube-side)', q: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
    { c: 'var(--cube-top)', q: [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]] },
    { c: 'var(--cube-front)', q: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
  ]
  const z = Math.max(...cubes.map((c) => c[2])) + 1
  const arrow = [[0, 0.2], [0.42, 0.75], [0.16, 0.75], [0.16, 1.25], [-0.16, 1.25], [-0.16, 0.75], [-0.42, 0.75]]
  return (
    <svg viewBox={`${-span} ${-span} ${2 * span} ${2 * span}`} role="img" aria-label={label} className={className}>
      {front && <polygon points={arrow.map(([x, d]) => pt([m[0] + x, 0, z + d])).join(' ')} fill="var(--band)" />}
      {[...cubes].sort((a, b) => dot(a, VIEW) - dot(b, VIEW)).flatMap((c, k) =>
        faces.map((g, j) => <polygon key={`${k}-${j}`} points={g.q.map((q) => pt(q.map((v, i) => v + c[i]))).join(' ')} fill={g.c} stroke="var(--cube-edge)" strokeWidth={0.03} strokeLinejoin="round" />))}
    </svg>
  )
}

export function Polycube({ cubes, span, front = false, label, className = '' }: { cubes: Cube[]; span: number; front?: boolean; label: string; className?: string }) {
  const [url, setUrl] = useState<string | null | undefined>()
  useEffect(() => {
    let alive = true
    const draw = () => void import('./scene').then((s) => alive && setUrl(s.snapshot(cubes, span, front)))
    draw()
    window.addEventListener('tema', draw)
    return () => { alive = false; window.removeEventListener('tema', draw) }
  }, [cubes, span, front])
  if (url === null) return <Fallback {...{ cubes, span, front, label, className }} />
  // eslint-disable-next-line @next/next/no-img-element -- imagem gerada no próprio navegador
  return url ? <img src={url} alt={label} className={className} draggable={false} /> : <div className={className} aria-hidden />
}

/** Peça que se pode girar. Usada só no exemplo: girar durante o teste mudaria o que ele mede. */
export function PolycubeOrbit({ cubes, className = '' }: { cubes: Cube[]; className?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const turn = useRef<(dx: number, dy: number) => void>(() => undefined)
  useEffect(() => {
    let stop = () => {}
    let alive = true
    void (async () => {
      const [THREE, S] = await Promise.all([import('three'), import('./scene')])
      const el = host.current
      if (!alive || !el) return
      let r: InstanceType<typeof THREE.WebGLRenderer>
      try { r = new THREE.WebGLRenderer({ antialias: true, alpha: true }) } catch { return }
      r.setPixelRatio(Math.min(devicePixelRatio, 2))
      r.setSize(el.clientWidth, el.clientWidth)
      r.domElement.style.touchAction = 'none'
      el.appendChild(r.domElement)
      const cam = S.camera(spanOf([cubes]))
      let scene = S.buildScene(cubes, false)
      const q = new THREE.Quaternion()
      const render = () => { scene.children[0].quaternion.copy(q); r.render(scene, cam) }
      turn.current = (dx, dy) => { q.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(dy, dx, 0))); render() }
      let last: [number, number] | null = null
      const canvas = r.domElement
      canvas.addEventListener('pointerdown', (e) => { last = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId) })
      canvas.addEventListener('pointermove', (e) => { if (last) { turn.current((e.clientX - last[0]) * 0.012, (e.clientY - last[1]) * 0.012); last = [e.clientX, e.clientY] } })
      canvas.addEventListener('pointerup', () => { last = null })
      const theme = () => { S.dispose(scene); scene = S.buildScene(cubes, false); render() }
      window.addEventListener('tema', theme)
      render()
      stop = () => { window.removeEventListener('tema', theme); S.dispose(scene); r.dispose(); canvas.remove() }
    })()
    return () => { alive = false; stop() }
  }, [cubes])
  return (
    <div
      ref={host} role="application" tabIndex={0} aria-label="Peça tridimensional. Arraste ou use as setas do teclado para girar." className={`cursor-grab rounded-md active:cursor-grabbing ${className}`}
      onKeyDown={(e) => {
        const k = { ArrowLeft: [-0.2, 0], ArrowRight: [0.2, 0], ArrowUp: [0, -0.2], ArrowDown: [0, 0.2] }[e.key]
        if (k) { e.preventDefault(); turn.current(k[0], k[1]) }
      }}
    />
  )
}
