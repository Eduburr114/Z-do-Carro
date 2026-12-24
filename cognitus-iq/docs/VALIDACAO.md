# Plano de validação

O que precisa acontecer, nesta ordem, para o Cognitus IQ poder mostrar um QI. A infraestrutura está pronta; os dados não existem. Os números de amostra são pontos de partida usuais na literatura e devem ser fixados por um psicometrista no protocolo.

## 0. Antes de coletar

1. Submeter o projeto a um Comitê de Ética em Pesquisa e revisar os dois termos de consentimento, que hoje são minutas.
2. Fazer revisão de conteúdo. As 50 questões verbais não têm verificação mecânica e precisam de especialistas em língua portuguesa e de um painel de sensibilidade regional e cultural.
3. Fazer entrevistas cognitivas com 10 a 20 pessoas, para achar enunciados mal compreendidos.
4. No Brasil, o uso profissional de testes psicológicos é regulado pelo Conselho Federal de Psicologia (sistema SATEPSI). Consultar o CRP antes de qualquer uso que não seja pesquisa.

## 1. Piloto

De 100 a 200 pessoas. Serve para ver duração real, abandono, tempos de resposta e questões com defeito, e não para calibrar.

Questão defeituosa vai para "em revisão" na área de pesquisa, com justificativa, e deixa de ser sorteada.

## 2. Calibração

- Critério do sistema: 200 respostas por questão 2PL e 500 por questão 3PL. O arquivo de calibração marca como provisória toda questão abaixo disso.
- Com 400 questões, prefira **formas fixas com questões âncora**, sorteadas entre participantes. Com 50 questões por pessoa e 500 respostas por questão, são cerca de 4.000 pessoas. Dá para começar por um subconjunto do banco.
- **O aplicativo ainda não aplica formas fixas; só o teste adaptativo.** Dados adaptativos servem para manter a calibração, mas estimam mal `a` e `c` numa primeira vez (ver [PSICOMETRIA.md](PSICOMETRIA.md), seção 9). Implementar as formas é a primeira tarefa depois do piloto.
- A amostra deve variar em idade, sexo, escolaridade, região e língua materna. Amostra de internet não representa a população brasileira.

### Rodar

1. Área de pesquisa → exportar respostas (CSV) e escores externos (CSV).
2. ```bash
   cd psychometrics
   python -m cognitus_psych --responses respostas.csv --external externos.csv \
     --out calibracao.json --report relatorio.md
   ```
3. Ler `relatorio.md`: questões a revisar, DIF, confiabilidade, normas.
4. Importar `calibracao.json`. Entra como rascunho.
5. Outro administrador aprova. O sistema recusa a aprovação por quem importou e recusa arquivos que não sejam de dados reais.

O programa descarta respostas inválidas e sessões com tempo ampliado e usa só a primeira sessão de cada pessoa. Isso evita calibrar com efeito de treino.

## 3. Vieses

O relatório compara cada grupo com os demais por Mantel-Haenszel e regressão logística, com correção para testes múltiplos. Só testa grupos com ao menos 100 respostas de cada lado.

DIF estatístico não é prova de viés. Uma questão classe C sai de uso até que revisores decidam se a diferença vem do conteúdo irrelevante ao construto.

## 4. Confiabilidade

| Medida | Como obter | Observação |
|---|---|---|
| Confiabilidade marginal da TRI | sai da calibração | por domínio e global |
| Alfa e ômega | `stats.py` | só fazem sentido em formas fixas |
| Teste-reteste (CCI 2,1) | pessoas com duas sessões completas na mesma modalidade | planejar intervalo de 2 a 8 semanas. O export não traz datas, então o intervalo precisa ser controlado no recrutamento |

## 5. Validade

- **Convergente**: aplicar, por profissional habilitado, um instrumento reconhecido na mesma amostra (ao menos 100 pessoas). O escore autorrelatado no aplicativo serve de indício, não de evidência.
- **Estrutura**: análise fatorial confirmatória dos oito domínios. Raciocínio abstrato e inteligência fluida podem ser o mesmo fator; se forem, devem ser reunidos. Não está implementada.
- **Escore global**: hoje é média simples dos domínios. Rever depois da análise fatorial.

## 6. Normas

Amostra por cotas ou probabilística, com ao menos 200 pessoas por faixa etária e modalidade (sete faixas, três modalidades). Começar por uma só modalidade reduz a amostra a um terço.

O critério é tamanho, mas tamanho não é representatividade. Quem aprova a calibração responde por essa verificação, que o sistema não faz.

## 7. Depois

- Estudo independente, feito por quem não desenvolveu o teste, antes de afirmar equivalência com instrumento profissional.
- Vigilância de exposição. Na simulação, a questão mais usada aparece em 59% das sessões expressas, 80% das completas e 100% das avançadas. Ampliar o banco antes de uso em escala.
- Recalibrar periodicamente e procurar deriva dos parâmetros.
