# Site Oficial TKST - Tradicional Karatê-Dô Shotokan Tsuyoi

Site institucional futurista com cenário 3D (Three.js), navegação por abas sem rolagem longa, Área do Patrocinador com sub-abas dinâmicas, galeria otimizada no Cloudinary e Painel Administrativo (`/admin`) com CMS completo no Supabase.

## 1. Estrutura do Projeto

- `index.html`: Palco principal com cena 3D WebGL, topo com logo/nome oficial, barra vertical flutuante (WhatsApp, Facebook e Instagram) e abas completas para Eventos, Fotos (com Lightbox), Vídeos leves, Área do Patrocinador (sub-abas editáveis) e Dojo & Contato.
- `admin.html` (`/admin`): Área do Mestre protegida por Supabase Auth com reconhecimento de **Mestre Principal** vs **Auxiliar** e editor completo de todo o conteúdo do site.
- `config.js`: Chaves públicas (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET`) e valores iniciais do Dojo.
- `setup_supabase.sql`: Script SQL completo criando `administradores`, `site_config`, `eventos`, `fotos`, `videos`, índices e políticas RLS.
- `vercel.json`, `wrangler.jsonc` e `_headers`: Regras de rotas limpas (`/admin`) e cabeçalhos de cache/segurança na Vercel e na Cloudflare.

## 2. Acesso Oculto à Área do Mestre

O botão administrativo não aparece para visitantes comuns nem patrocinadores. Formas de entrar:
1. Abrir diretamente `/admin` no navegador (ex: `https://seusite.com/admin`).
2. Dar **5 cliques ou toques rápidos seguidos na logo** do topo (ou pressionar `Ctrl + Shift + M` no computador).
3. Quando um administrador estiver conectado no navegador, um atalho discreto `Painel Mestre` aparece apenas nessa sessão.

No primeiro login após rodar `setup_supabase.sql`, o primeiro e-mail autenticado é automaticamente reconhecido como **Mestre Principal**. Novos auxiliares podem ser autorizados na aba **Acessos (Equipe)** após terem e-mail e senha criados em **Authentication > Users** no Supabase.

## 3. Configurando Supabase e Cloudinary (Grátis)

1. No **Supabase** (`SQL Editor -> New query`), cole e execute todo o arquivo `setup_supabase.sql`.
2. Em **Authentication -> Users -> Add user**, cadastre o e-mail e a senha do Mestre.
3. No **Cloudinary** (`Settings -> Upload -> Upload presets`), crie um preset com **Signing Mode: Unsigned**.
4. Preencha as 4 chaves no arquivo `config.js`.

## 4. Publicar na Vercel ou Cloudflare Pages

Não exige etapa de build: publique diretamente a pasta raiz `D:\site-tkst`.
