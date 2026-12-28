import { backendReady } from '../lib/supabase.js'

export function Brand() {
  return (
    <a className="brand" href="/" aria-label="PratoLink — início">
      <svg width="28" height="28" viewBox="0 0 48 48" aria-hidden="true"><path d="M8 30a16 16 0 0 1 32 0Z" fill="#d92b1f" /><rect x="5" y="33" width="38" height="4" rx="2" fill="#1a1512" /><circle cx="24" cy="11" r="3.4" fill="#1a1512" /></svg>
      Prato<span>Link</span>
    </a>
  )
}

export function Shell({ children }) {
  return (
    <>
      <header className="nav">
        <div className="container nav-in">
          <Brand />
          <nav aria-label="Conta">
            <a href="/">Início</a>
            <a href="/painel">Painel</a>
            <a href="/entrar">Entrar</a>
          </nav>
          <a className="btn btn-red btn-sm" href="/criar-conta">Criar conta</a>
        </div>
      </header>
      <main className="container app-main">{children}</main>
    </>
  )
}

/** Estado honesto quando o backend ainda não foi conectado (sem env do Supabase). */
export function EmImplantacao({ titulo = 'Conta e painel em implantação' }) {
  return (
    <Shell>
      <div className="app-card app-narrow">
        <p className="eyebrow">Em implantação</p>
        <h1 className="app-h1">{titulo}</h1>
        <p className="lead-sm">
          Estamos ligando o sistema de contas, painel e assinatura. Nesta etapa
          nenhum valor é cobrado e nenhum cadastro de conta é criado por aqui.
        </p>
        <p className="lead-sm">
          Quer ser avisado quando abrir? Deixe seus dados no formulário da página
          inicial — é por lá que a gente avisa, sem contato humano de vendas.
        </p>
        <p style={{ marginTop: 24 }}>
          <a className="btn btn-red" href="/#cadastro">Quero ser avisado</a>{' '}
          <a className="btn btn-ghost" href="/">Voltar ao início</a>
        </p>
      </div>
    </Shell>
  )
}

export function guardBackend(Component, titulo) {
  return function Guarded(props) {
    if (!backendReady) return <EmImplantacao titulo={titulo} />
    return <Component {...props} />
  }
}
