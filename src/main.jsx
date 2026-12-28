import React from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import Root from './Root.jsx'
import './styles.css'
import './app/app.css'

const root = document.getElementById('root')
const app = <React.StrictMode><Root /></React.StrictMode>
// Só a landing (/) vem pré-renderizada; nas outras rotas o HTML servido é o da
// landing (fallback SPA), então renderizamos do zero.
const isLanding = window.location.pathname === '/' || window.location.pathname === ''
if (isLanding && root.hasChildNodes()) hydrateRoot(root, app)
else createRoot(root).render(app)
