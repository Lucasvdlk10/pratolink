# PratoLink — decisões de design v4

Redesign completo após rejeição das v2/v3 ("empilhado, 0 respiro, 0 personalidade").
Direção: contenção editorial (Stripe/Linear/Apple) + calor gastronômico só nas fotos.
Skill ui-ux-pro-max consultada: Minimalism & Swiss Style (grid, whitespace, hierarquia),
pairing Classic Elegant (Playfair Display + Inter), escala tipográfica modular consistente.

## Sistema
- Container 1200px; texto de leitura ≤ 560–680px; grid hero 7/5, splits 5/7.
- Espaçamento base 8px; seções com 144px de padding vertical (96px ≤1024px).
- Escala tipográfica modular ~1.25: 13 / 15 / 17 (body, lh 1.65) / 19.5 lead / 20 h3 / 46 h2 / 72 display.
- Paleta enxuta: papel quente #FAF7F2, tinta #1A1512, neutro #66584D, vermelho da marca #C92418
  (contraste ≥4.5:1 sobre papel e branco), um fundo escuro quente #171210 só na calculadora.
- UM gesto de personalidade: palavra-chave em Playfair Display itálica vermelha
  ("Sem comissão", "hoje", numerais 01–03) + arco suave atrás do celular. Nada além disso.

## Parallax (perceptível, sem exagero)
Camadas com velocidades claramente distintas no scroll (rAF, translateY proporcional):
arco +46 (lento, fundo), chip QR −34, prato circular do hero −72 atravessando para a
seção seguinte, prato da demo −60 cruzando o topo da seção, foto do cadastro +26.
Tilt 3D sutil no celular (6°). Reveal discreto 24px/600ms. Tudo desligado em
prefers-reduced-motion. Prova visual: homepage-preview-v4-interativo.html (autocontido,
abrir no navegador e rolar) + homepage-parallax-v4.gif (demonstração das camadas;
sem navegador headless no ambiente para captura real).

## Cortado sem dó (v2/v3 → v4)
Ticker, torn paper, mosaico lotado, flip cards, contadores, carrossel de depoimentos,
faixa laranja, banner split, cards flutuantes múltiplos, script Caveat, Archivo 900,
gradientes e sombras pesadas. Ficou: nav, hero, prova em 3 números, 3 passos, demo limpa,
calculadora, preços, FAQ, cadastro, rodapé — um assunto por seção, respiro entre todos.

## Checklist
Contraste 4.5:1, foco visível, reduced-motion, responsivo 375/768/1024/1440,
sem emoji como ícone, hover 200–300ms, cursor-pointer, hierarquia h1→h2→h3.
Preços 49,90/89,90/149,90 e taxa 23% são placeholders editáveis em src/config.js.
