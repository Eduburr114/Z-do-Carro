import type { NormGap, Report } from '@/lib/engine/types'

/** Escala do banco: θ = 0 fica no nível 3 (b provisório = nível − 3). */
export const level = (theta: number) => Math.min(6, Math.max(0, theta + 3))
export const num = (v: number, d = 1) => v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })

export const LEVEL_NAMES = ['básico', 'intermediário', 'avançado', 'excepcional', 'extremo']

export const GAPS: Record<NormGap, string> = {
  provisional_items: 'As questões precisam ser calibradas com respostas de uma amostra ampla. Hoje a dificuldade delas é uma estimativa dos autores.',
  no_norm: 'É preciso haver uma amostra normativa da sua faixa etária, com ao menos 200 pessoas. Hoje não existe.',
  low_precision: 'A margem de erro desta aplicação é larga demais para um QI. Uma modalidade mais longa ajuda.',
  incomplete: 'Uma ou mais seções ficaram sem respostas suficientes.',
  inconsistent: 'O padrão das respostas indica que o resultado pode não representar sua habilidade.',
  extended_time: 'O teste foi feito com tempo ampliado, e as normas valem só para o tempo padrão.',
}

export const FLAGS: Record<Report['consistency']['flags'][number], string> = {
  lz: 'O padrão de acertos foi incomum: questões fáceis erradas e difíceis acertadas, mais do que o esperado.',
  rapid: 'Várias respostas saíram rápido demais para a questão ter sido lida.',
  blur: 'A página perdeu o foco várias vezes durante as questões.',
  invalid: 'Várias questões foram interrompidas e anuladas.',
}

export const VERDICT = {
  ok: 'Nenhum sinal de respostas ao acaso, de pressa ou de interrupções.',
  caution: 'Há sinais de que parte das respostas pode não refletir sua habilidade.',
  invalid: 'Este resultado não deve ser interpretado: há sinais fortes de respostas sem leitura ou interrompidas.',
}

export const LIMITS_TEXT = [
  'A dificuldade das questões ainda é provisória. Quando elas forem calibradas, a mesma sequência de respostas poderá dar outro resultado.',
  'O intervalo mostra só o erro de medida, supondo que as dificuldades provisórias estejam certas. A incerteza real é maior.',
  'Cansaço, distração, língua materna, escolaridade e familiaridade com testes mudam o desempenho.',
  'O resultado descreve um momento. Repetir o teste em pouco tempo mede também o treino.',
  'Não serve para diagnóstico, seleção de pessoal, decisão escolar ou laudo. Para isso, procure um psicólogo.',
]
