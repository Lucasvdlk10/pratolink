import { createClient } from '@supabase/supabase-js'

// Sem VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY o app roda em modo "em implantação":
// a landing funciona normalmente e as rotas de conta/painel mostram o estado honesto.
const url = import.meta.env?.VITE_SUPABASE_URL
const anonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY

export const backendReady = Boolean(url && anonKey)
export const supabase = backendReady ? createClient(url, anonKey) : null

export const PLANS = [
  { id: 'essencial', nome: 'Essencial', precoMes: 49.9 },
  { id: 'profissional', nome: 'Profissional', precoMes: 89.9 },
  { id: 'premium', nome: 'Premium', precoMes: 149.9 },
]

export const slugify = (s) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)

export const brl = (cents) =>
  ((cents ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

export const publicMenuUrl = (slug) => `https://pratolink.marketingcore.com.br/r/${slug}`
