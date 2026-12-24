import type { Domain, Mode } from './types'

export type ModeRule = { minItems: number; maxItems: number; seTarget: number; minutes: Record<Domain, number> }
type Limits = Omit<ModeRule, 'minutes'>

const minutes = (LOG: number, ABS: number, FLU: number, VER: number, QNT: number, VIS: number, MEM: number, VEL: number) => ({ LOG, ABS, FLU, VER, QNT, VIS, MEM, VEL })

/**
 * Regras de encerramento por domínio. A soma dos minutos é o teto da modalidade
 * (sem contar instruções). Valores conferidos por simulação: docs/SIMULACAO.md.
 */
export const MODES: Record<Mode, { label: string; range: string; rule: ModeRule; override: Partial<Record<Domain, Limits>> }> = {
  express: {
    label: 'Expressa',
    range: '15 a 20 minutos',
    rule: { minItems: 3, maxItems: 3, seTarget: 0.6, minutes: minutes(4, 3, 3, 1.5, 3.5, 2.5, 2, 1.5) },
    // problemas longos: duas questões, para caber no tempo prometido
    override: { LOG: { minItems: 2, maxItems: 2, seTarget: 0.6 }, QNT: { minItems: 2, maxItems: 2, seTarget: 0.6 }, VEL: { minItems: 8, maxItems: 10, seTarget: 0.6 } },
  },
  complete: {
    label: 'Completa',
    range: '45 a 60 minutos',
    rule: { minItems: 7, maxItems: 9, seTarget: 0.52, minutes: minutes(12, 8, 8, 5, 10, 7, 5, 2.5) },
    override: { VEL: { minItems: 14, maxItems: 18, seTarget: 0.52 } },
  },
  advanced: {
    label: 'Avançada',
    range: '90 a 120 minutos',
    rule: { minItems: 14, maxItems: 18, seTarget: 0.42, minutes: minutes(25, 16, 17, 9, 20, 14, 10, 4) },
    override: { VEL: { minItems: 22, maxItems: 30, seTarget: 0.42 } },
  },
}

export function ruleFor(mode: Mode, domain: Domain): ModeRule {
  const m = MODES[mode]
  return { ...m.rule, ...m.override[domain] }
}

/** Escolha entre os N itens mais informativos (controle de exposição). */
export const TOP_N = 6
export const MAX_INVALID = 3
/** Prazos e tempos de exposição são multiplicados por este fator com tempo ampliado. */
export const EXTENDED_FACTOR = 2

export const LIMITS = {
  /** EP máximo do QI: confiabilidade 0,90 → 15·√0,10 */
  iqSe: 15 * Math.sqrt(0.1),
  minNormN: 200,
  lz: -1.96,
  lzMinItems: 15,
  rapidShare: 0.1,
  rapidInvalid: 0.25,
  blurs: 3,
  invalid: 3,
}

export const DOMAIN_INFO: Record<Domain, { name: string; short: string; measures: string; how: string }> = {
  LOG: { name: 'Raciocínio lógico', short: 'Lógica', measures: 'Tirar conclusões que decorrem com certeza das informações dadas.', how: 'Leia as condições e marque a única conclusão obrigatória. Pode usar papel para rascunho.' },
  ABS: { name: 'Raciocínio abstrato', short: 'Abstração', measures: 'Descobrir a regra que organiza um conjunto de figuras.', how: 'Observe como as figuras mudam e escolha a que completa o conjunto.' },
  FLU: { name: 'Inteligência fluida', short: 'Fluida', measures: 'Resolver problemas novos, sem depender do que se aprendeu antes.', how: 'Descubra a transformação nos exemplos e aplique-a ao caso novo.' },
  VER: { name: 'Compreensão verbal', short: 'Verbal', measures: 'Entender palavras, relações entre elas e o que um texto implica.', how: 'Marque a alternativa que melhor responde. Não consulte dicionário.' },
  QNT: { name: 'Raciocínio quantitativo', short: 'Quantitativo', measures: 'Raciocinar com números, proporções e padrões.', how: 'Algumas respostas são digitadas. Pode usar papel, mas não calculadora.' },
  VIS: { name: 'Inteligência visuoespacial', short: 'Espacial', measures: 'Imaginar formas, girá-las e dobrá-las mentalmente.', how: 'Resolva de cabeça: não gire a tela nem use papel.' },
  MEM: { name: 'Memória de trabalho', short: 'Memória', measures: 'Guardar informações por instantes e trabalhar com elas.', how: 'Cada sequência aparece uma única vez. Preste atenção à ordem pedida e não anote.' },
  VEL: { name: 'Velocidade de processamento', short: 'Velocidade', measures: 'Fazer comparações simples com rapidez e precisão.', how: 'Aqui o tempo conta. Cada questão tem um prazo curto: responda rápido, sem chutar.' },
}
