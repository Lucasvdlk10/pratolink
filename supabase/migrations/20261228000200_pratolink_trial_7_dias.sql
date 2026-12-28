-- PratoLink — teste grátis de 7 dias (decisão do Lucas em 28/12/2026).
-- Novos restaurantes nascem com trial_ends_at = criação + 7 dias.
-- Não há central de ajuda, robô ou suporte prometido: o produto é self-service.

alter table public.restaurants
  alter column trial_ends_at set default (now() + interval '7 days');
