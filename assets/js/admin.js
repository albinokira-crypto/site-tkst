/**
 * Controlador da Area do Mestre (/admin).
 * - Autenticacao obrigatoria via Supabase Auth
 * - Reconhecimento de perfil (Mestre Principal vs Auxiliar) via tabela `administradores`
 * - Bootstrap seguro do primeiro usuario como Mestre Principal
 * - Abas: Eventos, Fotos, Videos + Personalizar Site (CMS completo) + Acessos (Equipe)
 */

import { CONFIG } from "../../config.js?v=20261218e";
import {
  getSupabaseClient,
  isCloudinaryConfigured,
  isSupabaseConfigured,
  setAdminPassword
} from "./supabase-client.js?v=20261230a";
import {
  getDefaultSiteContent,
  loadSiteContent,
  normalizeSponsorLogos,
  normalizeSponsorNeeds,
  normalizeSponsorStudents,
  sortEventsByConfig
} from "./site-content.js?v=20261230a";
import {
  escapeHtml,
  extractYouTubeId,
  formatEventDate,
  getCloudinaryVideoPoster,
  getGalleryThumbUrl,
  getYouTubeThumbnailUrl,
  injectCloudinaryTransform,
  sanitizeUrl
} from "./media-utils.js?v=20261218e";

const state = {
  role: "auxiliar",
  currentEmail: "",
  events: [],
  photos: [],
  videos: [],
  team: [],
  cmsContent: null,
  activeAdminSponsorIdx: -1,
  dojobookStudents: [],
  dojobookLoaded: false,
  dojobookLoading: false,
  dojobookError: "",
  adminPhotoFilter: "Todos",
  selectedPhotoIds: new Set(),
  photoFiles: [],
  videoFiles: [],
  youtubeQueue: [],
  videoSource: "cloudinary",
  confirmCallback: null
};

const dom = {
  loginView: document.getElementById("main"),
  adminWorkspace: document.getElementById("adminWorkspace"),
  configWarningLogin: document.getElementById("configWarningLogin"),
  cloudinaryWarning: document.getElementById("cloudinaryWarning"),
  loginForm: document.getElementById("loginForm"),
  loginEmail: document.getElementById("loginEmail"),
  loginPassword: document.getElementById("loginPassword"),
  loginError: document.getElementById("loginError"),
  loginSubmitBtn: document.getElementById("loginSubmitBtn"),

  adminUserMeta: document.getElementById("adminUserMeta"),
  cmsTopSaveBtn: document.getElementById("cmsTopSaveBtn"),
  logoutBtn: document.getElementById("logoutBtn"),
  tabs: document.querySelectorAll(".admin-tab"),
  panels: document.querySelectorAll(".tab-panel"),
  masterOnlyEls: document.querySelectorAll("[data-master-only]"),

  eventForm: document.getElementById("eventForm"),
  eventFormTitle: document.getElementById("eventFormTitle"),
  eventId: document.getElementById("eventId"),
  eventTitle: document.getElementById("eventTitle"),
  eventDate: document.getElementById("eventDate"),
  eventTime: document.getElementById("eventTime"),
  eventLocation: document.getElementById("eventLocation"),
  eventStatus: document.getElementById("eventStatus"),
  eventLink: document.getElementById("eventLink"),
  eventDescription: document.getElementById("eventDescription"),
  eventCancelEditBtn: document.getElementById("eventCancelEditBtn"),
  eventSubmitBtn: document.getElementById("eventSubmitBtn"),
  eventsCount: document.getElementById("eventsCount"),
  eventsOrderModeSelect: document.getElementById("eventsOrderModeSelect"),
  adminEventsList: document.getElementById("adminEventsList"),

  photoUploadForm: document.getElementById("photoUploadForm"),
  photoDropzone: document.getElementById("photoDropzone"),
  photoFilesInput: document.getElementById("photoFilesInput"),
  photoQueueWrap: document.getElementById("photoQueueWrap"),
  photoQueueSummary: document.getElementById("photoQueueSummary"),
  photoQueueThumbs: document.getElementById("photoQueueThumbs"),
  clearPhotoQueueBtn: document.getElementById("clearPhotoQueueBtn"),
  photoCategorySelect: document.getElementById("photoCategorySelect"),
  photoCustomCatWrap: document.getElementById("photoCustomCatWrap"),
  photoCustomCategory: document.getElementById("photoCustomCategory"),
  photoCaption: document.getElementById("photoCaption"),
  photoProgressWrap: document.getElementById("photoProgressWrap"),
  photoProgressText: document.getElementById("photoProgressText"),
  photoProgressPct: document.getElementById("photoProgressPct"),
  photoProgressBar: document.getElementById("photoProgressBar"),
  photoSubmitBtn: document.getElementById("photoSubmitBtn"),
  photosCount: document.getElementById("photosCount"),
  adminPhotoAlbumFilters: document.getElementById("adminPhotoAlbumFilters"),
  adminPhotoRenameBar: document.getElementById("adminPhotoRenameBar"),
  renameAlbumSelect: document.getElementById("renameAlbumSelect"),
  renameAlbumInput: document.getElementById("renameAlbumInput"),
  renameAlbumBtn: document.getElementById("renameAlbumBtn"),
  adminPhotoBulkBar: document.getElementById("adminPhotoBulkBar"),
  adminPhotoSelectAll: document.getElementById("adminPhotoSelectAll"),
  adminPhotoSelectedCount: document.getElementById("adminPhotoSelectedCount"),
  bulkPhotoTargetSelect: document.getElementById("bulkPhotoTargetSelect"),
  bulkPhotoCustomAlbum: document.getElementById("bulkPhotoCustomAlbum"),
  bulkMovePhotosBtn: document.getElementById("bulkMovePhotosBtn"),
  adminPhotosList: document.getElementById("adminPhotosList"),

  sourceBtns: document.querySelectorAll(".source-btn"),
  videoUploadForm: document.getElementById("videoUploadForm"),
  videoTitle: document.getElementById("videoTitle"),
  videoCategorySelect: document.getElementById("videoCategorySelect"),
  videoCustomCatWrap: document.getElementById("videoCustomCatWrap"),
  videoCustomCategory: document.getElementById("videoCustomCategory"),
  videoCloudinaryBlock: document.getElementById("videoCloudinaryBlock"),
  videoDropzone: document.getElementById("videoDropzone"),
  videoFileInput: document.getElementById("videoFileInput"),
  videoFileName: document.getElementById("videoFileName"),
  videoQueueWrap: document.getElementById("videoQueueWrap"),
  videoQueueSummary: document.getElementById("videoQueueSummary"),
  videoQueueList: document.getElementById("videoQueueList"),
  clearVideoQueueBtn: document.getElementById("clearVideoQueueBtn"),
  videoYoutubeBlock: document.getElementById("videoYoutubeBlock"),
  videoYoutubeUrls: document.getElementById("videoYoutubeUrls"),
  ytQueueWrap: document.getElementById("ytQueueWrap"),
  ytQueueSummary: document.getElementById("ytQueueSummary"),
  ytQueueList: document.getElementById("ytQueueList"),
  clearYtQueueBtn: document.getElementById("clearYtQueueBtn"),
  videoProgressWrap: document.getElementById("videoProgressWrap"),
  videoProgressText: document.getElementById("videoProgressText"),
  videoProgressPct: document.getElementById("videoProgressPct"),
  videoProgressBar: document.getElementById("videoProgressBar"),
  videoSubmitBtn: document.getElementById("videoSubmitBtn"),
  videosCount: document.getElementById("videosCount"),
  adminVideosList: document.getElementById("adminVideosList"),

  cmsForm: document.getElementById("cmsForm"),
  cmsLogoPreview: document.getElementById("cmsLogoPreview"),
  cmsLogoUrl: document.getElementById("cmsLogoUrl"),
  cmsLogoFile: document.getElementById("cmsLogoFile"),
  cmsLogoResetBtn: document.getElementById("cmsLogoResetBtn"),
  cmsHeroPreview: document.getElementById("cmsHeroPreview"),
  cmsHeroImgUrl: document.getElementById("cmsHeroImgUrl"),
  cmsHeroFile: document.getElementById("cmsHeroFile"),
  cmsHeroResetBtn: document.getElementById("cmsHeroResetBtn"),
  cmsUploadProgress: document.getElementById("cmsUploadProgress"),
  cmsUploadText: document.getElementById("cmsUploadText"),
  cmsUploadPct: document.getElementById("cmsUploadPct"),
  cmsUploadBar: document.getElementById("cmsUploadBar"),

  cmsNomeCompleto: document.getElementById("cmsNomeCompleto"),
  cmsNomeCurto: document.getElementById("cmsNomeCurto"),
  cmsSubtitulo: document.getElementById("cmsSubtitulo"),
  cmsCnpj: document.getElementById("cmsCnpj"),
  cmsSensei: document.getElementById("cmsSensei"),
  cmsHeroEyebrow: document.getElementById("cmsHeroEyebrow"),
  cmsHeroTitulo: document.getElementById("cmsHeroTitulo"),
  cmsFraseKarate: document.getElementById("cmsFraseKarate"),
  cmsHeroCtaTexto: document.getElementById("cmsHeroCtaTexto"),
  cmsSobreTitulo: document.getElementById("cmsSobreTitulo"),
  cmsSobreTexto: document.getElementById("cmsSobreTexto"),
  cmsEventosTitulo: document.getElementById("cmsEventosTitulo"),
  cmsEventosSubtitulo: document.getElementById("cmsEventosSubtitulo"),
  cmsFotosTitulo: document.getElementById("cmsFotosTitulo"),
  cmsFotosSubtitulo: document.getElementById("cmsFotosSubtitulo"),
  cmsVideosTitulo: document.getElementById("cmsVideosTitulo"),
  cmsVideosSubtitulo: document.getElementById("cmsVideosSubtitulo"),
  cmsContatoTitulo: document.getElementById("cmsContatoTitulo"),
  cmsContatoSubtitulo: document.getElementById("cmsContatoSubtitulo"),
  cmsPatrocinadorTitulo: document.getElementById("cmsPatrocinadorTitulo"),
  cmsPatrocinadorSubtitulo: document.getElementById("cmsPatrocinadorSubtitulo"),
  cmsWhatsappNumero: document.getElementById("cmsWhatsappNumero"),
  cmsMatriculaUrl: document.getElementById("cmsMatriculaUrl"),
  cmsWhatsappMensagem: document.getElementById("cmsWhatsappMensagem"),
  cmsFacebookUrl: document.getElementById("cmsFacebookUrl"),
  cmsInstagramUrl: document.getElementById("cmsInstagramUrl"),
  cmsSponsorUploadProgress: document.getElementById("cmsSponsorUploadProgress"),
  cmsSponsorUploadText: document.getElementById("cmsSponsorUploadText"),
  cmsSponsorUploadPct: document.getElementById("cmsSponsorUploadPct"),
  cmsSponsorUploadBar: document.getElementById("cmsSponsorUploadBar"),
  cmsBgUploadProgress: document.getElementById("cmsBgUploadProgress"),
  cmsBgUploadText: document.getElementById("cmsBgUploadText"),
  cmsBgUploadPct: document.getElementById("cmsBgUploadPct"),
  cmsBgUploadBar: document.getElementById("cmsBgUploadBar"),
  cmsInicioBgControls: document.getElementById("cmsInicioBgControls"),
  cmsTabBgsEditor: document.getElementById("cmsTabBgsEditor"),
  cmsSponsorBgEditor: document.getElementById("cmsSponsorBgEditor"),
  cmsSponsorBgUploadProgress: document.getElementById("cmsSponsorBgUploadProgress"),
  cmsSponsorBgUploadText: document.getElementById("cmsSponsorBgUploadText"),
  cmsSponsorBgUploadPct: document.getElementById("cmsSponsorBgUploadPct"),
  cmsSponsorBgUploadBar: document.getElementById("cmsSponsorBgUploadBar"),
  cmsSponsorTabsEditor: document.getElementById("cmsSponsorTabsEditor"),
  addSponsorSubtabBtn: document.getElementById("addSponsorSubtabBtn"),
  cmsUnitsEditor: document.getElementById("cmsUnitsEditor"),
  cmsSchedulesEditor: document.getElementById("cmsSchedulesEditor"),
  addUnitBtn: document.getElementById("addUnitBtn"),
  addScheduleBtn: document.getElementById("addScheduleBtn"),
  cmsSaveBtn: document.getElementById("cmsSaveBtn"),
  cmsSubmitBtns: document.querySelectorAll("[data-cms-submit]"),

  accessForm: document.getElementById("accessForm"),
  accessName: document.getElementById("accessName"),
  accessEmail: document.getElementById("accessEmail"),
  accessPassword: document.getElementById("accessPassword"),
  accessLevel: document.getElementById("accessLevel"),
  accessSubmitBtn: document.getElementById("accessSubmitBtn"),
  accessCount: document.getElementById("accessCount"),
  adminAccessList: document.getElementById("adminAccessList"),

  refreshVisitsBtn: document.getElementById("refreshVisitsBtn"),
  visitsSetupAlert: document.getElementById("visitsSetupAlert"),
  visitsDashboard: document.getElementById("visitsDashboard"),
  visitsTotalVal: document.getElementById("visitsTotalVal"),
  visitsTodayVal: document.getElementById("visitsTodayVal"),
  visits7dVal: document.getElementById("visits7dVal"),
  visits30dVal: document.getElementById("visits30dVal"),
  visitsByTabList: document.getElementById("visitsByTabList"),
  visitsDailyList: document.getElementById("visitsDailyList"),

  confirmModal: document.getElementById("confirmModal"),
  confirmMessage: document.getElementById("confirmMessage"),
  confirmCancelBtn: document.getElementById("confirmCancelBtn"),
  confirmOkBtn: document.getElementById("confirmOkBtn"),
  confirmBackdrop: document.getElementById("confirmBackdrop"),
  installAdminBtns: document.querySelectorAll("[data-install-admin-btn]"),
  installGuideModal: document.getElementById("installGuideModal"),
  installGuideBackdrop: document.getElementById("installGuideBackdrop"),
  installGuideCloseBtn: document.getElementById("installGuideCloseBtn"),
  installGuideSteps: document.getElementById("installGuideSteps"),
  installGuideSubtitle: document.getElementById("installGuideSubtitle"),
  toastContainer: document.getElementById("toastContainer")
};

// ============================================================================
// Inicializacao e Controle de Sessao / Permissoes
// ============================================================================

document.addEventListener("DOMContentLoaded", async () => {
  setupAdminPwaInstall();
  setupTabs();
  setupConfirmModal();
  setupEventHandlers();
  setupPhotoHandlers();
  setupVideoHandlers();
  setupCmsHandlers();
  setupAccessHandlers();

  if (!isSupabaseConfigured()) {
    dom.configWarningLogin.hidden = false;
    dom.loginSubmitBtn.disabled = true;
    return;
  }

  const supabase = getSupabaseClient();
  setupAuthHandlers(supabase);

  const { data } = await supabase.auth.getSession();
  await applySessionState(data?.session || null);

  supabase.auth.onAuthStateChange(async (_event, session) => {
    await applySessionState(session);
  });
});

function setupAuthHandlers(supabase) {
  dom.loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    dom.loginError.hidden = true;
    dom.loginSubmitBtn.disabled = true;
    dom.loginSubmitBtn.textContent = "Autenticando...";

    const email = dom.loginEmail.value.trim().toLowerCase();
    const password = dom.loginPassword.value;

    const { error } = await supabase.auth.signInWithPassword({ email, password });

    dom.loginSubmitBtn.disabled = false;
    dom.loginSubmitBtn.textContent = "Entrar no Painel";

    if (error) {
      dom.loginError.textContent =
        error.message || "E-mail ou senha inválidos.";
      dom.loginError.hidden = false;
      return;
    }

    dom.loginForm.reset();
  });

  dom.logoutBtn.addEventListener("click", async () => {
    await supabase.auth.signOut();
    showToast("Você saiu da Área do Mestre.", "success");
  });
}

async function applySessionState(session) {
  if (!session?.user) {
    dom.loginView.hidden = false;
    dom.adminWorkspace.hidden = true;
    if (dom.cmsTopSaveBtn) dom.cmsTopSaveBtn.hidden = true;
    state.events = [];
    state.photos = [];
    state.videos = [];
    state.team = [];
    return;
  }

  const supabase = getSupabaseClient();
  const userEmail = (session.user.email || "").trim().toLowerCase();
  state.currentEmail = userEmail;

  // Verifica quem e a pessoa na tabela `administradores` (com bootstrap automatico no 1o acesso)
  const accessResult = await resolveAdminPermission(supabase, userEmail);
  if (!accessResult.allowed) {
    await supabase.auth.signOut();
    dom.loginView.hidden = false;
    dom.adminWorkspace.hidden = true;
    dom.loginError.textContent = accessResult.reason || "Esta conta não possui autorização ativa no Dojo.";
    dom.loginError.hidden = false;
    return;
  }

  state.role = accessResult.nivel;
  const isMaster = state.role === "master";

  dom.loginView.hidden = true;
  dom.adminWorkspace.hidden = false;
  dom.adminUserMeta.textContent = `${isMaster ? "Mestre Principal" : "Auxiliar"} | ${userEmail}`;
  dom.cloudinaryWarning.hidden = isCloudinaryConfigured();

  dom.masterOnlyEls.forEach((el) => {
    el.hidden = !isMaster;
  });

  // Se auxiliar estava em aba exclusiva de master, volta para Eventos
  if (!isMaster) {
    activateTab("eventos");
  }

  await Promise.all([loadAdminEvents(), loadAdminPhotos(), loadAdminVideos()]);

  if (isMaster) {
    await Promise.all([loadCmsTab(), loadAccessTeam(), loadVisitStats()]);
  }
}

async function resolveAdminPermission(supabase, userEmail) {
  const { data: list, error } = await supabase
    .from("administradores")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    return {
      allowed: false,
      reason: "Execute o arquivo setup_supabase.sql atualizado no Supabase antes de continuar."
    };
  }

  // Primeiro acesso: promove automaticamente o dono do projeto a Mestre Principal
  if (!list || list.length === 0) {
    const { error: bootErr } = await supabase.from("administradores").insert([
      {
        email: userEmail,
        nome: "Mestre Principal",
        nivel: "master",
        ativo: true
      }
    ]);
    if (bootErr) {
      return { allowed: false, reason: bootErr.message };
    }
    return { allowed: true, nivel: "master" };
  }

  const match = list.find((row) => (row.email || "").toLowerCase() === userEmail);
  if (!match) {
    return { allowed: false, reason: "E-mail não cadastrado na equipe do Dojo." };
  }
  if (!match.ativo) {
    return { allowed: false, reason: "Seu acesso administrativo está pausado pelo Mestre." };
  }
  return { allowed: true, nivel: match.nivel === "master" ? "master" : "auxiliar" };
}

function setupTabs() {
  dom.tabs.forEach((tab) => {
    tab.addEventListener("click", () => activateTab(tab.dataset.tab));
  });
}

function activateTab(target) {
  dom.tabs.forEach((t) => {
    const active = t.dataset.tab === target;
    t.classList.toggle("is-active", active);
    t.setAttribute("aria-selected", String(active));
  });
  dom.panels.forEach((panel) => {
    panel.hidden = panel.id !== `tab-${target}`;
  });
  if (dom.cmsTopSaveBtn) {
    dom.cmsTopSaveBtn.hidden = !(
      (target === "personalizar" || target === "patrocinador") &&
      state.role === "master"
    );
  }
  if (target === "acessos" && state.role === "master") {
    loadVisitStats();
  }
}

// ============================================================================
// Aba 1: Gerenciar Eventos
// ============================================================================

function setupEventHandlers() {
  dom.eventCancelEditBtn.addEventListener("click", resetEventForm);

  if (dom.eventsOrderModeSelect) {
    dom.eventsOrderModeSelect.addEventListener("change", async () => {
      if (state.role !== "master") return;
      const mode = dom.eventsOrderModeSelect.value;
      const orderIds =
        mode === "manual"
          ? state.events.map((ev) => String(ev.id))
          : Array.isArray(state.cmsContent?.eventosOrdem)
            ? state.cmsContent.eventosOrdem
            : [];
      await persistEventsOrder(mode, orderIds);
      state.events = sortEventsByConfig(state.events, state.cmsContent);
      renderAdminEventsList();
    });
  }

  dom.eventForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const id = dom.eventId.value.trim();
    const linkRaw = dom.eventLink.value.trim();
    const safeLink = linkRaw ? sanitizeUrl(linkRaw) : "";
    if (linkRaw && !safeLink) {
      showToast("Informe uma URL válida para inscrição (https://...).", "error");
      return;
    }

    const payload = {
      titulo: dom.eventTitle.value.trim(),
      data_evento: dom.eventDate.value,
      horario: dom.eventTime.value.trim(),
      local: dom.eventLocation.value.trim(),
      status: dom.eventStatus.value,
      link_inscricao: safeLink,
      descricao: dom.eventDescription.value.trim()
    };

    dom.eventSubmitBtn.disabled = true;
    dom.eventSubmitBtn.textContent = "Salvando...";

    const operation = id
      ? supabase.from("eventos").update(payload).eq("id", id)
      : supabase.from("eventos").insert([payload]);

    const { error } = await operation;
    dom.eventSubmitBtn.disabled = false;
    dom.eventSubmitBtn.textContent = "Salvar Evento";

    if (error) {
      showToast(`Erro ao salvar evento: ${error.message}`, "error");
      return;
    }

    showToast(id ? "Evento atualizado." : "Evento criado com sucesso.", "success");
    resetEventForm();
    loadAdminEvents();
  });
}

function resetEventForm() {
  dom.eventForm.reset();
  dom.eventId.value = "";
  dom.eventFormTitle.textContent = "Novo Evento";
  dom.eventCancelEditBtn.hidden = true;
}

async function persistEventsOrder(mode, orderIds) {
  const supabase = getSupabaseClient();
  if (!supabase) return false;

  const validMode = ["data_asc", "data_desc", "manual"].includes(mode) ? mode : "data_asc";
  const cleanOrder = Array.isArray(orderIds)
    ? orderIds.map((id) => String(id || "").trim()).filter(Boolean)
    : [];

  const { data: currentRow, error: readErr } = await supabase
    .from("site_config")
    .select("conteudo")
    .eq("id", 1)
    .maybeSingle();

  if (readErr) {
    showToast(`Não foi possível ler configurações para ordenar: ${readErr.message}`, "error");
    return false;
  }

  const baseContent =
    currentRow?.conteudo && typeof currentRow.conteudo === "object"
      ? { ...currentRow.conteudo }
      : { ...(state.cmsContent || getDefaultSiteContent()) };

  baseContent.eventosModoOrdem = validMode;
  baseContent.eventosOrdem = cleanOrder;

  const { error } = await supabase
    .from("site_config")
    .upsert({ id: 1, conteudo: baseContent }, { onConflict: "id" });

  if (error) {
    showToast(`Erro ao salvar ordem dos eventos: ${error.message}`, "error");
    return false;
  }

  state.cmsContent = {
    ...(state.cmsContent || getDefaultSiteContent()),
    eventosModoOrdem: validMode,
    eventosOrdem: cleanOrder
  };
  showToast("Ordem dos eventos atualizada no site!", "success");
  return true;
}

async function loadAdminEvents() {
  const supabase = getSupabaseClient();
  if (!state.cmsContent) {
    state.cmsContent = await loadSiteContent();
  }
  const { data, error } = await supabase.from("eventos").select("*").order("data_evento", { ascending: true });

  if (error) {
    showToast("Erro ao listar eventos.", "error");
    return;
  }

  state.events = sortEventsByConfig(data || [], state.cmsContent);
  dom.eventsCount.textContent = String(state.events.length);
  if (dom.eventsOrderModeSelect) {
    dom.eventsOrderModeSelect.value = state.cmsContent?.eventosModoOrdem || "data_asc";
  }

  renderAdminEventsList();
}

function renderAdminEventsList() {
  if (!state.events.length) {
    dom.adminEventsList.innerHTML = '<div class="admin-empty">Nenhum evento cadastrado ainda.</div>';
    return;
  }

  const isMaster = state.role === "master";

  dom.adminEventsList.innerHTML = state.events
    .map((ev, index) => {
      const dateInfo = formatEventDate(ev.data_evento);
      return `
        <article class="admin-item admin-item-row">
          <div class="admin-event-main">
            <span class="admin-event-pos" title="Posição no site">${index + 1}</span>
            <div class="admin-item-info">
              <h3 class="admin-item-title">${escapeHtml(ev.titulo)}</h3>
              <p class="admin-item-sub">
                ${escapeHtml(dateInfo.full)}${ev.horario ? ` às ${escapeHtml(ev.horario)}` : ""} | ${escapeHtml(ev.local)} | <strong>${escapeHtml(ev.status)}</strong>
              </p>
            </div>
          </div>
          <div class="admin-item-actions">
            ${
              isMaster
                ? `
                  <button type="button" class="icon-mini-btn" data-move-event="${index}" data-dir="-1" aria-label="Mover evento ${index + 1} para cima" ${index === 0 ? "disabled" : ""}>&#8593;</button>
                  <button type="button" class="icon-mini-btn" data-move-event="${index}" data-dir="1" aria-label="Mover evento ${index + 1} para baixo" ${index === state.events.length - 1 ? "disabled" : ""}>&#8595;</button>
                `
                : ""
            }
            <button type="button" class="btn btn-secondary btn-sm" data-edit-event="${escapeHtml(ev.id)}">Editar</button>
            <button type="button" class="btn btn-danger btn-sm" data-delete-event="${escapeHtml(ev.id)}">Excluir</button>
          </div>
        </article>
      `;
    })
    .join("");

  dom.adminEventsList.querySelectorAll("[data-move-event]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (state.role !== "master") return;
      const idx = Number(btn.dataset.moveEvent);
      const targetIdx = idx + Number(btn.dataset.dir);
      if (targetIdx < 0 || targetIdx >= state.events.length) return;
      [state.events[idx], state.events[targetIdx]] = [state.events[targetIdx], state.events[idx]];
      const newOrder = state.events.map((ev) => String(ev.id));
      if (dom.eventsOrderModeSelect) dom.eventsOrderModeSelect.value = "manual";
      renderAdminEventsList();
      await persistEventsOrder("manual", newOrder);
    });
  });

  dom.adminEventsList.querySelectorAll("[data-edit-event]").forEach((btn) => {
    btn.addEventListener("click", () => startEditEvent(btn.dataset.editEvent));
  });

  dom.adminEventsList.querySelectorAll("[data-delete-event]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.deleteEvent;
      requestConfirm("Deseja realmente excluir este evento?", () => deleteEvent(id));
    });
  });
}

function startEditEvent(id) {
  const ev = state.events.find((item) => item.id === id);
  if (!ev) return;

  dom.eventId.value = ev.id;
  dom.eventTitle.value = ev.titulo;
  dom.eventDate.value = ev.data_evento;
  dom.eventTime.value = ev.horario || "";
  dom.eventLocation.value = ev.local;
  dom.eventStatus.value = ev.status;
  dom.eventLink.value = ev.link_inscricao || "";
  dom.eventDescription.value = ev.descricao || "";

  dom.eventFormTitle.textContent = "Editando Evento";
  dom.eventCancelEditBtn.hidden = false;
  dom.eventTitle.focus();
}

async function deleteEvent(id) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("eventos").delete().eq("id", id);
  if (error) {
    showToast("Não foi possível excluir o evento.", "error");
    return;
  }
  showToast("Evento removido.", "success");
  if (dom.eventId.value === id) resetEventForm();
  loadAdminEvents();
}

// ============================================================================
// Aba 2: Subir Fotos
// ============================================================================

function setupPhotoHandlers() {
  bindDropzone(dom.photoDropzone, dom.photoFilesInput, (files) => addPhotosToQueue(files));
  dom.clearPhotoQueueBtn.addEventListener("click", clearPhotoQueue);
  dom.photoCategorySelect.addEventListener("change", () => {
    dom.photoCustomCatWrap.hidden = dom.photoCategorySelect.value !== "__custom__";
  });

  if (dom.adminPhotoSelectAll) {
    dom.adminPhotoSelectAll.addEventListener("change", () => {
      const visible = getFilteredAdminPhotos();
      if (dom.adminPhotoSelectAll.checked) {
        visible.forEach((f) => state.selectedPhotoIds.add(String(f.id)));
      } else {
        visible.forEach((f) => state.selectedPhotoIds.delete(String(f.id)));
      }
      renderAdminPhotos();
    });
  }

  if (dom.bulkPhotoTargetSelect) {
    dom.bulkPhotoTargetSelect.addEventListener("change", () => {
      const isCustom = dom.bulkPhotoTargetSelect.value === "__custom__";
      if (dom.bulkPhotoCustomAlbum) {
        dom.bulkPhotoCustomAlbum.hidden = !isCustom;
        if (isCustom) dom.bulkPhotoCustomAlbum.focus();
      }
    });
  }

  if (dom.renameAlbumSelect) {
    dom.renameAlbumSelect.addEventListener("change", () => {
      if (dom.renameAlbumInput) {
        dom.renameAlbumInput.value = dom.renameAlbumSelect.value;
        dom.renameAlbumInput.focus();
        dom.renameAlbumInput.select();
      }
    });
  }

  if (dom.renameAlbumBtn) {
    dom.renameAlbumBtn.addEventListener("click", async () => {
      const oldName = dom.renameAlbumSelect?.value.trim() || "";
      const newName = dom.renameAlbumInput?.value.trim() || "";
      if (!oldName) {
        showToast("Escolha o álbum que deseja renomear.", "error");
        dom.renameAlbumSelect?.focus();
        return;
      }
      if (!newName) {
        showToast("Digite o novo nome para o álbum.", "error");
        dom.renameAlbumInput?.focus();
        return;
      }
      if (oldName === newName) {
        showToast("O novo nome precisa ser diferente do nome atual.", "error");
        dom.renameAlbumInput?.focus();
        return;
      }

      const existing = getExistingPhotoAlbums().some((a) => a.name === newName);
      if (existing) {
        requestConfirm(
          `Já existe um álbum chamado "${newName}". Deseja mover todas as fotos de "${oldName}" para "${newName}"?`,
          () => renamePhotoAlbum(oldName, newName)
        );
        return;
      }

      await renamePhotoAlbum(oldName, newName);
    });
  }

  if (dom.bulkMovePhotosBtn) {
    dom.bulkMovePhotosBtn.addEventListener("click", async () => {
      const ids = Array.from(state.selectedPhotoIds);
      if (!ids.length) {
        showToast("Selecione ao menos uma foto para mover.", "error");
        return;
      }
      const rawChoice = dom.bulkPhotoTargetSelect?.value || "";
      const targetCat = rawChoice === "__custom__"
        ? dom.bulkPhotoCustomAlbum?.value.trim() || ""
        : rawChoice.trim();
      if (!targetCat) {
        showToast("Escolha o álbum de destino ou digite o nome do novo álbum.", "error");
        if (rawChoice === "__custom__") dom.bulkPhotoCustomAlbum?.focus();
        else dom.bulkPhotoTargetSelect?.focus();
        return;
      }
      await movePhotosToAlbum(ids, targetCat);
    });
  }

  dom.photoUploadForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!isCloudinaryConfigured()) {
      showToast("Preencha CLOUDINARY_CLOUD_NAME e CLOUDINARY_UPLOAD_PRESET no config.js.", "error");
      return;
    }
    if (!state.photoFiles.length) {
      showToast("Selecione ao menos uma imagem.", "error");
      return;
    }

    const category = resolveCategory(dom.photoCategorySelect, dom.photoCustomCategory);
    if (!category) {
      showToast("Informe o nome da categoria.", "error");
      return;
    }

    const caption = dom.photoCaption.value.trim();
    const supabase = getSupabaseClient();
    dom.photoSubmitBtn.disabled = true;
    dom.photoProgressWrap.hidden = false;

    let successCount = 0;
    const total = state.photoFiles.length;

    for (let i = 0; i < total; i += 1) {
      const rawFile = state.photoFiles[i];
      try {
        const prepared = await optimizeImageForUpload(rawFile, {
          maxDimension: 2048,
          maxBytes: 4 * 1024 * 1024
        });
        const result = await uploadToCloudinary(prepared.file, "image", (pct) => {
          const overall = Math.round(((i + pct / 100) / total) * 100);
          dom.photoProgressText.textContent = `Enviando foto ${i + 1} de ${total}...`;
          dom.photoProgressPct.textContent = `${overall}%`;
          dom.photoProgressBar.style.width = `${overall}%`;
        });

        const { error: dbError } = await supabase.from("fotos").insert([
          {
            url: result.secure_url,
            public_id: result.public_id || "",
            legenda: caption,
            categoria: category,
            largura: result.width || null,
            altura: result.height || null
          }
        ]);
        if (dbError) throw dbError;
        successCount += 1;
      } catch (err) {
        showToast(`Falha em "${file.name}": ${err.message}`, "error");
      }
    }

    dom.photoSubmitBtn.disabled = false;
    dom.photoProgressWrap.hidden = true;
    dom.photoProgressBar.style.width = "0%";

    if (successCount > 0) {
      showToast(`${successCount} foto(s) publicada(s) na galeria.`, "success");
      clearPhotoQueue();
      dom.photoCaption.value = "";
      loadAdminPhotos();
    }
  });
}

function addPhotosToQueue(fileList) {
  const validImages = Array.from(fileList).filter((file) => file.type.startsWith("image/"));
  if (!validImages.length) {
    showToast("Selecione apenas arquivos de imagem.", "error");
    return;
  }
  state.photoFiles = [...state.photoFiles, ...validImages];
  renderPhotoQueue();
}

function renderPhotoQueue() {
  dom.photoQueueThumbs.replaceChildren();
  if (!state.photoFiles.length) {
    dom.photoQueueWrap.hidden = true;
    return;
  }

  dom.photoQueueWrap.hidden = false;
  dom.photoQueueSummary.textContent = `${state.photoFiles.length} imagem(ns) pronta(s) para envio`;

  state.photoFiles.forEach((file, index) => {
    const objectUrl = URL.createObjectURL(file);
    const wrap = document.createElement("div");
    wrap.className = "queue-thumb-item";

    const img = document.createElement("img");
    img.src = objectUrl;
    img.alt = file.name;
    img.onload = () => URL.revokeObjectURL(objectUrl);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "queue-thumb-remove";
    removeBtn.setAttribute("aria-label", `Remover foto ${file.name}`);
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      state.photoFiles.splice(index, 1);
      renderPhotoQueue();
    });

    wrap.appendChild(img);
    wrap.appendChild(removeBtn);
    dom.photoQueueThumbs.appendChild(wrap);
  });
}

function clearPhotoQueue() {
  state.photoFiles = [];
  dom.photoFilesInput.value = "";
  renderPhotoQueue();
}

const BASE_PHOTO_ALBUMS = ["Treinos", "Exame de Faixa", "Campeonatos", "Eventos"];

function getExistingPhotoAlbums() {
  const counts = new Map();
  state.photos.forEach((foto) => {
    const cat = String(foto?.categoria || "").trim();
    if (!cat) return;
    counts.set(cat, (counts.get(cat) || 0) + 1);
  });
  return Array.from(counts.entries())
    .sort((a, b) => a[0].localeCompare(b[0], "pt-BR"))
    .map(([name, count]) => ({ name, count }));
}

function getFilteredAdminPhotos() {
  if (state.adminPhotoFilter === "Todos") return state.photos;
  return state.photos.filter(
    (foto) => String(foto?.categoria || "").trim() === state.adminPhotoFilter
  );
}

function syncPhotoAlbumSelectors(albums) {
  const albumNames = albums.map((a) => a.name);

  if (dom.adminPhotoRenameBar && dom.renameAlbumSelect) {
    if (!albumNames.length) {
      dom.adminPhotoRenameBar.hidden = true;
      dom.renameAlbumSelect.innerHTML = "";
      if (dom.renameAlbumInput) dom.renameAlbumInput.value = "";
    } else {
      dom.adminPhotoRenameBar.hidden = false;
      const prevRename = dom.renameAlbumSelect.value;
      const preferred =
        state.adminPhotoFilter !== "Todos" && albumNames.includes(state.adminPhotoFilter)
          ? state.adminPhotoFilter
          : albumNames.includes(prevRename)
            ? prevRename
            : albumNames[0];
      dom.renameAlbumSelect.innerHTML = albumNames
        .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
        .join("");
      dom.renameAlbumSelect.value = preferred;
      if (dom.renameAlbumInput && document.activeElement !== dom.renameAlbumInput) {
        dom.renameAlbumInput.value = preferred;
      }
    }
  }

  if (dom.photoCategorySelect) {
    const prevVal = dom.photoCategorySelect.value;
    const uploadChoices = Array.from(new Set([...BASE_PHOTO_ALBUMS, ...albumNames]));
    dom.photoCategorySelect.innerHTML =
      uploadChoices
        .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
        .join("") + '<option value="__custom__">Outra categoria...</option>';
    if (prevVal === "__custom__" || uploadChoices.includes(prevVal)) {
      dom.photoCategorySelect.value = prevVal;
    }
    if (dom.photoCustomCatWrap) {
      dom.photoCustomCatWrap.hidden = dom.photoCategorySelect.value !== "__custom__";
    }
  }

  if (dom.bulkPhotoTargetSelect) {
    const prevTarget = dom.bulkPhotoTargetSelect.value;
    dom.bulkPhotoTargetSelect.innerHTML =
      '<option value="">Mover selecionadas para...</option>' +
      albumNames
        .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
        .join("") +
      '<option value="__custom__">Novo álbum...</option>';
    if (prevTarget === "__custom__" || albumNames.includes(prevTarget)) {
      dom.bulkPhotoTargetSelect.value = prevTarget;
    }
    if (dom.bulkPhotoCustomAlbum) {
      dom.bulkPhotoCustomAlbum.hidden = dom.bulkPhotoTargetSelect.value !== "__custom__";
    }
  }
}

async function loadAdminPhotos() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("fotos")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(1000);

  if (error) {
    showToast("Erro ao listar fotos.", "error");
    return;
  }

  state.photos = data || [];
  const validIds = new Set(state.photos.map((f) => String(f.id)));
  Array.from(state.selectedPhotoIds).forEach((id) => {
    if (!validIds.has(id)) state.selectedPhotoIds.delete(id);
  });

  const albums = getExistingPhotoAlbums();
  if (
    state.adminPhotoFilter !== "Todos" &&
    !albums.some((a) => a.name === state.adminPhotoFilter)
  ) {
    state.adminPhotoFilter = "Todos";
  }

  dom.photosCount.textContent = String(state.photos.length);
  syncPhotoAlbumSelectors(albums);
  renderAdminPhotos(albums);
}

function renderAdminPhotos(precomputedAlbums = null) {
  const albums = precomputedAlbums || getExistingPhotoAlbums();

  if (dom.adminPhotoAlbumFilters) {
    if (!albums.length) {
      dom.adminPhotoAlbumFilters.innerHTML = "";
      dom.adminPhotoAlbumFilters.hidden = true;
    } else {
      dom.adminPhotoAlbumFilters.hidden = false;
      const pills = [
        { name: "Todos", count: state.photos.length },
        ...albums
      ];
      dom.adminPhotoAlbumFilters.innerHTML = pills
        .map(
          (pill) => `
            <button
              type="button"
              class="admin-album-pill ${pill.name === state.adminPhotoFilter ? "is-active" : ""}"
              data-admin-album-filter="${escapeHtml(pill.name)}"
            >
              ${escapeHtml(pill.name)} <span>(${pill.count})</span>
            </button>
          `
        )
        .join("");

      dom.adminPhotoAlbumFilters.querySelectorAll("[data-admin-album-filter]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.adminPhotoFilter = btn.dataset.adminAlbumFilter || "Todos";
          if (
            state.adminPhotoFilter !== "Todos" &&
            dom.renameAlbumSelect &&
            dom.renameAlbumInput
          ) {
            dom.renameAlbumSelect.value = state.adminPhotoFilter;
            dom.renameAlbumInput.value = state.adminPhotoFilter;
          }
          renderAdminPhotos();
        });
      });
    }
  }

  const visiblePhotos = getFilteredAdminPhotos();

  if (dom.adminPhotoBulkBar) {
    dom.adminPhotoBulkBar.hidden = !state.photos.length;
  }
  if (dom.adminPhotoSelectedCount) {
    dom.adminPhotoSelectedCount.textContent = `${state.selectedPhotoIds.size} selecionada(s)`;
  }
  if (dom.adminPhotoSelectAll) {
    const allVisibleSelected =
      visiblePhotos.length > 0 &&
      visiblePhotos.every((f) => state.selectedPhotoIds.has(String(f.id)));
    dom.adminPhotoSelectAll.checked = allVisibleSelected;
  }

  if (!state.photos.length) {
    dom.adminPhotosList.innerHTML =
      '<div class="admin-empty" style="grid-column:1/-1">Nenhuma foto publicada ainda.</div>';
    return;
  }

  if (!visiblePhotos.length) {
    dom.adminPhotosList.innerHTML =
      '<div class="admin-empty" style="grid-column:1/-1">Nenhuma foto neste álbum.</div>';
    return;
  }

  const albumNames = albums.map((a) => a.name);

  dom.adminPhotosList.innerHTML = visiblePhotos
    .map((foto) => {
      const idStr = String(foto.id);
      const currentCat = String(foto.categoria || "").trim();
      const thumb = getGalleryThumbUrl(foto.url);
      const isSelected = state.selectedPhotoIds.has(idStr);
      const targetOptions = albumNames
        .filter((cat) => cat !== currentCat)
        .map((cat) => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`)
        .join("");

      return `
        <article class="admin-photo-card ${isSelected ? "is-selected" : ""}">
          <div class="admin-photo-thumb-wrap">
            <img src="${escapeHtml(thumb)}" alt="${escapeHtml(foto.legenda || currentCat)}" loading="lazy">
            <label class="admin-photo-select-badge" title="Selecionar foto para mover em lote">
              <input type="checkbox" data-select-photo="${escapeHtml(idStr)}" ${isSelected ? "checked" : ""} aria-label="Selecionar foto ${escapeHtml(foto.legenda || currentCat)}">
            </label>
          </div>
          <div class="admin-photo-body">
            <div class="admin-photo-meta">
              <strong>${escapeHtml(currentCat || "Sem álbum")}</strong>
              <span>${escapeHtml(foto.legenda || "Sem legenda")}</span>
            </div>
            <div class="admin-photo-move-box">
              <select class="admin-photo-move-select" data-move-photo-select="${escapeHtml(idStr)}" aria-label="Escolher novo álbum para esta foto">
                <option value="">Mover para álbum...</option>
                ${targetOptions}
                <option value="__custom__">Novo álbum...</option>
              </select>
              <input type="text" class="admin-photo-move-custom" placeholder="Nome do novo álbum" data-move-photo-custom="${escapeHtml(idStr)}" hidden aria-label="Nome do novo álbum">
              <div class="admin-photo-card-actions">
                <button type="button" class="btn btn-secondary btn-sm" data-move-photo-btn="${escapeHtml(idStr)}">Mover</button>
                <button type="button" class="btn btn-danger btn-sm" data-delete-photo="${escapeHtml(idStr)}">Excluir</button>
              </div>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  dom.adminPhotosList.querySelectorAll("[data-select-photo]").forEach((cb) => {
    cb.addEventListener("change", () => {
      const id = cb.dataset.selectPhoto;
      if (cb.checked) state.selectedPhotoIds.add(id);
      else state.selectedPhotoIds.delete(id);
      cb.closest(".admin-photo-card")?.classList.toggle("is-selected", cb.checked);
      if (dom.adminPhotoSelectedCount) {
        dom.adminPhotoSelectedCount.textContent = `${state.selectedPhotoIds.size} selecionada(s)`;
      }
      if (dom.adminPhotoSelectAll) {
        const visible = getFilteredAdminPhotos();
        dom.adminPhotoSelectAll.checked =
          visible.length > 0 && visible.every((f) => state.selectedPhotoIds.has(String(f.id)));
      }
    });
  });

  dom.adminPhotosList.querySelectorAll("[data-move-photo-select]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const id = sel.dataset.movePhotoSelect;
      const customInput = dom.adminPhotosList.querySelector(`[data-move-photo-custom="${id}"]`);
      const isCustom = sel.value === "__custom__";
      if (customInput) {
        customInput.hidden = !isCustom;
        if (isCustom) customInput.focus();
      }
    });
  });

  dom.adminPhotosList.querySelectorAll("[data-move-photo-btn]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.movePhotoBtn;
      const sel = dom.adminPhotosList.querySelector(`[data-move-photo-select="${id}"]`);
      const customInput = dom.adminPhotosList.querySelector(`[data-move-photo-custom="${id}"]`);
      const rawChoice = sel?.value || "";
      const targetCat = rawChoice === "__custom__" ? customInput?.value.trim() || "" : rawChoice.trim();
      if (!targetCat) {
        showToast("Escolha o álbum de destino ou digite o nome do novo álbum.", "error");
        if (rawChoice === "__custom__") customInput?.focus();
        else sel?.focus();
        return;
      }
      btn.disabled = true;
      await movePhotosToAlbum([id], targetCat);
    });
  });

  dom.adminPhotosList.querySelectorAll("[data-delete-photo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.deletePhoto;
      requestConfirm("Remover esta foto da galeria pública?", () => deletePhoto(id));
    });
  });
}

async function renamePhotoAlbum(oldName, newName) {
  const ids = state.photos
    .filter((f) => String(f?.categoria || "").trim() === oldName)
    .map((f) => f.id);

  if (!ids.length) {
    showToast("Nenhuma foto encontrada neste álbum.", "error");
    return;
  }

  const supabase = getSupabaseClient();
  if (dom.renameAlbumBtn) dom.renameAlbumBtn.disabled = true;

  const { error } = await supabase
    .from("fotos")
    .update({ categoria: newName })
    .in("id", ids);

  if (dom.renameAlbumBtn) dom.renameAlbumBtn.disabled = false;

  if (error) {
    showToast(`Erro ao renomear álbum: ${error.message}`, "error");
    return;
  }

  if (state.adminPhotoFilter === oldName) {
    state.adminPhotoFilter = newName;
  }
  if (dom.renameAlbumInput) dom.renameAlbumInput.value = newName;
  showToast(
    `Álbum "${oldName}" renomeado para "${newName}" (${ids.length} foto(s) atualizada(s)).`,
    "success"
  );
  await loadAdminPhotos();
}

async function movePhotosToAlbum(photoIds, targetCategory) {
  const cleanCat = String(targetCategory || "").trim();
  if (!photoIds.length || !cleanCat) return;

  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from("fotos")
    .update({ categoria: cleanCat })
    .in("id", photoIds);

  if (error) {
    showToast(`Erro ao mover foto(s): ${error.message}`, "error");
    return;
  }

  photoIds.forEach((id) => state.selectedPhotoIds.delete(String(id)));
  if (dom.bulkPhotoTargetSelect) dom.bulkPhotoTargetSelect.value = "";
  if (dom.bulkPhotoCustomAlbum) {
    dom.bulkPhotoCustomAlbum.value = "";
    dom.bulkPhotoCustomAlbum.hidden = true;
  }
  showToast(
    photoIds.length === 1
      ? `Foto movida para o álbum "${cleanCat}".`
      : `${photoIds.length} fotos movidas para o álbum "${cleanCat}".`,
    "success"
  );
  await loadAdminPhotos();
}

async function deletePhoto(id) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("fotos").delete().eq("id", id);
  if (error) {
    showToast("Não foi possível excluir a foto.", "error");
    return;
  }
  showToast("Foto removida da galeria.", "success");
  loadAdminPhotos();
}

// ============================================================================
// Aba 3: Subir Videos
// ============================================================================

function formatFilenameAsTitle(filename) {
  const clean = String(filename || "")
    .replace(/\.[^/.]+$/, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean || "Vídeo TKST";
}

function getYoutubeDefaultTitle(item, index) {
  return item.fetchedTitle || `Vídeo do YouTube ${index + 1}`;
}

function applyBaseTitleToQueue(queue, baseTitle, fallbackFn) {
  const total = queue.length;
  queue.forEach((item, idx) => {
    if (item.manualTitle) return;
    if (baseTitle) {
      item.title = total === 1 ? baseTitle : `${baseTitle} - ${idx + 1}`;
    } else {
      item.title = fallbackFn(item, idx);
    }
  });
}

function renderVideoQueueRows({ wrapEl, summaryEl, listEl, items, summaryText, thumbFn, metaFn, onRemove }) {
  listEl.replaceChildren();
  if (!items.length) {
    wrapEl.hidden = true;
    return;
  }

  wrapEl.hidden = false;
  summaryEl.textContent = summaryText;

  items.forEach((item, index) => {
    const thumbUrl = thumbFn ? thumbFn(item) : "";
    const row = document.createElement("div");
    row.className = `video-queue-item ${thumbUrl ? "" : "no-thumb"}`.trim();
    if (item.ytId) row.dataset.ytId = item.ytId;

    const metaInfo = metaFn(item, index);
    row.innerHTML = `
      ${thumbUrl ? `<img class="video-queue-thumb" src="${escapeHtml(thumbUrl)}" alt="Miniatura ${index + 1}">` : ""}
      <div class="video-queue-fields">
        <input type="text" value="${escapeHtml(item.title)}" aria-label="Título do vídeo ${index + 1}" placeholder="Título do vídeo" data-queue-title="${index}">
        <div class="video-queue-meta">
          <span class="${metaInfo.warn ? "video-queue-warn" : ""}">${escapeHtml(metaInfo.text)}</span>
          <button type="button" class="text-btn" data-queue-remove="${index}">Remover</button>
        </div>
      </div>
    `;

    const titleInput = row.querySelector(`[data-queue-title="${index}"]`);
    titleInput.addEventListener("input", () => {
      item.title = titleInput.value;
      item.manualTitle = titleInput.value.trim() !== "";
    });

    row.querySelector(`[data-queue-remove="${index}"]`).addEventListener("click", () => {
      onRemove(index);
    });

    listEl.appendChild(row);
  });
}

function renderVideoFileQueue() {
  applyBaseTitleToQueue(state.videoFiles, dom.videoTitle.value.trim(), (item) =>
    formatFilenameAsTitle(item.file.name)
  );
  dom.videoFileName.innerHTML = state.videoFiles.length
    ? `<strong>${state.videoFiles.length} vídeo(s) na fila</strong> (arraste mais se desejar)`
    : "<strong>Arraste um ou vários vídeos aqui</strong> ou toque para escolher";

  renderVideoQueueRows({
    wrapEl: dom.videoQueueWrap,
    summaryEl: dom.videoQueueSummary,
    listEl: dom.videoQueueList,
    items: state.videoFiles,
    summaryText: `${state.videoFiles.length} vídeo(s) pronto(s) para envio`,
    thumbFn: null,
    metaFn: (item) => {
      const overFreeLimit = item.sizeMb > 100;
      return {
        text: overFreeLimit
          ? `${item.file.name} (${item.sizeMb.toFixed(1)} MB · acima de 100 MB no plano grátis)`
          : `${item.file.name} (${item.sizeMb.toFixed(1)} MB)`,
        warn: overFreeLimit
      };
    },
    onRemove: (idx) => {
      state.videoFiles.splice(idx, 1);
      renderVideoFileQueue();
    }
  });
}

function clearVideoFileQueue() {
  state.videoFiles = [];
  dom.videoFileInput.value = "";
  renderVideoFileQueue();
}

function addVideosToQueue(fileList) {
  const validVideos = Array.from(fileList).filter((file) => file.type.startsWith("video/"));
  if (!validVideos.length) {
    showToast("Selecione apenas arquivos de vídeo válidos.", "error");
    return;
  }

  validVideos.forEach((file) => {
    state.videoFiles.push({
      file,
      sizeMb: file.size / (1024 * 1024),
      title: formatFilenameAsTitle(file.name),
      manualTitle: false
    });
  });

  dom.videoFileInput.value = "";
  renderVideoFileQueue();
}

function syncYoutubeQueueFromTextarea() {
  const rawTokens = dom.videoYoutubeUrls.value
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const existingById = new Map(state.youtubeQueue.map((item) => [item.ytId, item]));
  const seen = new Set();
  const nextQueue = [];

  rawTokens.forEach((token) => {
    const ytId = extractYouTubeId(token);
    if (!ytId || seen.has(ytId)) return;
    seen.add(ytId);

    const prev = existingById.get(ytId);
    if (prev) {
      nextQueue.push(prev);
    } else {
      nextQueue.push({
        ytId,
        url: `https://www.youtube.com/watch?v=${ytId}`,
        fetchedTitle: "",
        title: `Vídeo do YouTube ${nextQueue.length + 1}`,
        manualTitle: false,
        fetching: false
      });
    }
  });

  state.youtubeQueue = nextQueue;
  renderYoutubeQueue();
  hydrateYoutubeOembedTitles(nextQueue);
}

async function hydrateYoutubeOembedTitles(entries) {
  const baseTitle = dom.videoTitle.value.trim();
  const pending = entries.filter((item) => !item.fetchedTitle && !item.fetching);
  await Promise.allSettled(
    pending.map(async (item) => {
      item.fetching = true;
      try {
        const res = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(item.url)}&format=json`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (!data?.title) return;
        item.fetchedTitle = String(data.title).trim();

        const current = state.youtubeQueue.find((q) => q.ytId === item.ytId);
        if (current && !current.manualTitle && !baseTitle) {
          current.title = current.fetchedTitle;
          const rowInput = dom.ytQueueList
            .querySelector(`[data-yt-id="${CSS.escape(item.ytId)}"] [data-queue-title]`);
          if (rowInput && document.activeElement !== rowInput) {
            rowInput.value = current.fetchedTitle;
          }
        }
      } catch {
        // Mantem titulo automatico caso nao seja possivel consultar o oEmbed
      } finally {
        item.fetching = false;
      }
    })
  );
}

function renderYoutubeQueue() {
  applyBaseTitleToQueue(state.youtubeQueue, dom.videoTitle.value.trim(), getYoutubeDefaultTitle);
  renderVideoQueueRows({
    wrapEl: dom.ytQueueWrap,
    summaryEl: dom.ytQueueSummary,
    listEl: dom.ytQueueList,
    items: state.youtubeQueue,
    summaryText: `${state.youtubeQueue.length} vídeo(s) do YouTube identificado(s)`,
    thumbFn: (item) => getYouTubeThumbnailUrl(item.ytId),
    metaFn: (item) => ({ text: `YouTube ID: ${item.ytId}`, warn: false }),
    onRemove: (idx) => {
      state.youtubeQueue.splice(idx, 1);
      dom.videoYoutubeUrls.value = state.youtubeQueue.map((item) => item.url).join("\n");
      renderYoutubeQueue();
    }
  });
}

function clearYoutubeQueue() {
  state.youtubeQueue = [];
  dom.videoYoutubeUrls.value = "";
  renderYoutubeQueue();
}

function setupVideoHandlers() {
  dom.sourceBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const source = btn.dataset.videoSource;
      state.videoSource = source;
      dom.sourceBtns.forEach((other) => other.classList.toggle("is-active", other === btn));
      dom.videoCloudinaryBlock.hidden = source !== "cloudinary";
      dom.videoYoutubeBlock.hidden = source !== "youtube";
    });
  });

  dom.videoCategorySelect.addEventListener("change", () => {
    dom.videoCustomCatWrap.hidden = dom.videoCategorySelect.value !== "__custom__";
  });

  dom.videoTitle.addEventListener("input", () => {
    if (state.videoFiles.length) renderVideoFileQueue();
    if (state.youtubeQueue.length) renderYoutubeQueue();
  });

  bindDropzone(dom.videoDropzone, dom.videoFileInput, (files) => addVideosToQueue(files));
  dom.clearVideoQueueBtn.addEventListener("click", clearVideoFileQueue);

  dom.videoYoutubeUrls.addEventListener("input", syncYoutubeQueueFromTextarea);
  dom.clearYtQueueBtn.addEventListener("click", clearYoutubeQueue);

  dom.videoUploadForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const category = resolveCategory(dom.videoCategorySelect, dom.videoCustomCategory);
    if (!category) {
      showToast("Informe o nome da categoria do vídeo.", "error");
      return;
    }

    if (state.videoSource === "youtube") {
      await handleYoutubeBatchPublish(supabase, category);
    } else {
      await handleCloudinaryVideoBatchPublish(supabase, category);
    }
  });
}

async function handleYoutubeBatchPublish(supabase, category) {
  syncYoutubeQueueFromTextarea();
  if (!state.youtubeQueue.length) {
    showToast("Cole ao menos um link válido do YouTube.", "error");
    return;
  }

  dom.videoSubmitBtn.disabled = true;
  dom.videoSubmitBtn.textContent = "Publicando...";
  dom.videoProgressWrap.hidden = false;

  const total = state.youtubeQueue.length;
  const failed = [];
  let successCount = 0;

  for (let i = 0; i < total; i += 1) {
    const item = state.youtubeQueue[i];
    const pct = Math.round(((i + 1) / total) * 100);
    dom.videoProgressText.textContent = `Publicando link ${i + 1} de ${total}...`;
    dom.videoProgressPct.textContent = `${pct}%`;
    dom.videoProgressBar.style.width = `${pct}%`;

    const title = item.title.trim() || getYoutubeDefaultTitle(item, i);
    const { error } = await supabase.from("videos").insert([
      {
        titulo: title,
        categoria: category,
        origem: "youtube",
        url: item.url,
        youtube_id: item.ytId
      }
    ]);

    if (error) {
      failed.push(item);
      showToast(`Erro no link ${item.ytId}: ${error.message}`, "error");
    } else {
      successCount += 1;
    }
  }

  dom.videoSubmitBtn.disabled = false;
  dom.videoSubmitBtn.textContent = "Publicar Vídeos";
  dom.videoProgressWrap.hidden = true;
  dom.videoProgressBar.style.width = "0%";

  if (successCount > 0) {
    showToast(`${successCount} vídeo(s) do YouTube publicado(s)!`, "success");
    loadAdminVideos();
  }

  state.youtubeQueue = failed;
  dom.videoYoutubeUrls.value = failed.map((item) => item.url).join("\n");
  if (!failed.length) dom.videoTitle.value = "";
  renderYoutubeQueue();
}

async function handleCloudinaryVideoBatchPublish(supabase, category) {
  if (!isCloudinaryConfigured()) {
    showToast("Preencha CLOUDINARY_CLOUD_NAME e CLOUDINARY_UPLOAD_PRESET no config.js.", "error");
    return;
  }
  if (!state.videoFiles.length) {
    showToast("Selecione ao menos um arquivo de vídeo para enviar.", "error");
    return;
  }

  dom.videoSubmitBtn.disabled = true;
  dom.videoSubmitBtn.textContent = "Enviando...";
  dom.videoProgressWrap.hidden = false;

  const total = state.videoFiles.length;
  const failed = [];
  let successCount = 0;

  for (let i = 0; i < total; i += 1) {
    const item = state.videoFiles[i];
    const totalMb = item.sizeMb.toFixed(1);
    const title = item.title.trim() || formatFilenameAsTitle(item.file.name);

    try {
      const result = await uploadToCloudinary(item.file, "video", (pct, loaded) => {
        const loadedMb = (loaded / (1024 * 1024)).toFixed(1);
        const overall = Math.round(((i + pct / 100) / total) * 100);
        dom.videoProgressText.textContent = `Vídeo ${i + 1} de ${total} (${loadedMb} / ${totalMb} MB)...`;
        dom.videoProgressPct.textContent = `${overall}%`;
        dom.videoProgressBar.style.width = `${overall}%`;
      });

      const { error } = await supabase.from("videos").insert([
        {
          titulo: title,
          categoria: category,
          origem: "cloudinary",
          url: result.secure_url,
          public_id: result.public_id || ""
        }
      ]);
      if (error) throw error;
      successCount += 1;
    } catch (err) {
      failed.push(item);
      showToast(`Falha em "${item.file.name}": ${err.message}`, "error");
    }
  }

  dom.videoSubmitBtn.disabled = false;
  dom.videoSubmitBtn.textContent = "Publicar Vídeos";
  dom.videoProgressWrap.hidden = true;
  dom.videoProgressBar.style.width = "0%";

  if (successCount > 0) {
    showToast(`${successCount} vídeo(s) enviado(s) e publicado(s)!`, "success");
    loadAdminVideos();
  }

  state.videoFiles = failed;
  if (!failed.length) {
    dom.videoFileInput.value = "";
    dom.videoTitle.value = "";
  }
  renderVideoFileQueue();
}

async function loadAdminVideos() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase.from("videos").select("*").order("created_at", { ascending: false }).limit(50);

  if (error) {
    showToast("Erro ao listar vídeos.", "error");
    return;
  }

  state.videos = data || [];
  dom.videosCount.textContent = String(state.videos.length);

  if (!state.videos.length) {
    dom.adminVideosList.innerHTML = '<div class="admin-empty">Nenhum vídeo cadastrado ainda.</div>';
    return;
  }

  dom.adminVideosList.innerHTML = state.videos
    .map((video) => {
      const isYoutube = video.origem === "youtube";
      const thumb = isYoutube
        ? getYouTubeThumbnailUrl(video.youtube_id || extractYouTubeId(video.url))
        : getCloudinaryVideoPoster(video.url);

      return `
        <article class="admin-item admin-video-item">
          <div class="admin-video-thumb">
            ${thumb ? `<img src="${escapeHtml(thumb)}" alt="${escapeHtml(video.titulo)}" loading="lazy">` : ""}
          </div>
          <div class="admin-item-info">
            <h3 class="admin-item-title">${escapeHtml(video.titulo)}</h3>
            <p class="admin-item-sub">${escapeHtml(video.categoria)} | ${isYoutube ? "YouTube Lite" : "Cloudinary"}</p>
            <div class="admin-item-actions" style="margin-top: 8px;">
              <button type="button" class="btn btn-danger btn-sm" data-delete-video="${escapeHtml(video.id)}">
                Excluir
              </button>
            </div>
          </div>
        </article>
      `;
    })
    .join("");

  dom.adminVideosList.querySelectorAll("[data-delete-video]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.deleteVideo;
      requestConfirm("Remover este vídeo da galeria pública?", () => deleteVideo(id));
    });
  });
}

async function deleteVideo(id) {
  const supabase = getSupabaseClient();
  const { error } = await supabase.from("videos").delete().eq("id", id);
  if (error) {
    showToast("Não foi possível excluir o vídeo.", "error");
    return;
  }
  showToast("Vídeo removido.", "success");
  loadAdminVideos();
}

// ============================================================================
// Aba 4: Personalizar Site (CMS Completo)
// ============================================================================

async function loadCmsTab() {
  state.cmsContent = await loadSiteContent();
  populateCmsForm(state.cmsContent);
  void loadDojobookStudents({ silent: true });
}

async function loadDojobookStudents({ force = false, silent = false } = {}) {
  if (state.dojobookLoading) return state.dojobookStudents;
  if (state.dojobookLoaded && !force) {
    syncAllAdoptPickers();
    return state.dojobookStudents;
  }

  const supabase = getSupabaseClient();
  if (!supabase) return [];

  state.dojobookLoading = true;
  state.dojobookError = "";
  syncAllAdoptPickers();

  try {
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      throw new Error("Sessão expirada.");
    }

    const res = await fetch("/api/dojobook-alunos", {
      method: "GET",
      cache: "no-store",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json"
      }
    });
    const payload = await res.json().catch(() => null);
    if (!res.ok || !payload?.ok) {
      throw new Error(payload?.error || `Erro HTTP ${res.status}`);
    }

    state.dojobookStudents = Array.isArray(payload.students) ? payload.students : [];
    state.dojobookLoaded = true;
    state.dojobookError = "";
    syncDojobookDataIntoSavedCards();
    if (!silent) {
      showToast(`${state.dojobookStudents.length} aluno(s) carregado(s) do app TKST Dojô.`, "success");
    }
  } catch (err) {
    state.dojobookError = err?.message || "Não foi possível conectar ao TKST Dojô.";
    if (!silent) {
      showToast(state.dojobookError, "error");
    }
  } finally {
    state.dojobookLoading = false;
    syncAllAdoptPickers();
  }

  return state.dojobookStudents;
}

function syncDojobookDataIntoSavedCards() {
  if (!dom.cmsSponsorTabsEditor || !state.dojobookStudents.length) return;
  const byId = new Map(state.dojobookStudents.map((s) => [s.id, s]));

  dom.cmsSponsorTabsEditor.querySelectorAll("[data-adopt-row]").forEach((row) => {
    const alunoId = row.dataset.adoptAlunoId || "";
    const fresh = byId.get(alunoId);
    if (!fresh) return;

    row.dataset.adoptFotoUrl = fresh.fotoUrl || "";
    const nameEl = row.querySelector("[data-adopt-nome]");
    const dojoEl = row.querySelector("[data-adopt-dojo]");
    const gradEl = row.querySelector("[data-adopt-grad]");
    const photoEl = row.querySelector("[data-adopt-photo]");
    if (nameEl) nameEl.textContent = fresh.nome;
    if (dojoEl) dojoEl.textContent = fresh.dojo;
    if (gradEl) gradEl.textContent = fresh.graduacao;
    if (photoEl) {
      photoEl.src = sanitizeUrl(fresh.fotoUrl, "./assets/images/logo-tkst.png") || "./assets/images/logo-tkst.png";
    }
  });
}

function filterDojobookStudents(queryText = "") {
  const q = String(queryText || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  if (!q) return state.dojobookStudents;
  return state.dojobookStudents.filter((st) => {
    const hay = `${st.nome} ${st.dojo} ${st.graduacao}`
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
    return hay.includes(q);
  });
}

function syncAllAdoptPickers() {
  if (!dom.cmsSponsorTabsEditor) return;
  dom.cmsSponsorTabsEditor.querySelectorAll("[data-adopt-editor-wrap]").forEach((wrap) => {
    const statusEl = wrap.querySelector("[data-adopt-sync-status]");
    const searchInput = wrap.querySelector("[data-adopt-search]");
    const suggestionsEl = wrap.querySelector("[data-adopt-suggestions]");
    if (statusEl) {
      if (state.dojobookLoading) {
        statusEl.textContent = "Conectando ao app TKST Dojô...";
      } else if (state.dojobookError) {
        statusEl.textContent = state.dojobookError;
      } else if (state.dojobookLoaded) {
        statusEl.textContent = `${state.dojobookStudents.length} aluno(s) ativo(s) disponíveis no TKST Dojô`;
      } else {
        statusEl.textContent = "Aguardando lista do TKST Dojô...";
      }
    }
    if (suggestionsEl && !suggestionsEl.hidden) {
      suggestionsEl.dispatchEvent(new CustomEvent("adopt:refresh", { detail: searchInput?.value || "" }));
    }
  });
}

function populateCmsForm(info) {
  dom.cmsLogoUrl.value = info.logoUrl || "./assets/images/logo-tkst.png";
  dom.cmsLogoPreview.src = sanitizeUrl(dom.cmsLogoUrl.value, "./assets/images/logo-tkst.png");

  dom.cmsHeroImgUrl.value = info.heroImagemUrl || "./assets/images/hero-dojo.jpg";
  dom.cmsHeroPreview.src = sanitizeUrl(dom.cmsHeroImgUrl.value, "./assets/images/hero-dojo.jpg");

  dom.cmsNomeCompleto.value = info.nomeCompleto || "";
  dom.cmsNomeCurto.value = info.nomeCurto || "";
  dom.cmsSubtitulo.value = info.subtitulo || "";
  dom.cmsCnpj.value = info.cnpj || "";
  dom.cmsSensei.value = info.senseiResponsavel || "";
  dom.cmsHeroEyebrow.value = info.heroEyebrow || "";
  dom.cmsHeroTitulo.value = info.heroTitulo || "";
  dom.cmsFraseKarate.value = info.fraseKarate || "";
  dom.cmsHeroCtaTexto.value = info.heroCtaTexto || "";
  dom.cmsSobreTitulo.value = info.sobreTitulo || "";
  dom.cmsSobreTexto.value = info.sobreTexto || "";
  dom.cmsEventosTitulo.value = info.eventosTitulo || "";
  dom.cmsEventosSubtitulo.value = info.eventosSubtitulo || "";
  dom.cmsFotosTitulo.value = info.fotosTitulo || "";
  dom.cmsFotosSubtitulo.value = info.fotosSubtitulo || "";
  dom.cmsVideosTitulo.value = info.videosTitulo || "";
  dom.cmsVideosSubtitulo.value = info.videosSubtitulo || "";
  dom.cmsContatoTitulo.value = info.contatoTitulo || "";
  dom.cmsContatoSubtitulo.value = info.contatoSubtitulo || "";
  dom.cmsPatrocinadorTitulo.value = info.patrocinadorTitulo || "";
  dom.cmsPatrocinadorSubtitulo.value = info.patrocinadorSubtitulo || "";
  dom.cmsWhatsappNumero.value = info.whatsappNumero || "";
  dom.cmsMatriculaUrl.value = info.matriculaUrl || "";
  dom.cmsWhatsappMensagem.value = info.whatsappMensagem || "";
  dom.cmsFacebookUrl.value = info.facebookUrl || "";
  dom.cmsInstagramUrl.value = info.instagramUrl || "";

  const bgCfg = info.tabBgConfig || {};
  renderBgFramingControls(dom.cmsInicioBgControls, "inicio", bgCfg.inicio, 45);
  renderCmsTabBgsEditor(info);
  renderCmsSponsorTabsEditor(Array.isArray(info.patrocinadorSubabas) ? info.patrocinadorSubabas : []);
  renderCmsUnitsEditor(info.unidades || []);
  renderCmsSchedulesEditor(info.horarios || []);
}

const TAB_BACKGROUND_DEFS = [
  { key: "eventosBgUrl", tabKey: "eventos", label: "Aba Eventos" },
  { key: "fotosBgUrl", tabKey: "fotos", label: "Aba Fotos" },
  { key: "videosBgUrl", tabKey: "videos", label: "Aba Vídeos" },
  { key: "patrocinadorBgUrl", tabKey: "patrocinador", label: "Aba Área do Patrocinador" },
  { key: "contatoBgUrl", tabKey: "contato", label: "Aba Dojo & Contato" }
];

function renderBgFramingControls(containerEl, tabKey, rawCfg, defaultOpacity = 32) {
  if (!containerEl) return;
  const cfg = rawCfg && typeof rawCfg === "object" ? rawCfg : {};
  const fit = cfg.fit === "contain" ? "contain" : "cover";
  const pos = cfg.pos || "center center";
  const opacity = Number.isFinite(Number(cfg.opacity))
    ? Math.min(95, Math.max(10, Number(cfg.opacity)))
    : defaultOpacity;

  containerEl.innerHTML = `
    <div class="field-group">
      <label for="bgFit-${tabKey}">Ajuste na Tela</label>
      <select id="bgFit-${tabKey}" data-bg-fit="${tabKey}">
        <option value="cover" ${fit === "cover" ? "selected" : ""}>Preencher tela toda (Cover)</option>
        <option value="contain" ${fit === "contain" ? "selected" : ""}>Foto inteira sem cortar (Contain)</option>
      </select>
    </div>

    <div class="field-group">
      <label for="bgPos-${tabKey}">Enquadramento</label>
      <select id="bgPos-${tabKey}" data-bg-pos="${tabKey}">
        <option value="center center" ${pos === "center center" ? "selected" : ""}>Centro</option>
        <option value="center top" ${pos === "center top" ? "selected" : ""}>Topo (bom para rostos)</option>
        <option value="center bottom" ${pos === "center bottom" ? "selected" : ""}>Base</option>
        <option value="left center" ${pos === "left center" ? "selected" : ""}>Esquerda</option>
        <option value="right center" ${pos === "right center" ? "selected" : ""}>Direita</option>
      </select>
    </div>

    <div class="field-group bg-opacity-group">
      <div class="bg-opacity-head">
        <label for="bgOp-${tabKey}">Visibilidade da Foto</label>
        <strong data-bg-opacity-label="${tabKey}">${opacity}%</strong>
      </div>
      <input id="bgOp-${tabKey}" type="range" min="15" max="90" step="5" value="${opacity}" data-bg-opacity="${tabKey}">
    </div>
  `;

  const rangeEl = containerEl.querySelector(`[data-bg-opacity="${tabKey}"]`);
  const labelEl = containerEl.querySelector(`[data-bg-opacity-label="${tabKey}"]`);
  rangeEl?.addEventListener("input", () => {
    if (labelEl) labelEl.textContent = `${rangeEl.value}%`;
  });
}

function collectBgFramingFromContainer(containerEl, tabKey, defaultOpacity = 32) {
  const fit = containerEl?.querySelector(`[data-bg-fit="${tabKey}"]`)?.value === "contain" ? "contain" : "cover";
  const pos = containerEl?.querySelector(`[data-bg-pos="${tabKey}"]`)?.value || "center center";
  const opNum = Number(containerEl?.querySelector(`[data-bg-opacity="${tabKey}"]`)?.value);
  return {
    fit,
    pos,
    opacity: Number.isFinite(opNum) ? Math.min(95, Math.max(10, opNum)) : defaultOpacity
  };
}

function getTabBgEditorContainer(tabKey) {
  return tabKey === "patrocinador" ? dom.cmsSponsorBgEditor : dom.cmsTabBgsEditor;
}

function renderCmsTabBgsEditor(info) {
  if (dom.cmsTabBgsEditor) dom.cmsTabBgsEditor.replaceChildren();
  if (dom.cmsSponsorBgEditor) dom.cmsSponsorBgEditor.replaceChildren();

  const generalProgressEls = {
    wrap: dom.cmsBgUploadProgress,
    text: dom.cmsBgUploadText,
    pct: dom.cmsBgUploadPct,
    bar: dom.cmsBgUploadBar
  };
  const sponsorProgressEls = {
    wrap: dom.cmsSponsorBgUploadProgress,
    text: dom.cmsSponsorBgUploadText,
    pct: dom.cmsSponsorBgUploadPct,
    bar: dom.cmsSponsorBgUploadBar
  };

  const tabConfigs = info.tabBgConfig || {};

  TAB_BACKGROUND_DEFS.forEach((def) => {
    const targetContainer = getTabBgEditorContainer(def.tabKey);
    if (!targetContainer) return;
    const progressEls = def.tabKey === "patrocinador" ? sponsorProgressEls : generalProgressEls;
    const rawVal = (info[def.key] || "").trim();
    const imgUrl = sanitizeUrl(rawVal, "");
    const inputId = `cmsBg-${def.key}`;

    const card = document.createElement("div");
    card.className = "tab-bg-card";
    card.innerHTML = `
      <div class="media-edit-box ${imgUrl ? "" : "no-preview"}">
        <img class="media-preview-hero" src="${escapeHtml(imgUrl)}" alt="Fundo da ${escapeHtml(def.label)}" data-tab-bg-preview="${def.key}" ${imgUrl ? "" : "hidden"}>
        <div class="media-edit-controls">
          <label for="${inputId}">${escapeHtml(def.label)}</label>
          <input id="${inputId}" form="cmsForm" type="text" placeholder="Em branco = usa o fundo da tela inicial" value="${escapeHtml(rawVal)}" data-tab-bg-url="${def.key}">
          <div class="inline-btn-row">
            <label class="btn btn-secondary btn-sm file-btn">
              Enviar Imagem (Upload)
              <input type="file" accept="image/*" hidden data-tab-bg-file="${def.key}">
            </label>
            <button type="button" class="btn btn-ghost btn-sm" data-tab-bg-clear="${def.key}">Usar padrão</button>
          </div>
        </div>
      </div>
      <div class="bg-framing-wrap" data-tab-bg-framing="${def.tabKey}"></div>
    `;
    targetContainer.appendChild(card);

    const mediaBox = card.querySelector(".media-edit-box");
    const previewImg = card.querySelector(`[data-tab-bg-preview="${def.key}"]`);
    const urlInput = card.querySelector(`[data-tab-bg-url="${def.key}"]`);
    const fileInput = card.querySelector(`[data-tab-bg-file="${def.key}"]`);
    const clearBtn = card.querySelector(`[data-tab-bg-clear="${def.key}"]`);
    const framingWrap = card.querySelector(`[data-tab-bg-framing="${def.tabKey}"]`);

    renderBgFramingControls(framingWrap, def.tabKey, tabConfigs[def.tabKey], 32);

    urlInput.addEventListener("input", () => {
      const clean = sanitizeUrl(urlInput.value, "");
      previewImg.src = clean;
      previewImg.hidden = !clean;
      mediaBox.classList.toggle("no-preview", !clean);
    });

    clearBtn.addEventListener("click", () => {
      urlInput.value = "";
      previewImg.src = "";
      previewImg.hidden = true;
      mediaBox.classList.add("no-preview");
    });

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      await uploadCmsImageAsset(file, urlInput, previewImg, progressEls, mediaBox);
      fileInput.value = "";
    });
  });
}

function collectTabBackgroundsFromDom() {
  const result = {};
  TAB_BACKGROUND_DEFS.forEach((def) => {
    const container = getTabBgEditorContainer(def.tabKey);
    const input = container?.querySelector(`[data-tab-bg-url="${def.key}"]`);
    result[def.key] = input ? input.value.trim() : "";
  });

  const tabBgConfig = {
    inicio: collectBgFramingFromContainer(dom.cmsInicioBgControls, "inicio", 45)
  };
  TAB_BACKGROUND_DEFS.forEach((def) => {
    const container = getTabBgEditorContainer(def.tabKey);
    tabBgConfig[def.tabKey] = collectBgFramingFromContainer(container, def.tabKey, 32);
  });
  result.tabBgConfig = tabBgConfig;
  return result;
}

function renderCmsUnitsEditor(units) {
  dom.cmsUnitsEditor.replaceChildren();
  units.forEach((unit, index) => {
    const card = document.createElement("div");
    card.className = "editor-card";
    card.innerHTML = `
      <div class="editor-card-top">
        <span>Dojo ${index + 1}</span>
        <button type="button" class="text-btn" data-remove-unit="${index}">Remover</button>
      </div>
      <input type="text" placeholder="Nome do dojo" value="${escapeHtml(unit.nome || "")}" data-unit-nome="${index}">
      <input type="text" placeholder="Nome do professor do dojo (opcional)" value="${escapeHtml(unit.professor || "")}" data-unit-prof="${index}">
      <input type="text" placeholder="Endereço ou referência (opcional)" value="${escapeHtml(unit.endereco || "")}" data-unit-end="${index}">
      <input type="tel" placeholder="Telefone do dojo (opcional)" value="${escapeHtml(unit.telefone || "")}" data-unit-tel="${index}">
    `;
    dom.cmsUnitsEditor.appendChild(card);
  });

  dom.cmsUnitsEditor.querySelectorAll("[data-remove-unit]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const current = collectUnitsFromDom();
      current.splice(Number(btn.dataset.removeUnit), 1);
      renderCmsUnitsEditor(current);
    });
  });
}

function collectUnitsFromDom() {
  const cards = dom.cmsUnitsEditor.querySelectorAll(".editor-card");
  return Array.from(cards)
    .map((card, i) => ({
      nome: card.querySelector(`[data-unit-nome="${i}"]`)?.value.trim() || "",
      professor: card.querySelector(`[data-unit-prof="${i}"]`)?.value.trim() || "",
      endereco: card.querySelector(`[data-unit-end="${i}"]`)?.value.trim() || "",
      telefone: card.querySelector(`[data-unit-tel="${i}"]`)?.value.trim() || ""
    }))
    .filter((u) => u.nome || u.professor || u.endereco || u.telefone);
}

function renderCmsSchedulesEditor(schedules) {
  dom.cmsSchedulesEditor.replaceChildren();
  schedules.forEach((item, index) => {
    const linesText = Array.isArray(item.linhas) ? item.linhas.join("\n") : "";
    const card = document.createElement("div");
    card.className = "editor-card";
    card.innerHTML = `
      <div class="editor-card-top">
        <span>Grade ${index + 1}</span>
        <button type="button" class="text-btn" data-remove-sch="${index}">Remover</button>
      </div>
      <input type="text" placeholder="Nome da unidade" value="${escapeHtml(item.unidade || "")}" data-sch-unit="${index}">
      <textarea rows="3" placeholder="Um horário por linha (ex: Seg e Qua: 18h00 às 19h30)" data-sch-lines="${index}">${escapeHtml(linesText)}</textarea>
    `;
    dom.cmsSchedulesEditor.appendChild(card);
  });

  dom.cmsSchedulesEditor.querySelectorAll("[data-remove-sch]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const current = collectSchedulesFromDom();
      current.splice(Number(btn.dataset.removeSch), 1);
      renderCmsSchedulesEditor(current);
    });
  });
}

function collectSchedulesFromDom() {
  const cards = dom.cmsSchedulesEditor.querySelectorAll(".editor-card");
  return Array.from(cards)
    .map((card, i) => ({
      unidade: card.querySelector(`[data-sch-unit="${i}"]`)?.value.trim() || "",
      linhas: (card.querySelector(`[data-sch-lines="${i}"]`)?.value || "")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
    }))
    .filter((s) => s.unidade);
}

function slugifySponsorId(label, index) {
  const base = String(label || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `subaba-${index + 1}`;
}

function collectSponsorLogosFromGrid(gridEl) {
  if (!gridEl) return [];
  return Array.from(gridEl.querySelectorAll("[data-logo-card]"))
    .map((itemEl) => {
      const url = sanitizeUrl(itemEl.dataset.logoUrl || "", "");
      if (!url) return null;
      return {
        url,
        nome: itemEl.querySelector("[data-logo-nome]")?.value.trim() || "",
        link: sanitizeUrl(itemEl.querySelector("[data-logo-link]")?.value.trim() || "", "")
      };
    })
    .filter(Boolean);
}

function getSponsorSubtabLabel(subaba, idx) {
  return String(subaba?.nome || "").trim() || `Sub-aba ${idx + 1}`;
}

function getRegisteredSponsorLogosPool() {
  if (!dom.cmsSponsorTabsEditor) return [];
  const cards = Array.from(dom.cmsSponsorTabsEditor.querySelectorAll("[data-sponsor-card-idx]"));
  // Prioriza logos da sub-aba "Patrocinadores" primeiro no dropdown
  cards.sort((a, b) => {
    const aName = a.querySelector("[data-sponsor-nome]")?.value.trim() || "";
    const bName = b.querySelector("[data-sponsor-nome]")?.value.trim() || "";
    const aPref = /patrocinador/i.test(aName) || a.dataset.sponsorId === "sub-parceiros" ? 0 : 1;
    const bPref = /patrocinador/i.test(bName) || b.dataset.sponsorId === "sub-parceiros" ? 0 : 1;
    return aPref - bPref;
  });

  const seen = new Set();
  const pool = [];
  cards.forEach((card) => {
    const tabName = card.querySelector("[data-sponsor-nome]")?.value.trim() || "Sub-aba";
    card.querySelectorAll("[data-logo-card]").forEach((logoEl, idx) => {
      const url = sanitizeUrl(logoEl.dataset.logoUrl || "", "");
      if (!url || seen.has(url)) return;
      seen.add(url);
      const nome = logoEl.querySelector("[data-logo-nome]")?.value.trim() || "";
      pool.push({
        url,
        nome,
        label: nome ? `${nome} (${tabName})` : `${tabName} - Logo #${idx + 1}`
      });
    });
  });
  return pool;
}

function syncAllNeedLogoSelectors() {
  if (!dom.cmsSponsorTabsEditor) return;
  const pool = getRegisteredSponsorLogosPool();
  dom.cmsSponsorTabsEditor.querySelectorAll("[data-need-pick-logo]").forEach((sel) => {
    const optionsHtml = pool.length
      ? pool
          .map(
            (entry) =>
              `<option value="${escapeHtml(entry.url)}" data-pool-nome="${escapeHtml(entry.nome)}">${escapeHtml(entry.label)}</option>`
          )
          .join("")
      : '<option value="" disabled>Nenhuma logo cadastrada na aba Patrocinadores ainda</option>';
    sel.innerHTML = `<option value="">Usar logo já cadastrada...</option>${optionsHtml}`;
  });
}

function collectSponsorNeedsFromList(listEl) {
  if (!listEl) return [];
  return Array.from(listEl.querySelectorAll("[data-need-row]"))
    .map((rowEl) => {
      const descricao = rowEl.querySelector("[data-need-text]")?.value.trim() || "";
      if (!descricao) return null;
      return {
        descricao,
        produtoUrl: sanitizeUrl(
          rowEl.querySelector("[data-need-product-url]")?.value.trim() || "",
          ""
        ),
        doado: Boolean(rowEl.querySelector("[data-need-donated]")?.checked),
        patrocinadorLogoUrl: sanitizeUrl(
          rowEl.querySelector("[data-need-logo-url]")?.value.trim() || "",
          ""
        ),
        patrocinadorNome: rowEl.querySelector("[data-need-sponsor-name]")?.value.trim() || ""
      };
    })
    .filter(Boolean);
}

function collectSponsorStudentsFromList(listEl) {
  if (!listEl) return [];
  return Array.from(listEl.querySelectorAll("[data-adopt-row]"))
    .map((rowEl) => {
      const nome = rowEl.querySelector("[data-adopt-nome]")?.textContent.trim() || "";
      const descricao = rowEl.querySelector("[data-adopt-desc]")?.value.trim() || "";
      if (!nome && !descricao) return null;
      return {
        alunoId: rowEl.dataset.adoptAlunoId || "",
        nome,
        dojo: rowEl.querySelector("[data-adopt-dojo]")?.textContent.trim() || "TKST",
        graduacao: rowEl.querySelector("[data-adopt-grad]")?.textContent.trim() || "",
        fotoUrl: sanitizeUrl(rowEl.dataset.adoptFotoUrl || "", ""),
        descricao,
        valor: rowEl.querySelector("[data-adopt-valor]")?.value.trim() || "",
        patrocinado: Boolean(rowEl.querySelector("[data-adopt-sponsored]")?.checked),
        patrocinadorLogoUrl: sanitizeUrl(
          rowEl.querySelector("[data-need-logo-url]")?.value.trim() || "",
          ""
        ),
        patrocinadorNome: rowEl.querySelector("[data-need-sponsor-name]")?.value.trim() || ""
      };
    })
    .filter(Boolean);
}

function refreshSponsorEditorBadges() {
  const navBtns = dom.cmsSponsorTabsEditor.querySelectorAll("[data-admin-sponsor-tab]");
  const cards = dom.cmsSponsorTabsEditor.querySelectorAll("[data-sponsor-card-idx]");
  cards.forEach((card, idx) => {
    const subName = card.querySelector("[data-sponsor-nome]")?.value.trim() || `Sub-aba ${idx + 1}`;
    const logoCount = card.querySelectorAll("[data-logo-card]").length;
    const needCount = card.querySelectorAll("[data-need-row]").length;
    const adoptCount = card.querySelectorAll("[data-adopt-row]").length;
    const totalCount = logoCount + needCount + adoptCount;
    const active = idx === state.activeAdminSponsorIdx;
    card.hidden = !active;

    const topLabel = card.querySelector("[data-sponsor-card-label]");
    if (topLabel) topLabel.textContent = `Sub-aba ${idx + 1} | ${subName}`;

    const logosHeading = card.querySelector("[data-sponsor-logos-heading]");
    if (logosHeading) {
      logosHeading.textContent = `Logotipos exibidos na sub-aba "${subName}" (4 por linha no site)`;
    }

    const nextNeedNumEl = card.querySelector("[data-need-next-num]");
    if (nextNeedNumEl) {
      nextNeedNumEl.textContent = `#${needCount + 1}`;
    }

    const showConteudoToggle = card.querySelector("[data-sponsor-show-conteudo]");
    const conteudoArea = card.querySelector("[data-sponsor-conteudo]");
    const showHintEl = card.querySelector("[data-sponsor-show-hint]");
    if (showConteudoToggle && conteudoArea) {
      const visible = showConteudoToggle.checked;
      conteudoArea.classList.toggle("is-content-hidden", !visible);
      if (showHintEl) {
        showHintEl.textContent = visible
          ? "Texto visível no site público."
          : "Texto oculto no site público (salvo apenas como rascunho).";
      }
    }

    const navBtn = navBtns[idx];
    if (navBtn) {
      navBtn.classList.toggle("is-active", active);
      navBtn.setAttribute("aria-selected", String(active));
      const textEl = navBtn.querySelector("[data-nav-label]");
      const countEl = navBtn.querySelector("[data-nav-count]");
      if (textEl) textEl.textContent = subName;
      if (countEl) {
        countEl.textContent = `${totalCount}`;
        countEl.classList.toggle("has-items", totalCount > 0);
        navBtn.title = `${logoCount} logomarca(s) · ${needCount} item(ns) · ${adoptCount} aluno(s)`;
      }
    }
  });
}

function buildSponsorLinkControlsHtml({ toggleAttr, toggleLabel, checked, logoUrl, sponsorName, itemLabel }) {
  const thumbUrl = logoUrl ? injectCloudinaryTransform(logoUrl, "f_auto,q_auto,w_320,c_limit") : "";
  return `
    <div class="sponsor-need-donation-box">
      <label class="checkbox-inline sponsor-need-donated-toggle">
        <input type="checkbox" ${toggleAttr} ${checked ? "checked" : ""}>
        <span>${escapeHtml(toggleLabel)}</span>
      </label>

      <div class="sponsor-need-sponsor-controls" data-need-sponsor-controls ${checked ? "" : "hidden"}>
        <div class="sponsor-need-logo-preview-box ${thumbUrl ? "" : "no-preview"}" data-need-logo-box>
          <img src="${escapeHtml(thumbUrl)}" alt="Logo do patrocinador de ${escapeHtml(itemLabel)}" data-need-logo-preview ${thumbUrl ? "" : "hidden"}>
          <span class="sponsor-need-logo-placeholder" ${thumbUrl ? "hidden" : ""}>Sem logo vinculada</span>
        </div>

        <div class="sponsor-need-sponsor-inputs">
          <div class="sponsor-need-sponsor-pick-row">
            <select class="sponsor-need-pick-logo" data-need-pick-logo aria-label="Escolher logomarca já cadastrada para ${escapeHtml(itemLabel)}"></select>
            <label class="btn btn-secondary btn-sm file-btn">
              Enviar Logo
              <input type="file" accept="image/*" hidden data-need-logo-file>
            </label>
            <button type="button" class="btn btn-ghost btn-sm" data-clear-need-logo>Limpar Logo</button>
          </div>
          <div class="field-row">
            <input type="text" placeholder="Nome do patrocinador (opcional)" value="${escapeHtml(sponsorName || "")}" data-need-sponsor-name aria-label="Nome do patrocinador de ${escapeHtml(itemLabel)}">
            <input type="url" placeholder="Ou cole URL da logomarca (https://...)" value="${escapeHtml(logoUrl)}" data-need-logo-url aria-label="URL da logomarca de ${escapeHtml(itemLabel)}">
          </div>
        </div>
      </div>
    </div>
  `;
}

function bindSponsorLinkControls(rowEl, toggleSelector, sponsorProgress) {
  const toggleCheck = rowEl.querySelector(toggleSelector);
  const sponsorControls = rowEl.querySelector("[data-need-sponsor-controls]");
  const logoBox = rowEl.querySelector("[data-need-logo-box]");
  const logoPreview = rowEl.querySelector("[data-need-logo-preview]");
  const logoPlaceholder = rowEl.querySelector(".sponsor-need-logo-placeholder");
  const pickSelect = rowEl.querySelector("[data-need-pick-logo]");
  const fileInput = rowEl.querySelector("[data-need-logo-file]");
  const clearBtn = rowEl.querySelector("[data-clear-need-logo]");
  const sponsorNameInput = rowEl.querySelector("[data-need-sponsor-name]");
  const logoUrlInput = rowEl.querySelector("[data-need-logo-url]");

  const syncNeedLogoPreview = (raw) => {
    const clean = sanitizeUrl(raw, "");
    const thumb = clean ? injectCloudinaryTransform(clean, "f_auto,q_auto,w_320,c_limit") : "";
    logoPreview.src = thumb;
    logoPreview.hidden = !thumb;
    logoPlaceholder.hidden = Boolean(thumb);
    logoBox.classList.toggle("no-preview", !thumb);
  };

  toggleCheck.addEventListener("change", () => {
    const checked = toggleCheck.checked;
    rowEl.classList.toggle("is-donated", checked);
    sponsorControls.hidden = !checked;
    if (checked) syncAllNeedLogoSelectors();
  });

  pickSelect.addEventListener("change", () => {
    const chosenUrl = sanitizeUrl(pickSelect.value, "");
    if (!chosenUrl) return;
    const chosenOpt = pickSelect.options[pickSelect.selectedIndex];
    const poolNome = chosenOpt?.dataset?.poolNome || "";
    logoUrlInput.value = chosenUrl;
    syncNeedLogoPreview(chosenUrl);
    if (poolNome && !sponsorNameInput.value.trim()) {
      sponsorNameInput.value = poolNome;
    }
    pickSelect.value = "";
  });

  logoUrlInput.addEventListener("input", () => {
    syncNeedLogoPreview(logoUrlInput.value);
  });

  clearBtn.addEventListener("click", () => {
    logoUrlInput.value = "";
    syncNeedLogoPreview("");
  });

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const ok = await uploadCmsImageAsset(file, logoUrlInput, logoPreview, sponsorProgress, logoBox);
    if (ok) {
      syncNeedLogoPreview(logoUrlInput.value);
      if (!sponsorNameInput.value.trim()) {
        sponsorNameInput.value = formatFilenameAsTitle(file.name);
      }
    }
    fileInput.value = "";
  });
}

function renderSponsorStudentsList(listEl, alunos, progressEls = null) {
  if (!listEl) return;
  const list = normalizeSponsorStudents(alunos);
  listEl.replaceChildren();

  if (!list.length) {
    listEl.innerHTML =
      '<div class="admin-empty sponsor-needs-empty">Nenhum aluno selecionado ainda. Escolha um aluno do app TKST Dojô acima, preencha o que ele precisa e o valor.</div>';
    refreshSponsorEditorBadges();
    return;
  }

  const sponsorProgress = progressEls || {
    wrap: dom.cmsSponsorUploadProgress,
    text: dom.cmsSponsorUploadText,
    pct: dom.cmsSponsorUploadPct,
    bar: dom.cmsSponsorUploadBar
  };

  list.forEach((student, idx) => {
    const photoSrc = sanitizeUrl(student.fotoUrl, "./assets/images/logo-tkst.png") || "./assets/images/logo-tkst.png";
    const row = document.createElement("div");
    row.className = `sponsor-adopt-admin-row ${student.patrocinado ? "is-donated" : ""}`;
    row.dataset.adoptRow = "1";
    row.dataset.adoptAlunoId = student.alunoId || "";
    row.dataset.adoptFotoUrl = student.fotoUrl || "";
    row.innerHTML = `
      <div class="sponsor-adopt-admin-card-grid">
        <div class="sponsor-adopt-photo-col">
          <img
            class="sponsor-adopt-admin-photo"
            src="${escapeHtml(photoSrc)}"
            alt="Foto de ${escapeHtml(student.nome)}"
            data-adopt-photo
            onerror="this.src='./assets/images/logo-tkst.png'"
          >
        </div>

        <div class="sponsor-adopt-lines-col">
          <div class="sponsor-adopt-line-1">
            <strong class="sponsor-adopt-student-name" data-adopt-nome>${escapeHtml(student.nome)}</strong>
            <div class="sponsor-need-admin-actions">
              <button type="button" class="icon-mini-btn" data-move-adopt="${idx}" data-dir="-1" aria-label="Subir aluno ${idx + 1}" ${idx === 0 ? "disabled" : ""}>&#8593;</button>
              <button type="button" class="icon-mini-btn" data-move-adopt="${idx}" data-dir="1" aria-label="Descer aluno ${idx + 1}" ${idx === list.length - 1 ? "disabled" : ""}>&#8595;</button>
              <button type="button" class="text-btn" data-remove-adopt="${idx}">Remover</button>
            </div>
          </div>

          <div class="sponsor-adopt-line-2">
            <span class="sponsor-adopt-meta-pill">Dojo: <strong data-adopt-dojo>${escapeHtml(student.dojo || "TKST")}</strong></span>
            <span class="sponsor-adopt-meta-pill">Graduação: <strong data-adopt-grad>${escapeHtml(student.graduacao || "Em formação")}</strong></span>
          </div>

          <div class="sponsor-adopt-line-3">
            <input type="text" placeholder="Descrição do que precisa" value="${escapeHtml(student.descricao || "")}" data-adopt-desc aria-label="Descrição do que ${escapeHtml(student.nome)} precisa">
            <input type="text" class="sponsor-adopt-valor-input" placeholder="Valor (ex: R$ 180,00)" value="${escapeHtml(student.valor || "")}" data-adopt-valor aria-label="Valor necessário para ${escapeHtml(student.nome)}">
          </div>
        </div>
      </div>

      ${buildSponsorLinkControlsHtml({
        toggleAttr: "data-adopt-sponsored",
        toggleLabel: 'Marcar como "Patrocinado" (trava com logo e selo no site)',
        checked: student.patrocinado,
        logoUrl: student.patrocinadorLogoUrl,
        sponsorName: student.patrocinadorNome,
        itemLabel: student.nome || `Aluno ${idx + 1}`
      })}
    `;
    listEl.appendChild(row);
    bindSponsorLinkControls(row, "[data-adopt-sponsored]", sponsorProgress);
  });

  listEl.querySelectorAll("[data-move-adopt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.moveAdopt);
      const targetIdx = idx + Number(btn.dataset.dir);
      const current = collectSponsorStudentsFromList(listEl);
      if (targetIdx < 0 || targetIdx >= current.length) return;
      [current[idx], current[targetIdx]] = [current[targetIdx], current[idx]];
      renderSponsorStudentsList(listEl, current, sponsorProgress);
    });
  });

  listEl.querySelectorAll("[data-remove-adopt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const current = collectSponsorStudentsFromList(listEl);
      current.splice(Number(btn.dataset.removeAdopt), 1);
      renderSponsorStudentsList(listEl, current, sponsorProgress);
    });
  });

  syncAllNeedLogoSelectors();
  refreshSponsorEditorBadges();
}

function renderSponsorNeedsList(listEl, necessidades, progressEls = null) {
  if (!listEl) return;
  const list = normalizeSponsorNeeds(necessidades);
  listEl.replaceChildren();

  if (!list.length) {
    listEl.innerHTML =
      '<div class="admin-empty sponsor-needs-empty">Nenhum item cadastrado ainda. Descreva acima o que o dojo precisa e clique em "+ Adicionar Item".</div>';
    refreshSponsorEditorBadges();
    return;
  }

  const sponsorProgress = progressEls || {
    wrap: dom.cmsSponsorUploadProgress,
    text: dom.cmsSponsorUploadText,
    pct: dom.cmsSponsorUploadPct,
    bar: dom.cmsSponsorUploadBar
  };

  list.forEach((item, idx) => {
    const logoUrl = sanitizeUrl(item.patrocinadorLogoUrl || "", "");
    const row = document.createElement("div");
    row.className = `sponsor-need-admin-row ${item.doado ? "is-donated" : ""}`;
    row.dataset.needRow = "1";
    row.innerHTML = `
      <span class="sponsor-need-admin-num" title="Item número ${idx + 1}">${idx + 1}</span>
      <div class="sponsor-need-main-fields">
        <textarea class="sponsor-need-admin-input" rows="2" placeholder="Descreva este item..." data-need-text aria-label="Descrição do item ${idx + 1}">${escapeHtml(item.descricao)}</textarea>
        <input type="url" class="sponsor-need-product-url-input" placeholder="Link do produto para o patrocinador (opcional: https://...)" value="${escapeHtml(item.produtoUrl || "")}" data-need-product-url aria-label="Link opcional do produto para o item ${idx + 1}">
      </div>
      <div class="sponsor-need-admin-actions">
        <button type="button" class="icon-mini-btn" data-move-need="${idx}" data-dir="-1" aria-label="Subir item ${idx + 1}" ${idx === 0 ? "disabled" : ""}>&#8593;</button>
        <button type="button" class="icon-mini-btn" data-move-need="${idx}" data-dir="1" aria-label="Descer item ${idx + 1}" ${idx === list.length - 1 ? "disabled" : ""}>&#8595;</button>
        <button type="button" class="text-btn" data-remove-need="${idx}">Remover</button>
      </div>

      ${buildSponsorLinkControlsHtml({
        toggleAttr: "data-need-donated",
        toggleLabel: 'Marcar como "Doado" (travar item com logo e selo no site)',
        checked: item.doado,
        logoUrl,
        sponsorName: item.patrocinadorNome,
        itemLabel: `item ${idx + 1}`
      })}
    `;
    listEl.appendChild(row);
    bindSponsorLinkControls(row, "[data-need-donated]", sponsorProgress);
  });

  listEl.querySelectorAll("[data-move-need]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.moveNeed);
      const targetIdx = idx + Number(btn.dataset.dir);
      const current = collectSponsorNeedsFromList(listEl);
      if (targetIdx < 0 || targetIdx >= current.length) return;
      [current[idx], current[targetIdx]] = [current[targetIdx], current[idx]];
      renderSponsorNeedsList(listEl, current, sponsorProgress);
    });
  });

  listEl.querySelectorAll("[data-remove-need]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const current = collectSponsorNeedsFromList(listEl);
      current.splice(Number(btn.dataset.removeNeed), 1);
      renderSponsorNeedsList(listEl, current, sponsorProgress);
    });
  });

  syncAllNeedLogoSelectors();
  refreshSponsorEditorBadges();
}

function renderSponsorLogosGrid(gridEl, logos, options = {}) {
  if (!gridEl) return;
  const { subabas = [], currentIdx = 0, onMoveToSubtab = null } = options;
  const list = normalizeSponsorLogos(logos);
  gridEl.replaceChildren();

  if (!list.length) {
    gridEl.innerHTML =
      '<div class="admin-empty sponsor-logos-empty">Nenhuma logomarca adicionada nesta sub-aba ainda. Envie as logos acima.</div>';
    refreshSponsorEditorBadges();
    return;
  }

  const otherTabs = subabas
    .map((sub, idx) => ({ idx, label: getSponsorSubtabLabel(sub, idx) }))
    .filter((entry) => entry.idx !== currentIdx);

  list.forEach((logo, idx) => {
    const thumbUrl = injectCloudinaryTransform(logo.url, "f_auto,q_auto,w_400,c_limit");
    const moveOptionsHtml = otherTabs.length
      ? `
        <select class="sponsor-move-tab-select" data-move-logo-subtab="${idx}" aria-label="Mover logomarca ${idx + 1} para outra sub-aba">
          <option value="">Mover para outra sub-aba...</option>
          ${otherTabs.map((t) => `<option value="${t.idx}">Mover p/ ${escapeHtml(t.label)}</option>`).join("")}
        </select>
      `
      : "";

    const card = document.createElement("div");
    card.className = "sponsor-logo-admin-card";
    card.dataset.logoCard = "1";
    card.dataset.logoUrl = logo.url;
    card.innerHTML = `
      <div class="sponsor-logo-admin-top">
        <span class="sponsor-logo-idx">#${idx + 1}</span>
        <span class="sponsor-logo-dim" data-logo-dim>Medindo...</span>
        <div class="sponsor-card-actions">
          <button type="button" class="icon-mini-btn" data-move-logo="${idx}" data-dir="-1" aria-label="Mover logomarca ${idx + 1} para trás" ${idx === 0 ? "disabled" : ""}>&#8592;</button>
          <button type="button" class="icon-mini-btn" data-move-logo="${idx}" data-dir="1" aria-label="Mover logomarca ${idx + 1} para frente" ${idx === list.length - 1 ? "disabled" : ""}>&#8594;</button>
          <button type="button" class="text-btn" data-remove-logo="${idx}">Remover</button>
        </div>
      </div>
      <div class="sponsor-logo-admin-preview">
        <img src="${escapeHtml(thumbUrl)}" alt="${escapeHtml(logo.nome || `Logomarca ${idx + 1}`)}" loading="lazy">
      </div>
      <div class="sponsor-logo-admin-fields">
        <input type="text" placeholder="Nome do patrocinador (exibido abaixo da logo)" value="${escapeHtml(logo.nome || "")}" data-logo-nome aria-label="Nome do patrocinador da logomarca ${idx + 1}">
        <input type="url" placeholder="Link ao clicar (opcional: https://...)" value="${escapeHtml(logo.link || "")}" data-logo-link aria-label="Link opcional da logomarca ${idx + 1}">
        ${moveOptionsHtml}
      </div>
    `;
    gridEl.appendChild(card);

    const imgEl = card.querySelector("img");
    const dimEl = card.querySelector("[data-logo-dim]");
    const updateDims = () => {
      if (imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
        dimEl.textContent = `${imgEl.naturalWidth} x ${imgEl.naturalHeight} px`;
      }
    };
    if (imgEl.complete) {
      updateDims();
    } else {
      imgEl.addEventListener("load", updateDims, { once: true });
      imgEl.addEventListener(
        "error",
        () => {
          dimEl.textContent = "Falha na imagem";
        },
        { once: true }
      );
    }
  });

  gridEl.querySelectorAll("[data-move-logo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.moveLogo);
      const targetIdx = idx + Number(btn.dataset.dir);
      const current = collectSponsorLogosFromGrid(gridEl);
      if (targetIdx < 0 || targetIdx >= current.length) return;
      [current[idx], current[targetIdx]] = [current[targetIdx], current[idx]];
      renderSponsorLogosGrid(gridEl, current, options);
    });
  });

  gridEl.querySelectorAll("[data-remove-logo]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const current = collectSponsorLogosFromGrid(gridEl);
      current.splice(Number(btn.dataset.removeLogo), 1);
      renderSponsorLogosGrid(gridEl, current, options);
    });
  });

  gridEl.querySelectorAll("[data-move-logo-subtab]").forEach((sel) => {
    sel.addEventListener("change", () => {
      const targetSubIdx = Number(sel.value);
      const logoIdx = Number(sel.dataset.moveLogoSubtab);
      if (!Number.isInteger(targetSubIdx) || sel.value === "") return;
      if (typeof onMoveToSubtab === "function") {
        onMoveToSubtab(logoIdx, targetSubIdx);
      }
    });
  });

  refreshSponsorEditorBadges();
}

async function uploadSponsorLogosBatch(files, gridEl, progressEls, renderOptions) {
  const imageFiles = Array.from(files || []).filter((f) => f && f.type.startsWith("image/"));
  if (!imageFiles.length) return;

  if (!isCloudinaryConfigured()) {
    showToast("Configure o Cloudinary em config.js para enviar logomarcas direto pelo painel.", "error");
    return;
  }

  progressEls.wrap.hidden = false;
  let added = 0;

  try {
    for (let i = 0; i < imageFiles.length; i += 1) {
      const rawFile = imageFiles[i];
      try {
        progressEls.text.textContent = `Otimizando logomarca ${i + 1} de ${imageFiles.length}: "${rawFile.name}"...`;
        progressEls.pct.textContent = "5%";
        progressEls.bar.style.width = "5%";

        const prepared = await optimizeImageForUpload(rawFile, {
          maxDimension: 1200,
          maxBytes: 1.5 * 1024 * 1024
        });

        const res = await uploadToCloudinary(prepared.file, "image", (pct) => {
          progressEls.text.textContent = `Enviando logomarca ${i + 1} de ${imageFiles.length}: "${rawFile.name}"...`;
          progressEls.pct.textContent = `${pct}%`;
          progressEls.bar.style.width = `${pct}%`;
        });
        const current = collectSponsorLogosFromGrid(gridEl);
        current.push({
          url: res.secure_url,
          nome: formatFilenameAsTitle(rawFile.name),
          link: ""
        });
        renderSponsorLogosGrid(gridEl, current, renderOptions);
        added += 1;
      } catch (err) {
        showToast(`Erro ao enviar "${rawFile.name}": ${err.message}`, "error");
      }
    }
  } finally {
    progressEls.wrap.hidden = true;
    progressEls.bar.style.width = "0%";
  }

  if (added > 0) {
    showToast(
      `${added} logomarca(s) otimizada(s) e adicionada(s)! Clique em "Salvar Alterações" para publicar no site.`,
      "success"
    );
  }
}

function renderCmsSponsorTabsEditor(subabas) {
  dom.cmsSponsorTabsEditor.replaceChildren();
  if (!subabas.length) {
    dom.cmsSponsorTabsEditor.innerHTML =
      '<div class="admin-empty">Nenhuma sub-aba cadastrada. Clique em "+ Nova Sub-aba" para criar a primeira aba da Área do Patrocinador.</div>';
    return;
  }

  if (state.activeAdminSponsorIdx < 0 || state.activeAdminSponsorIdx >= subabas.length) {
    const preferredIdx = subabas.findIndex(
      (sub) => sub.id === "sub-parceiros" || /patrocinador/i.test(String(sub.nome || ""))
    );
    state.activeAdminSponsorIdx = preferredIdx >= 0 ? preferredIdx : 0;
  }

  const navBar = document.createElement("div");
  navBar.className = "sponsor-admin-tabs-bar";
  navBar.setAttribute("role", "tablist");
  navBar.setAttribute("aria-label", "Selecionar sub-aba para editar");
  subabas.forEach((sub, idx) => {
    const count =
      normalizeSponsorLogos(sub.logos).length +
      normalizeSponsorNeeds(sub.necessidades).length +
      normalizeSponsorStudents(sub.alunos).length;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = `sponsor-admin-tab-btn ${idx === state.activeAdminSponsorIdx ? "is-active" : ""}`;
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(idx === state.activeAdminSponsorIdx));
    btn.dataset.adminSponsorTab = String(idx);
    btn.innerHTML = `
      <span data-nav-label>${escapeHtml(getSponsorSubtabLabel(sub, idx))}</span>
      <span class="sponsor-admin-tab-count ${count > 0 ? "has-items" : ""}" data-nav-count>${count}</span>
    `;
    btn.addEventListener("click", () => {
      state.activeAdminSponsorIdx = idx;
      syncAllNeedLogoSelectors();
      syncAllAdoptPickers();
      refreshSponsorEditorBadges();
    });
    navBar.appendChild(btn);
  });
  dom.cmsSponsorTabsEditor.appendChild(navBar);

  const sponsorProgress = {
    wrap: dom.cmsSponsorUploadProgress,
    text: dom.cmsSponsorUploadText,
    pct: dom.cmsSponsorUploadPct,
    bar: dom.cmsSponsorUploadBar
  };

  subabas.forEach((item, index) => {
    const imgUrl = sanitizeUrl(item.imagemUrl || "", "");
    const tabLabel = getSponsorSubtabLabel(item, index);
    const logos = normalizeSponsorLogos(item.logos);
    const needs = normalizeSponsorNeeds(item.necessidades);
    const alunos = normalizeSponsorStudents(item.alunos);
    const isAdoptTab = item.id === "sub-adote" || /adote/i.test(String(item.nome || ""));
    const isNeedsTab = !isAdoptTab && (item.id === "sub-necessidades" || /precis|necessid/i.test(String(item.nome || "")));
    const isLogosTab = !isAdoptTab && !isNeedsTab && (item.id === "sub-parceiros" || /patrocinador/i.test(String(item.nome || "")));
    const showConteudo = item.exibirConteudo !== false;

    const logosBlockHtml = `
      <div class="sponsor-logos-editor-section">
        <div class="sponsor-logos-editor-head">
          <span class="sponsor-logos-editor-title" data-sponsor-logos-heading>Logotipos exibidos na sub-aba "${escapeHtml(tabLabel)}" (4 por linha no site)</span>
        </div>
        <div class="sponsor-spec-banner">
          <strong>Tamanho especificado por logomarca:</strong> <strong>600 x 360 px</strong> (proporção horizontal <strong>5:3</strong>, ou quadrada até 600 x 600 px) · PNG sem fundo ou JPG/WebP. Imagens maiores são redimensionadas e comprimidas automaticamente ao enviar. Todas aparecem do mesmo tamanho e alinhadas (4 por linha no PC, 2 no celular).
        </div>
        <div class="sponsor-logos-controls">
          <label class="btn btn-secondary btn-sm file-btn">
            Enviar Logotipos (1 ou vários)
            <input type="file" accept="image/*" multiple hidden data-sponsor-logos-file>
          </label>
          <div class="sponsor-logo-url-adder">
            <input type="url" placeholder="Ou cole URL de uma logomarca (https://...)" data-sponsor-logo-url>
            <button type="button" class="btn btn-ghost btn-sm" data-sponsor-logo-add>+ Adicionar URL</button>
          </div>
        </div>
        <div class="sponsor-logos-admin-grid" data-sponsor-logos-grid></div>
      </div>
    `;

    const needsBlockHtml = `
      <div class="sponsor-needs-editor-section">
        <div class="sponsor-logos-editor-head">
          <span class="sponsor-logos-editor-title">Lista de Necessidades ("Do que precisamos")</span>
          <span class="sponsor-need-next-pill">Próximo item: <strong data-need-next-num>#${needs.length + 1}</strong></span>
        </div>
        <p class="field-hint">Cada item recebe numeração crescente automática (1, 2, 3...) e aparece no site com o botão de WhatsApp "Ajude com este Item".</p>
        <div class="sponsor-need-composer">
          <div class="sponsor-need-composer-fields">
            <textarea rows="2" placeholder="Descreva aqui o que o dojo precisa (ex: 10 pares de protetores de mão e pé para competição)..." data-need-draft aria-label="Descrição do novo item necessário"></textarea>
            <input type="url" placeholder="Link do produto de referência (opcional: https://...)" data-need-draft-url aria-label="Link opcional do produto">
          </div>
          <button type="button" class="btn btn-secondary btn-sm" data-add-need>+ Adicionar Item</button>
        </div>
        <div class="sponsor-needs-admin-list" data-sponsor-needs-list></div>
      </div>
    `;

    const adoptBlockHtml = `
      <div class="sponsor-adopt-editor-section" data-adopt-editor-wrap>
        <div class="sponsor-logos-editor-head">
          <span class="sponsor-logos-editor-title">Alunos para Apadrinhamento ("Adote um Aluno" via TKST Dojô)</span>
          <button type="button" class="btn btn-secondary btn-sm" data-refresh-dojobook>Atualizar Lista do TKST Dojô</button>
        </div>
        <p class="field-hint" data-adopt-sync-status>Carregando lista do app TKST Dojô...</p>

        <div class="sponsor-adopt-composer">
          <div class="field-group sponsor-adopt-autocomplete-wrap" data-adopt-autocomplete>
            <label for="adoptSearch-${index}">Buscar Aluno no TKST Dojô</label>
            <div class="sponsor-adopt-search-row">
              <input id="adoptSearch-${index}" type="search" placeholder="Digite o nome, dojo ou faixa para ver sugestões e selecionar..." autocomplete="off" data-adopt-search aria-expanded="false" aria-controls="adoptSuggestions-${index}">
              <button type="button" class="btn btn-ghost btn-sm" data-adopt-clear-picked hidden>Trocar aluno</button>
            </div>
            <div id="adoptSuggestions-${index}" class="sponsor-adopt-suggestions" role="listbox" data-adopt-suggestions hidden></div>
          </div>

          <div class="sponsor-adopt-draft-card" data-adopt-draft-preview hidden>
            <img class="sponsor-adopt-admin-photo" src="./assets/images/logo-tkst.png" alt="Foto do aluno selecionado" data-adopt-draft-photo onerror="this.src='./assets/images/logo-tkst.png'">
            <div class="sponsor-adopt-lines-col">
              <div class="sponsor-adopt-line-1">
                <strong class="sponsor-adopt-student-name" data-adopt-draft-nome></strong>
              </div>
              <div class="sponsor-adopt-line-2">
                <span class="sponsor-adopt-meta-pill">Dojo: <strong data-adopt-draft-dojo></strong></span>
                <span class="sponsor-adopt-meta-pill">Graduação: <strong data-adopt-draft-grad></strong></span>
              </div>
              <div class="sponsor-adopt-line-3">
                <input type="text" placeholder="Descrição do que precisa (ex: Quimono + exame)" data-adopt-draft-desc aria-label="Descrição do que o aluno precisa">
                <input type="text" class="sponsor-adopt-valor-input" placeholder="Valor (ex: R$ 180,00)" data-adopt-draft-valor aria-label="Valor necessário para o aluno">
              </div>
            </div>
          </div>

          <div class="sponsor-adopt-composer-actions">
            <button type="button" class="btn btn-primary btn-sm" data-add-adopt>+ Adicionar Aluno na Aba</button>
          </div>
        </div>

        <div class="sponsor-adopt-admin-list" data-sponsor-adopt-list></div>
      </div>
    `;

    const secondaryDetailsHtml = (label, innerHtml, openByDefault = false) => `
      <details class="sponsor-extra-details" ${openByDefault ? "open" : ""}>
        <summary>${escapeHtml(label)}</summary>
        <div class="sponsor-extra-details-body">${innerHtml}</div>
      </details>
    `;

    const mediaAndCtaHtml = `
      <div class="media-edit-box ${imgUrl ? "" : "no-preview"}" data-sponsor-media-box="${index}">
        <img class="sponsor-media-thumb" src="${escapeHtml(imgUrl)}" alt="Imagem lateral da sub-aba ${index + 1}" data-sponsor-preview="${index}" ${imgUrl ? "" : "hidden"}>
        <div class="media-edit-controls">
          <label for="spImg-${index}">Imagem Lateral de Destaque (opcional)</label>
          <input id="spImg-${index}" type="text" placeholder="Cole a URL da imagem ou envie abaixo" value="${escapeHtml(item.imagemUrl || "")}" data-sponsor-img="${index}">
          <div class="inline-btn-row">
            <label class="btn btn-secondary btn-sm file-btn">
              Enviar Imagem (Upload)
              <input type="file" accept="image/*" hidden data-sponsor-file="${index}">
            </label>
            <button type="button" class="btn btn-ghost btn-sm" data-clear-sponsor-img="${index}">Remover Imagem</button>
          </div>
        </div>
      </div>

      <div class="field-row">
        <div class="field-group">
          <label for="spCtaTexto-${index}">Texto do Botão (opcional)</label>
          <input id="spCtaTexto-${index}" type="text" placeholder="Deixe vazio para não mostrar botão" value="${escapeHtml(item.ctaTexto || "")}" data-sponsor-cta-texto="${index}">
        </div>
        <div class="field-group">
          <label for="spCtaUrl-${index}">Link do Botão (opcional)</label>
          <input id="spCtaUrl-${index}" type="text" placeholder="Se vazio, abre o WhatsApp do Dojo" value="${escapeHtml(item.ctaUrl || "")}" data-sponsor-cta-url="${index}">
        </div>
      </div>
    `;

    let featureBlocksHtml = "";
    if (isAdoptTab) {
      featureBlocksHtml = `
        ${adoptBlockHtml}
        ${secondaryDetailsHtml("Opções adicionais (imagem lateral, botão CTA ou extras)", `${mediaAndCtaHtml}${logosBlockHtml}${needsBlockHtml}`, Boolean(imgUrl || item.ctaTexto || logos.length || needs.length))}
      `;
    } else if (isNeedsTab) {
      featureBlocksHtml = `
        ${needsBlockHtml}
        ${secondaryDetailsHtml("Opções adicionais (imagem lateral, botão CTA ou logomarcas)", `${mediaAndCtaHtml}${logosBlockHtml}`, Boolean(imgUrl || item.ctaTexto || logos.length))}
      `;
    } else if (isLogosTab) {
      featureBlocksHtml = `
        ${logosBlockHtml}
        ${secondaryDetailsHtml("Opções adicionais (lista de itens, imagem lateral ou botão CTA)", `${mediaAndCtaHtml}${needsBlockHtml}`, Boolean(imgUrl || item.ctaTexto || needs.length))}
      `;
    } else {
      featureBlocksHtml = `
        ${mediaAndCtaHtml}
        ${secondaryDetailsHtml(`Alunos nesta sub-aba (${alunos.length})`, adoptBlockHtml, alunos.length > 0)}
        ${secondaryDetailsHtml(`Logotipos nesta sub-aba (${logos.length})`, logosBlockHtml, logos.length > 0)}
        ${secondaryDetailsHtml(`Lista de necessidades nesta sub-aba (${needs.length})`, needsBlockHtml, needs.length > 0)}
      `;
    }

    const card = document.createElement("div");
    card.className = "editor-card";
    card.dataset.sponsorId = item.id || slugifySponsorId(item.nome, index);
    card.dataset.sponsorCardIdx = String(index);
    card.hidden = index !== state.activeAdminSponsorIdx;
    card.innerHTML = `
      <div class="editor-card-top">
        <span data-sponsor-card-label>Sub-aba ${index + 1} | ${escapeHtml(tabLabel)}</span>
        <div class="sponsor-card-actions">
          <button type="button" class="icon-mini-btn" data-move-sponsor="${index}" data-dir="-1" aria-label="Mover sub-aba ${index + 1} para trás na ordem" ${index === 0 ? "disabled" : ""}>&#8592;</button>
          <button type="button" class="icon-mini-btn" data-move-sponsor="${index}" data-dir="1" aria-label="Mover sub-aba ${index + 1} para frente na ordem" ${index === subabas.length - 1 ? "disabled" : ""}>&#8594;</button>
          <button type="button" class="text-btn" data-remove-sponsor="${index}">Remover</button>
        </div>
      </div>

      <div class="field-row">
        <div class="field-group">
          <label for="spNome-${index}">Nome da Sub-aba (exibido no botão)</label>
          <input id="spNome-${index}" type="text" placeholder="Ex: Patrocinadores ou Do que precisamos" value="${escapeHtml(item.nome || "")}" data-sponsor-nome="${index}">
        </div>
        <div class="field-group">
          <label for="spTitulo-${index}">Título Interno da Sub-aba</label>
          <input id="spTitulo-${index}" type="text" placeholder="Ex: Itens e Apoios Necessários para o Dojo" value="${escapeHtml(item.titulo || "")}" data-sponsor-titulo="${index}">
        </div>
      </div>

      <div class="field-group">
        <div class="sponsor-content-label-row">
          <label for="spConteudo-${index}">Texto Introdutório / Conteúdo</label>
          <label class="checkbox-inline sponsor-show-toggle">
            <input type="checkbox" data-sponsor-show-conteudo ${showConteudo ? "checked" : ""}>
            <span>Exibir texto no site</span>
          </label>
        </div>
        <textarea id="spConteudo-${index}" class="${showConteudo ? "" : "is-content-hidden"}" rows="3" placeholder="Escreva um texto introdutório opcional para esta sub-aba..." data-sponsor-conteudo="${index}">${escapeHtml(item.conteudo || "")}</textarea>
        <p class="field-hint" data-sponsor-show-hint>${showConteudo ? "Texto visível no site público." : "Texto oculto no site público (salvo apenas como rascunho)."}</p>
      </div>

      ${featureBlocksHtml}
    `;
    dom.cmsSponsorTabsEditor.appendChild(card);

    const nomeInput = card.querySelector("[data-sponsor-nome]");
    const showConteudoInput = card.querySelector("[data-sponsor-show-conteudo]");
    const mediaBox = card.querySelector(`[data-sponsor-media-box="${index}"]`);
    const previewImg = card.querySelector(`[data-sponsor-preview="${index}"]`);
    const urlInput = card.querySelector(`[data-sponsor-img="${index}"]`);
    const fileInput = card.querySelector(`[data-sponsor-file="${index}"]`);
    const clearBtn = card.querySelector(`[data-clear-sponsor-img="${index}"]`);
    const logosFileInput = card.querySelector("[data-sponsor-logos-file]");
    const logoUrlInput = card.querySelector("[data-sponsor-logo-url]");
    const logoUrlAddBtn = card.querySelector("[data-sponsor-logo-add]");
    const logosGrid = card.querySelector("[data-sponsor-logos-grid]");
    const needDraftInput = card.querySelector("[data-need-draft]");
    const needDraftUrlInput = card.querySelector("[data-need-draft-url]");
    const addNeedBtn = card.querySelector("[data-add-need]");
    const needsList = card.querySelector("[data-sponsor-needs-list]");
    const refreshDojobookBtn = card.querySelector("[data-refresh-dojobook]");
    const adoptAutocompleteWrap = card.querySelector("[data-adopt-autocomplete]");
    const adoptSearchInput = card.querySelector("[data-adopt-search]");
    const adoptClearPickedBtn = card.querySelector("[data-adopt-clear-picked]");
    const adoptSuggestions = card.querySelector("[data-adopt-suggestions]");
    const adoptDraftPreview = card.querySelector("[data-adopt-draft-preview]");
    const adoptDraftPhoto = card.querySelector("[data-adopt-draft-photo]");
    const adoptDraftNome = card.querySelector("[data-adopt-draft-nome]");
    const adoptDraftDojo = card.querySelector("[data-adopt-draft-dojo]");
    const adoptDraftGrad = card.querySelector("[data-adopt-draft-grad]");
    const adoptDraftDesc = card.querySelector("[data-adopt-draft-desc]");
    const adoptDraftValor = card.querySelector("[data-adopt-draft-valor]");
    const addAdoptBtn = card.querySelector("[data-add-adopt]");
    const adoptList = card.querySelector("[data-sponsor-adopt-list]");

    const gridOptions = {
      subabas,
      currentIdx: index,
      onMoveToSubtab: (logoIdx, targetSubIdx) => {
        const all = collectSponsorTabsFromDom();
        if (!all[index]?.logos?.[logoIdx] || !all[targetSubIdx]) return;
        const [moved] = all[index].logos.splice(logoIdx, 1);
        all[targetSubIdx].logos = normalizeSponsorLogos([...(all[targetSubIdx].logos || []), moved]);
        state.activeAdminSponsorIdx = targetSubIdx;
        renderCmsSponsorTabsEditor(all);
        showToast(
          `Logo movida para "${getSponsorSubtabLabel(all[targetSubIdx], targetSubIdx)}"! Clique em "Salvar Alterações" para aplicar no site.`,
          "success"
        );
      }
    };

    renderSponsorLogosGrid(logosGrid, item.logos, gridOptions);
    renderSponsorNeedsList(needsList, item.necessidades, sponsorProgress);
    renderSponsorStudentsList(adoptList, item.alunos, sponsorProgress);

    let activeSuggestionIdx = -1;

    const closeAdoptSuggestions = () => {
      if (!adoptSuggestions || !adoptSearchInput) return;
      adoptSuggestions.hidden = true;
      adoptSearchInput.setAttribute("aria-expanded", "false");
      activeSuggestionIdx = -1;
    };

    const selectAdoptStudent = (student) => {
      if (!adoptDraftPreview) return;
      if (!student) {
        adoptDraftPreview.dataset.selectedAlunoId = "";
        adoptDraftPreview.hidden = true;
        if (adoptClearPickedBtn) adoptClearPickedBtn.hidden = true;
        return;
      }
      adoptDraftPreview.dataset.selectedAlunoId = student.id;
      adoptDraftPhoto.src = sanitizeUrl(student.fotoUrl, "./assets/images/logo-tkst.png") || "./assets/images/logo-tkst.png";
      adoptDraftNome.textContent = student.nome;
      adoptDraftDojo.textContent = student.dojo;
      adoptDraftGrad.textContent = student.graduacao;
      adoptDraftPreview.hidden = false;
      if (adoptSearchInput) adoptSearchInput.value = student.nome;
      if (adoptClearPickedBtn) adoptClearPickedBtn.hidden = false;
      closeAdoptSuggestions();
      adoptDraftDesc?.focus();
    };

    const renderAdoptSuggestions = (queryText = adoptSearchInput?.value || "") => {
      if (!adoptSuggestions || !adoptSearchInput) return;

      if (!state.dojobookStudents.length) {
        const msg = state.dojobookLoading
          ? "Carregando alunos do app TKST Dojô..."
          : state.dojobookError || 'Nenhum aluno carregado. Clique em "Atualizar Lista do TKST Dojô".';
        adoptSuggestions.innerHTML = `<div class="sponsor-adopt-suggestion-empty">${escapeHtml(msg)}</div>`;
        adoptSuggestions.hidden = false;
        adoptSearchInput.setAttribute("aria-expanded", "true");
        activeSuggestionIdx = -1;
        return;
      }

      const matches = filterDojobookStudents(queryText);
      if (!matches.length) {
        adoptSuggestions.innerHTML =
          '<div class="sponsor-adopt-suggestion-empty">Nenhum aluno encontrado com esse nome ou dojo.</div>';
        adoptSuggestions.hidden = false;
        adoptSearchInput.setAttribute("aria-expanded", "true");
        activeSuggestionIdx = -1;
        return;
      }

      const visibleMatches = matches.slice(0, 30);
      adoptSuggestions.innerHTML = visibleMatches
        .map((st, optIdx) => {
          const thumb = sanitizeUrl(st.fotoUrl, "./assets/images/logo-tkst.png") || "./assets/images/logo-tkst.png";
          return `
            <button
              type="button"
              class="sponsor-adopt-suggestion-btn"
              role="option"
              data-pick-student-id="${escapeHtml(st.id)}"
              data-suggestion-idx="${optIdx}"
              aria-selected="false"
            >
              <img src="${escapeHtml(thumb)}" alt="" onerror="this.src='./assets/images/logo-tkst.png'">
              <span class="sponsor-adopt-suggestion-text">
                <strong>${escapeHtml(st.nome)}</strong>
                <span>${escapeHtml(st.dojo)} · ${escapeHtml(st.graduacao)}</span>
              </span>
            </button>
          `;
        })
        .join("");

      if (matches.length > visibleMatches.length) {
        adoptSuggestions.insertAdjacentHTML(
          "beforeend",
          `<div class="sponsor-adopt-suggestion-empty">Mostrando ${visibleMatches.length} de ${matches.length} alunos. Continue digitando para refinar.</div>`
        );
      }

      adoptSuggestions.querySelectorAll("[data-pick-student-id]").forEach((optBtn) => {
        optBtn.addEventListener("click", () => {
          const picked = state.dojobookStudents.find((st) => st.id === optBtn.dataset.pickStudentId);
          selectAdoptStudent(picked || null);
        });
      });

      adoptSuggestions.hidden = false;
      adoptSearchInput.setAttribute("aria-expanded", "true");
      activeSuggestionIdx = -1;
    };

    if (adoptSuggestions) {
      adoptSuggestions.addEventListener("adopt:refresh", (ev) => {
        renderAdoptSuggestions(typeof ev.detail === "string" ? ev.detail : adoptSearchInput?.value || "");
      });
    }

    if (refreshDojobookBtn) {
      refreshDojobookBtn.addEventListener("click", async () => {
        refreshDojobookBtn.disabled = true;
        await loadDojobookStudents({ force: true, silent: false });
        if (adoptDraftPreview?.dataset.selectedAlunoId) {
          const updated = state.dojobookStudents.find(
            (st) => st.id === adoptDraftPreview.dataset.selectedAlunoId
          );
          if (updated) selectAdoptStudent(updated);
        }
        refreshDojobookBtn.disabled = false;
      });
    }

    if (adoptSearchInput && adoptSuggestions) {
      adoptSearchInput.addEventListener("focus", () => {
        if (!adoptDraftPreview?.dataset.selectedAlunoId) {
          renderAdoptSuggestions(adoptSearchInput.value);
        }
      });

      adoptSearchInput.addEventListener("input", () => {
        if (adoptDraftPreview?.dataset.selectedAlunoId) {
          adoptDraftPreview.dataset.selectedAlunoId = "";
          adoptDraftPreview.hidden = true;
          if (adoptClearPickedBtn) adoptClearPickedBtn.hidden = true;
        }
        renderAdoptSuggestions(adoptSearchInput.value);
      });

      adoptSearchInput.addEventListener("keydown", (event) => {
        if (adoptSuggestions.hidden) return;
        const opts = Array.from(adoptSuggestions.querySelectorAll("[data-pick-student-id]"));
        if (!opts.length) return;

        if (event.key === "ArrowDown") {
          event.preventDefault();
          activeSuggestionIdx = (activeSuggestionIdx + 1) % opts.length;
        } else if (event.key === "ArrowUp") {
          event.preventDefault();
          activeSuggestionIdx = activeSuggestionIdx <= 0 ? opts.length - 1 : activeSuggestionIdx - 1;
        } else if (event.key === "Enter" && activeSuggestionIdx >= 0) {
          event.preventDefault();
          opts[activeSuggestionIdx].click();
          return;
        } else if (event.key === "Escape") {
          closeAdoptSuggestions();
          return;
        } else {
          return;
        }

        opts.forEach((btn, i) => {
          const active = i === activeSuggestionIdx;
          btn.classList.toggle("is-highlighted", active);
          btn.setAttribute("aria-selected", String(active));
          if (active) btn.scrollIntoView({ block: "nearest" });
        });
      });

      if (adoptClearPickedBtn) {
        adoptClearPickedBtn.addEventListener("click", () => {
          selectAdoptStudent(null);
          adoptSearchInput.value = "";
          adoptSearchInput.focus();
          renderAdoptSuggestions("");
        });
      }

      document.addEventListener("click", (event) => {
        if (!adoptAutocompleteWrap || !adoptAutocompleteWrap.isConnected) return;
        if (!adoptAutocompleteWrap.contains(event.target)) {
          closeAdoptSuggestions();
        }
      });
    }

    if (addAdoptBtn && adoptDraftPreview && adoptList) {
      addAdoptBtn.addEventListener("click", () => {
        const pickedId = adoptDraftPreview.dataset.selectedAlunoId || "";
        const student = state.dojobookStudents.find((st) => st.id === pickedId);
        if (!student) {
          showToast("Digite e selecione um aluno nas sugestões do TKST Dojô.", "error");
          adoptSearchInput?.focus();
          if (adoptSearchInput) renderAdoptSuggestions(adoptSearchInput.value);
          return;
        }
        const descricao = adoptDraftDesc?.value.trim() || "";
        const valor = adoptDraftValor?.value.trim() || "";
        if (!descricao) {
          showToast("Descreva o que este aluno precisa antes de adicionar.", "error");
          adoptDraftDesc?.focus();
          return;
        }
        const current = collectSponsorStudentsFromList(adoptList);
        current.push({
          alunoId: student.id,
          nome: student.nome,
          dojo: student.dojo,
          graduacao: student.graduacao,
          fotoUrl: student.fotoUrl,
          descricao,
          valor,
          patrocinado: false,
          patrocinadorLogoUrl: "",
          patrocinadorNome: ""
        });
        renderSponsorStudentsList(adoptList, current, sponsorProgress);
        if (adoptDraftDesc) adoptDraftDesc.value = "";
        if (adoptDraftValor) adoptDraftValor.value = "";
        if (adoptSearchInput) adoptSearchInput.value = "";
        selectAdoptStudent(null);
        adoptSearchInput?.focus();
      });
    }

    const appendDraftNeed = () => {
      const descricao = needDraftInput.value.trim();
      if (!descricao) {
        showToast("Descreva o item necessário antes de adicionar.", "error");
        needDraftInput.focus();
        return;
      }
      const rawUrl = needDraftUrlInput?.value.trim() || "";
      const produtoUrl = rawUrl ? sanitizeUrl(rawUrl, "") : "";
      if (rawUrl && !produtoUrl) {
        showToast("Informe um link válido começando com https:// ou http://", "error");
        needDraftUrlInput.focus();
        return;
      }
      const current = collectSponsorNeedsFromList(needsList);
      current.push({
        descricao,
        produtoUrl,
        doado: false,
        patrocinadorLogoUrl: "",
        patrocinadorNome: ""
      });
      renderSponsorNeedsList(needsList, current, sponsorProgress);
      needDraftInput.value = "";
      if (needDraftUrlInput) needDraftUrlInput.value = "";
      needDraftInput.focus();
    };

    addNeedBtn.addEventListener("click", appendDraftNeed);
    needDraftInput.addEventListener("keydown", (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        appendDraftNeed();
      }
    });

    nomeInput.addEventListener("input", () => {
      refreshSponsorEditorBadges();
    });

    showConteudoInput.addEventListener("change", () => {
      refreshSponsorEditorBadges();
    });

    urlInput.addEventListener("input", () => {
      const clean = sanitizeUrl(urlInput.value, "");
      previewImg.src = clean;
      previewImg.hidden = !clean;
      mediaBox.classList.toggle("no-preview", !clean);
    });

    clearBtn.addEventListener("click", () => {
      urlInput.value = "";
      previewImg.src = "";
      previewImg.hidden = true;
      mediaBox.classList.add("no-preview");
    });

    fileInput.addEventListener("change", async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      await uploadCmsImageAsset(file, urlInput, previewImg, sponsorProgress, mediaBox);
      fileInput.value = "";
    });

    logosFileInput.addEventListener("change", async () => {
      if (!logosFileInput.files?.length) return;
      await uploadSponsorLogosBatch(logosFileInput.files, logosGrid, sponsorProgress, gridOptions);
      logosFileInput.value = "";
    });

    logoUrlAddBtn.addEventListener("click", () => {
      const clean = sanitizeUrl(logoUrlInput.value, "");
      if (!clean) {
        showToast("Informe uma URL válida (https://...) da logomarca.", "error");
        logoUrlInput.focus();
        return;
      }
      const current = collectSponsorLogosFromGrid(logosGrid);
      current.push({ url: clean, nome: "", link: "" });
      renderSponsorLogosGrid(logosGrid, current, gridOptions);
      logoUrlInput.value = "";
    });
  });

  dom.cmsSponsorTabsEditor.querySelectorAll("[data-move-sponsor]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.moveSponsor);
      const targetIdx = idx + Number(btn.dataset.dir);
      const current = collectSponsorTabsFromDom();
      if (targetIdx < 0 || targetIdx >= current.length) return;
      [current[idx], current[targetIdx]] = [current[targetIdx], current[idx]];
      state.activeAdminSponsorIdx = targetIdx;
      renderCmsSponsorTabsEditor(current);
    });
  });

  dom.cmsSponsorTabsEditor.querySelectorAll("[data-remove-sponsor]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const removeIdx = Number(btn.dataset.removeSponsor);
      const current = collectSponsorTabsFromDom();
      current.splice(removeIdx, 1);
      state.activeAdminSponsorIdx = Math.max(0, Math.min(removeIdx, current.length - 1));
      renderCmsSponsorTabsEditor(current);
    });
  });

  syncAllAdoptPickers();
  refreshSponsorEditorBadges();
}

function collectSponsorTabsFromDom() {
  const cards = dom.cmsSponsorTabsEditor.querySelectorAll(".editor-card");
  return Array.from(cards)
    .map((card, i) => {
      const nome = card.querySelector("[data-sponsor-nome]")?.value.trim() || "";
      const titulo = card.querySelector("[data-sponsor-titulo]")?.value.trim() || "";
      const exibirConteudo = card.querySelector("[data-sponsor-show-conteudo]")?.checked !== false;
      const conteudo = card.querySelector("[data-sponsor-conteudo]")?.value.trim() || "";
      const imagemUrl = card.querySelector("[data-sponsor-img]")?.value.trim() || "";
      const ctaTexto = card.querySelector("[data-sponsor-cta-texto]")?.value.trim() || "";
      const ctaUrl = card.querySelector("[data-sponsor-cta-url]")?.value.trim() || "";
      const logos = collectSponsorLogosFromGrid(card.querySelector("[data-sponsor-logos-grid]"));
      const necessidades = collectSponsorNeedsFromList(card.querySelector("[data-sponsor-needs-list]"));
      const alunos = collectSponsorStudentsFromList(card.querySelector("[data-sponsor-adopt-list]"));
      return {
        id: card.dataset.sponsorId || slugifySponsorId(nome, i),
        nome,
        titulo,
        exibirConteudo,
        conteudo,
        imagemUrl,
        ctaTexto,
        ctaUrl,
        logos,
        necessidades,
        alunos
      };
    })
    .filter(
      (item) =>
        item.nome ||
        item.titulo ||
        item.conteudo ||
        item.logos.length > 0 ||
        item.necessidades.length > 0 ||
        item.alunos.length > 0
    );
}

function setupCmsHandlers() {
  const defaults = getDefaultSiteContent();

  dom.cmsLogoUrl.addEventListener("input", () => {
    dom.cmsLogoPreview.src = sanitizeUrl(dom.cmsLogoUrl.value, defaults.logoUrl);
  });
  dom.cmsHeroImgUrl.addEventListener("input", () => {
    dom.cmsHeroPreview.src = sanitizeUrl(dom.cmsHeroImgUrl.value, defaults.heroImagemUrl);
  });

  dom.cmsLogoResetBtn.addEventListener("click", () => {
    dom.cmsLogoUrl.value = defaults.logoUrl;
    dom.cmsLogoPreview.src = defaults.logoUrl;
  });
  dom.cmsHeroResetBtn.addEventListener("click", () => {
    dom.cmsHeroImgUrl.value = defaults.heroImagemUrl;
    dom.cmsHeroPreview.src = defaults.heroImagemUrl;
  });

  bindCmsSingleImageUpload(dom.cmsLogoFile, dom.cmsLogoUrl, dom.cmsLogoPreview);
  bindCmsSingleImageUpload(dom.cmsHeroFile, dom.cmsHeroImgUrl, dom.cmsHeroPreview);

  dom.addSponsorSubtabBtn.addEventListener("click", () => {
    const subabas = collectSponsorTabsFromDom();
    subabas.push({
      id: `subaba-${Date.now()}`,
      nome: "Nova Sub-aba",
      titulo: "",
      exibirConteudo: true,
      conteudo: "",
      imagemUrl: "",
      ctaTexto: "",
      ctaUrl: "",
      logos: [],
      necessidades: [],
      alunos: []
    });
    state.activeAdminSponsorIdx = subabas.length - 1;
    renderCmsSponsorTabsEditor(subabas);
    dom.cmsSponsorTabsEditor.querySelector(`[data-sponsor-card-idx="${state.activeAdminSponsorIdx}"] [data-sponsor-nome]`)?.focus();
  });

  dom.addUnitBtn.addEventListener("click", () => {
    const units = collectUnitsFromDom();
    units.push({ nome: "", professor: "", endereco: "", telefone: "" });
    renderCmsUnitsEditor(units);
  });

  dom.addScheduleBtn.addEventListener("click", () => {
    const schedules = collectSchedulesFromDom();
    schedules.push({ unidade: "", linhas: [] });
    renderCmsSchedulesEditor(schedules);
  });

  dom.cmsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const payload = {
      logoUrl: dom.cmsLogoUrl.value.trim() || defaults.logoUrl,
      heroImagemUrl: dom.cmsHeroImgUrl.value.trim() || defaults.heroImagemUrl,
      nomeCompleto: dom.cmsNomeCompleto.value.trim(),
      nomeCurto: dom.cmsNomeCurto.value.trim(),
      subtitulo: dom.cmsSubtitulo.value.trim(),
      cnpj: dom.cmsCnpj.value.trim(),
      senseiResponsavel: dom.cmsSensei.value.trim(),
      heroEyebrow: dom.cmsHeroEyebrow.value.trim(),
      heroTitulo: dom.cmsHeroTitulo.value.trim(),
      fraseKarate: dom.cmsFraseKarate.value.trim(),
      heroCtaTexto: dom.cmsHeroCtaTexto.value.trim(),
      sobreTitulo: dom.cmsSobreTitulo.value.trim(),
      sobreTexto: dom.cmsSobreTexto.value.trim(),
      eventosTitulo: dom.cmsEventosTitulo.value.trim(),
      eventosSubtitulo: dom.cmsEventosSubtitulo.value.trim(),
      fotosTitulo: dom.cmsFotosTitulo.value.trim(),
      fotosSubtitulo: dom.cmsFotosSubtitulo.value.trim(),
      videosTitulo: dom.cmsVideosTitulo.value.trim(),
      videosSubtitulo: dom.cmsVideosSubtitulo.value.trim(),
      contatoTitulo: dom.cmsContatoTitulo.value.trim(),
      contatoSubtitulo: dom.cmsContatoSubtitulo.value.trim(),
      patrocinadorTitulo: dom.cmsPatrocinadorTitulo.value.trim(),
      patrocinadorSubtitulo: dom.cmsPatrocinadorSubtitulo.value.trim(),
      whatsappNumero: dom.cmsWhatsappNumero.value.trim(),
      matriculaUrl: dom.cmsMatriculaUrl.value.trim(),
      whatsappMensagem: dom.cmsWhatsappMensagem.value.trim(),
      facebookUrl: dom.cmsFacebookUrl.value.trim(),
      instagramUrl: dom.cmsInstagramUrl.value.trim(),
      ...collectTabBackgroundsFromDom(),
      patrocinadorSubabas: collectSponsorTabsFromDom(),
      sponsorNeedsSeeded: true,
      sponsorAdoptSeeded: true,
      eventosModoOrdem: state.cmsContent?.eventosModoOrdem || "data_asc",
      eventosOrdem: Array.isArray(state.cmsContent?.eventosOrdem) ? state.cmsContent.eventosOrdem : [],
      unidades: collectUnitsFromDom(),
      horarios: collectSchedulesFromDom()
    };

    dom.cmsSubmitBtns.forEach((btn) => {
      if (!btn.dataset.defaultLabel) btn.dataset.defaultLabel = btn.textContent.trim();
      btn.disabled = true;
      btn.textContent = "Salvando...";
    });

    const { error } = await supabase
      .from("site_config")
      .upsert({ id: 1, conteudo: payload }, { onConflict: "id" });

    dom.cmsSubmitBtns.forEach((btn) => {
      btn.disabled = false;
      btn.textContent = btn.dataset.defaultLabel || "Salvar Alterações";
    });

    if (error) {
      showToast(`Erro ao salvar alterações: ${error.message}`, "error");
      return;
    }

    showToast("Site atualizado com sucesso! As alterações já estão ativas.", "success");
  });
}

async function uploadCmsImageAsset(file, urlInput, previewImg, progressEls, containerEl = null) {
  if (!isCloudinaryConfigured()) {
    showToast("Configure o Cloudinary em config.js para enviar imagens direto pelo painel.", "error");
    return false;
  }

  progressEls.wrap.hidden = false;
  try {
    progressEls.text.textContent = `Otimizando "${file.name}"...`;
    progressEls.pct.textContent = "5%";
    progressEls.bar.style.width = "5%";
    const prepared = await optimizeImageForUpload(file, {
      maxDimension: 2048,
      maxBytes: 4 * 1024 * 1024
    });

    const res = await uploadToCloudinary(prepared.file, "image", (pct) => {
      progressEls.text.textContent = `Enviando "${file.name}"...`;
      progressEls.pct.textContent = `${pct}%`;
      progressEls.bar.style.width = `${pct}%`;
    });
    urlInput.value = res.secure_url;
    previewImg.src = res.secure_url;
    previewImg.hidden = false;
    if (containerEl) containerEl.classList.remove("no-preview");
    showToast('Imagem enviada! Clique em "Salvar Alterações" para aplicar no site.', "success");
    return true;
  } catch (err) {
    showToast(`Erro no upload: ${err.message}`, "error");
    return false;
  } finally {
    progressEls.wrap.hidden = true;
    progressEls.bar.style.width = "0%";
  }
}

function bindCmsSingleImageUpload(fileInput, urlInput, previewImg) {
  const progressEls = {
    wrap: dom.cmsUploadProgress,
    text: dom.cmsUploadText,
    pct: dom.cmsUploadPct,
    bar: dom.cmsUploadBar
  };

  fileInput.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    await uploadCmsImageAsset(file, urlInput, previewImg, progressEls);
    fileInput.value = "";
  });
}

// ============================================================================
// Aba 5: Acessos / Equipe
// ============================================================================

function setupAccessHandlers() {
  if (dom.refreshVisitsBtn) {
    dom.refreshVisitsBtn.addEventListener("click", () => loadVisitStats(true));
  }

  dom.accessForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const nome = dom.accessName.value.trim();
    const email = dom.accessEmail.value.trim().toLowerCase();
    const nivel = dom.accessLevel.value;
    const password = dom.accessPassword ? dom.accessPassword.value : "";

    if (password && password.length < 6) {
      showToast("A senha inicial deve ter pelo menos 6 caracteres.", "error");
      return;
    }

    const row = { nome, email, nivel, ativo: true };
    if (password) row.password = password;

    dom.accessSubmitBtn.disabled = true;
    const { error } = await supabase.from("administradores").insert([row]);
    dom.accessSubmitBtn.disabled = false;

    if (error) {
      showToast(`Erro ao autorizar acesso: ${error.message}`, "error");
      return;
    }

    showToast("Colaborador autorizado com sucesso.", "success");
    dom.accessForm.reset();
    loadAccessTeam();
  });
}

const VISIT_TAB_LABELS = {
  inicio: "Início",
  eventos: "Eventos",
  fotos: "Fotos",
  videos: "Vídeos",
  patrocinador: "Área do Patrocinador",
  contato: "Dojo & Contato"
};

function getBrazilDateKey(offsetDays = 0) {
  const now = new Date();
  const base = new Date(now.getTime() + offsetDays * 86400000);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(base);
  const pick = (type) => parts.find((p) => p.type === type)?.value || "00";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

function formatDateBrShort(isoDate) {
  const [y, m, d] = String(isoDate || "").split("-");
  if (!y || !m || !d) return String(isoDate || "");
  return `${d}/${m}`;
}

async function loadVisitStats(showFeedback = false) {
  if (!dom.visitsDashboard) return;
  const supabase = getSupabaseClient();
  if (!supabase) return;

  if (dom.refreshVisitsBtn) {
    dom.refreshVisitsBtn.disabled = true;
    dom.refreshVisitsBtn.textContent = "Atualizando...";
  }

  const { data, error } = await supabase
    .from("site_visitas_diarias")
    .select("data, aba, visitas, acessos_unicos")
    .order("data", { ascending: false })
    .limit(1000);

  if (dom.refreshVisitsBtn) {
    dom.refreshVisitsBtn.disabled = false;
    dom.refreshVisitsBtn.textContent = "Atualizar";
  }

  if (error) {
    const missingTable =
      error.code === "42P01" ||
      error.code === "PGRST205" ||
      /does not exist|schema cache/i.test(String(error.message || ""));
    if (missingTable) {
      if (dom.visitsSetupAlert) dom.visitsSetupAlert.hidden = false;
      dom.visitsDashboard.hidden = true;
      return;
    }
    if (showFeedback) {
      showToast(`Erro ao carregar visitas: ${error.message}`, "error");
    }
    return;
  }

  if (dom.visitsSetupAlert) dom.visitsSetupAlert.hidden = true;
  dom.visitsDashboard.hidden = false;

  const rows = Array.isArray(data) ? data : [];
  const todayKey = getBrazilDateKey(0);
  const cutoff7 = getBrazilDateKey(-6);
  const cutoff14 = getBrazilDateKey(-13);
  const cutoff30 = getBrazilDateKey(-29);

  let total = 0;
  let today = 0;
  let last7 = 0;
  let last30 = 0;
  const byTab = {};
  const byDay = {};

  Object.keys(VISIT_TAB_LABELS).forEach((k) => {
    byTab[k] = 0;
  });

  rows.forEach((row) => {
    const d = String(row.data || "");
    const aba = String(row.aba || "");
    const visits = Math.max(0, Number(row.visitas) || 0);
    const uniques = Math.max(0, Number(row.acessos_unicos) || 0);

    total += uniques;
    if (d === todayKey) today += uniques;
    if (d >= cutoff7) last7 += uniques;
    if (d >= cutoff30) last30 += uniques;

    if (aba in byTab) byTab[aba] += visits;
    if (d >= cutoff14) {
      byDay[d] = (byDay[d] || 0) + uniques;
    }
  });

  const fmt = (n) => Number(n || 0).toLocaleString("pt-BR");
  if (dom.visitsTotalVal) dom.visitsTotalVal.textContent = fmt(total);
  if (dom.visitsTodayVal) dom.visitsTodayVal.textContent = fmt(today);
  if (dom.visits7dVal) dom.visits7dVal.textContent = fmt(last7);
  if (dom.visits30dVal) dom.visits30dVal.textContent = fmt(last30);

  if (dom.visitsByTabList) {
    const tabEntries = Object.entries(byTab).sort((a, b) => b[1] - a[1]);
    const maxTab = Math.max(1, ...tabEntries.map(([, count]) => count));
    dom.visitsByTabList.innerHTML = tabEntries
      .map(([aba, count]) => {
        const pct = count > 0 ? Math.max(4, Math.round((count / maxTab) * 100)) : 0;
        const label = VISIT_TAB_LABELS[aba] || aba;
        return `
          <div class="visits-bar-row">
            <div class="visits-bar-meta">
              <span>${escapeHtml(label)}</span>
              <strong>${fmt(count)}</strong>
            </div>
            <div class="visits-bar-track">
              <div class="visits-bar-fill" style="width: ${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  if (dom.visitsDailyList) {
    const dayEntries = Object.entries(byDay).sort((a, b) => b[0].localeCompare(a[0]));
    if (!dayEntries.length) {
      dom.visitsDailyList.innerHTML = '<div class="admin-empty">Nenhuma visita registrada ainda nos últimos 14 dias.</div>';
    } else {
      const maxDay = Math.max(1, ...dayEntries.map(([, count]) => count));
      dom.visitsDailyList.innerHTML = dayEntries
        .map(([isoDate, count]) => {
          const pct = count > 0 ? Math.max(4, Math.round((count / maxDay) * 100)) : 0;
          const label = isoDate === todayKey ? `Hoje (${formatDateBrShort(isoDate)})` : formatDateBrShort(isoDate);
          return `
            <div class="visits-bar-row">
              <div class="visits-bar-meta">
                <span>${escapeHtml(label)}</span>
                <strong>${fmt(count)}</strong>
              </div>
              <div class="visits-bar-track">
                <div class="visits-bar-fill" style="width: ${pct}%"></div>
              </div>
            </div>
          `;
        })
        .join("");
    }
  }

  if (showFeedback) {
    showToast("Estatísticas de visitas atualizadas.", "success");
  }
}

async function loadAccessTeam() {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from("administradores")
    .select("*")
    .order("created_at", { ascending: true });

  if (error) {
    showToast("Erro ao listar equipe.", "error");
    return;
  }

  state.team = data || [];
  dom.accessCount.textContent = String(state.team.length);

  dom.adminAccessList.innerHTML = state.team
    .map((member) => {
      const isSelf = (member.email || "").toLowerCase() === state.currentEmail;
      const roleLabel = member.nivel === "master" ? "Mestre Principal" : "Auxiliar";
      const statusLabel = member.ativo ? "Ativo" : "Pausado";

      return `
        <article class="admin-item admin-item-row">
          <div class="admin-item-info">
            <h3 class="admin-item-title">${escapeHtml(member.nome || member.email)}</h3>
            <p class="admin-item-sub">
              ${escapeHtml(member.email)} | <strong>${roleLabel}</strong> | ${statusLabel}
            </p>
          </div>
          <div class="admin-item-actions">
            ${
              isSelf
                ? `
                  <span class="count-pill">Você</span>
                  <button type="button" class="btn btn-secondary btn-sm" data-reset-pw="${escapeHtml(member.id)}" data-member-label="${escapeHtml(member.nome || member.email)}">
                    Alterar senha
                  </button>
                `
                : `
                  <button type="button" class="btn btn-secondary btn-sm" data-reset-pw="${escapeHtml(member.id)}" data-member-label="${escapeHtml(member.nome || member.email)}">
                    Senha
                  </button>
                  <button type="button" class="btn btn-secondary btn-sm" data-toggle-admin="${escapeHtml(member.id)}" data-next="${!member.ativo}">
                    ${member.ativo ? "Pausar" : "Reativar"}
                  </button>
                  <button type="button" class="btn btn-danger btn-sm" data-delete-admin="${escapeHtml(member.id)}">
                    Remover
                  </button>
                `
            }
          </div>
        </article>
      `;
    })
    .join("");

  dom.adminAccessList.querySelectorAll("[data-reset-pw]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.resetPw;
      const label = btn.dataset.memberLabel || "este usuário";
      const nextPassword = window.prompt(`Digite a nova senha para ${label} (mínimo 6 caracteres):`);
      if (nextPassword === null) return;
      if (nextPassword.length < 6) {
        showToast("A senha deve ter pelo menos 6 caracteres.", "error");
        return;
      }
      const res = await setAdminPassword(id, nextPassword);
      if (!res.ok) {
        showToast(res.error || "Erro ao atualizar senha.", "error");
        return;
      }
      showToast("Senha atualizada com sucesso no Cloudflare D1.", "success");
    });
  });

  dom.adminAccessList.querySelectorAll("[data-toggle-admin]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.toggleAdmin;
      const nextActive = btn.dataset.next === "true";
      const { error: upErr } = await supabase
        .from("administradores")
        .update({ ativo: nextActive })
        .eq("id", id);
      if (upErr) {
        showToast("Erro ao atualizar status.", "error");
        return;
      }
      showToast(nextActive ? "Acesso reativado." : "Acesso pausado.", "success");
      loadAccessTeam();
    });
  });

  dom.adminAccessList.querySelectorAll("[data-delete-admin]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.deleteAdmin;
      requestConfirm("Remover a permissão administrativa deste e-mail?", async () => {
        const { error: delErr } = await supabase.from("administradores").delete().eq("id", id);
        if (delErr) {
          showToast("Erro ao remover acesso.", "error");
          return;
        }
        showToast("Acesso removido.", "success");
        loadAccessTeam();
      });
    });
  });
}

// ============================================================================
// Upload Cloudinary via XMLHttpRequest + Helpers
// ============================================================================

function decodeImageFromFile(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl)
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Não foi possível ler a imagem "${file.name}".`));
    };
    img.src = objectUrl;
  });
}

function canvasToBlobAsync(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Redimensiona e comprime automaticamente imagens acima das dimensoes ou tamanho alvo,
 * preservando transparencia em PNG/WebP e evitando erros de limite no plano gratis.
 */
async function optimizeImageForUpload(file, { maxDimension = 2048, maxBytes = 4 * 1024 * 1024 } = {}) {
  if (
    !file ||
    !file.type.startsWith("image/") ||
    file.type === "image/svg+xml" ||
    file.type === "image/gif"
  ) {
    return { file, compressed: false };
  }

  let decoded;
  try {
    decoded = await decodeImageFromFile(file);
  } catch {
    return { file, compressed: false };
  }

  try {
    const { img, width, height } = decoded;
    if (!width || !height) return { file, compressed: false };

    const needsResize = width > maxDimension || height > maxDimension;
    const needsSizeReduction = file.size > maxBytes || file.size > 9 * 1024 * 1024;
    if (!needsResize && !needsSizeReduction) {
      return { file, compressed: false, width, height };
    }

    let scale = needsResize ? Math.min(maxDimension / width, maxDimension / height) : 1;
    const preserveAlpha = file.type === "image/png" || file.type === "image/webp" || file.type === "image/avif";
    const preferredMime = preserveAlpha ? "image/webp" : "image/jpeg";
    const qualitySteps = [0.9, 0.82, 0.74, 0.64];

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return { file, compressed: false };

    let bestBlob = null;
    for (let pass = 0; pass < 2; pass += 1) {
      const targetW = Math.max(1, Math.round(width * scale));
      const targetH = Math.max(1, Math.round(height * scale));
      canvas.width = targetW;
      canvas.height = targetH;
      ctx.clearRect(0, 0, targetW, targetH);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, 0, 0, targetW, targetH);

      for (const q of qualitySteps) {
        let blob = await canvasToBlobAsync(canvas, preferredMime, q);
        if (blob && blob.type !== preferredMime) {
          blob = await canvasToBlobAsync(canvas, preserveAlpha ? "image/png" : "image/jpeg", q);
        }
        if (blob && (!bestBlob || blob.size < bestBlob.size)) {
          bestBlob = blob;
        }
        if (blob && blob.size <= maxBytes && blob.size <= 9 * 1024 * 1024) {
          bestBlob = blob;
          break;
        }
      }

      if (bestBlob && bestBlob.size <= maxBytes && bestBlob.size <= 9 * 1024 * 1024) {
        break;
      }
      scale *= 0.75;
    }

    if (!bestBlob || (!needsResize && bestBlob.size >= file.size && file.size <= 9 * 1024 * 1024)) {
      return { file, compressed: false, width, height };
    }

    const ext = bestBlob.type === "image/webp" ? "webp" : bestBlob.type === "image/png" ? "png" : "jpg";
    const baseName = String(file.name || "imagem").replace(/\.[^/.]+$/, "");
    const nextFile = new File([bestBlob], `${baseName}.${ext}`, {
      type: bestBlob.type || preferredMime,
      lastModified: Date.now()
    });

    return {
      file: nextFile,
      compressed: true,
      width: canvas.width,
      height: canvas.height
    };
  } finally {
    decoded.cleanup();
  }
}

function uploadToCloudinary(file, resourceType, onProgress) {
  return new Promise((resolve, reject) => {
    const cloudName = CONFIG.CLOUDINARY_CLOUD_NAME.trim();
    const uploadPreset = CONFIG.CLOUDINARY_UPLOAD_PRESET.trim();
    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`;

    const formData = new FormData();
    formData.append("file", file);
    formData.append("upload_preset", uploadPreset);
    if (CONFIG.CLOUDINARY_FOLDER) {
      formData.append("folder", CONFIG.CLOUDINARY_FOLDER);
    }

    const xhr = new XMLHttpRequest();
    xhr.open("POST", endpoint);

    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && typeof onProgress === "function") {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct, event.loaded, event.total);
      }
    });

    xhr.addEventListener("load", () => {
      try {
        const data = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && data.secure_url) {
          resolve(data);
        } else {
          reject(new Error(data?.error?.message || `Status HTTP ${xhr.status}`));
        }
      } catch {
        reject(new Error("Resposta inválida do Cloudinary."));
      }
    });

    xhr.addEventListener("error", () => reject(new Error("Erro de rede ao conectar ao Cloudinary.")));
    xhr.send(formData);
  });
}

function bindDropzone(dropzoneEl, inputEl, onFiles) {
  inputEl.addEventListener("change", () => {
    if (inputEl.files?.length) onFiles(inputEl.files);
  });

  ["dragenter", "dragover"].forEach((evt) => {
    dropzoneEl.addEventListener(evt, (event) => {
      event.preventDefault();
      dropzoneEl.classList.add("is-dragover");
    });
  });

  ["dragleave", "drop"].forEach((evt) => {
    dropzoneEl.addEventListener(evt, (event) => {
      event.preventDefault();
      dropzoneEl.classList.remove("is-dragover");
    });
  });

  dropzoneEl.addEventListener("drop", (event) => {
    if (event.dataTransfer?.files?.length) onFiles(event.dataTransfer.files);
  });
}

function resolveCategory(selectEl, customInputEl) {
  return selectEl.value === "__custom__" ? customInputEl.value.trim() : selectEl.value;
}

function setupConfirmModal() {
  const close = () => {
    dom.confirmModal.hidden = true;
    state.confirmCallback = null;
  };
  dom.confirmCancelBtn.addEventListener("click", close);
  dom.confirmBackdrop.addEventListener("click", close);
  dom.confirmOkBtn.addEventListener("click", async () => {
    const fn = state.confirmCallback;
    close();
    if (typeof fn === "function") await fn();
  });
}

function requestConfirm(message, onConfirm) {
  dom.confirmMessage.textContent = message;
  state.confirmCallback = onConfirm;
  dom.confirmModal.hidden = false;
  dom.confirmOkBtn.focus();
}

function showToast(message, type = "success") {
  const toast = document.createElement("div");
  toast.className = `toast toast-${type}`;
  toast.textContent = message;
  dom.toastContainer.appendChild(toast);
  window.setTimeout(() => toast.remove(), 4200);
}

// ============================================================================
// Instalacao como Atalho / App (PWA exclusivo da Area do Mestre)
// ============================================================================

function setupAdminPwaInstall() {
  const btns = Array.from(dom.installAdminBtns || []);
  if (!btns.length) return;

  const isStandalone = () =>
    window.matchMedia?.("(display-mode: standalone)").matches ||
    window.navigator.standalone === true;

  const setButtonsVisible = (visible) => {
    btns.forEach((btn) => {
      btn.hidden = !visible;
    });
  };

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./admin-sw.js", { scope: "/admin" }).catch(() => {});
  }

  if (isStandalone()) {
    setButtonsVisible(false);
    return;
  }

  // Exibe o botao em todos os dispositivos fora do modo standalone (inclusive iOS)
  setButtonsVisible(true);

  let deferredPrompt = null;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    if (!isStandalone()) setButtonsVisible(true);
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    setButtonsVisible(false);
    closeInstallGuide();
    showToast("Atalho TKST Admin instalado com sucesso!", "success");
  });

  const closeInstallGuide = () => {
    if (dom.installGuideModal) dom.installGuideModal.hidden = true;
  };

  const openInstallGuide = () => {
    if (!dom.installGuideModal || !dom.installGuideSteps) return;
    const ua = navigator.userAgent || "";
    const isIos = /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);

    let subtitle = "Siga os passos abaixo para fixar o atalho da Área do Mestre neste aparelho:";
    let steps = [];

    if (isIos) {
      subtitle = "No iPhone ou iPad (Safari), adicione o ícone direto na Tela de Início:";
      steps = [
        "Toque no botão <strong>Compartilhar</strong> (quadrado com seta para cima) na barra do Safari.",
        "Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.",
        "Confirme o nome <strong>TKST Admin</strong> e toque em <strong>Adicionar</strong>."
      ];
    } else if (isAndroid) {
      subtitle = "No celular Android (Chrome ou Edge), crie o atalho na Tela de Início:";
      steps = [
        "Toque no menu de <strong>três pontos (⋮)</strong> no canto superior direito do navegador.",
        "Toque em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.",
        "Confirme em <strong>Instalar</strong> para criar o ícone <strong>TKST Admin</strong>."
      ];
    } else {
      subtitle = "No computador (Chrome ou Edge), instale o ícone direto na Área de Trabalho:";
      steps = [
        "Clique no ícone de <strong>instalar</strong> na barra de endereço ou no menu de <strong>três pontos (⋮)</strong>.",
        "Escolha <strong>Instalar TKST Admin</strong> (ou <strong>Salvar e compartilhar → Criar atalho</strong>).",
        "O ícone abrirá o painel direto em janela própria."
      ];
    }

    if (dom.installGuideSubtitle) dom.installGuideSubtitle.textContent = subtitle;
    dom.installGuideSteps.innerHTML = steps.map((s) => `<li>${s}</li>`).join("");
    dom.installGuideModal.hidden = false;
    dom.installGuideCloseBtn?.focus();
  };

  if (dom.installGuideCloseBtn) dom.installGuideCloseBtn.addEventListener("click", closeInstallGuide);
  if (dom.installGuideBackdrop) dom.installGuideBackdrop.addEventListener("click", closeInstallGuide);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && dom.installGuideModal && !dom.installGuideModal.hidden) {
      closeInstallGuide();
    }
  });

  btns.forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (deferredPrompt) {
        try {
          deferredPrompt.prompt();
          const choice = await deferredPrompt.userChoice;
          deferredPrompt = null;
          if (choice?.outcome === "accepted") {
            setButtonsVisible(false);
          }
          return;
        } catch {
          deferredPrompt = null;
        }
      }
      openInstallGuide();
    });
  });
}
