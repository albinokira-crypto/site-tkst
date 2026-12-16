/**
 * Carregador e mesclador de configuracao do site (CMS via tabela site_config no Supabase).
 * Garante fallback seguro para CONFIG.DOJO_INFO caso algum campo ainda nao tenha sido personalizado.
 */

import { CONFIG } from "../../config.js";
import { getSupabaseClient, isSupabaseConfigured } from "./supabase-client.js";
import { injectCloudinaryTransform, sanitizeUrl } from "./media-utils.js";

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

export function mergeSiteContent(defaults, custom) {
  const merged = { ...defaults };

  Object.keys(defaults).forEach((key) => {
    const val = custom[key];
    if (Array.isArray(defaults[key])) {
      if (Array.isArray(val)) {
        if (key === "patrocinadorSubabas" || val.length > 0) {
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
