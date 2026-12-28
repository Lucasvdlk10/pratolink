import { useEffect, useState } from 'react'
import { supabase, backendReady, brl } from '../lib/supabase.js'
import { Brand } from './Shell.jsx'

// Cardápio público /r/:slug — leitura anônima; a RLS só libera restaurante
// ativo com trial vigente ou assinatura válida.
export function PublicMenu({ slug }) {
  const [estado, setEstado] = useState('carregando')
  const [restaurant, setRestaurant] = useState(null)
  const [categories, setCategories] = useState([])
  const [items, setItems] = useState([])
  const [catAtiva, setCatAtiva] = useState(null)

  useEffect(() => {
    if (!backendReady) { setEstado('implantacao'); return }
    ;(async () => {
      const { data: rest } = await supabase
        .from('restaurants')
        .select('id, name, slug, description, whatsapp, logo_url, cover_url')
        .eq('slug', slug).maybeSingle()
      if (!rest) { setEstado('nao-encontrado'); return }
      const [cats, its] = await Promise.all([
        supabase.from('categories').select('id, name, sort_order')
          .eq('restaurant_id', rest.id).eq('is_active', true).order('sort_order'),
        supabase.from('menu_items').select('*')
          .eq('restaurant_id', rest.id).eq('is_available', true).order('sort_order'),
      ])
      setRestaurant(rest)
      setCategories(cats.data ?? [])
      setItems(its.data ?? [])
      setCatAtiva(cats.data?.[0]?.id ?? null)
      document.title = `${rest.name} — Cardápio`
      setEstado('ok')
    })()
  }, [slug])

  if (estado === 'carregando') {
    return <main className="container app-main"><p className="lead-sm">Carregando cardápio…</p></main>
  }
  if (estado === 'implantacao') {
    return (
      <main className="container app-main">
        <div className="app-card app-narrow">
          <p className="eyebrow">Em implantação</p>
          <h1 className="app-h1">Este cardápio ainda não está no ar</h1>
          <p className="lead-sm">Estamos ligando o sistema de cardápios do PratoLink. Volte em breve.</p>
          <p style={{ marginTop: 24 }}><a className="btn btn-ghost" href="/">Conhecer o PratoLink</a></p>
        </div>
      </main>
    )
  }
  if (estado === 'nao-encontrado') {
    return (
      <main className="container app-main">
        <div className="app-card app-narrow">
          <p className="eyebrow">Cardápio</p>
          <h1 className="app-h1">Loja não encontrada</h1>
          <p className="lead-sm">
            Este link não corresponde a uma loja ativa no momento. Confira o endereço
            ou peça o link certo para a loja.
          </p>
          <p style={{ marginTop: 24 }}><a className="btn btn-ghost" href="/">Conhecer o PratoLink</a></p>
        </div>
      </main>
    )
  }

  const itensDaCategoria = (id) => items.filter((i) => i.category_id === id)
  const semCategoria = items.filter((i) => !i.category_id)
  const whatsappDigits = (restaurant.whatsapp ?? '').replace(/\D/g, '')

  const renderItens = (lista) => lista.map((item) => (
    <article className="demo-item" key={item.id}>
      {item.image_url
        ? <img src={item.image_url} alt={item.name} loading="lazy" />
        : <div className="demo-thumb" aria-hidden="true">{item.name.charAt(0)}</div>}
      <div className="demo-info">
        <h3>{item.name}{item.is_featured && <span className="tag">destaque</span>}</h3>
        {item.description && <p>{item.description}</p>}
      </div>
      <div className="demo-buy"><strong>{brl(item.price_cents)}</strong></div>
    </article>
  ))

  return (
    <>
      <header className="nav">
        <div className="container nav-in">
          <Brand />
          {whatsappDigits && (
            <a className="btn btn-red btn-sm" target="_blank" rel="noreferrer"
              href={`https://wa.me/${whatsappDigits.startsWith('55') ? whatsappDigits : '55' + whatsappDigits}`}>
              Pedir no WhatsApp
            </a>
          )}
        </div>
      </header>
      <main className="container app-main">
        {restaurant.cover_url && <img className="menu-cover" src={restaurant.cover_url} alt="" />}
        <p className="eyebrow">Cardápio</p>
        <h1 className="app-h1">{restaurant.name}</h1>
        {restaurant.description && <p className="lead-sm">{restaurant.description}</p>}

        {items.length === 0 ? (
          <p className="lead-sm" style={{ marginTop: 32 }}>
            Esta loja ainda está montando o cardápio. Volte daqui a pouco.
          </p>
        ) : (
          <div className="demo" style={{ marginTop: 32 }}>
            {categories.length > 0 && (
              <div className="demo-tabs" role="tablist" aria-label="Categorias do cardápio">
                {categories.map((c) => (
                  <button key={c.id} role="tab" aria-selected={catAtiva === c.id}
                    className={catAtiva === c.id ? 'on' : ''} onClick={() => setCatAtiva(c.id)}>
                    {c.name}
                  </button>
                ))}
                {semCategoria.length > 0 && (
                  <button role="tab" aria-selected={catAtiva === null}
                    className={catAtiva === null ? 'on' : ''} onClick={() => setCatAtiva(null)}>
                    Outros
                  </button>
                )}
              </div>
            )}
            <div className="demo-list">
              {renderItens(catAtiva === null ? semCategoria : itensDaCategoria(catAtiva))}
            </div>
          </div>
        )}
        <p className="fine center" style={{ marginTop: 32 }}>
          Cardápio online via <a href="/">PratoLink</a> — sem comissão por pedido.
        </p>
      </main>
    </>
  )
}
