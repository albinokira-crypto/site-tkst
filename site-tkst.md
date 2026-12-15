# Plano Arquitetural: Site Oficial TKST & Painel do Mestre

## Overview
Site institucional completo, responsivo (mobile-first) e ultraleve para o Dojo **Tradicional Karate-Do Shotokan Tsuyoi (TKST)**, integrado a um Painel Administrativo (`/admin`) com autenticacao via Supabase Auth, persistencia no PostgreSQL (Supabase) e upload direto de imagens e videos para o Cloudinary (Unsigned Upload Preset).

## Project Type
WEB (Static Zero-Build HTML5 + CSS3 + Vanilla JS ES Modules, pronto para Vercel e Cloudflare Pages)

## Success Criteria
- Carregamento rapido e leve sem bundler ou dependencias pesadas (apenas `@supabase/supabase-js` v2 via ESM CDN e icones SVG inline otimizados).
- Site publico completo com Navbar fixa, Hero em `100dvh`, Eventos ordenados por data com status, Galeria de Fotos (paginacao de 12 + filtro + Lightbox com setas/teclado/swipe), Galeria de Videos (paginacao de 6 + Cloudinary `preload="none"` + YouTube Lite Embed) e Rodape com botao flutuante de WhatsApp.
- Transformacoes automaticas de URL do Cloudinary (`/upload/f_auto,q_auto,w_600,c_fill/` nas miniaturas, `/upload/f_auto,q_auto,w_1400/` no Lightbox, `/upload/f_auto,q_auto/` + poster `.jpg` nos videos).
- Painel Administrativo protegido por login em `/admin` com abas funcionais para Eventos (CRUD), Fotos (multi-upload drag-and-drop com barra de progresso e exclusao) e Videos (upload Cloudinary com progresso ou link YouTube + exclusao).
- Entregaveis claros: `config.js`, `.env.example`, `setup_supabase.sql`, `vercel.json` e `_redirects`.

## Tech Stack
- **Frontend:** HTML5 semantico, CSS3 com Design Tokens (`DESIGN.md`), Vanilla JavaScript modular (`ES Modules`).
- **Backend / Auth / DB:** Supabase (`@supabase/supabase-js` v2, PostgreSQL + RLS + Email/Password Auth).
- **Midia / CDN:** Cloudinary Unsigned Upload REST API via `XMLHttpRequest` (barra de progresso em tempo real).
- **Hospedagem:** Vercel (`vercel.json` com cleanUrls e rewrite `/admin` -> `/admin.html`) e Cloudflare Pages (`_redirects`).

## File Structure
```text
D:\site-tkst\
├── DESIGN.md                 # Tokens e especificacao visual (fonte da verdade)
├── site-tkst.md              # Plano e checklist de verificacao
├── README.md                 # Guia passo a passo (Supabase + Cloudinary + Deploy)
├── config.js                 # Configuracao central (chaves + dados do Dojo TKST)
├── config.example.js         # Modelo limpo de configuracao
├── .env.example              # Referencia de variaveis de ambiente
├── setup_supabase.sql        # Schema SQL (eventos, fotos, videos) + indices + RLS
├── vercel.json               # Configuracao de rotas e headers de seguranca/cache
├── _redirects                # Rewrite /admin para Cloudflare Pages
├── index.html                # Pagina publica do Dojo TKST
├── admin.html                # Painel Administrativo (Area do Mestre)
├── assets/
│   ├── css/
│   │   ├── tokens.css        # Variaveis CSS extraidas do DESIGN.md
│   │   ├── main.css          # Estilos do site publico e lightbox
│   │   └── admin.css         # Estilos do painel administrativo
│   ├── js/
│   │   ├── supabase-client.js # Inicializacao segura do cliente Supabase e guards
│   │   ├── media-utils.js    # Transformacoes Cloudinary, poster .jpg e YouTube Lite ID
│   │   ├── site.js           # Logica da pagina publica (Hero, Eventos, Fotos, Videos, Lightbox)
│   │   └── admin.js          # Logica do /admin (Auth, Eventos CRUD, Upload Cloudinary, Exclusao)
│   └── images/
│       ├── logo-tkst.png     # Emblema oficial TKST
│       ├── kanji-shotokan.png # Kanji vertical Shotokan
│       ├── hero-dojo.png     # Fotografia principal do Hero
│       └── dojo-training.png # Fotografia auxiliar do Dojo
```

## Task Breakdown

1. **Design Tokens e Assets Visuais (`@frontend-specialist` + `image-generator`)**
   - INPUT: Identidade TKST e especificacao visual.
   - OUTPUT: `DESIGN.md`, logos oficiais copiadas, fotografias do dojo geradas e `assets/css/tokens.css`.
   - VERIFY: Paleta, tipografia e raios consistentes com `DESIGN.md` sem roxo ou padroes genericos.

2. **Banco de Dados e Configuracoes (`@database-architect`)**
   - INPUT: Requisitos de `eventos`, `fotos`, `videos`, Auth e Cloudinary.
   - OUTPUT: `setup_supabase.sql`, `config.js`, `config.example.js`, `.env.example`, `vercel.json`, `_redirects`, `README.md`.
   - VERIFY: SQL valido com constraints, indices e politicas RLS (SELECT publico, escrita apenas `authenticated`).

3. **Camada Compartilhada de Midia e Supabase (`@frontend-specialist`)**
   - INPUT: Regras de otimizacao Cloudinary, YouTube Lite e Supabase Auth.
   - OUTPUT: `assets/js/supabase-client.js`, `assets/js/media-utils.js`.
   - VERIFY: URLs Cloudinary recebem `/upload/f_auto,q_auto,w_600,c_fill/`, `/upload/f_auto,q_auto,w_1400/` e `/upload/f_auto,q_auto/` + poster `.jpg`; YouTube extrai ID de qualquer formato de link.

4. **Site Publico do Dojo (`@frontend-specialist`)**
   - INPUT: Estrutura de 6 secoes + performance mobile-first.
   - OUTPUT: `index.html`, `assets/css/main.css`, `assets/js/site.js`.
   - VERIFY: Paginacao (12 fotos / 6 videos), filtros, Lightbox com setas/teclado/swipe, Lite Embed YouTube e Hero em `100dvh`.

5. **Painel Administrativo / Area do Mestre (`@frontend-specialist`)**
   - INPUT: Requisitos das 3 abas protegidas por Supabase Auth.
   - OUTPUT: `admin.html`, `assets/css/admin.css`, `assets/js/admin.js`.
   - VERIFY: Bloqueio sem sessao, login/logout, CRUD de eventos, multi-upload de fotos com barra de progresso XHR e envio de videos (arquivo ou YouTube).

## ✅ PHASE X COMPLETE
- [x] Todos os textos visíveis revisados (zero travessões, acentuação PT-BR revisada).
- [x] Auditorias de acessibilidade, SEO, UX e segredos executadas em `D:\site-tkst`.
- [x] Rotas `/`, `/admin` e todos os assets estáticos verificados via servidor HTTP local (HTTP 200).
