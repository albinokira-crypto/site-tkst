/**
 * Carregador e mesclador de configuracao do site (CMS via tabela site_config no Supabase).
 * Garante fallback seguro para CONFIG.DOJO_INFO caso algum campo ainda nao tenha sido personalizado.
 */

import { CONFIG } from "../../config.js?v=20261216j";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase-client.js?v=20261216j";
import { injectCloudinaryTransform, sanitizeUrl } from "./media-utils.js?v=20261216j";

export function getDefaultSiteContent() {
  return structuredClone(CONFIG.DOJO_INFO);
}

/**
 * Busca a configuracao personalizada salva no Supabase e mescla com os padroes de config.js.
 */
export async function loadSiteContent() {
  const defaults = getDefaultSiteContent();
  if (!isSupabaseConfigured()) return defaults;

  const supabase = getSupabaseClient();
  try {
    const { data, error } = await supabase
      .from("site_config")
      .select("conteudo")
      .eq("id", 1)
      .maybeSingle();

    if (error || !data?.conteudo || typeof data.conteudo !== "object") {
      return defaults;
    }

    return mergeSiteContent(defaults, data.conteudo);
  } catch {
    return defaults;
  }
}

export function normalizeSponsorLogos(rawLogos) {
  if (!Array.isArray(rawLogos)) return [];
  return rawLogos
    .map((entry) => {
      const rawUrl = typeof entry === "string" ? entry : entry?.url;
      const url = sanitizeUrl(rawUrl, "");
      if (!url) return null;
      return {
        url,
        nome: typeof entry === "object" && entry ? String(entry.nome || "").trim() : "",
        link: typeof entry === "object" && entry ? sanitizeUrl(entry.link || "", "") : ""
      };
    })
    .filter(Boolean);
}

export function normalizeSponsorNeeds(rawNeeds) {
  if (!Array.isArray(rawNeeds)) return [];
  return rawNeeds
    .map((entry) => {
      const descricao =
        typeof entry === "string"
          ? entry.trim()
          : String(entry?.descricao ?? entry?.texto ?? "").trim();
      if (!descricao) return null;
      return {
        descricao,
        produtoUrl:
          typeof entry === "object" && entry ? sanitizeUrl(entry.produtoUrl || "", "") : "",
        doado: typeof entry === "object" && entry ? Boolean(entry.doado) : false,
        patrocinadorLogoUrl:
          typeof entry === "object" && entry ? sanitizeUrl(entry.patrocinadorLogoUrl || "", "") : "",
        patrocinadorNome:
          typeof entry === "object" && entry ? String(entry.patrocinadorNome || "").trim() : ""
      };
    })
    .filter(Boolean);
}

export function normalizeSponsorSubtabs(subabas, { defaultSubabas = [], seedNeeds = false } = {}) {
  const list = Array.isArray(subabas) ? subabas : [];
  const normalized = list.map((item) => {
    const logos = normalizeSponsorLogos(item?.logos);
    const necessidades = normalizeSponsorNeeds(item?.necessidades);
    const exibirConteudo = item?.exibirConteudo !== false;
    const isLegacyParceirosDefault =
      item?.id === "sub-parceiros" &&
      item?.nome === "Parceiros Oficiais" &&
      logos.length === 0 &&
      String(item?.conteudo || "").trim().startsWith("Este espaço é dedicado");

    if (isLegacyParceirosDefault) {
      return {
        ...item,
        nome: "Patrocinadores",
        titulo: "Empresas que acreditam no nosso tatame",
        exibirConteudo: true,
        conteudo: "",
        imagemUrl: "",
        ctaTexto: "",
        ctaUrl: "",
        logos: [],
        necessidades
      };
    }

    return {
      ...item,
      exibirConteudo,
      logos,
      necessidades
    };
  });

  if (!seedNeeds && Array.isArray(defaultSubabas) && defaultSubabas.length) {
    const hasNeedsTab = normalized.some(
      (sub) => sub?.id === "sub-necessidades" || /do que precisamos/i.test(String(sub?.nome || ""))
    );
    if (!hasNeedsTab) {
      const defaultNeedsTab = defaultSubabas.find((sub) => sub?.id === "sub-necessidades");
      if (defaultNeedsTab) {
        normalized.push({
          ...structuredClone(defaultNeedsTab),
          exibirConteudo: defaultNeedsTab.exibirConteudo !== false,
          logos: normalizeSponsorLogos(defaultNeedsTab.logos),
          necessidades: normalizeSponsorNeeds(defaultNeedsTab.necessidades)
        });
      }
    }
  }

  return normalized;
}

export function mergeSiteContent(defaults, custom) {
  const merged = { ...defaults };

  Object.keys(defaults).forEach((key) => {
    const val = custom[key];
    if (Array.isArray(defaults[key])) {
      if (Array.isArray(val)) {
        if (key === "patrocinadorSubabas") {
          merged[key] = normalizeSponsorSubtabs(val, {
            defaultSubabas: defaults.patrocinadorSubabas,
            seedNeeds: custom.sponsorNeedsSeeded === true
          });
        } else if (val.length > 0) {
          merged[key] = val;
        }
      }
      return;
    }
    if (key === "tabBgConfig" && defaults.tabBgConfig) {
      const nextCfg = {};
      Object.keys(defaults.tabBgConfig).forEach((tabKey) => {
        const base = defaults.tabBgConfig[tabKey];
        const inc = val && typeof val === "object" && val[tabKey] ? val[tabKey] : {};
        const op = Number(inc.opacity);
        nextCfg[tabKey] = {
          fit: inc.fit === "contain" ? "contain" : "cover",
          pos: typeof inc.pos === "string" && inc.pos.trim() ? inc.pos.trim() : base.pos,
          opacity: Number.isFinite(op) ? Math.min(95, Math.max(10, op)) : base.opacity
        };
      });
      merged.tabBgConfig = nextCfg;
      return;
    }
    if (typeof val === "string" && val.trim() !== "") {
      merged[key] = val.trim();
    }
  });

  // Permite limpar links opcionais, textos do topo e fundos por aba explicitamente
  [
    "nomeCompleto",
    "nomeCurto",
    "facebookUrl",
    "instagramUrl",
    "matriculaUrl",
    "cnpj",
    "subtitulo",
    "eventosBgUrl",
    "fotosBgUrl",
    "videosBgUrl",
    "patrocinadorBgUrl",
    "contatoBgUrl"
  ].forEach((optKey) => {
    if (Object.prototype.hasOwnProperty.call(custom, optKey) && typeof custom[optKey] === "string") {
      merged[optKey] = custom[optKey].trim();
    }
  });

  return merged;
}

/**
 * Otimiza imagens editaveis (Logo ou Hero) caso tenham sido enviadas para o Cloudinary.
 */
export function resolveEditableImageUrl(rawUrl, fallback, transform) {
  const candidate = sanitizeUrl(rawUrl, fallback);
  if (!candidate) return fallback;
  return injectCloudinaryTransform(candidate, transform);
}
