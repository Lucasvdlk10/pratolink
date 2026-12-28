import { useEffect, useMemo, useRef, useState } from 'react'
import { CONFIG, preco } from './config.js'
import cardapio from './cardapio.json'

const slugify = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sua-loja'

function Qr({ size = 72 }) {
  const cells = useMemo(() => {
    let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648
    return Array.from({ length: 441 }, (_, i) => {
      const x = i % 21, y = (i / 21) | 0
      const eye = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13)
      if (eye) { const ex = x > 13 ? x - 14 : x, ey = y > 13 ? y - 14 : y; return ex === 0 || ex === 6 || ey === 0 || ey === 6 || (ex > 1 && ex < 5 && ey > 1 && ey < 5) }
      return rnd() > 0.52
    })
  }, [])
  return (
    <svg width={size} height={size} viewBox="0 0 21 21" role="img" aria-label="QR Code de exemplo">
      <rect width="21" height="21" fill="#fff" />
      {cells.map((on, i) => on && <rect key={i} x={i % 21} y={(i / 21) | 0} width="1" height="1" fill="#1a1512" />)}
    </svg>
  )
}

function useMotion() {
  useEffect(() => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }), { threshold: 0.12 })
    document.querySelectorAll('.reveal').forEach((el) => io.observe(el))
    if (reduced) return () => io.disconnect()
    const layers = [...document.querySelectorAll('[data-parallax]')]
    let raf
    const tick = () => {
      const vh = innerHeight
      layers.forEach((el) => {
        const r = el.parentElement.getBoundingClientRect()
        const p = (r.top + r.height / 2 - vh / 2) / vh
        el.style.transform = `translateY(${(-p * parseFloat(el.dataset.parallax)).toFixed(1)}px)`
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { io.disconnect(); cancelAnimationFrame(raf) }
  }, [])
}

function Phone() {
  const ref = useRef(null)
  const onMove = (e) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const r = ref.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5
    ref.current.style.transform = `perspective(1200px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg)`
  }
  const itens = cardapio.categorias.flatMap((c) => c.itens).filter((i) => i.destaque).slice(0, 3)
  return (
    <div className="phone-wrap">
      <div className="arch" data-parallax="46" aria-hidden="true" />
      <div className="phone" ref={ref} onMouseMove={onMove} onMouseLeave={() => { ref.current.style.transform = '' }}>
        <img className="phone-hero" src="/img/hero-brasa-alta.webp" alt="Burger artesanal da Brasa Alta, loja de demonstração" />
        <div className="phone-body">
          <p className="phone-store">Brasa Alta</p>
          <p className="phone-sub">Hamburgueria artesanal · aberto até 23h</p>
          {itens.map((i) => (
            <div className="phone-item" key={i.id}>
              <div><strong>{i.nome}</strong><span>{i.descricao}</span></div>
              <em>{preco(i.preco_brl)}</em>
            </div>
          ))}
          <div className="phone-cta">Ver cardápio completo</div>
        </div>
      </div>
      <div className="qr-chip" data-parallax="-34">
        <Qr size={64} />
        <div><strong>Na mesa, no balcão, no Instagram.</strong><span>Um QR, um link: pratolink.com.br/brasa-alta</span></div>
      </div>
    </div>
  )
}

function Demo() {
  const cats = cardapio.categorias
  const [cat, setCat] = useState(cats[1].id)
  const [sacola, setSacola] = useState([])
  const atual = cats.find((c) => c.id === cat)
  const total = sacola.reduce((s, i) => s + i.preco_brl, 0)
  return (
    <div className="demo">
      <div className="demo-tabs" role="tablist" aria-label="Categorias do cardápio de demonstração">
        {cats.map((c) => (
          <button key={c.id} role="tab" aria-selected={cat === c.id} className={cat === c.id ? 'on' : ''} onClick={() => setCat(c.id)}>{c.nome}</button>
        ))}
      </div>
      <div className="demo-list">
        {atual.itens.map((i) => (
          <article className="demo-item" key={i.id}>
            {i.imagem
              ? <img src={i.imagem.startsWith('data:') ? i.imagem : `/img/${i.imagem.split('/').pop()}`} alt={i.nome} loading="lazy" />
              : <div className="demo-thumb" aria-hidden="true">{i.nome.charAt(0)}</div>}
            <div className="demo-info">
              <h3>{i.nome}{i.destaque && <span className="tag">destaque</span>}{i.vegano && <span className="tag tag-green">vegano</span>}</h3>
              <p>{i.descricao}</p>
            </div>
            <div className="demo-buy">
              <strong>{preco(i.preco_brl)}</strong>
              <button onClick={() => setSacola([...sacola, i])} aria-label={`Adicionar ${i.nome} à sacola`}>Adicionar</button>
            </div>
          </article>
        ))}
      </div>
      <p className="demo-bag" aria-live="polite">
        {sacola.length === 0
          ? 'Sacola vazia — adicione um item para ver como o cliente pede.'
          : `${sacola.length} ${sacola.length === 1 ? 'item' : 'itens'} · ${preco(total)} · o pedido cai direto na sua loja, sem intermediário.`}
      </p>
    </div>
  )
}

function Calculadora() {
  const [fat, setFat] = useState(30000)
  const comissao = fat * CONFIG.taxaMarketplace
  const assinatura = CONFIG.planos[1].precoMes
  const economia = comissao - assinatura
  return (
    <div className="calc">
      <div className="calc-control">
        <label htmlFor="fat">Quanto sua loja vende por mês em delivery?</label>
        <output htmlFor="fat">{preco(fat)}</output>
        <input id="fat" type="range" min="5000" max="150000" step="1000" value={fat} onChange={(e) => setFat(+e.target.value)} />
        <div className="calc-scale"><span>R$ 5 mil</span><span>R$ 150 mil</span></div>
      </div>
      <div className="calc-result">
        <div className="calc-row"><span>Comissão de marketplace <small>(estimativa de {Math.round(CONFIG.taxaMarketplace * 100)}%)</small></span><strong className="neg">− {preco(comissao)}<small>/mês</small></strong></div>
        <div className="calc-bar"><i style={{ width: '100%' }} className="bar-neg" /></div>
        <div className="calc-row"><span>Assinatura {CONFIG.marca} Profissional</span><strong>− {preco(assinatura)}<small>/mês</small></strong></div>
        <div className="calc-bar"><i style={{ width: `${Math.max(2, (assinatura / comissao) * 100)}%` }} className="bar-pos" /></div>
        <p className="calc-save">Diferença estimada: <strong>{preco(economia)} por mês</strong> — {preco(economia * 12)} por ano que ficam na sua loja.</p>
        <p className="fine fine-dark">Estimativa ilustrativa. A taxa real varia por contrato e plano do marketplace.</p>
      </div>
    </div>
  )
}

function Precos() {
  const [anual, setAnual] = useState(false)
  return (
    <>
      <div className="toggle" role="group" aria-label="Período de cobrança">
        <button className={!anual ? 'on' : ''} onClick={() => setAnual(false)}>Mensal</button>
        <button className={anual ? 'on' : ''} onClick={() => setAnual(true)}>Anual <span>−{Math.round(CONFIG.descontoAnual * 100)}%</span></button>
      </div>
      <div className="plans">
        {CONFIG.planos.map((p) => {
          const v = anual ? (p.precoAnualMes ?? p.precoMes * (1 - CONFIG.descontoAnual)) : p.precoMes
          return (
            <article className={`plan${p.destaque ? ' featured' : ''}`} key={p.nome}>
              {p.destaque && <p className="plan-badge">Mais escolhido</p>}
              <h3>{p.nome}</h3>
              <p className="plan-price">{preco(v)}<small>/mês{anual ? ' no plano anual' : ''}</small></p>
              <ul>{p.itens.map((i) => <li key={i}>{i}</li>)}</ul>
              <a className={p.destaque ? 'btn btn-red' : 'btn btn-ghost'} href={`/criar-conta?plano=${p.nome.toLowerCase()}`}>Escolher o {p.nome} e criar conta</a>
            </article>
          )
        })}
      </div>
      <p className="fine center">15 dias grátis sem cartão, tudo liberado. Depois, Essencial por R$ 29,90 no primeiro mês e R$ 49,90/mês (ou 12x de R$ 39,90 no anual), sem comissão por pedido. Cancele em 2 cliques no painel.</p>
    </>
  )
}

const PERGUNTAS_CADASTRO = [
  { id: 'nome', label: 'Qual é o seu nome?', placeholder: 'Como podemos te chamar?', autoComplete: 'name', tipo: 'text',
    validar: (v) => v.trim().length >= 2 || 'Escreva seu nome para continuar.' },
  { id: 'whatsapp', label: 'Qual é o seu WhatsApp?', placeholder: '(31) 90000-0000', autoComplete: 'tel', tipo: 'tel', inputMode: 'tel',
    validar: (v) => { const d = v.replace(/\D/g, ''); return (d.length >= 10 && d.length <= 13) || 'Confira o número com DDD, ex.: (31) 90000-0000.' } },
  { id: 'email', label: 'Qual é o seu e-mail?', placeholder: 'voce@sualoja.com.br', autoComplete: 'email', tipo: 'email', inputMode: 'email',
    validar: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) || 'Confira o e-mail, ex.: voce@sualoja.com.br.' },
  { id: 'loja', label: 'Qual é o nome da sua loja?', placeholder: 'Ex.: Brasa Alta', autoComplete: 'organization', tipo: 'text',
    validar: (v) => v.trim().length >= 2 || 'Escreva o nome da loja para continuar.' },
]

function Cadastro() {
  const [etapa, setEtapa] = useState(0)
  const [valores, setValores] = useState({ nome: '', whatsapp: '', email: '', loja: '' })
  const [enviado, setEnviado] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState('')
  const sessaoRef = useRef(null)
  const inicioRef = useRef(Date.now())
  const inputRef = useRef(null)
  if (!sessaoRef.current) {
    sessaoRef.current = (globalThis.crypto?.randomUUID?.() || `pl-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`)
  }
  const pergunta = PERGUNTAS_CADASTRO[etapa]
  const ultima = etapa === PERGUNTAS_CADASTRO.length - 1

  useEffect(() => { if (!enviado) inputRef.current?.focus({ preventScroll: true }) }, [etapa, enviado])

  async function enviarParcial(dados, completo) {
    const payload = { form_name: 'pratolink-cadastro', source: 'html', form_token: CONFIG.formToken,
      fields: { nome: dados.nome.trim(), name: dados.nome.trim(),
        telefone: dados.whatsapp.trim(), phone: dados.whatsapp.trim(), whatsapp: dados.whatsapp.trim(),
        email: dados.email.trim(), empresa: dados.loja.trim(), company: dados.loja.trim(), loja: dados.loja.trim(),
        lead_session_id: sessaoRef.current, etapa: pergunta.id,
        status_formulario: completo ? 'completo' : 'parcial', parcial: completo ? 'nao' : 'sim', consent: true },
      page_url: location.href,
      tracking: Object.fromEntries(['utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid']
        .map((k) => [k, new URLSearchParams(location.search).get(k) || ''])),
      wrdab_website: '', wrdab_elapsed_ms: String(Math.max(1000, Date.now() - inicioRef.current)) }
    const r = await fetch(CONFIG.leadEndpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), keepalive: true })
    const j = await r.json().catch(() => ({}))
    if (!r.ok || !j.success) throw new Error(j.message || 'envio')
    return j
  }

  async function avancar(e) {
    e.preventDefault()
    if (enviando || enviado) return
    const valor = valores[pergunta.id]
    const valido = pergunta.validar(valor)
    if (valido !== true) { setErro(valido); inputRef.current?.focus(); return }
    setErro(''); setEnviando(true)
    try {
      // Cada Avançar grava o parcial (mesmo lead_session_id): se abandonar
      // aqui, nome/telefone/e-mail já coletados ficam recuperáveis no LeadsHub.
      await enviarParcial(valores, ultima)
      if (ultima) setEnviado(true)
      else setEtapa(etapa + 1)
    } catch {
      // Não trava o fluxo num soluço de rede: o próximo Avançar reenvia tudo
      // acumulado na mesma sessão. Só a etapa final exige confirmação.
      if (ultima) setErro('Não foi possível enviar agora. Confira a conexão e tente novamente — suas respostas continuam aqui.')
      else setEtapa(etapa + 1)
    } finally { setEnviando(false) }
  }

  if (enviado) return (
    <div className="form form-typeform">
      <p className="form-ok" role="status">Cadastro recebido! Guarde seu e-mail de acesso: é com ele que você entra, assina, monta o cardápio em <strong>{CONFIG.dominioLoja}/{slugify(valores.loja)}</strong>, gera o QR e configura tudo sozinho, sem contato humano.</p>
      <p className="fine">Fluxo self-service, sem contato humano. Seus dados são usados para criar e proteger sua conta.</p>
    </div>
  )

  return (
    <form className="form form-typeform" onSubmit={avancar} noValidate>
      <label key={pergunta.id} className="tf-pergunta">{pergunta.label}
        <input ref={inputRef} name={pergunta.id} type={pergunta.tipo} inputMode={pergunta.inputMode}
          value={valores[pergunta.id]} placeholder={pergunta.placeholder} autoComplete={pergunta.autoComplete}
          aria-invalid={erro ? 'true' : undefined}
          onChange={(e) => { setValores({ ...valores, [pergunta.id]: e.target.value }); setErro('') }} />
      </label>
      {pergunta.id === 'loja' && <p className="slug-preview">Seu link nasce assim: <strong>{CONFIG.dominioLoja}/{slugify(valores.loja)}</strong></p>}
      {erro && <p className="form-erro-inline" role="alert">{erro}</p>}
      <div className="tf-acoes">
        {etapa > 0 && <button className="btn btn-ghost tf-voltar" type="button" disabled={enviando} onClick={() => { setErro(''); setEtapa(etapa - 1) }}>Voltar</button>}
        <button className="btn btn-red btn-lg tf-avancar" type="submit" disabled={enviando}>
          {enviando ? 'Enviando…' : ultima ? 'Criar meu cardápio' : 'Avançar'}
        </button>
      </div>
      <p className="fine">Fluxo self-service, sem contato humano. Seus dados são usados para criar e proteger sua conta.</p>
    </form>
  )
}

const FAQ = [
  ['Preciso sair do iFood para usar?', 'Não. Muita loja mantém o marketplace para descoberta e usa o link próprio para o cliente que já conhece a casa — mesa, balcão, Instagram e WhatsApp. É esse pedido que deixa de pagar comissão.'],
  ['O cliente precisa baixar aplicativo?', 'Não. Ele escaneia o QR ou toca no link, faz um cadastro rápido e pede pelo navegador. O cadastro é seu: nome, telefone e histórico ficam na sua base.'],
  ['Quanto tempo leva para colocar no ar?', 'O cadastro leva minutos e gera o link da loja na hora. Você monta o cardápio com fotos e preços, imprime o QR e já pode divulgar.'],
  ['Como recebo os pedidos e o pagamento?', 'Os pedidos chegam no painel da loja e no WhatsApp. Nos planos com Pix, o pagamento cai direto na sua conta.'],
  ['Preciso falar com alguém para começar?', 'Não. O PratoLink é self-service: você cria a conta, escolhe e assina o plano, monta o cardápio, gera o QR Code e configura tudo sozinho pelo painel.'],
  ['Como funciona o teste grátis?', 'Você cria a conta e usa o PratoLink por 15 dias grátis, sem cartão e com tudo liberado. Nesse período, monta o cardápio, gera o QR Code e configura tudo sozinho pelo painel.'],
  ['Como funciona a assinatura?', 'Depois dos 15 dias grátis, você assina pelo checkout do Mercado Pago: Essencial R$ 29,90 no primeiro mês e R$ 49,90/mês depois, ou 12x de R$ 39,90 no plano anual. Sem comissão por pedido e cancelamento em 2 cliques no painel.'],
  ['Tem suporte, central de ajuda ou robô de atendimento?', 'Não. O PratoLink é 100% self-service e o fluxo foi feito para você criar a conta, configurar a loja e usar o painel sozinho, sem contato humano.'],
  ['E se eu tiver mais de uma loja?', 'O plano Premium reúne até três unidades num painel só, cada uma com seu link e cardápio.'],
]

export default function App() {
  useMotion()
  return (
    <>
      <a className="skip" href="#conteudo">Pular para o conteúdo</a>
      <header className="nav">
        <div className="container nav-in">
          <a className="brand" href="#topo" aria-label="PratoLink — início">
            <svg width="28" height="28" viewBox="0 0 48 48" aria-hidden="true"><path d="M8 30a16 16 0 0 1 32 0Z" fill="#d92b1f" /><rect x="5" y="33" width="38" height="4" rx="2" fill="#1a1512" /><circle cx="24" cy="11" r="3.4" fill="#1a1512" /></svg>
            Prato<span>Link</span>
          </a>
          <nav aria-label="Principal">
            <a href="#como-funciona">Como funciona</a>
            <a href="#demo">Demonstração</a>
            <a href="#precos">Preços</a>
            <a href="#faq">Perguntas</a>
            <a href="/entrar">Entrar</a>
          </nav>
          <a className="btn btn-red btn-sm" href="#cadastro">Criar meu cardápio</a>
        </div>
      </header>

      <main id="conteudo">
        <section className="hero" id="topo">
          <div className="container hero-grid">
            <div className="hero-copy reveal">
              <p className="eyebrow">Cardápio online por QR Code · Vale do Aço</p>
              <h1>Sua loja com link próprio. <em>Sem comissão</em> por pedido.</h1>
              <p className="lead">O cliente escaneia o QR na mesa, se cadastra em segundos e pede direto de você. A vitrine é a mesma — a taxa, não. E a base de clientes é sua, para sempre.</p>
              <div className="hero-ctas">
                <a className="btn btn-red btn-lg" href="#cadastro">Criar meu cardápio</a>
                <a className="btn btn-ghost btn-lg" href="#demo">Ver a demonstração</a>
              </div>
              <p className="hero-note">15 dias grátis sem cartão · 100% self-service: você cria a conta, monta o cardápio e configura tudo sozinho · sem contato humano · sem aplicativo para o cliente</p>
            </div>
            <div className="reveal"><Phone /></div>
          </div>
          <img className="float-dish dish-a" data-parallax="-72" src="/img/destaque-coalho-na-brasa.webp" alt="" aria-hidden="true" />
        </section>

        <section className="proof">
          <div className="container proof-grid reveal">
            <div><strong>0%</strong><span>de comissão por pedido</span></div>
            <div><strong>5 min</strong><span>do cadastro ao cardápio no ar</span></div>
            <div><strong>100%</strong><span>da base de clientes é da sua loja</span></div>
          </div>
        </section>

        <section className="section" id="como-funciona">
          <div className="container split">
            <div className="split-head reveal">
              <p className="eyebrow">Como funciona</p>
              <h2>Você faz tudo sozinho: conta, teste grátis, cardápio e QR.</h2>
              <p className="lead-sm">Sem depender de algoritmo, sem dividir cada venda e sem esperar atendimento. O fluxo é autoexplicativo do cadastro à configuração.</p>
            </div>
            <ol className="steps">
              {[
                ['01', 'Você cria sua conta e testa por 15 dias', 'Crie sua conta e comece o teste grátis de 15 dias, sem cartão. Ninguém precisa te ligar, aprovar seu cadastro ou configurar a loja por você.'],
                ['02', 'Você monta e configura o cardápio', 'Adicione categorias, itens, fotos e preços, gere seu link e QR Code e ajuste tudo no painel, no seu ritmo.'],
                ['03', 'Seu cliente pede e a base é sua', 'Ele escaneia o QR, se cadastra e pede pelo navegador. Pedido no seu painel e no WhatsApp, sem comissão e sem intermediário.'],
              ].map(([n, t, d]) => (
                <li className="reveal" key={n}><span className="step-n">{n}</span><div><h3>{t}</h3><p>{d}</p></div></li>
              ))}
            </ol>
          </div>
        </section>

        <section className="section section-tint has-float" id="demo">
          <img className="float-dish dish-c" data-parallax="-60" src="/img/entrada-onion-rings.webp" alt="" aria-hidden="true" />
          <div className="container">
            <div className="section-head reveal">
              <p className="eyebrow">Demonstração</p>
              <h2>É assim que o seu cliente vê.</h2>
              <p className="lead-sm">Cardápio de demonstração da Brasa Alta, hamburgueria fictícia. Navegue pelas categorias e monte um pedido.</p>
            </div>
            <div className="reveal"><Demo /></div>
          </div>
        </section>

        <section className="section section-dark">
          <div className="container">
            <div className="section-head reveal">
              <p className="eyebrow eyebrow-light">A conta que importa</p>
              <h2>Comissão todo mês, ou assinatura fixa?</h2>
              <p className="lead-sm lead-light">Arraste para o faturamento da sua loja e compare.</p>
            </div>
            <div className="reveal"><Calculadora /></div>
          </div>
        </section>

        <section className="section" id="precos">
          <div className="container">
            <div className="section-head reveal">
              <p className="eyebrow">Preços</p>
              <h2>Um valor fixo. Nenhuma surpresa por pedido.</h2>
            </div>
            <div className="reveal"><Precos /></div>
          </div>
        </section>

        <section className="section section-tint" id="faq">
          <div className="container split">
            <div className="split-head reveal">
              <p className="eyebrow">Perguntas frequentes</p>
              <h2>O que todo dono de loja pergunta antes.</h2>
            </div>
            <div className="faq reveal">
              {FAQ.map(([q, a]) => (
                <details key={q}><summary>{q}</summary><p>{a}</p></details>
              ))}
            </div>
          </div>
        </section>

        <section className="section" id="cadastro">
          <div className="container split">
            <div className="split-head reveal">
              <p className="eyebrow">Comece agora</p>
              <h2>Seu cardápio no ar <em>hoje</em>.</h2>
              <p className="lead-sm">Crie sua conta, teste grátis por 15 dias sem cartão e monte seu cardápio sozinho. Depois, Essencial por R$ 29,90 no primeiro mês e R$ 49,90/mês, pelo checkout do Mercado Pago.</p>
              <img data-parallax="26" className="cadastro-img" src="/img/destaque-smash-duplo.webp" alt="Burger artesanal em destaque" loading="lazy" />
            </div>
            <div className="reveal"><Cadastro /></div>
          </div>
        </section>
      </main>

      <footer className="footer">
        <div className="container footer-in">
          <div>
            <p className="brand brand-light">Prato<span>Link</span></p>
            <p>Cardápio online por QR Code para restaurantes e bares do Vale do Aço.</p>
          </div>
          <nav aria-label="Rodapé">
            <a href="#como-funciona">Como funciona</a>
            <a href="#demo">Demonstração</a>
            <a href="#precos">Preços</a>
            <a href="#cadastro">Criar meu cardápio</a>
            <a href="/entrar">Entrar</a>
            <a href="/painel">Painel da loja</a>
          </nav>
          <p className="fine fine-dark">Brasa Alta é uma loja fictícia de demonstração.</p>
        </div>
        <div className="container footer-credit">
          <a className="mc-brand" href="https://marketingcore.com.br/" aria-label="Marketing Core — site oficial">
            <img src="/marketing-core-mark.svg" alt="Logo da Marketing Core" width="40" height="40" loading="lazy" />
            <span className="mc-word"><small>MARKETING</small><b>CORE<i>.</i></b></span>
          </a>
          <div className="mc-credit-text">
            <span>© 2027 Marketing Core</span>
            <span className="mc-sep" aria-hidden="true">·</span>
            <span>Site desenvolvido por <a href="https://marketingcore.com.br/">Marketing Core</a></span>
          </div>
          <nav className="mc-links" aria-label="Links oficiais da Marketing Core">
            <a href="https://marketingcore.com.br/">Marketing Core</a>
            <a href="https://crm.marketingcore.com.br/">CRM</a>
            <a href="https://leadshub.marketingcore.com.br/">LeadsHub</a>
            <a href="https://marketingcore.com.br/contato">Contato</a>
          </nav>
        </div>
      </footer>
    </>
  )
}
