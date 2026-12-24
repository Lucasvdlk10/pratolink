# Homepage de vendas — cardápio online por QR Code

Nome placeholder: **PratoLink** (verificar INPI/domínio antes de usar).

- `pesquisa-concorrentes.md` — concorrentes nacionais e Vale do Aço, preços públicos com fonte, lacuna.
- `identidade.md` + `logo-pratolink.svg/.png` — identidade completa.
- `homepage/` — Vite + React pronto para subir: `npm install && npm run build` (dist/ estático, Cloudflare Pages/Workers).
  - Planos/preços/dominio/WhatsApp em `homepage/src/config.js` (preço null = "Sob consulta").
  - Demo Brasa Alta incorporada a partir de `cardapio.json` (categorias, itens, sacola).
  - Formulário de cadastro é demo sem backend.
- `homepage-preview.png` — folha renderizada da homepage (composição visual; screenshot headless indisponível no ambiente — build conferido).
