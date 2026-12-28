# PratoLink — backend (Supabase + Mercado Pago Assinaturas)

Estado em 28/12/2026: **backend criado e aplicado.** Projeto Supabase `pratolink`
(ref `nvuuqkaaepxhcxdxojpw`, sa-east-1, ACTIVE_HEALTHY), ao lado do projeto
oﬁcial `dino-mode` na mesma conta, sem mexer nele. Migration, bucket, Auth e
3 Edge Functions aplicados. Frontend conectado por `.env.production` com URL +
chave publishable. Falta só Lucas colar secrets do Mercado Pago e registrar o
webhook. Ninguém foi cobrado.

## O que já está no repo

| Peça | Onde |
|---|---|
| Schema + RLS + storage | `supabase/migrations/20261228000100_pratolink_init.sql` |
| Criar assinatura (preapproval → checkout MP) | `supabase/functions/mp-create-subscription/` |
| Cancelar assinatura | `supabase/functions/mp-cancel-subscription/` |
| Webhook MP (valida `x-signature`, idempotente) | `supabase/functions/mp-webhook/` |
| Config das funções (webhook sem JWT) | `supabase/config.toml` |
| Nomes das variáveis (sem valores) | `.env.example` |
| Rotas `/entrar` `/criar-conta` `/recuperar-senha` `/painel` `/r/:slug` | `src/Root.jsx`, `src/app/` |

Regras embutidas: planos Essencial R$ 49,90 / Profissional R$ 89,90 /
Premium R$ 149,90 mensais; teste grátis de 7 dias por restaurante; cardápio público
só com restaurante ativo + trial vigente ou assinatura `authorized` (cancelada
vale até o fim do período pago); dono só mexe no que é dele (RLS em tudo);
`subscriptions`/`payments` só escrevem via service_role (Edge Functions);
bucket `menu-images` público para leitura, escrita só do dono na pasta
`<restaurant_id>/`.

## Passo a passo — Lucas (uma vez)

1. **Conectar a outra conta Supabase** pela página segura que o agente mandar
   (nunca colar senha/token no chat). A conta precisa ter um slot de projeto
   free livre (ou plano pago).
2. **Criar o projeto**: nome `pratolink`, região **South America (São Paulo)
   sa-east-1**, senha do banco forte guardada no cofre (Ferrolho). Anotar o
   **project ref** (aparece na URL do dashboard).
3. **Mercado Pago**: em Suas integrações → sua aplicação PratoLink (criar se não
   existir) → credenciais de produção: copiar o **Access Token**. Em Webhooks:
   cadastrar a URL abaixo, marcar os eventos de **Assinaturas**
   (`subscription_preapproval`, `subscription_authorized_payment`) e
   **Pagamentos** (`payment`), e copiar a **assinatura secreta** gerada.
   - URL do webhook (trocar `<ref>` pelo project ref):
     `https://<ref>.supabase.co/functions/v1/mp-webhook`
4. **Colar os secrets** no Supabase: Dashboard → Edge Functions → Secrets:
   `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` e (opcional) `SITE_URL`
   = `https://pratolink.marketingcore.com.br`.
   (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` já vêm
   injetadas nas funções.)
5. **Auth**: Dashboard → Authentication → URL Configuration: Site URL
   `https://pratolink.marketingcore.com.br` e Redirect URLs
   `https://pratolink.marketingcore.com.br/painel` e
   `https://pratolink.marketingcore.com.br/recuperar-senha`.
   Conferir se "Confirm email" fica ligado (recomendado) — o fluxo já trata os
   dois casos.
6. Avisar o agente que conectou. O resto é com ele (abaixo).

## Passo a passo — agente (quando a conta conectar)

1. Confirmar a conta/projeto certos antes de qualquer escrita (nunca aplicar
   na org L.E.I.A. nem em projeto de outro produto).
2. Criar o projeto `pratolink` em `sa-east-1` se o Lucas ainda não criou.
3. Aplicar a migration `20261228000100_pratolink_init.sql` (SQL editor,
   `supabase db push` com CLI logada na conta certa, ou MCP da conta conectada).
   Conferir: 7 tabelas com RLS, bucket `menu-images`, policies criadas.
4. Deploy das 3 Edge Functions (`supabase functions deploy mp-create-subscription
   mp-cancel-subscription mp-webhook`) respeitando `supabase/config.toml`
   (webhook com `verify_jwt = false`).
5. Conferir secrets presentes (só presença, nunca exibir valores):
   `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `SITE_URL`.
6. Pegar `Project URL` + `anon public key` (Settings → API) e colocar no build
   do site como `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`
   (variáveis do Worker/build no Cloudflare), rebuild + deploy do site.
7. Registrar/conferir o webhook no painel do Mercado Pago apontando para
   `https://<ref>.supabase.co/functions/v1/mp-webhook` com os 3 eventos.
8. **Teste de ponta a ponta antes de anunciar**: criar conta de teste real do
   Lucas, montar cardápio, abrir `/r/<slug>`, assinar com o checkout do MP
   (valor real só com o OK dele na hora; senão usar credenciais de teste do MP
   num primeiro ensaio), confirmar webhook em `webhook_events` = `processed`,
   assinatura `authorized`, cancelar em 2 cliques no painel e confirmar o
   status `cancelled` + cardápio no ar até o fim do período.
9. Só depois disso trocar a copy da landing que diz "checkout em implantação".

## Notas de segurança

- Nenhum secret no código nem neste arquivo; `.env` está no `.gitignore`.
- O cartão é digitado no checkout hospedado do Mercado Pago (`init_point`);
  o PratoLink nunca vê número de cartão.
- Webhook sem assinatura válida → 401 e nenhum efeito. Reentrega do MP →
  idempotente via `webhook_events.event_key`.
- Cancelamento é no MP primeiro; o banco só espelha depois da confirmação.
