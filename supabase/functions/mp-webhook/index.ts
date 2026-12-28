// mp-webhook — recebe notificações do Mercado Pago (Assinaturas + pagamentos).
// Segurança: valida x-signature (HMAC-SHA256 com MP_WEBHOOK_SECRET) ANTES de qualquer efeito.
// Idempotência: webhook_events.event_key único; reentrega já processada responde 200 sem repetir.
// O corpo da notificação é só um aviso: o estado real é buscado na API do MP.
// verify_jwt = false (quem chama é o Mercado Pago, sem JWT do Supabase).
// Secrets: MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET.
import { adminClient, json, mpFetch } from '../_shared/common.ts'

function hex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

async function validSignature(req: Request, dataId: string): Promise<boolean> {
  const secret = Deno.env.get('MP_WEBHOOK_SECRET')
  if (!secret) throw new Error('MP_WEBHOOK_SECRET não configurado nos secrets da função')
  const signature = req.headers.get('x-signature') ?? ''
  const requestId = req.headers.get('x-request-id') ?? ''
  const parts = Object.fromEntries(
    signature.split(',').map((p) => {
      const [k, ...rest] = p.split('=')
      return [k.trim(), rest.join('=').trim()]
    }),
  )
  if (!parts.ts || !parts.v1) return false
  // Manifesto oficial do MP: pares ausentes são omitidos.
  let manifest = ''
  if (dataId) manifest += `id:${dataId.toLowerCase()};`
  if (requestId) manifest += `request-id:${requestId};`
  manifest += `ts:${parts.ts};`
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  )
  const expected = hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(manifest)))
  return timingSafeEqual(expected, parts.v1.toLowerCase())
}

const MP_STATUS: Record<string, string> = {
  pending: 'pending',
  authorized: 'authorized',
  paused: 'paused',
  cancelled: 'cancelled',
}

async function syncPreapproval(db: ReturnType<typeof adminClient>, preapprovalId: string) {
  const res = await mpFetch(`/preapproval/${preapprovalId}`)
  if (!res.ok) throw new Error(`GET /preapproval/${preapprovalId} -> ${res.status}`)
  const mp = await res.json()
  const status = MP_STATUS[mp.status] ?? 'pending'
  const patch: Record<string, unknown> = {
    status,
    mp_preapproval_id: mp.id,
    mp_payer_id: mp.payer_id != null ? String(mp.payer_id) : null,
    next_payment_date: mp.next_payment_date ?? null,
    // Período vigente: até a próxima cobrança (quando autorizada).
    current_period_end: status === 'authorized' ? (mp.next_payment_date ?? null) : undefined,
    cancelled_at: status === 'cancelled' ? new Date().toISOString() : undefined,
  }
  Object.keys(patch).forEach((k) => patch[k] === undefined && delete patch[k])

  let { data: updated } = await db.from('subscriptions')
    .update(patch).eq('mp_preapproval_id', mp.id).select('id')
  if (!updated?.length && mp.external_reference) {
    ;({ data: updated } = await db.from('subscriptions')
      .update(patch).eq('external_reference', mp.external_reference).select('id'))
  }
  if (!updated?.length) console.warn('preapproval sem assinatura local', mp.id, mp.external_reference)
}

async function syncAuthorizedPayment(db: ReturnType<typeof adminClient>, authorizedPaymentId: string) {
  const res = await mpFetch(`/authorized_payments/${authorizedPaymentId}`)
  if (!res.ok) throw new Error(`GET /authorized_payments/${authorizedPaymentId} -> ${res.status}`)
  const mp = await res.json()

  let subscriptionId: string | null = null
  let restaurantId: string | null = null
  if (mp.preapproval_id) {
    const { data: sub } = await db.from('subscriptions')
      .select('id, restaurant_id').eq('mp_preapproval_id', mp.preapproval_id).maybeSingle()
    subscriptionId = sub?.id ?? null
    restaurantId = sub?.restaurant_id ?? null
  }

  const amount = mp.transaction_amount ?? mp.payment?.transaction_amount
  await db.from('payments').upsert({
    subscription_id: subscriptionId,
    restaurant_id: restaurantId,
    mp_authorized_payment_id: String(mp.id),
    mp_payment_id: mp.payment?.id != null ? String(mp.payment.id) : null,
    status: mp.payment?.status ?? mp.status ?? null,
    amount_cents: amount != null ? Math.round(Number(amount) * 100) : null,
    paid_at: mp.payment?.status === 'approved' ? (mp.last_modified ?? new Date().toISOString()) : null,
    raw: mp,
  }, { onConflict: 'mp_authorized_payment_id' })

  // Pagamento aprovado renova o período e confirma a assinatura como autorizada.
  if (subscriptionId && (mp.payment?.status === 'approved' || mp.status === 'processed')) {
    await syncPreapproval(db, mp.preapproval_id)
  }
}

async function syncPayment(db: ReturnType<typeof adminClient>, paymentId: string) {
  const res = await mpFetch(`/v1/payments/${paymentId}`)
  if (!res.ok) throw new Error(`GET /v1/payments/${paymentId} -> ${res.status}`)
  const mp = await res.json()

  let subscriptionId: string | null = null
  let restaurantId: string | null = null
  if (mp.external_reference) {
    const { data: sub } = await db.from('subscriptions')
      .select('id, restaurant_id').eq('external_reference', mp.external_reference).maybeSingle()
    subscriptionId = sub?.id ?? null
    restaurantId = sub?.restaurant_id ?? null
  }

  await db.from('payments').upsert({
    subscription_id: subscriptionId,
    restaurant_id: restaurantId,
    mp_payment_id: String(mp.id),
    status: mp.status ?? null,
    amount_cents: mp.transaction_amount != null ? Math.round(Number(mp.transaction_amount) * 100) : null,
    paid_at: mp.date_approved ?? null,
    raw: mp,
  }, { onConflict: 'mp_payment_id' })
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'Método não permitido' }, 405)

  const url = new URL(req.url)
  const rawBody = await req.text()
  let body: Record<string, any> = {}
  try { body = JSON.parse(rawBody || '{}') } catch { /* corpo vazio/inválido: usa query */ }

  const topic: string = body.type ?? body.topic ?? url.searchParams.get('type') ?? url.searchParams.get('topic') ?? ''
  const dataId: string = String(body.data?.id ?? url.searchParams.get('data.id') ?? url.searchParams.get('id') ?? '')
  const action: string = body.action ?? ''

  let signatureOk: boolean
  try {
    signatureOk = await validSignature(req, dataId)
  } catch (e) {
    console.error(String(e))
    return json({ error: 'Webhook não configurado' }, 500)
  }
  if (!signatureOk) return json({ error: 'Assinatura inválida' }, 401)
  if (!topic || !dataId) return json({ ok: true, ignored: 'sem topic/data.id' })

  const db = adminClient()
  // Chave de idempotência: id da notificação do MP; sem ele, topic+recurso+ação+request.
  const eventKey = body.id != null
    ? `mp:${body.id}`
    : `mp:${topic}:${dataId}:${action}:${req.headers.get('x-request-id') ?? ''}`

  const { data: inserted, error: insertError } = await db.from('webhook_events')
    .insert({
      event_key: eventKey, topic, resource_id: dataId, action,
      request_id: req.headers.get('x-request-id'), payload: body,
    })
    .select('id').maybeSingle()

  let eventId = inserted?.id as string | undefined
  if (insertError) {
    // Provável duplicado: só reprocessa se a tentativa anterior falhou.
    const { data: existing } = await db.from('webhook_events')
      .select('id, status').eq('provider', 'mercadopago').eq('event_key', eventKey).maybeSingle()
    if (!existing) {
      console.error('webhook_events insert', insertError.message)
      return json({ error: 'Erro interno' }, 500)
    }
    if (existing.status === 'processed' || existing.status === 'ignored') {
      return json({ ok: true, duplicated: true })
    }
    eventId = existing.id
  }

  try {
    if (topic === 'subscription_preapproval') await syncPreapproval(db, dataId)
    else if (topic === 'subscription_authorized_payment') await syncAuthorizedPayment(db, dataId)
    else if (topic === 'payment') await syncPayment(db, dataId)
    else {
      await db.from('webhook_events')
        .update({ status: 'ignored', processed_at: new Date().toISOString() }).eq('id', eventId)
      return json({ ok: true, ignored: topic })
    }
  } catch (e) {
    await db.from('webhook_events')
      .update({ status: 'failed', error: String(e).slice(0, 500) }).eq('id', eventId)
    console.error('mp-webhook processamento', String(e))
    return json({ error: 'Falha ao processar; reentregar' }, 500) // MP reentrega
  }

  await db.from('webhook_events')
    .update({ status: 'processed', processed_at: new Date().toISOString(), error: null })
    .eq('id', eventId)
  return json({ ok: true })
})
