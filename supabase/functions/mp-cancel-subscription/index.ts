// mp-cancel-subscription — cancela a assinatura do restaurante no Mercado Pago
// (PUT /preapproval/{id} status=cancelled) e espelha o status no banco.
// O painel pede confirmação em 2 cliques antes de chamar isto.
// Auth: JWT do usuário. Secrets: MP_ACCESS_TOKEN.
import { adminClient, corsHeaders, json, mpFetch, requireUser } from '../_shared/common.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)

  const user = await requireUser(req)
  if (!user) return json({ error: 'Faça login para cancelar.' }, 401)

  let body: { restaurant_id?: string }
  try { body = await req.json() } catch { return json({ error: 'JSON inválido' }, 400) }
  if (!body.restaurant_id) return json({ error: 'Informe restaurant_id.' }, 400)

  const db = adminClient()
  const { data: restaurant } = await db
    .from('restaurants').select('id, owner_id')
    .eq('id', body.restaurant_id).maybeSingle()
  if (!restaurant || restaurant.owner_id !== user.id) {
    return json({ error: 'Restaurante não encontrado para esta conta.' }, 404)
  }

  const { data: subscription } = await db
    .from('subscriptions').select('id, mp_preapproval_id, status, current_period_end')
    .eq('restaurant_id', restaurant.id)
    .in('status', ['authorized', 'pending', 'paused'])
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (!subscription) return json({ error: 'Não há assinatura ativa ou pendente para cancelar.' }, 404)

  if (subscription.mp_preapproval_id) {
    const mpRes = await mpFetch(`/preapproval/${subscription.mp_preapproval_id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: 'cancelled' }),
    })
    if (!mpRes.ok) {
      const mp = await mpRes.json().catch(() => ({}))
      console.error('Mercado Pago recusou o cancelamento', mpRes.status, mp?.message ?? mp)
      return json({ error: 'O Mercado Pago não confirmou o cancelamento agora. Tente novamente em instantes.' }, 502)
    }
  }

  // current_period_end é mantido: o cardápio público continua até o fim do período já pago
  // somente se o status voltar a 'authorized' via webhook — cancelado, sai do ar ao fim do trial/período
  // conforme a policy restaurant_is_public (status precisa ser 'authorized').
  await db.from('subscriptions')
    .update({ status: 'cancelled', cancelled_at: new Date().toISOString() })
    .eq('id', subscription.id)

  return json({ ok: true, subscription_id: subscription.id, status: 'cancelled' })
})
