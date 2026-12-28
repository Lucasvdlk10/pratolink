// Utilidades compartilhadas das Edge Functions do PratoLink.
// NENHUM secret no código: tudo vem de Deno.env (Supabase secrets / env da função).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

export const PLANS: Record<string, { name: string; amountCents: number }> = {
  essencial: { name: 'Essencial', amountCents: 4990 },
  profissional: { name: 'Profissional', amountCents: 8990 },
  premium: { name: 'Premium', amountCents: 14990 },
}

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

export function adminClient() {
  return createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    { auth: { persistSession: false } },
  )
}

/** Usuário autenticado a partir do Authorization: Bearer <jwt> da requisição. */
export async function requireUser(req: Request) {
  const authHeader = req.headers.get('Authorization') ?? ''
  if (!authHeader.startsWith('Bearer ')) return null
  const client = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } },
  )
  const { data, error } = await client.auth.getUser()
  if (error || !data.user) return null
  return data.user
}

export async function mpFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = Deno.env.get('MP_ACCESS_TOKEN')
  if (!token) throw new Error('MP_ACCESS_TOKEN não configurado nos secrets da função')
  return fetch(`https://api.mercadopago.com${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  })
}

/** URL pública do site (back_url do checkout). Configurável por secret/env. */
export function siteUrl(): string {
  return (Deno.env.get('SITE_URL') ?? 'https://pratolink.marketingcore.com.br').replace(/\/$/, '')
}
