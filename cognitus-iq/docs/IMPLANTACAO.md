# Implantação

Nada foi implantado ainda. Estes passos foram escritos a partir do código e testados só no emulador local, não num projeto Supabase real.

## 1. Supabase

1. Crie um projeto **exclusivo**. Não reutilize o do Zé do Carro.
2. Aplique `supabase/migrations/*.sql` em ordem.
3. Authentication → URL Configuration: defina o endereço do site e permita `https://SEU-DOMINIO/auth/confirmar`.
4. Authentication → Emails: mantenha a confirmação de e-mail ligada e troque os links dos modelos.
   - Confirmação: `{{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=email`
   - Recuperação: `{{ .SiteURL }}/auth/confirmar?token_hash={{ .TokenHash }}&type=recovery`
5. Configure um SMTP próprio. O serviço padrão do Supabase tem limite baixo de envio.
6. Rode os Advisors e trate o que aparecer. Avisos sobre funções `SECURITY DEFINER` são esperados: é por elas, e só por elas, que o aplicativo acessa os dados.

### Primeiro administrador

Crie a conta pelo site e rode no editor SQL:

```sql
insert into public.staff_roles (user_id, role)
select id, 'admin' from auth.users where email = 'E-MAIL-DO-ADMINISTRADOR';
```

Os demais são nomeados na área de pesquisa. São necessários dois administradores para importar e aprovar uma calibração.

## 2. Vercel

1. Importe o repositório como **projeto novo**, com Root Directory `cognitus-iq`.
2. Defina as variáveis:

| Variável | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | endereço do projeto |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | chave publicável |
| `SUPABASE_SECRET_KEY` | chave secreta, só no servidor |
| `SESSION_SECRET` | `openssl rand -base64 32` |
| `SITE_URL` | `https://SEU-DOMINIO` |

3. Implante. Sem as três variáveis do Supabase, só a demonstração funciona.

## 3. Conferir

- Criar conta, confirmar pelo e-mail, recuperar senha.
- Fazer uma avaliação expressa até o PDF.
- Baixar os dados e excluir a conta.
- Entrar com conta comum em `/pesquisa`: deve ser recusada.

## Limites conhecidos

- Não há limite de requisições por IP no aplicativo. Configure no firewall da Vercel.
- O estado da demonstração pode ser reenviado para repetir uma questão. Por isso ela nunca entra na pesquisa.
- Questões visuais não são acessíveis a pessoas cegas. O teste não oferece versão equivalente e o resultado delas não seria comparável.
- O teste é feito sem supervisão: não há como garantir quem respondeu nem se houve ajuda.
