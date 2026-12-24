import type { Metadata } from 'next'
import { SiteFooter } from '@/components/site-footer'
import { SiteHeader } from '@/components/site-header'
import { LIMITS } from '@/lib/engine/config'

export const metadata: Metadata = { title: 'Metodologia' }

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main id="conteudo" className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="max-w-2xl text-4xl">Como o resultado é calculado, e o que falta para confiar nele</h1>
        <div className="prose-doc mt-6">
          <h2>As questões se ajustam a você</h2>
          <p>O teste usa a Teoria de Resposta ao Item. Cada questão tem uma dificuldade e uma capacidade de separar quem sabe mais de quem sabe menos. Depois de cada resposta, o sistema recalcula a sua estimativa e escolhe, entre as questões mais informativas para ela, qual vem em seguida. Questões de múltipla escolha levam em conta o acerto por chute (modelo de três parâmetros). As de resposta construída, como digitar um número ou refazer uma sequência, dispensam essa correção (modelo de dois parâmetros).</p>
          <h2>Quando ele para</h2>
          <p>Cada seção termina quando o erro-padrão da estimativa fica pequeno o bastante, ou no limite de questões ou de tempo. O relatório diz qual foi o motivo.</p>
          <h2>O papel do tempo</h2>
          <p>O tempo de resposta só pesa em velocidade de processamento, onde uma resposta fora do prazo conta como erro. Nos outros domínios ele é registrado para verificar se houve respostas sem leitura, e não muda a estimativa.</p>
          <h2>Provisório e calibrado</h2>
          <p>Hoje todas as questões têm parâmetros provisórios: dificuldades atribuídas pelos autores a partir da estrutura de cada questão. Um parâmetro só passa a ser calibrado depois de estimado com respostas de pessoas reais e aprovado por um segundo responsável.</p>
          <p>As contas das 400 questões foram conferidas por programa. Em 350 delas, um segundo programa resolveu a questão por conta própria e chegou ao mesmo gabarito. As outras 50, verbais, dependem de julgamento e ainda precisam da revisão de especialistas.</p>
          <h2>Quando haverá QI</h2>
          <p>O relatório só mostra QI e percentil se todas estas condições forem atendidas ao mesmo tempo:</p>
          <ul>
            <li>todas as questões respondidas têm parâmetros calibrados;</li>
            <li>existe uma norma ativa para a sua idade e modalidade, com ao menos {LIMITS.minNormN} pessoas;</li>
            <li>o erro-padrão do QI é de no máximo {LIMITS.iqSe.toFixed(1).replace('.', ',')} pontos, o que equivale a confiabilidade de 0,90;</li>
            <li>o teste foi feito inteiro, em tempo padrão e sem sinais fortes de inconsistência.</li>
          </ul>
          <p>Percentual de acertos nunca é convertido em QI: num teste adaptativo quase todos acertam proporções parecidas.</p>
          <h2>O que falta para validar</h2>
          <ol>
            <li>Revisão das questões por especialistas e entrevistas com respondentes.</li>
            <li>Aprovação ética e coleta com amostra diversa em idade, escolaridade e região.</li>
            <li>Calibração, confiabilidade interna e análise de funcionamento diferencial, para retirar questões injustas com algum grupo.</li>
            <li>Reteste das mesmas pessoas e comparação com instrumentos reconhecidos.</li>
            <li>Normas por faixa etária e estudos independentes.</li>
          </ol>
          <p>Nenhum desses estudos foi feito. Por isso não publicamos coeficientes de confiabilidade ou de validade, nem afirmamos equivalência com testes profissionais.</p>
          <h2>Quem não é bem atendido hoje</h2>
          <p>Parte das questões é puramente visual, e descrevê-las entregaria a resposta. Pessoas cegas não conseguem fazer o teste completo. O teste está só em português do Brasil e supõe leitura fluente. O tempo ampliado existe, mas não há normas para ele.</p>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
