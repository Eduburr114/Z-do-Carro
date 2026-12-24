# Metodologia psicométrica

## 1. O que existe e o que não existe

| Existe | Não existe ainda |
|---|---|
| 400 itens originais com gabarito verificado | Evidência empírica da dificuldade ou discriminação de qualquer item |
| Motor adaptativo testado contra implementação independente e simulação | Amostra normativa, QI, percentil |
| Pipeline de calibração, confiabilidade, DIF, validade e normas, testado com dados simulados | Coeficientes de confiabilidade ou validade com pessoas |

Os parâmetros atuais são **provisórios**: um julgamento de desenho, não uma medida.

## 2. Domínios

| Código | Domínio | Famílias de itens |
|---|---|---|
| LOG | Raciocínio lógico e dedutivo | ordenação com restrições, silogismos, condicionais, verdade e mentira |
| ABS | Raciocínio abstrato e padrões | matrizes 3×3, séries de figuras |
| FLU | Inteligência fluida | analogias por transformação, indução de operadores inéditos |
| VER | Compreensão verbal | vocabulário, analogias, inferência textual, sentido de expressões |
| QNT | Raciocínio quantitativo | sequências, problemas |
| VIS | Inteligência visuoespacial | rotação 3D, projeções, dobra de papel, contagem de blocos |
| MEM | Memória de trabalho | dígitos (direta, inversa, ordenada), blocos no espaço, atualização |
| VEL | Velocidade de processamento | busca de símbolos, código, comparação, contagem |

LOG, ABS e FLU são teoricamente próximos (raciocínio fluido, *Gf*, na taxonomia CHC). Se a análise fatorial não os separar, devem ser relatados juntos. Essa é uma hipótese a testar.

## 3. Modelo

Logístico de três parâmetros, métrica logística (D = 1):

`P(θ) = c + (1 − c) / (1 + exp(−a(θ − b)))`

- **3PL** nos itens de múltipla escolha (há acerto ao acaso).
- **2PL** (`c = 0`) nas respostas construídas: número digitado, sequência recordada, células tocadas.

### Parâmetros provisórios

- `b`: centro do nível (−2, −1, 0, 1, 2) mais um deslocamento de até ±0,4 conforme a complexidade do item dentro do nível.
- `a = 1,2` para todos. Não há dado que justifique diferenciá-los.
- `c = 1/número de alternativas`.

Cada resposta grava os parâmetros usados e a origem deles.

## 4. Estimação e seleção

- **θ**: média a posteriori (EAP), a priori N(0, 1), quadratura de 121 pontos em [−6, 6]. Definida mesmo com padrões só de acertos ou só de erros.
- **Erro‑padrão**: desvio‑padrão da distribuição a posteriori. Com parâmetros provisórios ele é **condicional**: supõe os parâmetros corretos e subestima a incerteza real.
- **Seleção**: maior informação de Fisher no θ atual, entre as famílias menos usadas (equilíbrio de conteúdo), com sorteio entre as 6 melhores (controle de exposição). O sorteio usa a semente da sessão, então toda sessão é reproduzível.
- **Itens já vistos** em sessões anteriores da mesma pessoa são evitados.
- **Encerramento do domínio**: erro‑padrão alvo (após um mínimo de itens), máximo de itens, tempo da seção ou banco esgotado. O motivo fica registrado.

## 5. Tempo

Só conta para o escore em **VEL**: acerto é responder certo dentro do prazo do item. Nos demais domínios o tempo serve para dois fins, ambos declarados: encerrar a seção no limite e sinalizar respostas rápidas demais para terem sido lidas. Ele não altera θ.

O tempo é medido no navegador, para não punir conexão lenta, e confrontado com o do servidor. Divergência grande anula o item em VEL, em vez de contá-lo como erro.

## 6. Escore global

Média simples dos θ dos domínios, com erro `√(Σ EP²)/8`. Pesos iguais porque não há estrutura fatorial estimada. A versão calibrada deve reavaliar isso.

## 7. Quando o QI aparece

O sistema só mostra QI (`100 + 15·z`), percentil e IC de 95% se **todas** as condições valerem:

1. todos os itens respondidos têm parâmetros calibrados;
2. existe norma aprovada para a idade e a modalidade, com n ≥ 200 na faixa;
3. todos os domínios foram concluídos;
4. o erro‑padrão equivale a confiabilidade ≥ 0,90 (≤ 4,74 pontos);
5. os indicadores de consistência não invalidam a sessão.

Caso contrário mostra o **resultado experimental**: a faixa de dificuldade que a pessoa domina, na escala dos níveis dos itens. A regra está em `src/lib/engine/report.ts` e tem teste para cada condição.

O corte de 200 por faixa e o de 0,90 são convenções deste projeto, a revisar com o plano amostral.

## 8. Consistência das respostas

- **lz** (Drasgow, Levine e Williams, 1985): padrão improvável dado o θ estimado. Sinalizado abaixo de −1,96, e só com 15 respostas ou mais.
- **Respostas muito rápidas**: fração abaixo do limiar do item.
- **Saídas da página** durante os itens.
- **Itens anulados** por interrupção.

São motivos para cautela, não prova de má‑fé.

## 9. Do dado à norma

1. **Coleta**: só sessões com consentimento de pesquisa vigente, exportadas com pseudônimo.
2. **Calibração**: máxima verossimilhança marginal com EM e a priori fracos (`cognitus_psych.calibrate`). Mínimo de 200 respostas por item (2PL) e 500 (3PL) para sair de provisório.
3. **Qualidade do item**: discriminação < 0,5, erro‑padrão alto, desajuste ou dependência local (Q3) → revisão.
4. **DIF**: Mantel‑Haenszel (classes A/B/C do ETS) e regressão logística, por sexo, escolaridade, região e língua materna. Classe C → item suspenso até análise de conteúdo.
5. **Confiabilidade**: marginal da TRI; alfa e ômega em formas fixas; teste‑reteste (CCI 2,1).
6. **Validade convergente**: correlação com instrumento reconhecido, com IC, e correção de atenuação relatada à parte.
7. **Normas**: por faixa etária, com IC da média e do desvio.
8. **Aprovação**: um pesquisador importa como rascunho e um administrador diferente aprova.

### Limite conhecido da calibração com dados adaptativos

No CAT cada pessoa vê itens próximos do seu θ. Isso restringe a amplitude por item e piora a estimativa de `a` e `c`. Para a primeira calibração recomenda-se aplicar **formas fixas com itens âncora**, sorteadas, a uma amostra planejada, e só depois usar dados adaptativos.

## 10. Referências

- Birnbaum, A. (1968). Em Lord & Novick, *Statistical Theories of Mental Test Scores*.
- Bock, R. D., & Aitkin, M. (1981). *Psychometrika*, 46, 443–459.
- Bock, R. D., & Mislevy, R. J. (1982). *Applied Psychological Measurement*, 6, 431–444.
- Drasgow, F., Levine, M. V., & Williams, E. A. (1985). *British Journal of Mathematical and Statistical Psychology*, 38, 67–86.
- Kingsbury, G. G., & Zara, A. R. (1989). *Applied Measurement in Education*, 2, 359–375.
- McGrew, K. S. (2009). *Intelligence*, 37, 1–10.
- Yen, W. M. (1984). *Applied Psychological Measurement*, 8, 125–145.
