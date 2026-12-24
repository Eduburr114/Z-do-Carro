import type { Cube } from '@/lib/engine/types'

/** Direção da câmera. Igual a VIEW em psychometrics/bank/solvers.py, que garante que nenhum cubo fica oculto. */
export const VIEW: Cube = [1, 0.85, 1.5]

export const center = (cubes: Cube[]) => [0, 1, 2].map((i) => (Math.min(...cubes.map((c) => c[i])) + Math.max(...cubes.map((c) => c[i])) + 1) / 2) as Cube

/** Metade do lado da área visível para um conjunto de peças: todas saem na mesma escala. */
export const spanOf = (pieces: Cube[][], margin = 0) =>
  margin + Math.max(...pieces.map((cs) => { const m = center(cs); return Math.max(...cs.map((c) => Math.hypot(...c.map((v, i) => Math.abs(v + 0.5 - m[i]) + 0.5)))) }))
