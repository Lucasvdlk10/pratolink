// mp-create-subscription — cria assinatura (preapproval sem plano, status pending)
// no Mercado Pago e devolve o init_point (checkout hospedado) para o painel redirecionar.
// O cartão é digitado NO Mercado Pago; nada de cartão passa por aqui.
// Auth: JWT do usuário (verify_jwt ligado). Secrets: MP_ACCESS_TOKEN, SITE_URL (opcional).
import { PLANS, adminClient, corsHeaders, json, mpFetch, requireUser, siteUrl } from '../_shared/common.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)

  const user = await requireUser(req)
  if (!user?.email) return json({ error: 'Faça login para assinar.' }, 401)

  let body: { restaurant_id?: string; plan?: string }
  try { body = await req.json() } catch { return json({ error: 'JSON inválido' }, 400) }
  const plan = PLANS[body.plan ?? '']
  if (!plan || !body.restaurant_id) {
    return json({ error: 'Informe restaurant_id e um plano válido (essencial, profissional ou premium).' }, 400)
  }

  const db = adminClient()
  const { data: restaurant } = await db
    .from('restaurants').select('id, owner_id, name')
    .eq('id', body.restaurant_id).maybeSingle()
  if (!restaurant || restaurant.owner_id !== user.id) {
    return json({ error: 'Restaurante não encontrado para esta conta.' }, 404)
  }

  // Já tem assinatura ativa? Não cria outra.
  const { data: authorized } = await db
    .from('subscriptions').select('id, plan, status')
    .eq('restaurant_id', restaurant.id).eq('status', 'authorized').maybeSingle()
  if (authorized) {
    return json({ error: 'Este restaurante já tem uma assinatura ativa. Cancele a atual antes de assinar outro plano.', subscription: authorized }, 409)
  }

  // Idempotência: reaproveita checkout pendente do mesmo plano (clique duplo / voltar e tentar de novo).
  const { data: pending } = await db
    .from('subscriptions').select('id, mp_init_point')
    .eq('restaurant_id', restaurant.id).eq('status', 'pending').eq('plan', body.plan)
    .not('mp_init_point', 'is', null)
    .order('created_at', { ascending: false }).limit(1).maybeSingle()
  if (pending?.mp_init_point) {
    return json({ subscription_id: pending.id, init_point: pending.mp_init_point, reused: true })
  }

  // Checkouts pendentes de outro plano são aposentados: só um caminho de
  // pagamento aberto por vez (evita duas assinaturas autorizadas).
  await db.from('subscriptions')
    .update({ status: 'expired' })
    .eq('restaurant_id', restaurant.id).eq('status', 'pending')

  const externalReference = crypto.randomUUID()
  const { data: subscription, error: insertError } = await db
    .from('subscriptions')
    .insert({
      restaurant_id: restaurant.id,
      owner_id: user.id,
      plan: body.plan,
      amount_cents: plan.amountCents,
      status: 'pending',
      external_reference: externalReference,
    })
    .select('id').single()
  if (insertError || !subscription) return json({ error: 'Não foi possível registrar a assinatura.' }, 500)

  const mpRes = await mpFetch('/preapproval', {
    method: 'POST',
    body: JSON.stringify({
      reason: `PratoLink ${plan.name} — ${restaurant.name}`.slice(0, 60),
      external_reference: externalReference,
      payer_email: user.email,
      back_url: `${siteUrl()}/painel?assinatura=retorno`,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: plan.amountCents / 100,
        currency_id: 'BRL',
      },
      status: 'pending',
    }),
  })
  const mp = await mpRes.json().catch(() => ({}))

  if (!mpRes.ok || !mp.init_point) {
    await db.from('subscriptions').update({ status: 'failed' }).eq('id', subscription.id)
    console.error('Mercado Pago recusou o preapproval', mpRes.status, mp?.message ?? mp)
    return json({ error: 'O Mercado Pago não liberou o checkout agora. Tente novamente em instantes.' }, 502)
  }

  await db.from('subscriptions')
    .update({ mp_preapproval_id: mp.id, mp_init_point: mp.init_point })
    .eq('id', subscription.id)

  return json({ subscription_id: subscription.id, init_point: mp.init_point })
})
