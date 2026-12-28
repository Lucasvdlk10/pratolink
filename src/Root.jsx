import { Suspense, lazy } from 'react'
import App from './App.jsx'

// Rotas do app em chunks separados: quem só visita a landing não baixa
// Supabase/QR. A landing (/) continua pré-renderizada.
const Entrar = lazy(() => import('./app/AuthPages.jsx').then((m) => ({ default: m.Entrar })))
const CriarConta = lazy(() => import('./app/AuthPages.jsx').then((m) => ({ default: m.CriarConta })))
const RecuperarSenha = lazy(() => import('./app/AuthPages.jsx').then((m) => ({ default: m.RecuperarSenha })))
const Painel = lazy(() => import('./app/Painel.jsx').then((m) => ({ default: m.Painel })))
const PublicMenu = lazy(() => import('./app/PublicMenu.jsx').then((m) => ({ default: m.PublicMenu })))

const carregando = (
  <main className="container app-main"><p className="lead-sm">Carregando…</p></main>
)

export default function Root() {
  const path = window.location.pathname.replace(/\/+$/, '') || '/'
  if (path === '/') return <App />
  const menu = path.match(/^\/r\/([a-z0-9-]+)$/)
  const pagina =
    path === '/entrar' ? <Entrar />
    : path === '/criar-conta' ? <CriarConta />
    : path === '/recuperar-senha' ? <RecuperarSenha />
    : path === '/painel' ? <Painel />
    : menu ? <PublicMenu slug={menu[1]} />
    : null
  if (pagina) return <Suspense fallback={carregando}>{pagina}</Suspense>
  return (
    <main className="container app-main">
      <div className="app-card app-narrow">
        <p className="eyebrow">404</p>
        <h1 className="app-h1">Página não encontrada</h1>
        <p className="lead-sm">Este endereço não existe no PratoLink.</p>
        <p style={{ marginTop: 24 }}><a className="btn btn-red" href="/">Voltar ao início</a></p>
      </div>
    </main>
  )
}
