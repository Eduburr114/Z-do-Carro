import { Circle, Document, Line, Page, StyleSheet, Svg, Text, View, pdf } from '@react-pdf/renderer'
import { DOMAIN_INFO, MODES } from '@/lib/engine/config'
import type { Report } from '@/lib/engine/types'
import { FLAGS, GAPS, LEVEL_NAMES, LIMITS_TEXT, VERDICT, level, num } from './text'

// Fontes padrão do PDF: só caracteres do conjunto WinAnsi.
const s = StyleSheet.create({
  page: { padding: 48, paddingBottom: 60, fontFamily: 'Helvetica', fontSize: 10.5, lineHeight: 1.45, color: '#14222c' },
  h1: { fontFamily: 'Helvetica-Bold', fontSize: 21, lineHeight: 1.2, marginBottom: 6 },
  h2: { fontFamily: 'Helvetica-Bold', fontSize: 13, marginTop: 18, marginBottom: 5 },
  big: { fontFamily: 'Helvetica-Bold', fontSize: 15, lineHeight: 1.3, marginTop: 16 },
  muted: { color: '#4c5f6b' },
  warn: { marginTop: 12, borderLeftWidth: 5, borderLeftColor: '#d99a21', backgroundColor: '#f7f1e2', padding: 10 },
  row: { flexDirection: 'row', alignItems: 'center', height: 21 },
  foot: { position: 'absolute', bottom: 28, left: 48, right: 48, fontSize: 8.5, color: '#4c5f6b' },
})
const W = 270

function Doc({ r }: { r: Report }) {
  const normed = r.kind === 'normed'
  const [min, max] = normed ? [55, 145] : [0, 6]
  const px = (v: number) => 6 + ((Math.min(max, Math.max(min, v)) - min) / (max - min)) * (W - 12)
  const names = (rel: 'above' | 'below') => r.domains.filter((d) => d.relative === rel).map((d) => DOMAIN_INFO[d.domain].name.toLowerCase()).join(', ')
  const [above, below] = [names('above'), names('below')]
  return (
    <Document title="Relatório Cognitus IQ" language="pt-BR">
      <Page size="A4" style={s.page}>
        <Text style={s.h1}>{normed ? 'Cognitus IQ: relatório' : 'Cognitus IQ: relatório experimental'}</Text>
        <Text style={s.muted}>Modalidade {MODES[r.mode].label.toLowerCase()}, {new Date(r.createdAt).toLocaleDateString('pt-BR', { dateStyle: 'long' })}. Idade: {r.age} anos. {num(r.minutes, 0)} minutos de resposta{r.extended ? ', com tempo ampliado' : ''}.</Text>
        {!normed && <View style={s.warn}><Text><Text style={{ fontFamily: 'Helvetica-Bold' }}>Não validado. </Text>Este documento não informa QI nem percentil e não tem valor de laudo. O teste ainda não foi calibrado com uma amostra da população.</Text></View>}
        {r.consistency.verdict === 'invalid' && <View style={{ ...s.warn, borderLeftColor: '#a3322b' }}><Text>{VERDICT.invalid}</Text></View>}
        {r.iq ? (
          <>
            <Text style={s.big}>QI {r.iq.score}, intervalo de confiança de 95% de {r.iq.lo} a {r.iq.hi}</Text>
            <Text>Percentil {num(r.iq.percentile)} (entre {num(r.iq.percentileLo)} e {num(r.iq.percentileHi)}), em comparação com {r.iq.normN} pessoas de {r.iq.ageMin} a {r.iq.ageMax} anos.</Text>
          </>
        ) : (
          <>
            <Text style={s.big}>Nível global de dificuldade alcançado: {num(level(r.global.theta))}, com margem de {num(level(r.global.lo))} a {num(level(r.global.hi))}</Text>
            <Text style={s.muted}>Escala das questões do teste: {LEVEL_NAMES.map((n, i) => `${i + 1} é ${n}`).join(', ')}. Não compara a pessoa com a população.</Text>
          </>
        )}
        <Text style={s.h2}>Por domínio, com intervalo de 95%</Text>
        {r.domains.map((d) => {
          const [v, lo, hi] = d.index ? [d.index.score, d.index.lo, d.index.hi] : [level(d.theta), level(d.lo), level(d.hi)]
          const f = (n: number) => (d.index ? String(n) : num(n))
          return (
            <View key={d.domain} style={s.row} wrap={false}>
              <Text style={{ width: 138 }}>{DOMAIN_INFO[d.domain].name}</Text>
              <Svg width={W} height={16} viewBox={`0 0 ${W} 16`}>
                <Line x1={6} y1={8} x2={W - 6} y2={8} stroke="#cfdadf" strokeWidth={1} />
                <Line x1={px(lo)} y1={8} x2={px(hi)} y2={8} stroke="#d99a21" strokeWidth={3} />
                <Circle cx={px(v)} cy={8} r={4.5} fill="#0a6770" />
              </Svg>
              <Text style={{ width: 91, textAlign: 'right' }}>{f(v)} ({f(lo)} a {f(hi)})</Text>
            </View>
          )
        })}
        <Text style={s.muted}>O traço vai de {min} a {max}.</Text>
        <Text style={s.h2}>Forças e dificuldades</Text>
        {!above && !below && <Text>Nenhum domínio se destacou dos demais além da margem de erro.</Text>}
        {!!above && <Text>Acima da média dos demais domínios da própria pessoa: {above}.</Text>}
        {!!below && <Text>Abaixo da média dos demais domínios da própria pessoa: {below}.</Text>}
        {!normed && !!(above || below) && <Text style={s.muted}>Leitura exploratória: as dificuldades das questões ainda são provisórias.</Text>}
        <View wrap={false}>
          <Text style={s.h2}>Consistência das respostas</Text>
          <Text>{VERDICT[r.consistency.verdict]}</Text>
          {r.consistency.flags.map((f) => <Text key={f}>• {FLAGS[f]}</Text>)}
        </View>
        {r.gaps.length > 0 && <View wrap={false}><Text style={s.h2}>Por que não há QI neste relatório</Text>{r.gaps.map((g) => <Text key={g}>• {GAPS[g]}</Text>)}</View>}
        <View wrap={false}><Text style={s.h2}>Limites desta avaliação</Text>{(normed ? LIMITS_TEXT.slice(2) : LIMITS_TEXT).map((t) => <Text key={t}>• {t}</Text>)}</View>
        <Text style={s.foot} fixed render={({ pageNumber, totalPages }) => `Cognitus IQ${normed ? '' : ', resultado experimental não validado'}. Banco ${r.bankVersion}. Página ${pageNumber} de ${totalPages}.`} />
      </Page>
    </Document>
  )
}

export const reportPdf = (r: Report) => pdf(<Doc r={r} />).toBlob()
