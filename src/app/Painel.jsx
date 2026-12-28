import { useCallback, useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { supabase, PLANS, slugify, brl, publicMenuUrl } from '../lib/supabase.js'
import { Shell, guardBackend } from './Shell.jsx'
import { PENDING_KEY, traduzErro } from './AuthPages.jsx'

const STATUS_LABEL = {
  pending: 'Aguardando pagamento',
  authorized: 'Ativa',
  paused: 'Pausada',
  cancelled: 'Cancelada',
  failed: 'Falhou',
  expired: 'Expirada',
}

function PainelInner() {
  const [carregando, setCarregando] = useState(true)
  const [user, setUser] = useState(null)
  const [restaurant, setRestaurant] = useState(null)
  const [categories, setCategories] = useState([])
  const [items, setItems] = useState([])
  const [subscription, setSubscription] = useState(null)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')

  const carregar = useCallback(async (uid) => {
    let { data: rests } = await supabase
      .from('restaurants').select('*').eq('owner_id', uid)
      .order('created_at', { ascending: true }).limit(1)
    let rest = rests?.[0] ?? null

    // Primeiro acesso: cria a loja guardada no cadastro.
    if (!rest) {
      const pending = JSON.parse(localStorage.getItem(PENDING_KEY) ?? 'null')
      if (pending?.name && pending?.slug) {
        const { data, error } = await supabase.from('restaurants')
          .insert({ owner_id: uid, name: pending.name, slug: pending.slug })
          .select('*').single()
        if (!error) { rest = data; localStorage.removeItem(PENDING_KEY) }
        else setErro('Não foi possível criar sua loja com o link escolhido: ' + traduzErro(error))
      }
    }
    setRestaurant(rest)
    if (!rest) return

    const [cats, its, subs] = await Promise.all([
      supabase.from('categories').select('*').eq('restaurant_id', rest.id)
        .order('sort_order').order('created_at'),
      supabase.from('menu_items').select('*').eq('restaurant_id', rest.id)
        .order('sort_order').order('created_at'),
      supabase.from('subscriptions').select('*').eq('restaurant_id', rest.id)
        .order('created_at', { ascending: false }).limit(1),
    ])
    setCategories(cats.data ?? [])
    setItems(its.data ?? [])
    setSubscription(subs.data?.[0] ?? null)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const u = data.session?.user ?? null
      setUser(u)
      if (u) await carregar(u.id)
      setCarregando(false)
    })
  }, [carregar])

  if (carregando) return <Shell><p className="lead-sm">Carregando seu painel…</p></Shell>

  if (!user) {
    return (
      <Shell>
        <div className="app-card app-narrow">
          <p className="eyebrow">Painel</p>
          <h1 className="app-h1">Entre para ver seu painel</h1>
          <p className="lead-sm">Seu cardápio, seu QR Code e sua assinatura ficam aqui.</p>
          <p style={{ marginTop: 24 }}>
            <a className="btn btn-red" href="/entrar">Entrar</a>{' '}
            <a className="btn btn-ghost" href="/criar-conta">Criar conta</a>
          </p>
        </div>
      </Shell>
    )
  }

  if (!restaurant) {
    return (
      <Shell>
        <CriarLoja user={user} erro={erro} onCriada={() => carregar(user.id)} />
      </Shell>
    )
  }

  const recarregar = () => carregar(user.id)

  return (
    <Shell>
      <div className="painel-head">
        <div>
          <p className="eyebrow">Painel da loja</p>
          <h1 className="app-h1">{restaurant.name}</h1>
          <p className="lead-sm">
            Cardápio público: <a href={`/r/${restaurant.slug}`} target="_blank" rel="noreferrer">
              pratolink.marketingcore.com.br/r/{restaurant.slug}</a>
          </p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={async () => {
          await supabase.auth.signOut(); window.location.href = '/'
        }}>Sair</button>
      </div>

      {erro && <p className="form-erro" role="alert">{erro}</p>}
      {aviso && <p className="form-ok" role="status">{aviso}</p>}

      <Assinatura restaurant={restaurant} subscription={subscription}
        onErro={setErro} onAviso={setAviso} recarregar={recarregar} />
      <QrDaLoja restaurant={restaurant} />
      <LojaForm restaurant={restaurant} onErro={setErro} onAviso={setAviso} recarregar={recarregar} />
      <Cardapio restaurant={restaurant} categories={categories} items={items}
        onErro={setErro} recarregar={recarregar} />
    </Shell>
  )
}

function CriarLoja({ user, erro, onCriada }) {
  const [nome, setNome] = useState('')
  const [slug, setSlug] = useState('')
  const [erroLocal, setErroLocal] = useState('')
  async function enviar(e) {
    e.preventDefault(); setErroLocal('')
    const { error } = await supabase.from('restaurants')
      .insert({ owner_id: user.id, name: nome.trim(), slug: slugify(slug || nome) })
    if (error) setErroLocal(traduzErro(error))
    else onCriada()
  }
  return (
    <form className="form app-narrow" onSubmit={enviar}>
      <p className="eyebrow">Primeiro passo</p>
      <h1 className="app-h1">Crie sua loja</h1>
      <label>Nome da loja<input required value={nome} placeholder="Ex.: Brasa Alta"
        onChange={(e) => { setNome(e.target.value); setSlug(slugify(e.target.value)) }} /></label>
      <label>Link da loja<input required value={slug} onChange={(e) => setSlug(slugify(e.target.value))} /></label>
      <p className="slug-preview">Seu cardápio: <strong>pratolink.marketingcore.com.br/r/{slug || 'sua-loja'}</strong></p>
      {(erroLocal || erro) && <p className="form-erro" role="alert">{erroLocal || erro}</p>}
      <button className="btn btn-red btn-lg" type="submit">Criar loja e montar cardápio</button>
      <p className="fine">Você tem 15 dias grátis sem cartão, tudo liberado, sem cobrança nesse período.</p>
    </form>
  )
}

function Assinatura({ restaurant, subscription, onErro, onAviso, recarregar }) {
  const [plano, setPlano] = useState('essencial')
  const [ciclo, setCiclo] = useState('mensal')
  const [ocupado, setOcupado] = useState(false)
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(false)
  const trialAte = new Date(restaurant.trial_ends_at)
  const emTrial = trialAte > new Date()
  const ativa = subscription?.status === 'authorized'

  async function assinar() {
    setOcupado(true); onErro('')
    const { data, error } = await supabase.functions.invoke('mp-create-subscription', {
      body: { restaurant_id: restaurant.id, plan: plano, billing_cycle: ciclo },
    })
    setOcupado(false)
    if (error || !data?.init_point) {
      onErro(data?.error ?? 'Não foi possível abrir o checkout do Mercado Pago agora.')
      return
    }
    window.location.href = data.init_point // checkout hospedado do Mercado Pago
  }

  async function cancelar() {
    setOcupado(true); onErro('')
    const { data, error } = await supabase.functions.invoke('mp-cancel-subscription', {
      body: { restaurant_id: restaurant.id },
    })
    setOcupado(false); setConfirmandoCancelamento(false)
    if (error || !data?.ok) {
      onErro(data?.error ?? 'Não foi possível cancelar agora. Tente novamente.')
      return
    }
    onAviso('Assinatura cancelada. Seu cardápio continua no ar até o fim do período já pago (ou do teste, se ainda estiver nele).')
    recarregar()
  }

  return (
    <section className="app-card">
      <h2 className="app-h2">Assinatura</h2>
      {emTrial && !ativa && (
        <p className="lead-sm">Você está no teste grátis de 15 dias sem cartão, até{' '}
          <strong>{trialAte.toLocaleDateString('pt-BR')}</strong>. Assine para o cardápio
          continuar no ar depois disso.</p>
      )}
      {subscription ? (
        <p className="lead-sm">
          Plano <strong>{PLANS.find((p) => p.id === subscription.plan)?.nome ?? subscription.plan}</strong>{' '}
          · {brl(subscription.amount_cents)}/mês · status:{' '}
          <strong>{STATUS_LABEL[subscription.status] ?? subscription.status}</strong>
          {subscription.next_payment_date && ativa && (
            <> · próxima cobrança em {new Date(subscription.next_payment_date).toLocaleDateString('pt-BR')}</>
          )}
          {subscription.current_period_end && subscription.status === 'cancelled' && (
            <> · no ar até {new Date(subscription.current_period_end).toLocaleDateString('pt-BR')}</>
          )}
        </p>
      ) : (
        <p className="lead-sm">Nenhuma assinatura ainda.</p>
      )}

      {!ativa && (
        <div className="assinatura-planos">
          <div className="ciclo-toggle" role="group" aria-label="Ciclo de cobrança">
            <button type="button" className={ciclo === 'mensal' ? 'on' : ''} onClick={() => setCiclo('mensal')}>Mensal</button>
            <button type="button" className={ciclo === 'anual' ? 'on' : ''} onClick={() => setCiclo('anual')}>Anual 12x (Essencial R$ 39,90/mês)</button>
          </div>
          {PLANS.map((p) => (
            <label key={p.id} className={`plano-opcao${plano === p.id ? ' on' : ''}`}>
              <input type="radio" name="plano" value={p.id} checked={plano === p.id}
                onChange={() => setPlano(p.id)} />
              <strong>{p.nome}</strong>
              <span>{(ciclo === 'anual' ? (p.precoAnualMes ?? p.precoMes) : (p.id === 'essencial' ? 29.90 : p.precoMes)).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}/mês{ciclo === 'mensal' && p.id === 'essencial' ? ' no 1º mês, depois R$ 49,90/mês' : ciclo === 'anual' ? ' em 12x' : ''}</span>
            </label>
          ))}
          <button className="btn btn-red" onClick={assinar} disabled={ocupado}>
            {ocupado ? 'Abrindo checkout…' : 'Assinar pelo Mercado Pago'}
          </button>
          <p className="fine">O pagamento é feito no checkout do Mercado Pago. Nenhum dado de cartão passa pelo PratoLink. Sem comissão por pedido; cancele em 2 cliques aqui no painel.</p>
        </div>
      )}

      {(ativa || subscription?.status === 'pending') && (
        confirmandoCancelamento ? (
          <p style={{ marginTop: 16 }}>
            Tem certeza? Não haverá novas cobranças.{' '}
            <button className="btn btn-red btn-sm" onClick={cancelar} disabled={ocupado}>
              {ocupado ? 'Cancelando…' : 'Sim, cancelar assinatura'}
            </button>{' '}
            <button className="btn btn-ghost btn-sm" onClick={() => setConfirmandoCancelamento(false)}>
              Voltar
            </button>
          </p>
        ) : (
          <p style={{ marginTop: 16 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setConfirmandoCancelamento(true)}>
              Cancelar assinatura
            </button>
          </p>
        )
      )}
    </section>
  )
}

function QrDaLoja({ restaurant }) {
  const [dataUrl, setDataUrl] = useState('')
  const url = publicMenuUrl(restaurant.slug)
  useEffect(() => {
    QRCode.toDataURL(url, { width: 512, margin: 2 }).then(setDataUrl).catch(() => {})
  }, [url])
  return (
    <section className="app-card qr-card">
      <div>
        <h2 className="app-h2">QR Code da loja</h2>
        <p className="lead-sm">Imprima para a mesa e o balcão. Ele aponta para <strong>{url}</strong>.</p>
        {dataUrl && <a className="btn btn-ghost btn-sm" href={dataUrl} download={`qr-${restaurant.slug}.png`}>Baixar QR em PNG</a>}
      </div>
      {dataUrl && <img className="qr-img" src={dataUrl} alt={`QR Code do cardápio de ${restaurant.name}`} width="180" height="180" />}
    </section>
  )
}

function LojaForm({ restaurant, onErro, onAviso, recarregar }) {
  async function enviar(e) {
    e.preventDefault(); onErro('')
    const f = new FormData(e.target)
    const { error } = await supabase.from('restaurants').update({
      name: f.get('nome').trim(),
      description: f.get('descricao') || null,
      whatsapp: f.get('whatsapp') || null,
      is_active: f.get('ativa') === 'on',
    }).eq('id', restaurant.id)
    if (error) onErro(traduzErro(error))
    else { onAviso('Dados da loja salvos.'); recarregar() }
  }
  return (
    <section className="app-card">
      <h2 className="app-h2">Dados da loja</h2>
      <form className="form form-flat" onSubmit={enviar}>
        <label>Nome da loja<input name="nome" required defaultValue={restaurant.name} /></label>
        <label>Descrição curta<input name="descricao" maxLength={300} defaultValue={restaurant.description ?? ''} placeholder="Ex.: Hamburgueria artesanal no centro" /></label>
        <label>WhatsApp para pedidos<input name="whatsapp" type="tel" defaultValue={restaurant.whatsapp ?? ''} placeholder="(31) 90000-0000" /></label>
        <label className="check"><input name="ativa" type="checkbox" defaultChecked={restaurant.is_active} /> Cardápio visível para o público</label>
        <button className="btn btn-red" type="submit">Salvar dados</button>
      </form>
    </section>
  )
}

function Cardapio({ restaurant, categories, items, onErro, recarregar }) {
  const [novaCategoria, setNovaCategoria] = useState('')
  const [editando, setEditando] = useState(null) // item ou 'novo'

  async function criarCategoria(e) {
    e.preventDefault()
    const { error } = await supabase.from('categories').insert({
      restaurant_id: restaurant.id, name: novaCategoria.trim(), sort_order: categories.length,
    })
    if (error) onErro(traduzErro(error))
    else { setNovaCategoria(''); recarregar() }
  }

  async function excluirCategoria(cat) {
    if (!window.confirm(`Excluir a categoria "${cat.name}"? Os itens dela ficam sem categoria.`)) return
    const { error } = await supabase.from('categories').delete().eq('id', cat.id)
    if (error) onErro(traduzErro(error)); else recarregar()
  }

  async function excluirItem(item) {
    if (!window.confirm(`Excluir "${item.name}" do cardápio?`)) return
    const { error } = await supabase.from('menu_items').delete().eq('id', item.id)
    if (error) onErro(traduzErro(error)); else recarregar()
  }

  async function alternarDisponivel(item) {
    const { error } = await supabase.from('menu_items')
      .update({ is_available: !item.is_available }).eq('id', item.id)
    if (error) onErro(traduzErro(error)); else recarregar()
  }

  const semCategoria = items.filter((i) => !i.category_id)

  const listaItens = (lista) => lista.map((item) => (
    <li key={item.id} className="painel-item">
      {item.image_url
        ? <img src={item.image_url} alt="" width="56" height="56" />
        : <div className="demo-thumb painel-thumb" aria-hidden="true">{item.name.charAt(0)}</div>}
      <div className="painel-item-info">
        <strong>{item.name}</strong>
        <span>{brl(item.price_cents)}{item.is_available ? '' : ' · oculto do público'}</span>
      </div>
      <div className="painel-item-acoes">
        <button className="btn btn-ghost btn-sm" onClick={() => alternarDisponivel(item)}>
          {item.is_available ? 'Ocultar' : 'Mostrar'}
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => setEditando(item)}>Editar</button>
        <button className="btn btn-ghost btn-sm" onClick={() => excluirItem(item)}>Excluir</button>
      </div>
    </li>
  ))

  return (
    <section className="app-card">
      <h2 className="app-h2">Cardápio</h2>

      <form className="inline-form" onSubmit={criarCategoria}>
        <input required value={novaCategoria} placeholder="Nova categoria (ex.: Lanches)"
          onChange={(e) => setNovaCategoria(e.target.value)} aria-label="Nome da nova categoria" />
        <button className="btn btn-ghost btn-sm" type="submit">Adicionar categoria</button>
      </form>

      {categories.length === 0 && items.length === 0 && (
        <p className="lead-sm">Seu cardápio está vazio. Crie uma categoria e adicione o primeiro item.</p>
      )}

      {categories.map((cat) => (
        <div key={cat.id} className="painel-categoria">
          <h3>{cat.name}{' '}
            <button className="link-btn" onClick={() => excluirCategoria(cat)}>excluir categoria</button>
          </h3>
          <ul className="painel-itens">{listaItens(items.filter((i) => i.category_id === cat.id))}</ul>
        </div>
      ))}
      {semCategoria.length > 0 && (
        <div className="painel-categoria">
          <h3>Sem categoria</h3>
          <ul className="painel-itens">{listaItens(semCategoria)}</ul>
        </div>
      )}

      {editando ? (
        <ItemForm restaurant={restaurant} categories={categories}
          item={editando === 'novo' ? null : editando}
          onErro={onErro}
          onFechar={() => setEditando(null)}
          onSalvo={() => { setEditando(null); recarregar() }} />
      ) : (
        <button className="btn btn-red" onClick={() => setEditando('novo')}>Adicionar item</button>
      )}
    </section>
  )
}

function ItemForm({ restaurant, categories, item, onErro, onFechar, onSalvo }) {
  const [imagemUrl, setImagemUrl] = useState(item?.image_url ?? '')
  const [enviandoImagem, setEnviandoImagem] = useState(false)
  const fileRef = useRef(null)

  async function enviarImagem(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setEnviandoImagem(true)
    const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg'
    const path = `${restaurant.id}/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from('menu-images').upload(path, file)
    setEnviandoImagem(false)
    if (error) { onErro('Não foi possível enviar a imagem: ' + error.message); return }
    const { data } = supabase.storage.from('menu-images').getPublicUrl(path)
    setImagemUrl(data.publicUrl)
  }

  async function enviar(e) {
    e.preventDefault(); onErro('')
    const f = new FormData(e.target)
    const preco = Number(String(f.get('preco')).replace(/\./g, '').replace(',', '.'))
    if (!Number.isFinite(preco) || preco < 0) { onErro('Informe um preço válido, ex.: 29,90'); return }
    const payload = {
      restaurant_id: restaurant.id,
      category_id: f.get('categoria') || null,
      name: f.get('nome').trim(),
      description: f.get('descricao') || null,
      price_cents: Math.round(preco * 100),
      image_url: imagemUrl || null,
      is_available: f.get('disponivel') === 'on',
      is_featured: f.get('destaque') === 'on',
    }
    const { error } = item
      ? await supabase.from('menu_items').update(payload).eq('id', item.id)
      : await supabase.from('menu_items').insert(payload)
    if (error) onErro(traduzErro(error)); else onSalvo()
  }

  return (
    <form className="form form-flat item-form" onSubmit={enviar}>
      <h3>{item ? 'Editar item' : 'Novo item'}</h3>
      <label>Nome<input name="nome" required defaultValue={item?.name ?? ''} placeholder="Ex.: Smash duplo" /></label>
      <label>Descrição<input name="descricao" maxLength={300} defaultValue={item?.description ?? ''} placeholder="Ingredientes e detalhes" /></label>
      <label>Preço (R$)<input name="preco" required inputMode="decimal"
        defaultValue={item ? (item.price_cents / 100).toFixed(2).replace('.', ',') : ''} placeholder="29,90" /></label>
      <label>Categoria
        <select name="categoria" defaultValue={item?.category_id ?? ''}>
          <option value="">Sem categoria</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label>Foto do item
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={enviarImagem} />
      </label>
      {enviandoImagem && <p className="fine">Enviando imagem…</p>}
      {imagemUrl && <img className="item-preview" src={imagemUrl} alt="Foto do item" width="120" height="120" />}
      <label className="check"><input name="disponivel" type="checkbox" defaultChecked={item?.is_available ?? true} /> Visível no cardápio público</label>
      <label className="check"><input name="destaque" type="checkbox" defaultChecked={item?.is_featured ?? false} /> Destaque da casa</label>
      <p>
        <button className="btn btn-red" type="submit">{item ? 'Salvar item' : 'Adicionar ao cardápio'}</button>{' '}
        <button className="btn btn-ghost" type="button" onClick={onFechar}>Cancelar</button>
      </p>
    </form>
  )
}

export const Painel = guardBackend(PainelInner, 'Painel em implantação')
