// Configuração comercial — ajuste preços/links aqui, sem mexer no layout.
export const CONFIG = {
  marca: 'PratoLink', // PLACEHOLDER
  dominioLoja: 'pratolink.com.br', // PLACEHOLDER
  leadEndpoint: 'https://leadshub.marketingcore.com.br/api/leads/ingest',
  formToken: '405d4f86eaff7a757ebfb9eba978cf66b88bd4c6', // token público anti-abuso do LeadsHub
  whatsapp: 'https://wa.me/5500000000000', // PLACEHOLDER
  descontoAnual: 0.20, // PLACEHOLDER editável: 20% no anual
  taxaMarketplace: 0.23, // estimativa p/ calculadora (placeholder editável)
  planos: [ // preços PLACEHOLDER de mercado, editáveis
    { nome: 'Essencial', precoMes: 49.90, destaque: false, itens: ['Link próprio da loja', 'QR Code para mesa e balcão', 'Cardápio ilimitado', 'Cadastro do cliente antes da compra', 'Pedidos no WhatsApp da loja'] },
    { nome: 'Profissional', precoMes: 89.90, destaque: true, itens: ['Tudo do Essencial', 'Pedidos online com Pix', 'Cupons e destaques', 'Relatório de vendas', 'Painel self-service completo'] },
    { nome: 'Premium', precoMes: 149.90, destaque: false, itens: ['Tudo do Profissional', 'Até 3 lojas num painel', 'Cardápio por unidade', 'Configuração self-service por unidade'] },
  ],
}
export const preco = (v) => v == null ? 'Sob consulta' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
