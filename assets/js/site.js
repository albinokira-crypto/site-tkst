/**
 * Controlador do site publico TKST (Vitrine 3D + Abas em Tela Cheia + CMS Supabase).
 * - Carrega conteudo editavel da tabela site_config (mesclado com config.js)
 * - Controla fundo 3D WebGL em toda a navegacao (pausado apenas no Lightbox)
 * - Alterna entre Inicio, Eventos, Fotos, Videos e Dojo & Contato diretamente na pagina
 * - Sincroniza com window.location.hash para suportar botao Voltar no celular/PC
 * - Oculta botao administrativo de visitantes comuns; reconhece sessao admin ativa
 */

import { getSupabaseClient, isSupabaseConfigured } from "./supabase-client.js?v=20261230a";
import {
  getDefaultSiteContent,
  loadSiteContent,
  normalizeSponsorLogos,
  normalizeSponsorNeeds,
  normalizeSponsorStudents,
  resolveEditableImageUrl,
  sortEventsByConfig
} from "./site-content.js?v=20261230a";
import { initBackground3D } from "./bg-3d.js?v=20261218e";
import {
  buildWhatsAppLink,
  escapeHtml,
  extractYouTubeId,
  formatEventDate,
  getCloudinaryVideoPoster,
  getGalleryThumbUrl,
  getLightboxImageUrl,
  getOptimizedVideoUrl,
  getYouTubeEmbedUrl,
  getYouTubeThumbnailUrl,
  sanitizeUrl
} from "./media-utils.js?v=20261218e";

const PHOTOS_PAGE_SIZE = 12;
const VIDEOS_PAGE_SIZE = 6;
const VALID_TABS = new Set(["inicio", "eventos", "fotos", "videos", "patrocinador", "contato"]);
const TAB_BACKGROUND_KEYS = {
  inicio: "heroImagemUrl",
  eventos: "eventosBgUrl",
  fotos: "fotosBgUrl",
  videos: "videosBgUrl",
  patrocinador: "patrocinadorBgUrl",
  contato: "contatoBgUrl"
};
const DEFAULT_CATEGORIES = ["Exame de Faixa", "Campeonatos", "Treinos"];

const DEMO_EVENTS = [
  {
    id: "demo-1",
    titulo: "Exame Oficial de Graduação Kyu",
    data_evento: "2026-12-19",
    horario: "09h00",
    local: "QG TKST (Capela)",
    descricao: "Avaliação prática de Kihon, Kata e Kumite para alunos da faixa branca à marrom.",
    status: "Inscrições Abertas",
    link_inscricao: ""
  },
  {
    id: "demo-2",
    titulo: "Seminário Técnico de Kata Shotokan",
    data_evento: "2027-01-24",
    horario: "14h30",
    local: "Santo Aleixo",
    descricao: "Imersão nos princípios de Kime, Zanshin e ritmo nos katas tradicionais.",
    status: "Em Breve",
    link_inscricao: ""
  }
];

const DEMO_PHOTOS = [
  {
    id: "demo-f1",
    url: "./assets/images/dojo-training.jpg",
    legenda: "Treino de Kumite tradicional com foco em precisão e distância.",
    categoria: "Treinos"
  },
  {
    id: "demo-f2",
    url: "./assets/images/hero-dojo.jpg",
    legenda: "Concentração antes do início da sessão no tatame.",
    categoria: "Exame de Faixa"
  }
];

const state = {
  siteInfo: null,
  activeTab: "inicio",
  activeSponsorSubtabIdx: 0,
  bg3d: { setPaused: () => {} },

  eventsLoaded: false,
  mediaInitialized: false,

  photos: [],
  albumPhotos: [],
  albumCategoryKey: "",
  albumLoadPromise: null,
  photoOffset: 0,
  photoCategory: "Todos",
  hasMorePhotos: false,
  loadingPhotos: false,

  videos: [],
  videoOffset: 0,
  videoCategory: "Todos",
  hasMoreVideos: false,
  loadingVideos: false,

  lightboxPhotos: [],
  lightboxIndex: 0,
  lightboxRenderToken: 0,
  bgSwapToken: 0,
  lastFocusedElement: null,
  logoTapCount: 0,
  logoTapTimer: null
};

const dom = {
  bg3dCanvas: document.getElementById("bg3dCanvas"),
  heroBgImg: document.getElementById("heroBgImg"),
  brandHomeLink: document.getElementById("brandHomeLink"),
  brandLogoImg: document.getElementById("brandLogoImg"),
  headerDojoName: document.getElementById("headerDojoName"),
  headerDojoSub: document.getElementById("headerDojoSub"),
  masterShortcutBtn: document.getElementById("masterShortcutBtn"),

  menuToggle: document.getElementById("menuToggle"),
  mobileDrawer: document.getElementById("mobileDrawer"),
  tabTriggers: document.querySelectorAll("[data-tab-trigger]"),
  views: {
    inicio: document.getElementById("view-inicio"),
    eventos: document.getElementById("view-eventos"),
    fotos: document.getElementById("view-fotos"),
    videos: document.getElementById("view-videos"),
    patrocinador: document.getElementById("view-patrocinador"),
    contato: document.getElementById("view-contato")
  },

  heroEyebrow: document.getElementById("heroEyebrow"),
  heroTitle: document.getElementById("heroTitle"),
  heroQuote: document.getElementById("heroQuote"),
  heroWhatsappBtn: document.getElementById("heroWhatsappBtn"),
  heroCtaLabel: document.getElementById("heroCtaLabel"),
  homeRankingList: document.getElementById("homeRankingList"),
  rankingStatusBadge: document.getElementById("rankingStatusBadge"),
  rankingMetaText: document.getElementById("rankingMetaText"),
  setupNotice: document.getElementById("setupNotice"),
  setupNoticeClose: document.getElementById("setupNoticeClose"),

  dockWhatsapp: document.getElementById("dockWhatsapp"),
  dockFacebook: document.getElementById("dockFacebook"),
  dockInstagram: document.getElementById("dockInstagram"),
  mobileHeroSocials: document.getElementById("mobileHeroSocials"),
  mobileDockWhatsapp: document.getElementById("mobileDockWhatsapp"),
  mobileDockFacebook: document.getElementById("mobileDockFacebook"),
  mobileDockInstagram: document.getElementById("mobileDockInstagram"),

  eventosViewTitle: document.getElementById("eventosViewTitle"),
  eventosViewSubtitle: document.getElementById("eventosViewSubtitle"),
  fotosViewTitle: document.getElementById("fotosViewTitle"),
  fotosViewSubtitle: document.getElementById("fotosViewSubtitle"),
  videosViewTitle: document.getElementById("videosViewTitle"),
  videosViewSubtitle: document.getElementById("videosViewSubtitle"),
  patrocinadorViewTitle: document.getElementById("patrocinadorViewTitle"),
  patrocinadorViewSubtitle: document.getElementById("patrocinadorViewSubtitle"),
  sponsorSubtabsBar: document.getElementById("sponsorSubtabsBar"),
  sponsorSubtabPanel: document.getElementById("sponsorSubtabPanel"),
  contatoViewTitle: document.getElementById("contatoViewTitle"),
  contatoViewSubtitle: document.getElementById("contatoViewSubtitle"),

  eventsList: document.getElementById("eventsList"),
  photoFilters: document.getElementById("photoFilters"),
  photosGrid: document.getElementById("photosGrid"),
  photosLoadMoreWrap: document.getElementById("photosLoadMoreWrap"),
  photosLoadMoreBtn: document.getElementById("photosLoadMoreBtn"),
  videoFilters: document.getElementById("videoFilters"),
  videosGrid: document.getElementById("videosGrid"),
  videosLoadMoreWrap: document.getElementById("videosLoadMoreWrap"),
  videosLoadMoreBtn: document.getElementById("videosLoadMoreBtn"),

  modalInfoBox: document.getElementById("modalInfoBox"),
  modalCredRow: document.getElementById("modalCredRow"),
  modalSobreTitle: document.getElementById("modalSobreTitle"),
  modalSobreText: document.getElementById("modalSobreText"),
  modalSensei: document.getElementById("modalSensei"),
  modalCnpj: document.getElementById("modalCnpj"),
  modalFiliacao: document.getElementById("modalFiliacao"),
  modalScheduleList: document.getElementById("modalScheduleList"),
  modalWhatsappBtn: document.getElementById("modalWhatsappBtn"),
  modalMatriculaBtn: document.getElementById("modalMatriculaBtn"),
  modalSocialLinks: document.getElementById("modalSocialLinks"),

  lightboxModal: document.getElementById("lightboxModal"),
  lightboxMediaWrap: document.getElementById("lightboxMediaWrap"),
  lightboxImg: document.getElementById("lightboxImg"),
  lightboxSpinner: document.getElementById("lightboxSpinner"),
  lightboxMeta: document.getElementById("lightboxMeta"),
  lightboxCaption: document.getElementById("lightboxCaption"),
  lightboxCategory: document.getElementById("lightboxCategory"),
  lightboxCounter: document.getElementById("lightboxCounter"),
  lightboxCloseBtn: document.getElementById("lightboxCloseBtn"),
  lightboxPrevBtn: document.getElementById("lightboxPrevBtn"),
  lightboxNextBtn: document.getElementById("lightboxNextBtn"),
  examConfirmedModal: document.getElementById("examConfirmedModal"),
  examModalTitle: document.getElementById("examModalTitle"),
  examModalMeta: document.getElementById("examModalMeta"),
  examModalTypeBadge: document.getElementById("examModalTypeBadge"),
  examModalCount: document.getElementById("examModalCount"),
  examModalBody: document.getElementById("examModalBody"),
  examModalCloseBtn: document.getElementById("examModalCloseBtn"),
  publicToastContainer: document.getElementById("publicToastContainer")
};

// ============================================================================
// Inicializacao
// ============================================================================

document.addEventListener("DOMContentLoaded", async () => {
  setupNavigation();
  setupSecretAdminAccess();
  setupLightbox();
  setupExamModal();

  window.requestAnimationFrame(() => {
    initBackground3D(dom.bg3dCanvas).then((ctrl) => {
      state.bg3d = ctrl;
    });
  });

  setupHomeRanking();
  state.siteInfo = getDefaultSiteContent();
  hydrateSiteContent(state.siteInfo);

  // Abre automaticamente a aba se o visitante entrou por link direto (ex: #fotos)
  const initialHash = window.location.hash.replace("#", "").toLowerCase();
  if (VALID_TABS.has(initialHash) && initialHash !== "inicio") {
    switchTabView(initialHash, { updateHash: false });
  } else {
    trackSiteVisit("inicio");
  }

  if (!isSupabaseConfigured()) {
    dom.setupNotice.hidden = false;
    if (dom.setupNoticeClose) {
      dom.setupNoticeClose.addEventListener("click", () => {
        dom.setupNotice.hidden = true;
      });
    }
    return;
  }

  state.siteInfo = await loadSiteContent();
  hydrateSiteContent(state.siteInfo);
  if (Array.isArray(state.loadedEvents) && state.loadedEvents.length) {
    renderEvents(sortEventsByConfig(state.loadedEvents, state.siteInfo));
  }
  checkActiveAdminShortcut();
});

// ============================================================================
// Hidratacao Dinamica do CMS (Logo, Textos, Imagens, Unidades e Redes)
// ============================================================================

function preloadTabBackgrounds(info) {
  if (!info) return;
  const fallbackHero = resolveEditableImageUrl(info.heroImagemUrl, "./assets/images/hero-dojo.jpg", "f_auto,q_auto,w_1600");
  Object.values(TAB_BACKGROUND_KEYS).forEach((key) => {
    const raw = info[key];
    if (!raw || typeof raw !== "string" || !raw.trim()) return;
    const resolved = resolveEditableImageUrl(raw, fallbackHero, "f_auto,q_auto,w_1600");
    if (resolved) getCachedImageEntry(resolved);
  });
}

function applyTabBackground(tabName) {
  if (!dom.heroBgImg || !state.siteInfo) return;

  const info = state.siteInfo;
  const bgKey = TAB_BACKGROUND_KEYS[tabName] || "heroImagemUrl";
  const rawCustom = tabName !== "inicio" ? (info[bgKey] || "").trim() : "";
  const fallbackHero = resolveEditableImageUrl(
    info.heroImagemUrl,
    "./assets/images/hero-dojo.jpg",
    "f_auto,q_auto,w_1600"
  );
  const targetSrc = rawCustom
    ? resolveEditableImageUrl(rawCustom, fallbackHero, "f_auto,q_auto,w_1600")
    : fallbackHero;

  const bgCfg = (info.tabBgConfig && info.tabBgConfig[tabName]) || {};
  const fit = bgCfg.fit === "contain" ? "contain" : "cover";
  const pos = bgCfg.pos || "center center";
  const defaultOpacity = tabName === "inicio" ? 45 : 32;
  const opacityVal = Number.isFinite(Number(bgCfg.opacity))
    ? Math.min(95, Math.max(10, Number(bgCfg.opacity)))
    : defaultOpacity;

  dom.heroBgImg.style.setProperty("--bg-fit", fit);
  dom.heroBgImg.style.setProperty("--bg-pos", pos);
  dom.heroBgImg.style.setProperty("--bg-opacity", String(opacityVal / 100));

  document.body.classList.toggle("has-custom-tab-bg", Boolean(rawCustom && tabName !== "inicio"));

  if (!targetSrc || dom.heroBgImg.dataset.bgSrc === targetSrc) return;

  const swapToken = ++state.bgSwapToken;
  const isFirstPaint = !dom.heroBgImg.dataset.bgSrc;
  if (isFirstPaint) {
    dom.heroBgImg.dataset.bgSrc = targetSrc;
    dom.heroBgImg.src = targetSrc;
    return;
  }

  const swapWithFade = () => {
    dom.heroBgImg.dataset.bgSrc = targetSrc;
    dom.heroBgImg.classList.add("is-switching");
    window.setTimeout(() => {
      if (swapToken !== state.bgSwapToken) return;
      dom.heroBgImg.src = targetSrc;
      window.requestAnimationFrame(() => {
        dom.heroBgImg.classList.remove("is-switching");
      });
    }, 110);
  };

  const entry = getCachedImageEntry(targetSrc);
  if (entry && entry.status === "ready") {
    swapWithFade();
    return;
  }

  if (!entry) return;
  entry.promise.then((resolved) => {
    if (swapToken !== state.bgSwapToken || resolved.status !== "ready") return;
    swapWithFade();
  });
}

// ============================================================================
// Ranking do Simulado (Integrado ao TKST Alunos via /api/ranking)
// ============================================================================

function setupHomeRanking() {
  if (!dom.homeRankingList) return;
  state.lastRankingFetchAt = 0;
  loadHomeRanking();

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state.activeTab === "inicio" && Date.now() - state.lastRankingFetchAt > 5000) {
      loadHomeRanking();
    }
  });

  window.addEventListener("focus", () => {
    if (state.activeTab === "inicio" && Date.now() - state.lastRankingFetchAt > 5000) {
      loadHomeRanking();
    }
  });

  window.addEventListener("pageshow", () => {
    if (state.activeTab === "inicio" && Date.now() - state.lastRankingFetchAt > 3000) {
      loadHomeRanking();
    }
  });

  window.setInterval(() => {
    if (!document.hidden && state.activeTab === "inicio") {
      loadHomeRanking();
    }
  }, 60000);
}

const RANKING_CACHE_KEY = "tkst_home_ranking_cache_v3";
const RANKING_FALLBACK_ENDPOINT = "https://site-tkst.albino-kira.workers.dev/api/ranking";

async function fetchRankingPayload() {
  const ts = Date.now();
  const isLocalHost =
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "localhost" ||
    window.location.protocol === "file:";
  const endpoints = isLocalHost
    ? [`/api/ranking?_=${ts}`, `${RANKING_FALLBACK_ENDPOINT}?_=${ts}`]
    : [`/api/ranking?_=${ts}`, `/api/ranking?_=${ts + 1}`];

  let lastErr = null;
  for (let i = 0; i < endpoints.length; i += 1) {
    try {
      if (i > 0) {
        await new Promise((r) => window.setTimeout(r, 450));
      }
      const res = await fetch(endpoints[i], { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data?.ok) throw new Error(data?.error || "Falha ao carregar ranking");
      try {
        localStorage.setItem(RANKING_CACHE_KEY, JSON.stringify(data));
      } catch {
        // Ignora indisponibilidade de storage
      }
      return data;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Ranking indisponivel");
}

async function loadHomeRanking() {
  if (!dom.homeRankingList || state.loadingRanking) return;
  state.loadingRanking = true;
  state.lastRankingFetchAt = Date.now();

  try {
    const data = await fetchRankingPayload();
    renderHomeRanking(data);
  } catch {
    let cachedData = null;
    try {
      const raw = localStorage.getItem(RANKING_CACHE_KEY);
      if (raw) cachedData = JSON.parse(raw);
    } catch {
      cachedData = null;
    }

    if (cachedData?.ok && Array.isArray(cachedData.top10) && cachedData.top10.length) {
      renderHomeRanking({ ...cachedData, fromLocalCache: true });
      return;
    }

    if (dom.rankingMetaText) {
      dom.rankingMetaText.textContent = "Ranking indisponível no momento.";
    }
    dom.homeRankingList.innerHTML =
      '<div class="ranking-empty">Não foi possível sincronizar o ranking do simulado agora.</div>';
  } finally {
    state.loadingRanking = false;
  }
}

function renderHomeRanking(data) {
  const top10 = Array.isArray(data.top10) ? data.top10 : [];
  const paused = Boolean(data.rankingPaused);

  if (dom.rankingStatusBadge) {
    dom.rankingStatusBadge.textContent = paused ? "Pausado" : "Oficial";
    dom.rankingStatusBadge.classList.toggle("is-paused", paused);
  }

  if (dom.rankingMetaText) {
    const total = Number(data.totalRanked || top10.length);
    const refDate = data.updatedAt ? new Date(data.updatedAt) : new Date();
    const timeLabel = refDate.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
    const statusSuffix = data.fromLocalCache || data.stale ? " (último salvo)" : "";
    dom.rankingMetaText.textContent = total > 0
      ? `${total} aluno(s) pontuando · Atualizado às ${timeLabel}${statusSuffix} · TKST Alunos`
      : `Aguardando primeiras notas · Atualizado às ${timeLabel} · TKST Alunos`;
  }

  if (!top10.length) {
    dom.homeRankingList.innerHTML =
      '<div class="ranking-empty">Nenhum aluno classificado no ranking ainda.</div>';
    return;
  }

  dom.homeRankingList.innerHTML = top10
    .map((item, idx) => {
      const rank = item.rank || idx + 1;
      const medal = rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `${rank}º`;
      const topClass = rank <= 3 ? `is-top-${rank}` : "";
      const metaLine = [item.belt, item.dojo].filter(Boolean).join(" · ");
      const pts = Math.round(Number(item.points || 0) * 100) / 100;
      const ptsFormatted = String(pts).replace(".", ",");
      const ptsText = `${pts > 0 ? "+" : ""}${ptsFormatted} pts`;

      return `
        <div class="ranking-row ${topClass}">
          <div class="ranking-row-left">
            <span class="ranking-pos" aria-hidden="true">${medal}</span>
            <div class="ranking-info">
              <span class="ranking-name" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
              <span class="ranking-details">${escapeHtml(metaLine)}</span>
            </div>
          </div>
          <span class="ranking-pts">${escapeHtml(ptsText)}</span>
        </div>
      `;
    })
    .join("");
}

function hydrateSiteContent(info) {
  const logoSrc = resolveEditableImageUrl(info.logoUrl, "./assets/images/logo-tkst.png", "f_auto,q_auto,w_480");

  if (dom.brandLogoImg) dom.brandLogoImg.src = logoSrc;
  preloadTabBackgrounds(info);
  applyTabBackground(state.activeTab);

  if (dom.headerDojoName) {
    const topName = (info.nomeCompleto || "").trim();
    dom.headerDojoName.textContent = topName;
    dom.headerDojoName.hidden = !topName;
  }
  if (dom.headerDojoSub) {
    const subParts = [info.nomeCurto, info.subtitulo]
      .map((p) => String(p || "").trim())
      .filter(Boolean);
    dom.headerDojoSub.textContent = "";
    if (subParts.length >= 2) {
      const primaryEl = document.createElement("span");
      primaryEl.className = "brand-sub-primary";
      primaryEl.textContent = subParts[0];

      const sepEl = document.createElement("span");
      sepEl.className = "brand-sub-sep";
      sepEl.setAttribute("aria-hidden", "true");
      sepEl.textContent = " · ";

      const secondaryEl = document.createElement("span");
      secondaryEl.className = "brand-sub-secondary";
      secondaryEl.textContent = subParts.slice(1).join(" · ");

      dom.headerDojoSub.append(primaryEl, sepEl, secondaryEl);
    } else if (subParts.length === 1) {
      const singleEl = document.createElement("span");
      singleEl.className = "brand-sub-primary";
      singleEl.textContent = subParts[0];
      dom.headerDojoSub.append(singleEl);
    }
    dom.headerDojoSub.hidden = subParts.length === 0;
  }
  if (dom.brandHomeLink && info.nomeCompleto) {
    dom.brandHomeLink.setAttribute("aria-label", `Voltar para a página inicial - ${info.nomeCompleto}`);
  }

  if (dom.heroEyebrow) {
    const eyebrowVal = String(info.heroEyebrow ?? "").trim();
    dom.heroEyebrow.textContent = eyebrowVal;
    dom.heroEyebrow.hidden = !eyebrowVal;
  }
  if (dom.heroTitle) {
    const heroTitleVal = String(info.heroTitulo ?? "").trim();
    dom.heroTitle.textContent = heroTitleVal;
    dom.heroTitle.hidden = !heroTitleVal;
  }
  if (dom.heroQuote) {
    const heroQuoteVal = String(info.fraseKarate ?? "").trim();
    dom.heroQuote.textContent = heroQuoteVal;
    dom.heroQuote.hidden = !heroQuoteVal;
  }
  if (dom.heroCtaLabel) dom.heroCtaLabel.textContent = info.heroCtaTexto || "Fale Conosco no WhatsApp";

  // Titulos e subtitulos das abas
  if (dom.eventosViewTitle) dom.eventosViewTitle.textContent = info.eventosTitulo || "Calendário de Eventos";
  if (dom.eventosViewSubtitle) dom.eventosViewSubtitle.textContent = info.eventosSubtitulo || "";
  if (dom.fotosViewTitle) dom.fotosViewTitle.textContent = info.fotosTitulo || "Galeria de Fotos";
  if (dom.fotosViewSubtitle) dom.fotosViewSubtitle.textContent = info.fotosSubtitulo || "";
  if (dom.videosViewTitle) dom.videosViewTitle.textContent = info.videosTitulo || "Galeria de Vídeos";
  if (dom.videosViewSubtitle) dom.videosViewSubtitle.textContent = info.videosSubtitulo || "";
  if (dom.patrocinadorViewTitle) dom.patrocinadorViewTitle.textContent = info.patrocinadorTitulo || "Área do Patrocinador";
  if (dom.patrocinadorViewSubtitle) dom.patrocinadorViewSubtitle.textContent = info.patrocinadorSubtitulo || "";
  renderSponsorSection(info);
  if (dom.contatoViewTitle) dom.contatoViewTitle.textContent = info.contatoTitulo || "Unidades, Horários e Contato";
  if (dom.contatoViewSubtitle) dom.contatoViewSubtitle.textContent = info.contatoSubtitulo || "";

  // WhatsApp e Redes Sociais (barra flutuante no desktop + hero acima da citacao no celular)
  const hasWhatsappNum = Boolean(String(info.whatsappNumero || "").replace(/\D/g, ""));
  const waHref = buildWhatsAppLink(info.whatsappNumero, info.whatsappMensagem);
  [dom.heroWhatsappBtn, dom.modalWhatsappBtn].forEach((el) => {
    if (el) el.href = waHref;
  });
  [dom.dockWhatsapp, dom.mobileDockWhatsapp].forEach((el) => {
    if (!el) return;
    el.href = waHref;
    el.hidden = !hasWhatsappNum;
  });

  const hasFb = bindSocialDockLink([dom.dockFacebook, dom.mobileDockFacebook], info.facebookUrl, "Facebook");
  const hasIg = bindSocialDockLink([dom.dockInstagram, dom.mobileDockInstagram], info.instagramUrl, "Instagram");
  if (dom.mobileHeroSocials) {
    dom.mobileHeroSocials.hidden = !(hasWhatsappNum || hasFb || hasIg);
  }

  // Conteudo da aba Dojo & Horarios (campos vazios ficam ocultos automaticamente)
  const sobreTitleVal = String(info.sobreTitulo || "").trim();
  const sobreTextVal = String(info.sobreTexto || "").trim();
  const senseiVal = String(info.senseiResponsavel || "").trim();
  const cnpjVal = String(info.cnpj || "").trim();
  const filiacaoVal = String(info.subtitulo || "").trim();

  if (dom.modalSobreTitle) {
    dom.modalSobreTitle.textContent = sobreTitleVal;
    dom.modalSobreTitle.hidden = !sobreTitleVal;
  }
  if (dom.modalSobreText) {
    dom.modalSobreText.textContent = sobreTextVal;
    dom.modalSobreText.hidden = !sobreTextVal;
  }
  if (dom.modalSensei) {
    dom.modalSensei.textContent = senseiVal;
    dom.modalSensei.hidden = !senseiVal;
  }
  if (dom.modalCnpj) {
    dom.modalCnpj.textContent = cnpjVal ? `CNPJ ${cnpjVal}` : "";
    dom.modalCnpj.hidden = !cnpjVal;
  }
  if (dom.modalFiliacao) {
    dom.modalFiliacao.textContent = filiacaoVal;
    dom.modalFiliacao.hidden = !filiacaoVal;
  }
  const hasCred = Boolean(senseiVal || cnpjVal || filiacaoVal);
  if (dom.modalCredRow) dom.modalCredRow.hidden = !hasCred;
  if (dom.modalInfoBox) dom.modalInfoBox.hidden = !(sobreTitleVal || sobreTextVal || hasCred);

  if (dom.modalScheduleList) {
    const normalizeDojoKey = (name) =>
      String(name || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ");

    const unidades = Array.isArray(info.unidades) ? info.unidades : [];
    const horarios = Array.isArray(info.horarios) ? info.horarios : [];
    const usedScheduleIdx = new Set();

    const mergedDojos = [];
    unidades.forEach((u) => {
      const nome = String(u?.nome || "").trim();
      const professor = String(u?.professor || "").trim();
      const endereco = String(u?.endereco || "").trim();
      const telefone = String(u?.telefone || "").trim();
      const key = normalizeDojoKey(nome);
      const linhas = [];

      if (key) {
        horarios.forEach((h, hIdx) => {
          if (normalizeDojoKey(h?.unidade) === key) {
            usedScheduleIdx.add(hIdx);
            if (Array.isArray(h?.linhas)) {
              h.linhas.forEach((l) => {
                const clean = String(l || "").trim();
                if (clean) linhas.push(clean);
              });
            }
          }
        });
      }

      if (nome || professor || endereco || linhas.length || telefone) {
        mergedDojos.push({ nome, professor, endereco, linhas, telefone });
      }
    });

    horarios.forEach((h, hIdx) => {
      if (usedScheduleIdx.has(hIdx)) return;
      const nome = String(h?.unidade || "").trim();
      const linhas = Array.isArray(h?.linhas)
        ? h.linhas.map((l) => String(l || "").trim()).filter(Boolean)
        : [];
      if (nome || linhas.length) {
        mergedDojos.push({ nome, professor: "", endereco: "", linhas, telefone: "" });
      }
    });

    dom.modalScheduleList.innerHTML = mergedDojos
      .map((dojo) => {
        const phoneDigits = dojo.telefone.replace(/\D/g, "");
        const phoneHtml = dojo.telefone
          ? phoneDigits
            ? `<a class="dojo-card-phone" href="tel:${escapeHtml(phoneDigits)}">${escapeHtml(dojo.telefone)}</a>`
            : `<span class="dojo-card-phone">${escapeHtml(dojo.telefone)}</span>`
          : "";

        return `
          <div class="schedule-item dojo-unified-card">
            ${dojo.nome ? `<span class="schedule-group dojo-card-name">${escapeHtml(dojo.nome)}</span>` : ""}
            ${dojo.professor ? `<span class="dojo-card-professor">${escapeHtml(dojo.professor)}</span>` : ""}
            ${dojo.endereco ? `<span class="dojo-card-address">${escapeHtml(dojo.endereco)}</span>` : ""}
            ${
              dojo.linhas.length
                ? `<div class="dojo-card-hours">${dojo.linhas.map((l) => `<span class="schedule-time">${escapeHtml(l)}</span>`).join("")}</div>`
                : ""
            }
            ${phoneHtml}
          </div>
        `;
      })
      .join("");
  }

  const safeMat = sanitizeUrl(info.matriculaUrl);
  if (dom.modalMatriculaBtn) {
    if (safeMat) {
      dom.modalMatriculaBtn.href = safeMat;
      dom.modalMatriculaBtn.hidden = false;
    } else {
      dom.modalMatriculaBtn.hidden = true;
    }
  }

  if (dom.modalSocialLinks) {
    const socialPills = [];
    const fb = sanitizeUrl(info.facebookUrl);
    const ig = sanitizeUrl(info.instagramUrl);
    if (fb && fb !== "https://facebook.com/") {
      socialPills.push(`<a class="social-pill" href="${escapeHtml(fb)}" target="_blank" rel="noopener noreferrer">Facebook Oficial</a>`);
    }
    if (ig && ig !== "https://instagram.com/") {
      socialPills.push(`<a class="social-pill" href="${escapeHtml(ig)}" target="_blank" rel="noopener noreferrer">Instagram Oficial</a>`);
    }
    dom.modalSocialLinks.innerHTML = socialPills.join("");
  }
}

function resolveConfiguredSocialUrl(url) {
  const safe = sanitizeUrl(url);
  if (!safe) return "";
  try {
    const parsed = new URL(safe);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/+$/, "");
    if ((host === "facebook.com" || host === "instagram.com") && !path) {
      return "";
    }
  } catch {
    return "";
  }
  return safe;
}

function bindSocialDockLink(anchors, url) {
  const list = Array.isArray(anchors) ? anchors : [anchors];
  const configuredUrl = resolveConfiguredSocialUrl(url);
  const isVisible = Boolean(configuredUrl);

  list.forEach((anchor) => {
    if (!anchor) return;
    anchor.hidden = !isVisible;
    anchor.href = configuredUrl || "#contato";
    anchor.onclick = null;
  });

  return isVisible;
}

function renderSponsorSection(info) {
  if (!dom.sponsorSubtabsBar || !dom.sponsorSubtabPanel) return;

  const subabas = Array.isArray(info.patrocinadorSubabas) ? info.patrocinadorSubabas : [];
  if (!subabas.length) {
    dom.sponsorSubtabsBar.replaceChildren();
    renderEmptyState(
      dom.sponsorSubtabPanel,
      "Nenhuma sub-aba cadastrada",
      "O Mestre pode adicionar sub-abas e conteúdos na Área do Patrocinador pelo painel administrativo."
    );
    return;
  }

  state.activeSponsorSubtabIdx = Math.min(state.activeSponsorSubtabIdx, subabas.length - 1);

  dom.sponsorSubtabsBar.innerHTML = subabas
    .map(
      (sub, idx) => `
        <button
          type="button"
          class="sponsor-subtab-btn ${idx === state.activeSponsorSubtabIdx ? "is-active" : ""}"
          role="tab"
          aria-selected="${idx === state.activeSponsorSubtabIdx ? "true" : "false"}"
          data-sponsor-subtab="${idx}"
        >
          ${escapeHtml(sub.nome || `Sub-aba ${idx + 1}`)}
        </button>
      `
    )
    .join("");

  dom.sponsorSubtabsBar.querySelectorAll("[data-sponsor-subtab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeSponsorSubtabIdx = Number(btn.dataset.sponsorSubtab);
      dom.sponsorSubtabsBar.querySelectorAll("[data-sponsor-subtab]").forEach((other, idx) => {
        const active = idx === state.activeSponsorSubtabIdx;
        other.classList.toggle("is-active", active);
        other.setAttribute("aria-selected", String(active));
      });
      renderActiveSponsorSubtab(info, subabas);
    });
  });

  renderActiveSponsorSubtab(info, subabas);
}

function buildSponsorLogosGridHtml(logos) {
  if (!logos.length) return "";
  const cards = logos
    .map((logo, idx) => {
      const imgUrl = resolveEditableImageUrl(logo.url, logo.url, "f_auto,q_auto,w_600,c_limit");
      const sponsorName = (logo.nome || "").trim();
      const altText = sponsorName || `Patrocinador oficial ${idx + 1} TKST`;
      const content = `
        <div class="sponsor-logo-card">
          <img src="${escapeHtml(imgUrl)}" alt="${escapeHtml(altText)}" loading="lazy" decoding="async">
        </div>
        ${sponsorName ? `<span class="sponsor-logo-name">${escapeHtml(sponsorName)}</span>` : ""}
      `;
      if (logo.link) {
        return `<a class="sponsor-logo-item sponsor-logo-link" href="${escapeHtml(logo.link)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(altText)}">${content}</a>`;
      }
      return `<div class="sponsor-logo-item">${content}</div>`;
    })
    .join("");

  return `<div class="sponsor-logos-grid">${cards}</div>`;
}

const WA_NEED_ICON_SVG = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9L3 21"></path><path d="M9 10a.5.5 0 0 0 1 0V9a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1"></path></svg>`;
const CHECK_DONATED_SVG = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"></polyline></svg>`;

function buildSponsorStampHtml({ badgeText, logoUrl, sponsorName, ariaLabel, fallbackAlt }) {
  const donorLogo = logoUrl
    ? resolveEditableImageUrl(logoUrl, logoUrl, "f_auto,q_auto,w_400,c_limit")
    : "";
  const cleanName = String(sponsorName || "").trim();
  return `
    <div class="sponsor-need-donated-stamp" aria-label="${escapeHtml(ariaLabel)}">
      ${
        donorLogo
          ? `
            <div class="sponsor-need-donor-logo">
              <img src="${escapeHtml(donorLogo)}" alt="${escapeHtml(cleanName || fallbackAlt)}" loading="lazy" decoding="async">
            </div>
          `
          : ""
      }
      <div class="sponsor-need-donated-meta">
        <span class="sponsor-need-donated-badge">${CHECK_DONATED_SVG}<span>${escapeHtml(badgeText)}</span></span>
        ${cleanName ? `<span class="sponsor-need-donor-name">${escapeHtml(cleanName)}</span>` : ""}
      </div>
    </div>
  `;
}

function buildSponsorNeedsListHtml(necessidades, whatsappNumero, subName) {
  if (!necessidades.length) return "";
  const rows = necessidades
    .map((need, idx) => {
      const itemNum = idx + 1;
      if (need.doado) {
        const donorName = (need.patrocinadorNome || "").trim();
        return `
          <li class="sponsor-need-row is-donated">
            <span class="sponsor-need-num" aria-label="Item ${itemNum} doado">${itemNum}</span>
            <div class="sponsor-need-desc">${escapeHtml(need.descricao)}</div>
            ${buildSponsorStampHtml({
              badgeText: "Doado",
              logoUrl: need.patrocinadorLogoUrl,
              sponsorName: donorName,
              ariaLabel: `Item ${itemNum} já doado${donorName ? ` por ${donorName}` : ""}`,
              fallbackAlt: `Patrocinador do item ${itemNum}`
            })}
          </li>
        `;
      }

      const productHref = need.produtoUrl ? sanitizeUrl(need.produtoUrl, "") : "";
      const waHref = buildWhatsAppLink(
        whatsappNumero,
        `Oss! Gostaria de ajudar o Dojo TKST com o item ${itemNum} (${subName}): ${need.descricao}`
      );
      return `
        <li class="sponsor-need-row">
          <span class="sponsor-need-num" aria-label="Item ${itemNum}">${itemNum}</span>
          <div class="sponsor-need-content">
            <div class="sponsor-need-desc">${escapeHtml(need.descricao)}</div>
            ${
              productHref
                ? `<a class="sponsor-need-product-link" href="${escapeHtml(productHref)}" target="_blank" rel="noopener noreferrer" aria-label="Ver produto do item ${itemNum}">Ver produto &#8599;</a>`
                : ""
            }
          </div>
          <a
            class="btn sponsor-need-wa-btn"
            href="${escapeHtml(waHref)}"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Ajude com este Item ${itemNum} no WhatsApp"
          >
            ${WA_NEED_ICON_SVG}
            <span>Ajude com este Item</span>
          </a>
        </li>
      `;
    })
    .join("");

  return `<ol class="sponsor-needs-list">${rows}</ol>`;
}

function buildSponsorAdoptListHtml(alunos, whatsappNumero) {
  if (!alunos.length) return "";
  const rows = alunos
    .map((student, idx) => {
      const photoUrl = sanitizeUrl(student.fotoUrl, "./assets/images/logo-tkst.png") || "./assets/images/logo-tkst.png";
      const grad = student.graduacao || "Em formação";
      const dojo = student.dojo || "TKST";

      if (student.patrocinado) {
        const donorName = (student.patrocinadorNome || "").trim();
        return `
          <li class="sponsor-adopt-card is-donated">
            <div class="sponsor-adopt-photo-box">
              <img src="${escapeHtml(photoUrl)}" alt="Foto de ${escapeHtml(student.nome)}" loading="lazy" decoding="async" onerror="this.src='./assets/images/logo-tkst.png'">
            </div>
            <div class="sponsor-adopt-info">
              <div class="sponsor-adopt-name">${escapeHtml(student.nome)}</div>
              <div class="sponsor-adopt-meta-line">
                <span>${escapeHtml(dojo)}</span>
                <span class="sponsor-adopt-sep" aria-hidden="true">|</span>
                <span>${escapeHtml(grad)}</span>
              </div>
              <div class="sponsor-adopt-need-line">
                <span class="sponsor-adopt-need-text">${escapeHtml(student.descricao)}</span>
                ${student.valor ? `<span class="sponsor-adopt-valor-pill">${escapeHtml(student.valor)}</span>` : ""}
              </div>
            </div>
            ${buildSponsorStampHtml({
              badgeText: "Patrocinado",
              logoUrl: student.patrocinadorLogoUrl,
              sponsorName: donorName,
              ariaLabel: `Aluno ${student.nome} já patrocinado${donorName ? ` por ${donorName}` : ""}`,
              fallbackAlt: `Patrocinador de ${student.nome}`
            })}
          </li>
        `;
      }

      const valueNote = student.valor ? ` (${student.valor})` : "";
      const waHref = buildWhatsAppLink(
        whatsappNumero,
        `Oss! Gostaria de patrocinar o(a) aluno(a) ${student.nome} (${dojo} - ${grad}): ${student.descricao}${valueNote}.`
      );
      return `
        <li class="sponsor-adopt-card">
          <div class="sponsor-adopt-photo-box">
            <img src="${escapeHtml(photoUrl)}" alt="Foto de ${escapeHtml(student.nome)}" loading="lazy" decoding="async" onerror="this.src='./assets/images/logo-tkst.png'">
          </div>
          <div class="sponsor-adopt-info">
            <div class="sponsor-adopt-name">${escapeHtml(student.nome)}</div>
            <div class="sponsor-adopt-meta-line">
              <span>${escapeHtml(dojo)}</span>
              <span class="sponsor-adopt-sep" aria-hidden="true">|</span>
              <span>${escapeHtml(grad)}</span>
            </div>
            <div class="sponsor-adopt-need-line">
              <span class="sponsor-adopt-need-text">${escapeHtml(student.descricao)}</span>
              ${student.valor ? `<span class="sponsor-adopt-valor-pill">${escapeHtml(student.valor)}</span>` : ""}
            </div>
          </div>
          <a
            class="btn sponsor-need-wa-btn"
            href="${escapeHtml(waHref)}"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Apadrinhar ${escapeHtml(student.nome || `aluno ${idx + 1}`)} no WhatsApp"
          >
            ${WA_NEED_ICON_SVG}
            <span>Apadrinhar este Aluno</span>
          </a>
        </li>
      `;
    })
    .join("");

  return `<ul class="sponsor-adopt-list">${rows}</ul>`;
}

function renderActiveSponsorSubtab(info, subabas) {
  const item = subabas[state.activeSponsorSubtabIdx];
  if (!item) return;

  const imgSrc = item.imagemUrl
    ? resolveEditableImageUrl(item.imagemUrl, "", "f_auto,q_auto,w_1200")
    : "";
  const showConteudo = item.exibirConteudo !== false;
  const paragraphs = showConteudo
    ? String(item.conteudo || "")
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];
  const logos = normalizeSponsorLogos(item.logos);
  const logosGridHtml = buildSponsorLogosGridHtml(logos);
  const needs = normalizeSponsorNeeds(item.necessidades);
  const alunos = normalizeSponsorStudents(item.alunos);
  const isAdoptTab = item.id === "sub-adote" || /adote/i.test(String(item.nome || ""));
  const isNeedsTab = !isAdoptTab && (item.id === "sub-necessidades" || /precis|necessid/i.test(String(item.nome || "")));
  const needsListHtml = needs.length
    ? buildSponsorNeedsListHtml(needs, info.whatsappNumero, item.nome || "Do que precisamos")
    : isNeedsTab
      ? '<div class="sponsor-needs-empty">Nenhum item cadastrado no momento. Em breve divulgaremos as necessidades do Dojo.</div>'
      : "";
  const adoptListHtml = alunos.length
    ? buildSponsorAdoptListHtml(alunos, info.whatsappNumero)
    : isAdoptTab
      ? '<div class="sponsor-needs-empty">Nenhum aluno disponível para apadrinhamento no momento. Em breve atualizaremos a lista.</div>'
      : "";

  const ctaLabel = (item.ctaTexto || "").trim();
  const customHref = sanitizeUrl(item.ctaUrl);
  const waHref = buildWhatsAppLink(
    info.whatsappNumero,
    `Oss! Gostaria de saber mais sobre: ${item.nome || "Patrocínio TKST"}.`
  );
  const ctaHref = customHref || waHref;
  const isOnlyStack = !paragraphs.length && !ctaLabel && !imgSrc;

  if (isOnlyStack) {
    dom.sponsorSubtabPanel.innerHTML = `
      <div class="sponsor-stage sponsor-stage-logos-only">
        <h3 class="sponsor-stage-title">${escapeHtml(item.titulo || item.nome || "")}</h3>
        ${logosGridHtml}
        ${needsListHtml}
        ${adoptListHtml}
      </div>
    `;
    return;
  }

  dom.sponsorSubtabPanel.innerHTML = `
    <div class="sponsor-stage ${imgSrc ? "sponsor-stage-with-img" : ""}">
      <div>
        <h3 class="sponsor-stage-title">${escapeHtml(item.titulo || item.nome || "")}</h3>
        ${
          paragraphs.length
            ? `
              <div class="sponsor-stage-body">
                ${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
              </div>
            `
            : ""
        }
        ${
          ctaLabel
            ? `
              <div class="sponsor-stage-actions">
                <a class="btn btn-primary" href="${escapeHtml(ctaHref)}" target="_blank" rel="noopener noreferrer">
                  ${escapeHtml(ctaLabel)}
                </a>
              </div>
            `
            : ""
        }
      </div>
      ${
        imgSrc
          ? `
            <div class="sponsor-stage-media">
              <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.titulo || item.nome || "TKST Patrocinador")}" decoding="async">
            </div>
          `
          : ""
      }
      ${logosGridHtml ? `<div class="sponsor-stage-logos-wrap">${logosGridHtml}</div>` : ""}
      ${needsListHtml ? `<div class="sponsor-stage-needs-wrap">${needsListHtml}</div>` : ""}
      ${adoptListHtml ? `<div class="sponsor-stage-needs-wrap">${adoptListHtml}</div>` : ""}
    </div>
  `;
}

// ============================================================================
// Acesso Secreto / Reconhecimento de Sessao Admin
// ============================================================================

async function checkActiveAdminShortcut() {
  const supabase = getSupabaseClient();
  if (!supabase || !dom.masterShortcutBtn) return;

  try {
    const { data } = await supabase.auth.getSession();
    if (!data?.session?.user?.email) return;

    const { data: adminRow } = await supabase
      .from("administradores")
      .select("nivel, ativo")
      .eq("email", data.session.user.email.toLowerCase())
      .maybeSingle();

    if (!adminRow || adminRow.ativo) {
      dom.masterShortcutBtn.hidden = false;
    }
  } catch {
    // Mantem oculto em caso de erro
  }
}

function setupSecretAdminAccess() {
  if (dom.brandHomeLink) {
    dom.brandHomeLink.addEventListener("click", (event) => {
      event.preventDefault();
      toggleMobileDrawer(false);
      switchTabView("inicio");

      state.logoTapCount += 1;
      window.clearTimeout(state.logoTapTimer);
      state.logoTapTimer = window.setTimeout(() => {
        state.logoTapCount = 0;
      }, 1500);

      if (state.logoTapCount >= 5) {
        state.logoTapCount = 0;
        window.location.href = "/admin";
      }
    });
  }

  document.addEventListener("keydown", (event) => {
    if (event.ctrlKey && event.shiftKey && event.key.toLowerCase() === "m") {
      event.preventDefault();
      window.location.href = "/admin";
    }
  });
}

// ============================================================================
// Alternancia Direta de Abas em Tela Cheia (sem Modal)
// ============================================================================

function setupNavigation() {
  dom.tabTriggers.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tabTrigger;
      toggleMobileDrawer(false);
      switchTabView(target);
    });
  });

  if (dom.menuToggle) {
    dom.menuToggle.addEventListener("click", () => toggleMobileDrawer());
  }

  window.addEventListener("hashchange", () => {
    const nextTab = window.location.hash.replace("#", "").toLowerCase() || "inicio";
    if (VALID_TABS.has(nextTab) && nextTab !== state.activeTab) {
      switchTabView(nextTab, { updateHash: false });
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !dom.mobileDrawer.hidden) {
      toggleMobileDrawer(false);
    }
  });
}

function toggleMobileDrawer(forceOpen) {
  if (!dom.mobileDrawer || !dom.menuToggle) return;
  const next = typeof forceOpen === "boolean" ? forceOpen : dom.mobileDrawer.hidden;
  dom.mobileDrawer.hidden = !next;
  dom.menuToggle.setAttribute("aria-expanded", String(next));
}

function switchTabView(tabName, options = { updateHash: true }) {
  if (!VALID_TABS.has(tabName) || !dom.views[tabName]) return;

  state.activeTab = tabName;
  document.body.classList.toggle("is-subview", tabName !== "inicio");
  applyTabBackground(tabName);
  trackSiteVisit(tabName);

  Object.entries(dom.views).forEach(([key, section]) => {
    section.hidden = key !== tabName;
  });

  document.querySelectorAll(".nav-tab-btn, .drawer-link").forEach((btn) => {
    btn.classList.toggle("is-active", btn.dataset.tabTrigger === tabName);
  });

  if (options.updateHash && window.location.hash !== `#${tabName}`) {
    history.pushState(null, "", `#${tabName}`);
  }

  window.scrollTo({ top: 0, behavior: "instant" });

  if (tabName === "eventos" && !state.eventsLoaded) {
    state.eventsLoaded = true;
    if (isSupabaseConfigured()) {
      loadEvents();
    } else {
      renderEvents(DEMO_EVENTS);
    }
  }

  if ((tabName === "fotos" || tabName === "videos") && !state.mediaInitialized) {
    state.mediaInitialized = true;
    if (isSupabaseConfigured()) {
      loadCategoriesAndInitialMedia();
    } else {
      renderDemoMedia();
    }
  }
}

// ============================================================================
// Eventos
// ============================================================================

const VISIT_SESSION_KEY = "tkst_visit_session_counted_v1";
const VISIT_TABS_KEY = "tkst_visit_tabs_seen_v1";

function trackSiteVisit(tabName) {
  if (!VALID_TABS.has(tabName)) return;
  const host = window.location.hostname;
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    window.location.protocol === "file:" ||
    navigator.webdriver === true
  ) {
    return;
  }

  let isNewSession = false;
  let seenTabs = [];
  try {
    isNewSession = !sessionStorage.getItem(VISIT_SESSION_KEY);
    const rawTabs = sessionStorage.getItem(VISIT_TABS_KEY);
    if (rawTabs) {
      const parsed = JSON.parse(rawTabs);
      if (Array.isArray(parsed)) seenTabs = parsed;
    }
    if (!isNewSession && seenTabs.includes(tabName)) {
      return;
    }
    if (isNewSession) {
      sessionStorage.setItem(VISIT_SESSION_KEY, "1");
    }
    if (!seenTabs.includes(tabName)) {
      seenTabs.push(tabName);
      sessionStorage.setItem(VISIT_TABS_KEY, JSON.stringify(seenTabs));
    }
  } catch {
    return;
  }

  try {
    fetch("/api/visita", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aba: tabName, novaSessao: isNewSession }),
      keepalive: true
    }).catch(() => {});
  } catch {
    // Falha silenciosa para nao impactar a experiencia do visitante
  }
}

async function loadEvents() {
  dom.eventsList.innerHTML = Array.from({ length: 3 })
    .map(() => '<div class="skeleton-box skeleton-event" aria-hidden="true"></div>')
    .join("");

  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("eventos")
    .select("id, titulo, data_evento, horario, local, descricao, status, link_inscricao")
    .order("data_evento", { ascending: true });

  if (error) {
    renderEmptyState(dom.eventsList, "Não foi possível carregar os eventos", "Tente recarregar a página em instantes.");
    return;
  }

  state.loadedEvents = data || [];
  renderEvents(sortEventsByConfig(state.loadedEvents, state.siteInfo));
}

function getStatusBadgeClass(status) {
  if (status === "Inscrições Abertas") return "status-open";
  if (status === "Realizado") return "status-done";
  return "status-soon";
}

const EXAM_DAN_RE = /\b(dan|shodan|nidan|sandan|yondan|godan|rokudan|nanadan|hachidan|kudan|judan|faixa\s+preta)\b/i;
const EXAM_KYU_RE = /\bkyu\b/i;

function detectPublicExamType(ev) {
  const raw = `${ev?.titulo || ""} ${ev?.descricao || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const hasDan = EXAM_DAN_RE.test(raw);
  const hasKyu = EXAM_KYU_RE.test(raw);
  if (hasDan && hasKyu) return "misto";
  if (hasDan) return "dan";
  if (hasKyu) return "kyu";
  return null;
}

function isBeltExamEvent(ev) {
  const raw = `${ev?.titulo || ""} ${ev?.descricao || ""}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return /\bexame\b/.test(raw) || EXAM_KYU_RE.test(raw) || EXAM_DAN_RE.test(raw);
}

function formatExamTypeLabel(examType) {
  if (examType === "dan") return "Exame de Dan";
  if (examType === "kyu") return "Exame de Kyu";
  if (examType === "misto") return "Kyu e Dan";
  return "Exame de Faixa";
}

function closeExamModal() {
  if (!dom.examConfirmedModal) return;
  dom.examConfirmedModal.hidden = true;
  document.body.style.overflow = "";
}

function setupExamModal() {
  if (!dom.examConfirmedModal) return;
  if (dom.examModalCloseBtn) {
    dom.examModalCloseBtn.addEventListener("click", closeExamModal);
  }
  dom.examConfirmedModal.querySelectorAll("[data-exam-modal-close]").forEach((el) => {
    el.addEventListener("click", closeExamModal);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !dom.examConfirmedModal.hidden) {
      closeExamModal();
    }
  });
}

async function openExamConfirmedModal(ev) {
  if (!dom.examConfirmedModal || !dom.examModalBody) return;

  const examType = detectPublicExamType(ev);
  const dateObj = formatEventDate(ev.data_evento);
  const metaParts = [
    ev.data_evento ? `${dateObj.day} ${dateObj.month} ${dateObj.year}` : "",
    ev.horario ? `Horário: ${ev.horario}` : "",
    ev.local ? ev.local : ""
  ].filter(Boolean);

  if (dom.examModalTitle) dom.examModalTitle.textContent = ev.titulo || "Exame de Faixa";
  if (dom.examModalMeta) dom.examModalMeta.textContent = metaParts.join(" · ");
  if (dom.examModalTypeBadge) {
    const label = formatExamTypeLabel(examType);
    dom.examModalTypeBadge.textContent = label;
    dom.examModalTypeBadge.className = `exam-type-badge ${examType === "dan" ? "is-dan" : examType === "kyu" ? "is-kyu" : ""}`;
    dom.examModalTypeBadge.hidden = false;
  }
  if (dom.examModalCount) dom.examModalCount.textContent = "Buscando...";

  dom.examModalBody.innerHTML =
    '<div class="exam-modal-loading">Carregando alunos confirmados no TKST Dojô...</div>';
  dom.examConfirmedModal.hidden = false;
  document.body.style.overflow = "hidden";
  dom.examModalCloseBtn?.focus();

  try {
    const params = new URLSearchParams();
    if (ev.data_evento) params.set("data", ev.data_evento);
    if (ev.titulo) params.set("titulo", ev.titulo);
    if (ev.descricao) params.set("descricao", ev.descricao);
    if (examType) params.set("tipo", examType);

    const res = await fetch(`/api/exames-confirmados?${params.toString()}`, {
      cache: "no-store",
      headers: { Accept: "application/json" }
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || "Não foi possível carregar os confirmados.");
    }

    const list = Array.isArray(data.confirmados) ? data.confirmados : [];
    const resolvedType = data.examType || examType;
    if (dom.examModalTypeBadge) {
      dom.examModalTypeBadge.textContent = formatExamTypeLabel(resolvedType);
      dom.examModalTypeBadge.className = `exam-type-badge ${resolvedType === "dan" ? "is-dan" : resolvedType === "kyu" ? "is-kyu" : ""}`;
    }
    if (dom.examModalCount) {
      dom.examModalCount.textContent =
        list.length === 1 ? "1 confirmado" : `${list.length} confirmados`;
    }

    if (!data.matched || !list.length) {
      dom.examModalBody.innerHTML =
        '<div class="exam-modal-empty">Nenhum aluno com status confirmado neste exame até o momento.</div>';
      return;
    }

    dom.examModalBody.innerHTML = `
      <ul class="exam-confirmed-list">
        ${list
          .map((student) => {
            const photoUrl =
              sanitizeUrl(student.fotoUrl, "./assets/images/logo-tkst.png") ||
              "./assets/images/logo-tkst.png";
            return `
              <li class="exam-confirmed-item">
                <img
                  class="exam-confirmed-photo"
                  src="${escapeHtml(photoUrl)}"
                  alt="Foto de ${escapeHtml(student.nome)}"
                  loading="lazy"
                  onerror="this.src='./assets/images/logo-tkst.png'"
                >
                <div class="exam-confirmed-info">
                  <strong class="exam-confirmed-name">${escapeHtml(student.nome)}</strong>
                  <span class="exam-confirmed-dojo">${escapeHtml(student.dojo || "TKST")}</span>
                  <div class="exam-confirmed-belts">
                    <span class="exam-belt-pill">${escapeHtml(student.faixaAtual)}</span>
                    <span class="exam-belt-arrow" aria-hidden="true">&#8594;</span>
                    <span class="exam-belt-pill is-next">${escapeHtml(student.proximaFaixa)}</span>
                  </div>
                </div>
              </li>
            `;
          })
          .join("")}
      </ul>
    `;
  } catch (err) {
    if (dom.examModalCount) dom.examModalCount.textContent = "";
    dom.examModalBody.innerHTML = `<div class="exam-modal-empty">${escapeHtml(
      err?.message || "Não foi possível consultar a lista de confirmados agora."
    )}</div>`;
  }
}

function renderEvents(events) {
  if (!events.length) {
    renderEmptyState(
      dom.eventsList,
      "Nenhum evento cadastrado no momento",
      "Novos exames de faixa, seminários e campeonatos aparecerão aqui em breve."
    );
    return;
  }

  const featuredIdx = events.findIndex((ev) => ev.status !== "Realizado");
  const targetFeatured = featuredIdx >= 0 ? featuredIdx : 0;

  dom.eventsList.innerHTML = events
    .map((ev, index) => {
      const dateObj = formatEventDate(ev.data_evento);
      const isFeatured = index === targetFeatured;
      const safeLink = sanitizeUrl(ev.link_inscricao);
      const canRegister = safeLink && ev.status !== "Realizado";
      const isExam = isBeltExamEvent(ev);
      const examType = isExam ? detectPublicExamType(ev) : null;

      return `
        <article
          class="event-card ${isFeatured ? "event-card-featured" : ""} ${isExam ? "event-card-clickable" : ""}"
          ${isExam ? `data-exam-idx="${index}" role="button" tabindex="0" aria-label="Ver alunos confirmados em ${escapeHtml(ev.titulo)}"` : ""}
        >
          <div class="event-date-box">
            <span class="event-day">${escapeHtml(dateObj.day)}</span>
            <span class="event-month-year">${escapeHtml(dateObj.month)} ${escapeHtml(dateObj.year)}</span>
          </div>

          <div class="event-body">
            <div class="event-badges-row">
              <span class="status-badge ${getStatusBadgeClass(ev.status)}">${escapeHtml(ev.status)}</span>
              ${
                examType
                  ? `<span class="exam-type-badge ${examType === "dan" ? "is-dan" : examType === "kyu" ? "is-kyu" : ""}">${escapeHtml(examType.toUpperCase())}</span>`
                  : ""
              }
            </div>
            <h3 class="event-title">${escapeHtml(ev.titulo)}</h3>
            <p class="event-desc">${escapeHtml(ev.descricao)}</p>
            <div class="event-meta-row">
              <span>Local: ${escapeHtml(ev.local)}</span>
              ${ev.horario ? `<span>Horário: ${escapeHtml(ev.horario)}</span>` : ""}
            </div>
          </div>

          <div class="event-actions">
            ${
              isExam
                ? `<button type="button" class="btn btn-glass btn-sm" data-open-exam-btn="${index}">Ver Alunos Confirmados</button>`
                : ""
            }
            ${
              canRegister
                ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(safeLink)}" target="_blank" rel="noopener noreferrer">Inscrever-se</a>`
                : ""
            }
          </div>
        </article>
      `;
    })
    .join("");

  dom.eventsList.querySelectorAll("[data-exam-idx]").forEach((card) => {
    const idx = Number(card.dataset.examIdx);
    const ev = events[idx];
    if (!ev) return;

    card.addEventListener("click", (event) => {
      if (event.target.closest("a")) return;
      openExamConfirmedModal(ev);
    });

    card.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        if (event.target.closest("a")) return;
        event.preventDefault();
        openExamConfirmedModal(ev);
      }
    });
  });

  dom.eventsList.querySelectorAll("[data-open-exam-btn]").forEach((btn) => {
    btn.addEventListener("click", (event) => {
      event.stopPropagation();
      const ev = events[Number(btn.dataset.openExamBtn)];
      if (ev) openExamConfirmedModal(ev);
    });
  });
}

// ============================================================================
// Fotos (12 por vez + Lightbox) e Videos (6 por vez + Lite Embed)
// ============================================================================

async function loadCategoriesAndInitialMedia() {
  const supabase = getSupabaseClient();
  const [photoCatRes, videoCatRes] = await Promise.all([
    supabase.from("fotos").select("categoria"),
    supabase.from("videos").select("categoria")
  ]);

  const photoCats = mergeCategories(photoCatRes.data || []);
  const videoCats = mergeCategories(videoCatRes.data || []);

  renderFilterPills(dom.photoFilters, photoCats, state.photoCategory, (cat) => {
    if (cat === state.photoCategory) return;
    state.photoCategory = cat;
    loadPhotos({ reset: true });
  });

  renderFilterPills(dom.videoFilters, videoCats, state.videoCategory, (cat) => {
    if (cat === state.videoCategory) return;
    state.videoCategory = cat;
    loadVideos({ reset: true });
  });

  dom.photosLoadMoreBtn.addEventListener("click", () => loadPhotos({ reset: false }));
  dom.videosLoadMoreBtn.addEventListener("click", () => loadVideos({ reset: false }));

  await Promise.all([loadPhotos({ reset: true }), loadVideos({ reset: true })]);
}

function mergeCategories(rows) {
  const existing = new Set();
  (rows || []).forEach((row) => {
    if (row?.categoria && row.categoria.trim()) {
      existing.add(row.categoria.trim());
    }
  });

  if (!existing.size) return [];

  const ordered = DEFAULT_CATEGORIES.filter((cat) => existing.has(cat));
  const extras = Array.from(existing)
    .filter((cat) => !DEFAULT_CATEGORIES.includes(cat))
    .sort((a, b) => a.localeCompare(b, "pt-BR"));

  return ["Todos", ...ordered, ...extras];
}

function renderFilterPills(container, categories, activeCategory, onSelect) {
  if (!categories.length) {
    container.innerHTML = "";
    container.hidden = true;
    return;
  }

  container.hidden = false;
  container.innerHTML = categories
    .map(
      (cat) => `
        <button
          type="button"
          class="filter-btn ${cat === activeCategory ? "is-active" : ""}"
          role="tab"
          aria-selected="${cat === activeCategory ? "true" : "false"}"
          data-category="${escapeHtml(cat)}"
        >
          ${escapeHtml(cat)}
        </button>
      `
    )
    .join("");

  container.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const selected = btn.dataset.category;
      container.querySelectorAll(".filter-btn").forEach((other) => {
        const match = other.dataset.category === selected;
        other.classList.toggle("is-active", match);
        other.setAttribute("aria-selected", String(match));
      });
      onSelect(selected);
    });
  });
}

async function loadPhotos({ reset }) {
  if (state.loadingPhotos) return;
  state.loadingPhotos = true;

  if (reset) {
    state.photos = [];
    state.albumPhotos = [];
    state.albumCategoryKey = "";
    state.albumLoadPromise = null;
    state.photoOffset = 0;
    dom.photosLoadMoreWrap.hidden = true;
    dom.photosGrid.innerHTML = Array.from({ length: 6 })
      .map(() => '<div class="skeleton-box skeleton-photo" aria-hidden="true"></div>')
      .join("");
    ensureFullAlbumIndex(state.photoCategory);
  } else {
    dom.photosLoadMoreBtn.disabled = true;
    dom.photosLoadMoreBtn.textContent = "Carregando...";
  }

  const supabase = getSupabaseClient();
  let query = supabase
    .from("fotos")
    .select("id, url, legenda, categoria, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(state.photoOffset, state.photoOffset + PHOTOS_PAGE_SIZE - 1);

  if (state.photoCategory !== "Todos") {
    query = query.eq("categoria", state.photoCategory);
  }

  const { data, count, error } = await query;
  state.loadingPhotos = false;
  dom.photosLoadMoreBtn.disabled = false;
  dom.photosLoadMoreBtn.textContent = "Carregar mais fotos";

  if (error) {
    if (reset) renderEmptyState(dom.photosGrid, "Erro ao carregar fotos", "Tente recarregar a página em instantes.");
    return;
  }

  const incoming = data || [];
  state.photos = reset ? incoming : [...state.photos, ...incoming];
  state.photoOffset += incoming.length;
  state.hasMorePhotos = typeof count === "number" ? state.photos.length < count : incoming.length === PHOTOS_PAGE_SIZE;

  renderPhotos();
}

function renderPhotos() {
  if (!state.photos.length) {
    dom.photosLoadMoreWrap.hidden = true;
    renderEmptyState(dom.photosGrid, "Nenhuma foto nesta categoria", "As imagens publicadas aparecerão aqui automaticamente.");
    return;
  }

  dom.photosGrid.innerHTML = state.photos
    .map((foto, index) => {
      const thumbUrl = getGalleryThumbUrl(foto.url);
      const caption = foto.legenda || foto.categoria || "Registro do Dojo TKST";
      return `
        <article class="photo-card">
          <button
            type="button"
            class="photo-trigger"
            data-photo-index="${index}"
            aria-label="Ampliar foto: ${escapeHtml(caption)}"
          >
            <div class="photo-thumb">
              <img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(caption)}" loading="lazy" decoding="async">
            </div>
          </button>
          <div class="photo-caption-bar">
            <span class="photo-category-label">${escapeHtml(foto.categoria)}</span>
            ${foto.legenda ? `<p class="photo-caption-text">${escapeHtml(foto.legenda)}</p>` : ""}
          </div>
        </article>
      `;
    })
    .join("");

  dom.photosGrid.querySelectorAll(".photo-trigger").forEach((btn) => {
    btn.addEventListener("click", () => openLightbox(Number(btn.dataset.photoIndex)));
  });

  dom.photosLoadMoreWrap.hidden = !state.hasMorePhotos;
}

async function loadVideos({ reset }) {
  if (state.loadingVideos) return;
  state.loadingVideos = true;

  if (reset) {
    state.videos = [];
    state.videoOffset = 0;
    dom.videosLoadMoreWrap.hidden = true;
    dom.videosGrid.innerHTML = Array.from({ length: 2 })
      .map(() => '<div class="skeleton-box skeleton-video" aria-hidden="true"></div>')
      .join("");
  } else {
    dom.videosLoadMoreBtn.disabled = true;
    dom.videosLoadMoreBtn.textContent = "Carregando...";
  }

  const supabase = getSupabaseClient();
  let query = supabase
    .from("videos")
    .select("id, titulo, categoria, origem, url, youtube_id, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(state.videoOffset, state.videoOffset + VIDEOS_PAGE_SIZE - 1);

  if (state.videoCategory !== "Todos") {
    query = query.eq("categoria", state.videoCategory);
  }

  const { data, count, error } = await query;
  state.loadingVideos = false;
  dom.videosLoadMoreBtn.disabled = false;
  dom.videosLoadMoreBtn.textContent = "Carregar mais vídeos";

  if (error) {
    if (reset) renderEmptyState(dom.videosGrid, "Erro ao carregar vídeos", "Tente recarregar a página em instantes.");
    return;
  }

  const incoming = data || [];
  state.videos = reset ? incoming : [...state.videos, ...incoming];
  state.videoOffset += incoming.length;
  state.hasMoreVideos = typeof count === "number" ? state.videos.length < count : incoming.length === VIDEOS_PAGE_SIZE;

  renderVideos();
}

function renderVideos() {
  if (!state.videos.length) {
    dom.videosLoadMoreWrap.hidden = true;
    renderEmptyState(dom.videosGrid, "Nenhum vídeo nesta categoria", "Os vídeos publicados pelo Dojo aparecerão aqui.");
    return;
  }

  dom.videosGrid.innerHTML = state.videos
    .map((video) => {
      const isYoutube = video.origem === "youtube";
      const ytId = isYoutube ? video.youtube_id || extractYouTubeId(video.url) : "";

      if (isYoutube && ytId) {
        const thumb = getYouTubeThumbnailUrl(ytId);
        return `
          <article class="video-card">
            <div class="video-stage">
              <button
                type="button"
                class="lite-yt-trigger"
                data-yt-id="${escapeHtml(ytId)}"
                data-yt-title="${escapeHtml(video.titulo)}"
                aria-label="Reproduzir vídeo: ${escapeHtml(video.titulo)}"
              >
                <img src="${escapeHtml(thumb)}" alt="${escapeHtml(video.titulo)}" loading="lazy" decoding="async" class="video-poster-img">
                <span class="lite-yt-play" aria-hidden="true">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                    <polygon points="6 4 20 12 6 20 6 4"></polygon>
                  </svg>
                </span>
              </button>
            </div>
            <div class="video-meta">
              <div class="video-meta-top">
                <span class="video-cat">${escapeHtml(video.categoria)}</span>
                <span class="video-source-label">YouTube</span>
              </div>
              <h3 class="video-title">${escapeHtml(video.titulo)}</h3>
            </div>
          </article>
        `;
      }

      const videoUrl = getOptimizedVideoUrl(video.url);
      const posterUrl = getCloudinaryVideoPoster(video.url);

      return `
        <article class="video-card">
          <div class="video-stage">
            <video controls preload="none" playsinline ${posterUrl ? `poster="${escapeHtml(posterUrl)}"` : ""} aria-label="${escapeHtml(video.titulo)}">
              <source src="${escapeHtml(videoUrl)}">
              Seu navegador não suporta reprodução de vídeo HTML5.
            </video>
          </div>
          <div class="video-meta">
            <div class="video-meta-top">
              <span class="video-cat">${escapeHtml(video.categoria)}</span>
              <span class="video-source-label">Dojo TKST</span>
            </div>
            <h3 class="video-title">${escapeHtml(video.titulo)}</h3>
          </div>
        </article>
      `;
    })
    .join("");

  dom.videosGrid.querySelectorAll(".lite-yt-trigger").forEach((btn) => {
    btn.addEventListener("click", () => {
      const ytId = btn.dataset.ytId;
      const title = btn.dataset.ytTitle || "Vídeo TKST";
      const embedUrl = getYouTubeEmbedUrl(ytId);
      const stage = btn.closest(".video-stage");
      if (!stage || !embedUrl) return;

      const iframe = document.createElement("iframe");
      iframe.src = embedUrl;
      iframe.title = title;
      iframe.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
      iframe.allowFullscreen = true;
      stage.replaceChildren(iframe);
    });
  });

  dom.videosLoadMoreWrap.hidden = !state.hasMoreVideos;
}

// ============================================================================
// Lightbox Modal (Album Completo + Preload Inteligente + Transicoes)
// ============================================================================

const LIGHTBOX_CACHE_LIMIT = 48;
const lightboxImageCache = new Map();

async function ensureFullAlbumIndex(category) {
  if (!isSupabaseConfigured()) {
    state.albumPhotos = state.photos.slice();
    state.albumCategoryKey = category;
    return state.albumPhotos;
  }

  if (state.albumCategoryKey === category && state.albumPhotos.length) {
    return state.albumPhotos;
  }

  if (state.albumLoadPromise && state.albumCategoryKey === category) {
    return state.albumLoadPromise;
  }

  const targetCategory = category;
  state.albumCategoryKey = targetCategory;

  const supabase = getSupabaseClient();
  let query = supabase
    .from("fotos")
    .select("id, url, legenda, categoria, created_at")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (targetCategory !== "Todos") {
    query = query.eq("categoria", targetCategory);
  }

  state.albumLoadPromise = query
    .then(({ data, error }) => {
      if (state.photoCategory !== targetCategory) return [];
      if (error || !Array.isArray(data) || !data.length) {
        return state.photos;
      }
      state.albumPhotos = data;
      return state.albumPhotos;
    })
    .catch(() => state.photos);

  return state.albumLoadPromise;
}

function getCachedImageEntry(rawUrl) {
  const url = sanitizeUrl(rawUrl);
  if (!url) return null;
  if (lightboxImageCache.has(url)) return lightboxImageCache.get(url);

  if (lightboxImageCache.size >= LIGHTBOX_CACHE_LIMIT) {
    const oldestKey = lightboxImageCache.keys().next().value;
    if (oldestKey) lightboxImageCache.delete(oldestKey);
  }

  const img = new Image();
  img.decoding = "async";

  const entry = {
    url,
    status: "loading",
    img,
    promise: null
  };

  entry.promise = new Promise((resolve) => {
    const finalizeReady = async () => {
      try {
        if (typeof img.decode === "function") {
          await img.decode();
        }
      } catch {
        // Ignora erro de decode e exibe normalmente pelo onload
      }
      entry.status = "ready";
      resolve(entry);
    };

    img.onload = finalizeReady;
    img.onerror = () => {
      entry.status = "error";
      resolve(entry);
    };
  });

  img.src = url;
  if (img.complete && img.naturalWidth > 0) {
    entry.status = "ready";
    entry.promise = Promise.resolve(entry);
  }

  lightboxImageCache.set(url, entry);
  return entry;
}

function isUrlReadyInBrowserCache(rawUrl) {
  const url = sanitizeUrl(rawUrl);
  if (!url) return false;
  const cached = lightboxImageCache.get(url);
  if (cached?.status === "ready") return true;

  const probe = new Image();
  probe.src = url;
  return probe.complete && probe.naturalWidth > 0;
}

function preloadLightboxNeighbors(index) {
  const list = state.lightboxPhotos;
  const total = list.length;
  if (total <= 1) return;

  const offsets = [1, -1, 2, -2, 3];
  const visited = new Set([index]);

  offsets.forEach((step) => {
    const targetIdx = ((index + step) % total + total) % total;
    if (visited.has(targetIdx)) return;
    visited.add(targetIdx);
    const foto = list[targetIdx];
    if (foto?.url) getCachedImageEntry(getLightboxImageUrl(foto.url));
  });
}

function triggerLightboxTransition(direction) {
  if (dom.lightboxMediaWrap) {
    dom.lightboxMediaWrap.classList.remove("anim-open", "anim-next", "anim-prev");
    void dom.lightboxMediaWrap.offsetWidth;
    const animClass = direction > 0 ? "anim-next" : direction < 0 ? "anim-prev" : "anim-open";
    dom.lightboxMediaWrap.classList.add(animClass);
  }

  if (dom.lightboxMeta) {
    dom.lightboxMeta.classList.remove("anim-meta");
    void dom.lightboxMeta.offsetWidth;
    dom.lightboxMeta.classList.add("anim-meta");
  }
}

function setupLightbox() {
  if (!dom.lightboxModal) return;

  dom.lightboxCloseBtn.addEventListener("click", closeLightbox);
  dom.lightboxPrevBtn.addEventListener("click", () => stepLightbox(-1));
  dom.lightboxNextBtn.addEventListener("click", () => stepLightbox(1));

  dom.lightboxModal.querySelectorAll("[data-lightbox-close]").forEach((el) => {
    el.addEventListener("click", closeLightbox);
  });

  document.addEventListener("keydown", (event) => {
    if (dom.lightboxModal.hidden) return;
    if (event.key === "Escape") closeLightbox();
    if (event.key === "ArrowLeft") stepLightbox(-1);
    if (event.key === "ArrowRight") stepLightbox(1);
  });

  let touchStartX = 0;
  dom.lightboxModal.addEventListener("touchstart", (event) => {
    touchStartX = event.changedTouches[0]?.clientX || 0;
  }, { passive: true });

  dom.lightboxModal.addEventListener("touchend", (event) => {
    const endX = event.changedTouches[0]?.clientX || 0;
    const delta = endX - touchStartX;
    if (Math.abs(delta) > 48) stepLightbox(delta > 0 ? -1 : 1);
  }, { passive: true });
}

async function openLightbox(gridIndex) {
  if (!state.photos.length) return;
  const clickedPhoto = state.photos[Math.max(0, Math.min(gridIndex, state.photos.length - 1))];
  if (!clickedPhoto) return;

  state.lastFocusedElement = document.activeElement;

  const hasAlbumReady = state.albumCategoryKey === state.photoCategory && state.albumPhotos.length > 0;
  if (hasAlbumReady) {
    state.lightboxPhotos = state.albumPhotos;
    const matchedIdx = state.albumPhotos.findIndex((p) => p.id === clickedPhoto.id);
    state.lightboxIndex = matchedIdx >= 0 ? matchedIdx : Math.min(gridIndex, state.albumPhotos.length - 1);
  } else {
    state.lightboxPhotos = state.photos;
    state.lightboxIndex = Math.max(0, Math.min(gridIndex, state.photos.length - 1));
  }

  dom.lightboxModal.hidden = false;
  state.bg3d.setPaused(true);
  renderLightboxFrame(0);
  dom.lightboxCloseBtn.focus();

  if (!hasAlbumReady && isSupabaseConfigured()) {
    const openedCategory = state.photoCategory;
    const fullAlbum = await ensureFullAlbumIndex(openedCategory);
    if (dom.lightboxModal.hidden || state.photoCategory !== openedCategory || !fullAlbum.length) return;

    const currentPhoto = state.lightboxPhotos[state.lightboxIndex] || clickedPhoto;
    state.lightboxPhotos = fullAlbum;
    const syncedIdx = fullAlbum.findIndex((p) => p.id === currentPhoto.id);
    if (syncedIdx >= 0) state.lightboxIndex = syncedIdx;

    updateLightboxControlsAndCounter();
    preloadLightboxNeighbors(state.lightboxIndex);
  }
}

function closeLightbox() {
  state.lightboxRenderToken += 1;
  dom.lightboxModal.hidden = true;
  dom.lightboxImg.src = "";
  if (dom.lightboxSpinner) dom.lightboxSpinner.hidden = true;
  if (dom.lightboxMediaWrap) {
    dom.lightboxMediaWrap.classList.remove("is-loading", "is-pending-swap", "anim-open", "anim-next", "anim-prev");
  }
  state.bg3d.setPaused(false);
  if (state.lastFocusedElement && typeof state.lastFocusedElement.focus === "function") {
    state.lastFocusedElement.focus();
  }
}

function stepLightbox(direction) {
  const list = state.lightboxPhotos;
  if (!list.length) return;
  state.lightboxIndex = (state.lightboxIndex + direction + list.length) % list.length;
  renderLightboxFrame(direction);
}

function updateLightboxControlsAndCounter() {
  const list = state.lightboxPhotos;
  const foto = list[state.lightboxIndex];
  if (!foto) return;

  dom.lightboxCategory.textContent = foto.categoria || "Galeria TKST";
  dom.lightboxCaption.textContent = foto.legenda || "";
  dom.lightboxCounter.textContent = `${state.lightboxIndex + 1} / ${list.length}`;

  const multiple = list.length > 1;
  dom.lightboxPrevBtn.hidden = !multiple;
  dom.lightboxNextBtn.hidden = !multiple;
}

function renderLightboxFrame(direction = 0) {
  const list = state.lightboxPhotos;
  const foto = list[state.lightboxIndex];
  if (!foto) return;

  const renderToken = ++state.lightboxRenderToken;
  updateLightboxControlsAndCounter();
  preloadLightboxNeighbors(state.lightboxIndex);

  const hdUrl = getLightboxImageUrl(foto.url);
  const thumbUrl = getGalleryThumbUrl(foto.url);
  dom.lightboxImg.alt = foto.legenda || foto.categoria || "Foto ampliada TKST";

  const hdEntry = getCachedImageEntry(hdUrl);
  if (hdEntry && hdEntry.status === "ready") {
    if (dom.lightboxMediaWrap) {
      dom.lightboxMediaWrap.classList.remove("is-loading", "is-pending-swap");
    }
    if (dom.lightboxSpinner) dom.lightboxSpinner.hidden = true;
    dom.lightboxImg.src = hdUrl;
    triggerLightboxTransition(direction);
    return;
  }

  const hasCachedThumb = Boolean(thumbUrl && thumbUrl !== hdUrl && isUrlReadyInBrowserCache(thumbUrl));
  if (hasCachedThumb) {
    if (dom.lightboxMediaWrap) {
      dom.lightboxMediaWrap.classList.remove("is-pending-swap");
      dom.lightboxMediaWrap.classList.add("is-loading");
    }
    dom.lightboxImg.src = thumbUrl;
    triggerLightboxTransition(direction);
  } else {
    if (dom.lightboxMediaWrap) {
      dom.lightboxMediaWrap.classList.remove("is-loading");
      dom.lightboxMediaWrap.classList.add("is-pending-swap");
    }
  }
  if (dom.lightboxSpinner) dom.lightboxSpinner.hidden = false;

  if (!hdEntry) return;
  hdEntry.promise.then((resolved) => {
    if (renderToken !== state.lightboxRenderToken || dom.lightboxModal.hidden) return;
    if (resolved.status === "ready") {
      dom.lightboxImg.src = resolved.url;
    }
    if (dom.lightboxMediaWrap) {
      const wasPendingSwap = dom.lightboxMediaWrap.classList.contains("is-pending-swap");
      dom.lightboxMediaWrap.classList.remove("is-loading", "is-pending-swap");
      if (wasPendingSwap) triggerLightboxTransition(direction);
    }
    if (dom.lightboxSpinner) dom.lightboxSpinner.hidden = true;
  });
}

// ============================================================================
// Helpers
// ============================================================================

function renderEmptyState(container, title, message) {
  container.innerHTML = `
    <div class="empty-state">
      <h3>${escapeHtml(title)}</h3>
      <p>${escapeHtml(message)}</p>
    </div>
  `;
}

function renderDemoMedia() {
  state.photos = DEMO_PHOTOS;
  renderFilterPills(dom.photoFilters, mergeCategories(DEMO_PHOTOS), "Todos", (cat) => {
    state.photoCategory = cat;
    state.photos = cat === "Todos" ? DEMO_PHOTOS : DEMO_PHOTOS.filter((p) => p.categoria === cat);
    renderPhotos();
  });
  renderPhotos();

  renderFilterPills(dom.videoFilters, [], "Todos", () => {});
  renderEmptyState(
    dom.videosGrid,
    "Galeria pronta para receber vídeos",
    "Após configurar o Supabase, publique vídeos pelo login do Mestre ou cole links do YouTube."
  );
}

function showPublicToast(message) {
  if (!dom.publicToastContainer) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  dom.publicToastContainer.appendChild(el);
  window.setTimeout(() => el.remove(), 3500);
}
