/**
 * Cliente Supabase centralizado (ESM CDN oficial, sem bundler).
 * Detecta se as credenciais em config.js ja foram preenchidas antes de inicializar.
 */

import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { CONFIG } from "../../config.js?v=20261218e";

const PLACEHOLDER_MARKERS = ["SEU-PROJETO", "SUA_CHAVE", "SEU_CLOUD_NAME", "SEU_UPLOAD_PRESET"];

function hasPlaceholder(value) {
  if (!value || typeof value !== "string") return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return PLACEHOLDER_MARKERS.some((marker) => trimmed.includes(marker));
}

function normalizeSupabaseUrl(rawUrl) {
  return String(rawUrl || "")
    .trim()
    .replace(/\/rest\/v1\/?$/i, "")
    .replace(/\/+$/, "");
}

export function isSupabaseConfigured() {
  const cleanUrl = normalizeSupabaseUrl(CONFIG.SUPABASE_URL);
  return (
    !hasPlaceholder(cleanUrl) &&
    !hasPlaceholder(CONFIG.SUPABASE_ANON_KEY) &&
    cleanUrl.startsWith("https://")
  );
}

export function isCloudinaryConfigured() {
  return (
    !hasPlaceholder(CONFIG.CLOUDINARY_CLOUD_NAME) &&
    !hasPlaceholder(CONFIG.CLOUDINARY_UPLOAD_PRESET)
  );
}

let cachedClient = null;

/**
 * Retorna a instancia unica do cliente Supabase ou null se ainda nao configurado.
 */
export function getSupabaseClient() {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(
      normalizeSupabaseUrl(CONFIG.SUPABASE_URL),
      CONFIG.SUPABASE_ANON_KEY.trim(),
      {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      }
    );
  }
  return cachedClient;
}
