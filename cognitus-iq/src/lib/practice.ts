import type { Answer, Content, Domain, Figure, Format, Prim } from '@/lib/engine/types'

/** Exemplos com retorno, exibidos antes de cada seção. Não fazem parte do banco e não contam para o resultado. */
export type Practice = { format: Format; content: Content; key: Answer; explanation: string; deadlineSeconds: number | null }

type S = 'circle' | 'square' | 'triangle' | 'plus' | 'star' | 'pentagon' | 'arrow'
const p = (s: S, x = 50, y = 50, r = 26, f: Prim['f'] = 'solid', rot = 0): Prim => ({ s, x, y, r, f, rot })
const one = (s: S, f: Prim['f'] = 'solid', rot = 0, r = 34): Figure => ({ k: 'prims', p: [p(s, 50, 50, r, f, rot)] })
const many = (s: S, n: number, f: Prim['f'] = 'solid'): Figure => ({ k: 'prims', p: [[[50, 50]], [[32, 50], [68, 50]], [[50, 32], [32, 66], [68, 66]]][n - 1].map(([x, y]) => p(s, x, y, 13, f)) })
const g = (v: number[]): Figure => ({ k: 'grid', n: 3, v })

export const PRACTICE: Record<Domain, Practice> = {
  LOG: {
    format: 'choice', key: 2, deadlineSeconds: null, explanation: 'Quem está em casa acende a luz; a luz está apagada; logo, Rui não está em casa.',
    content: { type: 'text', stem: 'Sempre que Rui está em casa, a luz da sala fica acesa. A luz da sala está apagada. Qual conclusão é necessariamente verdadeira?', options: ['Rui está dormindo.', 'A lâmpada queimou.', 'Rui não está em casa.', 'Rui acabou de sair.'] },
  },
  ABS: {
    format: 'choice', key: 1, deadlineSeconds: null, explanation: 'Em cada linha a quantidade vai de um a três. Em cada coluna a quantidade é a mesma, e a forma muda por linha.',
    content: { type: 'matrix', cells: [many('circle', 1), many('circle', 2), many('circle', 3), many('star', 1), many('star', 2), many('star', 3), many('plus', 1), many('plus', 2)], options: [many('plus', 2), many('plus', 3), many('star', 3), many('circle', 3), many('plus', 1), many('plus', 3, 'none')] },
  },
  FLU: {
    format: 'choice', key: 3, deadlineSeconds: null, explanation: 'Na transformação do exemplo, o desenho é espelhado de um lado para o outro.',
    content: { type: 'analogy', pairs: [[g([2, 0, 0, 2, 1, 0, 2, 2, 0]), g([0, 0, 2, 0, 1, 2, 0, 2, 2])]], query: g([1, 0, 0, 0, 2, 0, 2, 2, 0]), options: [g([1, 0, 0, 0, 2, 0, 2, 2, 0]), g([2, 2, 0, 0, 2, 0, 1, 0, 0]), g([2, 0, 1, 2, 2, 0, 0, 0, 0]), g([0, 0, 1, 0, 2, 0, 0, 2, 2]), g([0, 0, 2, 0, 1, 0, 0, 1, 1]), g([0, 2, 2, 0, 2, 0, 0, 0, 1])] },
  },
  VER: {
    format: 'choice', key: 0, deadlineSeconds: null, explanation: 'O pincel é o instrumento do pintor; o cinzel, o do escultor. Mármore é o material e estátua é o produto.',
    content: { type: 'text', stem: 'Pincel está para pintor assim como cinzel está para:', options: ['escultor', 'mármore', 'estátua', 'museu', 'tinta'] },
  },
  QNT: { format: 'number', key: 17, deadlineSeconds: null, explanation: 'A cada passo soma-se 4: 13 + 4 = 17.', content: { type: 'text', stem: 'Qual é o próximo número da sequência?', sequence: [1, 5, 9, 13], options: null } },
  VIS: {
    format: 'choice', key: 1, deadlineSeconds: null, explanation: 'A segunda peça é o modelo girado. As outras têm os cubos em posições que nenhum giro produz.',
    content: { type: 'rotation', target: [[0, 0, 0], [1, 0, 0], [2, 0, 0], [2, 1, 0]], options: [[[0, 0, 0], [1, 0, 0], [2, 0, 0], [1, 1, 0]], [[0, 0, 0], [0, 0, 1], [0, 0, 2], [0, 1, 0]], [[0, 0, 0], [1, 0, 0], [0, 0, 1], [1, 0, 1]], [[0, 0, 0], [0, 1, 0], [0, 2, 0], [0, 3, 0]]] },
  },
  MEM: { format: 'digits', key: '274', deadlineSeconds: null, explanation: 'A sequência era 4 7 2. De trás para a frente: 2 7 4.', content: { type: 'digits', sequence: [4, 7, 2], mode: 'backward', itemMs: 1000 } },
  VEL: { format: 'choice', key: 0, deadlineSeconds: 8, explanation: 'A estrela vazada, uma das figuras procuradas, está na fileira.', content: { type: 'search', targets: [one('star', 'none'), one('plus')], row: [one('circle'), one('star', 'none'), one('square', 'none'), one('pentagon')], options: ['Sim', 'Não'] } },
}
