# Proteção de dados

Descreve o que o sistema faz. Não é parecer jurídico. Os termos em vigor são minutas (versão 0.1) e precisam de revisão antes de abrir ao público.

## O que é tratado

| Dado | Finalidade | Base |
|---|---|---|
| E-mail e senha (hash, no Supabase Auth) | conta | consentimento de avaliação |
| Idade em anos, respostas, tempos, resultado | aplicar o teste e mostrar o resultado | consentimento de avaliação |
| Sexo, escolaridade, região, língua materna, escores externos (opcionais) | calibração e estudo de vieses | consentimento de pesquisa, separado e opcional |

Resultado cognitivo pode ser entendido como dado de saúde. O projeto o trata como dado sensível.

Sem conta, nada é gravado no servidor.

## Direitos do titular

| Direito | Onde |
|---|---|
| Acesso e portabilidade | Meus dados → baixar (JSON) |
| Correção | Meus dados → dados demográficos |
| Revogar pesquisa | Meus dados. Apaga código, dados demográficos e escores externos; as respostas deixam de ser exportadas |
| Eliminação | Meus dados → excluir conta. Apaga respostas e resultados em cascata |

Arquivos já exportados por pesquisadores não são alcançados por revogação ou exclusão. O protocolo deve prever prazo de guarda e descarte.

## Pseudonimização, e não anonimização

O export troca a conta por um código aleatório e não traz nome, e-mail nem data. Ainda assim o código pode ser religado à conta por quem tem acesso ao banco, e a combinação de idade, região e escolaridade pode singularizar alguém. Pela LGPD, continua sendo dado pessoal.

## Controles

- Tabelas sem acesso direto: só funções do banco, que conferem quem chama.
- O gabarito nunca vai ao navegador.
- Exportações, importações, aprovações e mudanças de papel ficam em registro de auditoria.
- Sem rastreadores, publicidade ou fontes externas.
- Só maiores de 18 anos.

## Falta fazer

1. Indicar controlador e encarregado na página de privacidade.
2. Relatório de impacto (RIPD), por tratar dado sensível.
3. Contratos com Supabase e Vercel. Escolher a região do banco; se for fora do Brasil, tratar a transferência internacional.
4. Definir prazo de retenção de contas inativas. Não há expurgo automático.
5. Exigir segundo fator das contas de pesquisa e administração. Hoje não é exigido.
