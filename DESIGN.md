---
version: 2.0
name: TKST Cyber-Dojo 3D Obsidian
description: Futuristic 3D-layered dark obsidian and Shotokan crimson design system for Tradicional Karate-Do Shotokan Tsuyoi (TKST), built as a non-scrolling viewport stage with floating modals for visitors and sponsors.
colors:
  background: "#07080C"
  surface: "#0F1219"
  surface-elevated: "#161B26"
  surface-border: "#262C3D"
  primary: "#E11D2E"
  primary-hover: "#C11524"
  on-primary: "#F5F4F0"
  text-primary: "#F5F4F0"
  text-secondary: "#C4C9D6"
  text-muted: "#8790A6"
  status-open: "#16A34A"
  status-soon: "#D97706"
  status-done: "#64748B"
  error: "#EF4444"
typography:
  display-hero:
    fontFamily: "'Barlow Condensed', sans-serif"
    fontSize: 64px
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: -0.02em
  headline-section:
    fontFamily: "'Barlow Condensed', sans-serif"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 1.06
    letterSpacing: -0.01em
  title-card:
    fontFamily: "'Plus Jakarta Sans', sans-serif"
    fontSize: 19px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.01em
  body-md:
    fontFamily: "'Plus Jakarta Sans', sans-serif"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: 0em
  label-sm:
    fontFamily: "'Plus Jakarta Sans', sans-serif"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: 0.08em
rounded:
  none: 0px
  sm: 2px
  md: 4px
  full: 9999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 36px
  2xl: 56px
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.sm}"
    height: 48px
    padding: 24px
  modal-shell:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: 28px
  input-field:
    backgroundColor: "{colors.surface-elevated}"
    textColor: "{colors.text-primary}"
    rounded: "{rounded.sm}"
    height: 46px
    padding: 14px
---

# TKST Cyber-Dojo 3D Obsidian

## Overview
Sistema visual futurista e institucional da **Tradicional Karate-Do Shotokan Tsuyoi (TKST)**, projetado para visitantes, familias e patrocinadores.
A pagina inicial e cada aba de navegacao (`Eventos`, `Fotos`, `Videos`, `Dojo & Contato`) operam em **visao de pagina cheia por troca instantanea de aba** (sem rolagem longa empilhando secoes e sem caixas modais cortando a tela) sobre o fundo 3D interativo em WebGL/Three.js.

- **Page Theme Lock:** Dark mode unico (`#07080C`), sem roxo/violeta e sem `#000000`/`#ffffff` puros.
- **Design Dials:** `DESIGN_VARIANCE: 8`, `MOTION_INTENSITY: 6`, `VISUAL_DENSITY: 4`.

## Colors
- **Canvas (`#07080C`):** Preto obsidiana profundo espacial.
- **Superficies (`#0F1219` / `#161B26`):** Paineis flutuantes escuros com `backdrop-filter` e fallback solido para `prefers-reduced-transparency`.
- **Acento Unico (`#E11D2E`):** Vermelho carmesim Shotokan em feixes de luz, acao principal (WhatsApp Fale Conosco), foco ativo e estados de destaque.

## Typography
- **Display (`Barlow Condensed` auto-hospedada):** Impacto geometrico nos titulos do Hero e cabecalhos dos modais.
- **UI & Leitura (`Plus Jakarta Sans` auto-hospedada):** Clareza maxima em agendas, formularios do painel e descricoes.
- **Regra Tipografica:** Zero travessoes (`—` ou `–`) visiveis em toda a interface.

## Layout
- **Topo fixo (`72px`):** Logo oficial + nome completo **Tradicional Karate-Do Shotokan Tsuyoi** (clicar volta a pagina inicial) + abas que trocam diretamente o conteudo da tela (`Inicio`, `Eventos`, `Fotos`, `Videos`, `Dojo & Contato`).
- **Acesso Admin Oculto:** Nenhum botao publico de "Area do Mestre" e exibido a visitantes. O acesso ocorre via `/admin`, atalho secreto discreto (5 toques na logo ou `Ctrl+Shift+M`) ou quando ja ha sessao ativa de administrador no navegador.
- **Dock Social Vertical (canto inferior direito):** Botoes empilhados verticalmente (um embaixo do outro): **WhatsApp (Fale Conosco)**, **Facebook** e **Instagram**.

## Elevation & Depth
- Fundo 3D WebGL em perspectiva + camadas translúcidas com borda tecnica de `1px` (`#262C3D`) e feixe superior carmesim nos modais.

## Shapes
- **Shape Consistency Lock:** `2px` em botoes, cards, chips e inputs; `4px` nos containers de modais; `9999px` exclusivo para os icones da barra vertical social e barra de progresso.

## Do's and Don'ts
- **Do:** Manter todas as imagens, textos, logo, unidades, horarios e links sociais editaveis pelo Painel do Mestre via tabela `site_config`; respeitar `prefers-reduced-motion`.
- **Don't:** Nunca exibir link para o portal interno de alunos (`TKST Alunos`); nunca exibir botao de login administrativo para visitantes; nunca usar roxo.
