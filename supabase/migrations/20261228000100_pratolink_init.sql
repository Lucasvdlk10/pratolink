-- PratoLink — schema inicial (aplicar UMA vez, num projeto Supabase novo e vazio).
-- Região recomendada do projeto: sa-east-1 (São Paulo).
-- Planos: essencial R$ 49,90 · profissional R$ 89,90 · premium R$ 149,90 (mensal).
-- Trial: 14 dias a partir da criação do restaurante (trial_ends_at).
-- Cardápio público (/r/:slug) só aparece se: restaurante is_active E
-- (trial vigente OU assinatura 'authorized' com período vigente).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- helpers
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------- profiles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  phone text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Cria o profile automaticamente quando o usuário se cadastra no Auth.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- restaurants
create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 80),
  slug text not null unique
    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 60)
    check (slug not in ('entrar', 'criar-conta', 'recuperar-senha', 'painel',
                        'r', 'api', 'admin', 'www', 'app', 'pratolink')),
  description text check (char_length(description) <= 300),
  whatsapp text check (char_length(whatsapp) <= 20),
  logo_url text,
  cover_url text,
  is_active boolean not null default true,
  trial_ends_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index restaurants_owner_id_idx on public.restaurants (owner_id);
-- slug já tem índice pelo unique.

create trigger restaurants_set_updated_at
  before update on public.restaurants
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- categories
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 60),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index categories_restaurant_id_idx
  on public.categories (restaurant_id, sort_order);

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- menu_items
create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  name text not null check (char_length(trim(name)) between 1 and 80),
  description text check (char_length(description) <= 300),
  price_cents integer not null check (price_cents >= 0),
  image_url text,
  is_available boolean not null default true,
  is_featured boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index menu_items_restaurant_id_idx
  on public.menu_items (restaurant_id, sort_order);
create index menu_items_category_id_idx on public.menu_items (category_id);

create trigger menu_items_set_updated_at
  before update on public.menu_items
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- subscriptions
-- Escrita SOMENTE via service_role (Edge Functions). Cliente só lê a própria.
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  plan text not null check (plan in ('essencial', 'profissional', 'premium')),
  amount_cents integer not null check (amount_cents > 0),
  -- status espelha o Mercado Pago: pending | authorized | paused | cancelled
  -- (+ failed/expired para falhas locais de criação/vencimento sem renovação)
  status text not null default 'pending'
    check (status in ('pending', 'authorized', 'paused', 'cancelled', 'failed', 'expired')),
  mp_preapproval_id text unique,
  mp_payer_id text,
  mp_init_point text,
  external_reference text not null unique,
  current_period_start timestamptz,
  current_period_end timestamptz,
  next_payment_date timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index subscriptions_restaurant_id_idx
  on public.subscriptions (restaurant_id, created_at desc);
create index subscriptions_owner_id_idx on public.subscriptions (owner_id);
-- No máximo UMA assinatura autorizada por restaurante.
create unique index subscriptions_one_authorized_per_restaurant
  on public.subscriptions (restaurant_id)
  where status = 'authorized';

create trigger subscriptions_set_updated_at
  before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- payments
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  subscription_id uuid references public.subscriptions (id) on delete set null,
  restaurant_id uuid references public.restaurants (id) on delete set null,
  mp_payment_id text unique,
  mp_authorized_payment_id text unique,
  status text,
  amount_cents integer check (amount_cents is null or amount_cents >= 0),
  paid_at timestamptz,
  raw jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payments_subscription_id_idx on public.payments (subscription_id);
create index payments_restaurant_id_idx on public.payments (restaurant_id);

create trigger payments_set_updated_at
  before update on public.payments
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------- webhook_events
-- Idempotência dos webhooks do Mercado Pago. Sem acesso de cliente (RLS sem policy).
create table public.webhook_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'mercadopago',
  event_key text not null,
  topic text,
  resource_id text,
  action text,
  request_id text,
  status text not null default 'received'
    check (status in ('received', 'processed', 'failed', 'ignored')),
  payload jsonb,
  error text,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  unique (provider, event_key)
);

create index webhook_events_resource_idx
  on public.webhook_events (provider, topic, resource_id);

-- ---------------------------------------------------------------- helpers RLS
-- security definer: leem sem cair nas policies (evita recursão entre tabelas).
create or replace function public.owns_restaurant(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.restaurants r
    where r.id = p_restaurant_id and r.owner_id = auth.uid()
  );
$$;

create or replace function public.restaurant_is_public(p_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.restaurants r
    where r.id = p_restaurant_id
      and r.is_active
      and (
        r.trial_ends_at > now()
        or exists (
          select 1 from public.subscriptions s
          where s.restaurant_id = r.id
            and (
              (s.status = 'authorized'
                and (s.current_period_end is null or s.current_period_end > now()))
              -- cancelou, mas o período já pago continua valendo até o fim
              or (s.status = 'cancelled' and s.current_period_end > now())
            )
        )
      )
  );
$$;

revoke all on function public.owns_restaurant(uuid) from public;
revoke all on function public.restaurant_is_public(uuid) from public;
grant execute on function public.owns_restaurant(uuid) to anon, authenticated;
grant execute on function public.restaurant_is_public(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- RLS
alter table public.profiles enable row level security;
alter table public.restaurants enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payments enable row level security;
alter table public.webhook_events enable row level security;

-- profiles: cada um só vê/edita o seu (criação é pelo trigger).
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = auth.uid());
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- restaurants: dono tudo; público só leitura de restaurante público (ativo + trial/assinatura).
create policy restaurants_select_public on public.restaurants
  for select to anon, authenticated using (public.restaurant_is_public(id));
create policy restaurants_select_own on public.restaurants
  for select to authenticated using (owner_id = auth.uid());
create policy restaurants_insert_own on public.restaurants
  for insert to authenticated with check (owner_id = auth.uid());
create policy restaurants_update_own on public.restaurants
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy restaurants_delete_own on public.restaurants
  for delete to authenticated using (owner_id = auth.uid());

-- categories: dono tudo; público lê as ativas de restaurante público.
create policy categories_select_public on public.categories
  for select to anon, authenticated
  using (is_active and public.restaurant_is_public(restaurant_id));
create policy categories_all_own on public.categories
  for all to authenticated
  using (public.owns_restaurant(restaurant_id))
  with check (public.owns_restaurant(restaurant_id));

-- menu_items: dono tudo; público lê os disponíveis de restaurante público.
create policy menu_items_select_public on public.menu_items
  for select to anon, authenticated
  using (is_available and public.restaurant_is_public(restaurant_id));
create policy menu_items_all_own on public.menu_items
  for all to authenticated
  using (public.owns_restaurant(restaurant_id))
  with check (public.owns_restaurant(restaurant_id));

-- subscriptions/payments: dono só lê; escrita só service_role (Edge Functions).
create policy subscriptions_select_own on public.subscriptions
  for select to authenticated using (owner_id = auth.uid());
create policy payments_select_own on public.payments
  for select to authenticated
  using (restaurant_id is not null and public.owns_restaurant(restaurant_id));

-- webhook_events: nenhuma policy = nenhum acesso via anon/authenticated.

-- ---------------------------------------------------------------- grants
grant select on public.restaurants, public.categories, public.menu_items
  to anon, authenticated;
grant insert, update, delete on public.restaurants, public.categories, public.menu_items
  to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.subscriptions, public.payments to authenticated;

-- ---------------------------------------------------------------- storage
-- Bucket público de imagens do cardápio. Caminho: <restaurant_id>/<arquivo>.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'menu-images', 'menu-images', true, 5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do nothing;

create policy menu_images_public_read on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'menu-images');

create policy menu_images_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.owns_restaurant(((storage.foldername(name))[1])::uuid)
  );

create policy menu_images_update_own on storage.objects
  for update to authenticated
  using (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.owns_restaurant(((storage.foldername(name))[1])::uuid)
  )
  with check (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.owns_restaurant(((storage.foldername(name))[1])::uuid)
  );

create policy menu_images_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'menu-images'
    and (storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.owns_restaurant(((storage.foldername(name))[1])::uuid)
  );
