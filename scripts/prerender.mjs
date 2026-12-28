import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { render } from '../dist-ssr/entry-server.js'

const root = new URL('../', import.meta.url)
const decode = (from, to) => {
  const target = new URL(to, root)
  mkdirSync(new URL('.', target), { recursive: true })
  writeFileSync(target, Buffer.from(readFileSync(new URL(from, root), 'utf8').trim(), 'base64'))
}
for (const name of ['hero-brasa-alta', 'destaque-coalho-na-brasa', 'entrada-onion-rings', 'destaque-smash-duplo']) {
  decode(`assets-b64/${name}.webp.b64`, `dist/img/${name}.webp`)
}
decode('assets-b64/og-pratolink.jpg.b64', 'dist/og-pratolink.jpg')

const file = new URL('dist/index.html', root)
const html = readFileSync(file, 'utf8')
if (!html.includes('<!--prerender-->')) throw new Error('Marcador de prerender não encontrado')
writeFileSync(file, html.replace('<!--prerender-->', render()))
console.log('PratoLink pré-renderizado e imagens decodificadas.')
