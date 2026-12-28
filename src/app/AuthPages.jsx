import { useEffect, useState } from 'react'
import { supabase, slugify } from '../lib/supabase.js'
import { Shell, guardBackend } from './Shell.jsx'

const PENDING_KEY = 'pratolink:pending-restaurant'

function traduzErro(error) {
  const m = error?.message ?? ''
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.'
  if (/already registered/i.test(m)) return 'Este e-mail já tem conta. Entre com ele ou recupere a senha.'
  if (/password/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (/duplicate key|unique/i.test(m)) return 'Este link (slug) já está em uso. Escolha outro.'
  return m || 'Algo deu errado. Tente novamente.'
}

function EntrarInner() {
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e) {
    e.preventDefault(); setErro(''); setEnviando(true)
    const f = new FormData(e.target)
    const { error } = await supabase.auth.signInWithPassword({
      email: f.get('email'), password: f.get('senha'),
    })
    setEnviando(false)
    if (error) setErro(traduzErro(error))
    else window.location.href = '/painel'
  }

  return (
    <Shell>
      <form className="form app-narrow" onSubmit={enviar}>
        <p className="eyebrow">Sua conta</p>
        <h1 className="app-h1">Entrar</h1>
        <label>E-mail<input name="email" type="email" required autoComplete="email" placeholder="voce@sualoja.com.br" /></label>
        <label>Senha<input name="senha" type="password" required autoComplete="current-password" /></label>
        {erro && <p className="form-erro" role="alert">{erro}</p>}
        <button className="btn btn-red btn-lg" type="submit" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar no painel'}
        </button>
        <p className="fine">
          Esqueceu a senha? <a href="/recuperar-senha">Recuperar</a> · Ainda não tem conta?{' '}
          <a href="/criar-conta">Criar conta</a>
        </p>
      </form>
    </Shell>
  )
}

function CriarContaInner() {
  const plano = new URLSearchParams(window.location.search).get('plano') ?? ''
  const [loja, setLoja] = useState('')
  const [slug, setSlug] = useState('')
  const [slugManual, setSlugManual] = useState(false)
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(e) {
    e.preventDefault(); setErro(''); setAviso(''); setEnviando(true)
    const f = new FormData(e.target)
    const restaurante = { name: loja.trim(), slug: slugify(slug || loja), plan: plano || null }
    if (restaurante.slug.length < 3) {
      setEnviando(false); setErro('Escolha um link com pelo menos 3 letras ou números.'); return
    }
    const { data, error } = await supabase.auth.signUp({
      email: f.get('email'),
      password: f.get('senha'),
      options: {
        data: { full_name: f.get('nome') },
        emailRedirectTo: `${window.location.origin}/painel`,
      },
    })
    if (error) { setEnviando(false); setErro(traduzErro(error)); return }

    // Guarda a loja para criar no primeiro acesso ao painel (vale com ou sem
    // confirmação de e-mail: o painel cria assim que houver sessão).
    localStorage.setItem(PENDING_KEY, JSON.stringify(restaurante))

    if (data.session) {
      window.location.href = '/painel'
    } else {
      setEnviando(false)
      setAviso('Conta criada! Enviamos um e-mail de confirmação — clique no link dele e depois entre para montar seu cardápio. Seu link reservado: /r/' + restaurante.slug)
    }
  }

  return (
    <Shell>
      <form className="form app-narrow" onSubmit={enviar}>
        <p className="eyebrow">Comece agora</p>
        <h1 className="app-h1">Criar conta</h1>
        <p className="lead-sm" style={{ marginBottom: 20 }}>
          Você cria a conta, monta o cardápio e assina quando quiser — tudo sozinho,
          sem contato humano. Você tem 15 dias grátis sem cartão, tudo liberado, sem cobrança nesse período.
        </p>
        <label>Nome da loja
          <input name="loja" required value={loja} autoComplete="organization" placeholder="Ex.: Brasa Alta"
            onChange={(e) => { setLoja(e.target.value); if (!slugManual) setSlug(slugify(e.target.value)) }} />
        </label>
        <label>Link da sua loja
          <input name="slug" required value={slug} placeholder="brasa-alta"
            onChange={(e) => { setSlugManual(true); setSlug(slugify(e.target.value)) }} />
        </label>
        <p className="slug-preview">Seu cardápio vai morar em: <strong>pratolink.marketingcore.com.br/r/{slug || 'sua-loja'}</strong></p>
        <label>Seu nome<input name="nome" required autoComplete="name" placeholder="Como podemos te chamar?" /></label>
        <label>E-mail<input name="email" type="email" required autoComplete="email" placeholder="voce@sualoja.com.br" /></label>
        <label>Senha<input name="senha" type="password" required minLength={6} autoComplete="new-password" placeholder="Mínimo de 6 caracteres" /></label>
        {erro && <p className="form-erro" role="alert">{erro}</p>}
        {aviso && <p className="form-ok" role="status">{aviso}</p>}
        <button className="btn btn-red btn-lg" type="submit" disabled={enviando}>
          {enviando ? 'Criando…' : 'Criar conta e montar meu cardápio'}
        </button>
        <p className="fine">Já tem conta? <a href="/entrar">Entrar</a></p>
      </form>
    </Shell>
  )
}

function RecuperarSenhaInner() {
  const [erro, setErro] = useState('')
  const [aviso, setAviso] = useState('')
  const [novaSenha, setNovaSenha] = useState(false)

  useEffect(() => {
    // Link do e-mail de recuperação chega com sessão temporária (type=recovery).
    if (window.location.hash.includes('type=recovery')) setNovaSenha(true)
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') setNovaSenha(true)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  async function pedir(e) {
    e.preventDefault(); setErro(''); setAviso('')
    const f = new FormData(e.target)
    const { error } = await supabase.auth.resetPasswordForEmail(f.get('email'), {
      redirectTo: `${window.location.origin}/recuperar-senha`,
    })
    if (error) setErro(traduzErro(error))
    else setAviso('Se este e-mail tiver conta, enviamos um link para criar uma nova senha. Confira sua caixa de entrada.')
  }

  async function trocar(e) {
    e.preventDefault(); setErro(''); setAviso('')
    const f = new FormData(e.target)
    if (f.get('senha') !== f.get('confirmacao')) { setErro('As senhas não conferem.'); return }
    const { error } = await supabase.auth.updateUser({ password: f.get('senha') })
    if (error) setErro(traduzErro(error))
    else window.location.href = '/painel'
  }

  return (
    <Shell>
      {novaSenha ? (
        <form className="form app-narrow" onSubmit={trocar}>
          <p className="eyebrow">Nova senha</p>
          <h1 className="app-h1">Criar nova senha</h1>
          <label>Nova senha<input name="senha" type="password" required minLength={6} autoComplete="new-password" /></label>
          <label>Repita a nova senha<input name="confirmacao" type="password" required minLength={6} autoComplete="new-password" /></label>
          {erro && <p className="form-erro" role="alert">{erro}</p>}
          <button className="btn btn-red btn-lg" type="submit">Salvar e entrar</button>
        </form>
      ) : (
        <form className="form app-narrow" onSubmit={pedir}>
          <p className="eyebrow">Sua conta</p>
          <h1 className="app-h1">Recuperar senha</h1>
          <label>E-mail da conta<input name="email" type="email" required autoComplete="email" placeholder="voce@sualoja.com.br" /></label>
          {erro && <p className="form-erro" role="alert">{erro}</p>}
          {aviso && <p className="form-ok" role="status">{aviso}</p>}
          <button className="btn btn-red btn-lg" type="submit">Enviar link de recuperação</button>
          <p className="fine">Lembrou? <a href="/entrar">Entrar</a></p>
        </form>
      )}
    </Shell>
  )
}

export const Entrar = guardBackend(EntrarInner, 'Entrar em implantação')
export const CriarConta = guardBackend(CriarContaInner, 'Criar conta em implantação')
export const RecuperarSenha = guardBackend(RecuperarSenhaInner, 'Recuperar senha em implantação')
export { PENDING_KEY, traduzErro }
