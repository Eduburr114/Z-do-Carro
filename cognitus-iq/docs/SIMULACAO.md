# Simulação do teste adaptativo

Gerado por `pnpm simulate`. 1500 respondentes virtuais por modalidade, banco `39062efb9570`.

> **Dados simulados.** Os respondentes seguem exatamente o modelo com os parâmetros provisórios. A simulação avalia o algoritmo (viés, precisão, cobertura, exposição, duração). Não é evidência de confiabilidade ou validade com pessoas.

Habilidades: fator comum e específicos com correlação 0,5 entre domínios. Tempo por questão: log-normal em torno do tempo esperado (DP 0,4), mais 25 s de instrução por seção.

| Modalidade | Duração mediana (P10 a P90) | Itens | EP médio por domínio | EP global | Viés | REQM | Cobertura do IC 95% | r com o valor verdadeiro (domínio / global) |
|---|---|---|---|---|---|---|---|---|
| Expressa | 19 min (17 a 21) | 29 | 0,78 | 0,28 | 0,00 | 0,77 | 95,3% | 0,63 / 0,86 |
| Completa | 55 min (50 a 59) | 79 | 0,59 | 0,21 | 0,00 | 0,58 | 95,0% | 0,81 / 0,94 |
| Avançada | 104 min (95 a 112) | 149 | 0,47 | 0,17 | 0,00 | 0,47 | 95,2% | 0,88 / 0,97 |

## Encerramento e exposição

- **Expressa**: encerramento por máximo de itens 97%, tempo 2%, precisão 1%. Item mais exposto: 59% das sessões; 172 itens nunca usados. Sinalização indevida por lz: 0,0%.
- **Completa**: encerramento por máximo de itens 71%, tempo 16%, precisão 13%. Item mais exposto: 80% das sessões; 20 itens nunca usados. Sinalização indevida por lz: 0,0%.
- **Avançada**: encerramento por máximo de itens 59%, tempo 19%, precisão 21%. Item mais exposto: 100% das sessões; 0 itens nunca usados. Sinalização indevida por lz: 0,1%.
