# Arquitetura

## Intenção

Medir oito habilidades cognitivas com teste adaptativo, dizendo sempre **o que o número significa hoje**. O sistema nasce sem amostra normativa; portanto nasce sem QI. A infraestrutura para um dia haver QI (coleta consentida, calibração, normas, revisão) faz parte do produto, não é um apêndice.

**Fora de escopo:** diagnóstico, laudo, seleção de pessoal, menores de 18 anos, equivalência com instrumentos profissionais.

## Decisões

| Decisão | Alternativas consideradas | Motivo |
|---|---|---|
| Pasta própria `cognitus-iq/`, com dependências, CI e implantação separadas | Misturar ao aplicativo existente; novo repositório | Nada é compartilhado com o Zé do Carro. A pasta pode ser extraída com `git subtree split` |
| Banco gerado e verificado em **Python**; motor em tempo real em **TypeScript** | Motor em Python atrás de uma API | Um só serviço para implantar na Vercel. As duas implementações da TRI são confrontadas por um arquivo de referência (`tests/fixtures/irt.json`) |
| Correção e seleção **só no servidor** | Corrigir no navegador | O gabarito nunca chega ao cliente, nem durante nem depois do teste |
| Banco acessível **só por funções RPC**; RLS ligada e nenhum privilégio direto nas tabelas | Políticas RLS por tabela com acesso direto | Superfície menor e testável. Com privilégios revogados, um erro de política não expõe gabarito |
| Modo demonstração sem conta: estado cifrado (AES‑256‑GCM) devolvido ao navegador | Memória do processo | Funciona em ambiente sem servidor fixo e não guarda dado nenhum. Limite: o portador pode reenviar um estado antigo; por isso esse modo nunca alimenta pesquisa |
| Conteúdo dos itens versionado no repositório; parâmetros e situação no banco | Tudo no banco | Conteúdo muda por revisão de código; parâmetros mudam por calibração |

## Componentes

```
 navegador ──► Next.js (Vercel)
               ├─ páginas (React, Tailwind, Three.js, Recharts, react-pdf)
               ├─ /api/session, /api/session/act, /api/report
               ├─ motor (src/lib/engine): TRI, seleção, parada, ajuste da pessoa, relatório
               └─ armazenamento (src/lib/store)
                    ├─ SealedStore   demonstração, sem banco
                    └─ SupabaseStore ──► Supabase: Auth + PostgreSQL (RPC)
                                              │ exportação pseudonimizada (CSV)
                                              ▼
                              psychometrics/ (Python, NumPy, SciPy)
                              gerar e verificar itens · calibrar · confiabilidade
                              DIF · validade · normas · simulação do CAT
                                              │ calibracao.json
                                              ▼
                              área de pesquisa ─► rascunho ─► aprovação ─► em uso
```

## Fluxo de uma sessão

1. Consentimento de avaliação (obrigatório) e de pesquisa (opcional, separado).
2. Para cada domínio: instruções → exemplo com retorno → itens adaptativos.
3. A cada resposta o servidor confere se o item é o pendente, corrige, reestima a habilidade, decide se encerra o domínio e escolhe o próximo item.
4. O cliente recebe só o conteúdo visível do item e o progresso. Não recebe estimativa, acerto, gabarito, parâmetros nem nível.
5. No fim, o relatório é calculado uma vez, gravado e imutável, com a versão do banco e dos parâmetros usados.

Se a página for recarregada num item de memória ou velocidade, o item é anulado e substituído: reexibir o estímulo mudaria o que se mede.

## Esquema do banco

| Tabela | Conteúdo | Observação |
|---|---|---|
| `staff_roles` | usuário → `researcher` ou `admin` | Nunca vem de metadados editáveis pelo usuário |
| `consent_documents`, `consents` | versões dos termos (com SHA‑256) e aceites/revogações | Finalidades `assessment` e `research` separadas |
| `participants` | pseudônimo aleatório `research_id` e dados demográficos opcionais | Chave do vínculo com a conta |
| `items` | cópia do banco de itens: domínio, nível, família, situação, resumo do conteúdo | `active`, `under_review`, `retired` |
| `item_parameters` | a, b, c, erros‑padrão, origem (`provisional`/`calibrated`) | Histórico; um conjunto vigente por item |
| `calibrations` | importações do pipeline, com relatório e situação | `draft` → `approved` |
| `norms` | médias e desvios por faixa etária e modalidade | Ligadas a uma calibração aprovada |
| `sessions` | modalidade, idade em anos, estado do motor, versão otimista | Idade em anos, não data de nascimento |
| `responses` | uma linha por resposta: acerto, tempo, θ antes/depois, parâmetros usados | Base da calibração |
| `results` | relatório final | Imutável |
| `external_scores` | escores informados de outros instrumentos | Validade convergente |
| `item_reviews` | decisões de revisão e justificativa | |
| `audit_log` | exportações, importações, aprovações, mudanças de papel | Só inserção |

O SQL comentado está em `supabase/migrations/`.

## Segurança

- Sessões de login em cookies `httpOnly`; a chave secreta do Supabase só existe no servidor.
- Funções do motor (`engine_*`) executáveis apenas por `service_role`; funções do titular usam `auth.uid()`; funções de pesquisa conferem `staff_roles`.
- Controle otimista de versão: duas abas não corrompem a mesma sessão.
- Cabeçalhos: CSP com nonce por requisição (`src/proxy.ts`), `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`.
- Validação de toda entrada com Zod.
