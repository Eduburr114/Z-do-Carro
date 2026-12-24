# Cognitus IQ

Teste adaptativo de oito habilidades cognitivas, com 400 questões originais, Teoria de Resposta ao Item e a infraestrutura para validá-lo.

**Estado atual: experimental e não validado.** Nenhuma pessoa respondeu às questões ainda. Os parâmetros são estimativas dos autores, não há normas, e por isso o sistema não mostra QI nem percentil. Ele mostra o nível de dificuldade alcançado, com intervalo de 95%. O caminho até um QI está em [docs/VALIDACAO.md](docs/VALIDACAO.md).

## Rodar

Requer Node 22 e pnpm.

```bash
pnpm install
pnpm dev          # sem configuração: modo demonstração, nada é guardado
```

Com contas e área de pesquisa, sem Supabase, usando um PostgreSQL 16 local (`postgres:postgres@127.0.0.1:5432`, ou defina `LOCAL_PG_ADMIN_URL`):

```bash
cp tools/local-stack/env.local.example .env.local
pnpm local:db     # recria o banco cognitus_local e as contas de exemplo
pnpm local:api    # emula as rotas do Supabase usadas pelo aplicativo
pnpm dev
```

Contas de exemplo: `pessoa@`, `pesquisa@`, `admin@` e `admin2@demo.invalid`, senha `demonstracao-local`. Existem só nesse banco local.

## Conferir

```bash
pnpm lint && pnpm typecheck
pnpm test                 # motor e banco de dados (precisa do PostgreSQL)
pnpm build && pnpm test:e2e   # navegador: teste completo, contas, pesquisa, acessibilidade
pnpm simulate             # refaz docs/SIMULACAO.md

cd psychometrics
pip install -r requirements.txt
python -m pytest          # solucionadores, calibração, DIF, normas
python -m bank.verify     # refaz docs/VERIFICACAO-DO-BANCO.md
```

## Onde está cada coisa

| Pasta | Conteúdo |
|---|---|
| `psychometrics/bank` | geradores das questões, solucionadores independentes, verificação |
| `psychometrics/cognitus_psych` | calibração, confiabilidade, DIF, validade, normas |
| `data/item-bank.json` | banco gerado. Contém os gabaritos |
| `src/lib/engine` | TRI, seleção, parada, consistência e relatório |
| `src/app`, `src/components` | páginas e exercícios |
| `supabase/migrations` | esquema, funções, termos e carga dos itens |
| `tools/local-stack` | emulador local, só para desenvolvimento e testes |

## Documentação

- [Arquitetura e esquema do banco](docs/ARQUITETURA.md)
- [Metodologia psicométrica](docs/PSICOMETRIA.md)
- [Plano de validação](docs/VALIDACAO.md)
- [LGPD](docs/LGPD.md)
- [Implantação](docs/IMPLANTACAO.md)
- [Verificação das questões](docs/VERIFICACAO-DO-BANCO.md) e [simulação do teste](docs/SIMULACAO.md)

## Mudar uma questão

Edite o gerador em `psychometrics/bank`, rode `python -m bank.generate`, `python -m bank.verify` e `python -m bank.seed_sql`. A versão do banco muda e calibrações de versões anteriores deixam de ser aceitas. Com o banco já em produção, a carga dos itens precisa de uma migração nova; não reescreva a que já foi aplicada.

O repositório contém os gabaritos. Mantenha-o privado.
