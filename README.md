# PratoLink — cardápio online por QR Code (landing + conta/painel)

Nome placeholder: **PratoLink** (verificar INPI/domínio antes de usar).

Site: https://pratolink.marketingcore.com.br (React + Vite, landing pré-renderizada).

Modelo: **7 dias grátis** para testar; produto 100% self-service, sem central de ajuda, robô ou suporte prometido.

- **Backend (Supabase + Mercado Pago): código pronto, ainda não conectado** —
  passo a passo completo em [`BACKEND.md`](BACKEND.md). Sem as variáveis
  `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` no build, as rotas de conta
  mostram "em implantação" e a landing funciona normalmente.
- Rotas: `/` landing · `/entrar` · `/criar-conta` · `/recuperar-senha` ·
  `/painel` (cardápio, QR, assinatura) · `/r/:slug` cardápio público.
- Build: `npm install && npm run build`.

- `pesquisa-concorrentes.md` — concorrentes nacionais e Vale do Aço, preços públicos com fonte, lacuna.
- `identidade.md` + `logo-pratolink.svg/.png` — identidade completa.
- `homepage/` — Vite + React pronto para subir: `npm install && npm run build` (dist/ estático, Cloudflare Pages/Workers).
  - Planos/preços/dominio/WhatsApp em `homepage/src/config.js` (preço null = "Sob consulta").
  - Demo Brasa Alta incorporada a partir de `cardapio.json` (categorias, itens, sacola).
  - Formulário de cadastro é demo sem backend.
- `homepage-preview.png` — folha renderizada da homepage (composição visual; screenshot headless indisponível no ambiente — build conferido).
