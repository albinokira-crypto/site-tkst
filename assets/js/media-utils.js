/**
 * Utilitarios de otimizacao de midia (Cloudinary e YouTube Lite),
 * formatacao de datas e sanitizacao segura contra XSS.
 */

const CLOUDINARY_UPLOAD_MARKER = "/upload/";
const KNOWN_VIDEO_EXT_RE = /\.(mp4|mov|webm|mkv|avi|m4v|ogv)(\?.*)?$/i;

/**
 * Escapa caracteres HTML para evitar injecao ao renderizar dados do banco.
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Valida URLs de entrada/saida permitindo apenas http(s) ou caminhos relativos seguros.
 */
export function sanitizeUrl(rawUrl, fallback = "") {
  if (!rawUrl || typeof rawUrl !== "string") return fallback;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith("./") || trimmed.startsWith("../") || trimmed.startsWith("/")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {
    return fallback;
  }
  return fallback;
}

/**
 * Verifica se a URL pertence ao Cloudinary e contem o segmento /upload/.
 */
export function isCloudinaryUrl(url) {
  return (
    typeof url === "string" &&
    url.includes("res.cloudinary.com") &&
    url.includes(CLOUDINARY_UPLOAD_MARKER)
  );
}

/**
 * Injeta parametros de transformacao do Cloudinary logo apos /upload/.
 * Remove transformacoes anteriores simples se a URL ja possuir versao (v123456/...).
 */
export function injectCloudinaryTransform(rawUrl, transform) {
  const safeUrl = sanitizeUrl(rawUrl);
  if (!safeUrl || !isCloudinaryUrl(safeUrl)) return safeUrl;

  const idx = safeUrl.indexOf(CLOUDINARY_UPLOAD_MARKER);
  const prefix = safeUrl.slice(0, idx + CLOUDINARY_UPLOAD_MARKER.length);
  let rest = safeUrl.slice(idx + CLOUDINARY_UPLOAD_MARKER.length);

  // Se houver transformacoes anteriores antes do segmento de versao (v12345/...), normaliza
  const versionMatch = rest.match(/(?:^|\/)(v\d+\/.*)$/);
  if (versionMatch) {
    rest = versionMatch[1];
  } else if (rest.includes("/") && /^[^/]+,[^/]+\//.test(rest)) {
    rest = rest.slice(rest.indexOf("/") + 1);
  }

  return `${prefix}${transform}/${rest}`;
}

/**
 * Miniaturas da galeria de fotos: f_auto, q_auto, w_600, c_fill.
 */
export function getGalleryThumbUrl(rawUrl) {
  return injectCloudinaryTransform(rawUrl, "f_auto,q_auto,w_600,c_fill");
}

/**
 * Visualizacao em tela cheia (Lightbox): f_auto, q_auto, w_1200, c_limit.
 */
export function getLightboxImageUrl(rawUrl) {
  return injectCloudinaryTransform(rawUrl, "f_auto,q_auto,w_1200,c_limit");
}

/**
 * Video Cloudinary otimizado: /upload/f_auto,q_auto/
 */
export function getOptimizedVideoUrl(rawUrl) {
  return injectCloudinaryTransform(rawUrl, "f_auto,q_auto");
}

/**
 * Gera automaticamente a capa (poster) do video Cloudinary trocando a extensao para .jpg.
 */
export function getCloudinaryVideoPoster(rawUrl) {
  const optimized = getOptimizedVideoUrl(rawUrl);
  if (!optimized || !isCloudinaryUrl(optimized)) return "";

  const cleanNoQuery = optimized.split("?")[0];
  if (KNOWN_VIDEO_EXT_RE.test(cleanNoQuery)) {
    return cleanNoQuery.replace(KNOWN_VIDEO_EXT_RE, ".jpg");
  }
  return `${cleanNoQuery}.jpg`;
}

/**
 * Extrai o ID de 11 caracteres de qualquer formato de URL do YouTube
 * (watch?v=, youtu.be/, shorts/, embed/, live/).
 */
export function extractYouTubeId(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string") return "";
  const input = rawUrl.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input;

  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/(?:embed|shorts|live|v)\/)([a-zA-Z0-9_-]{11})/
  ];

  for (const regex of patterns) {
    const match = input.match(regex);
    if (match && match[1]) return match[1];
  }
  return "";
}

export function getYouTubeThumbnailUrl(youtubeId) {
  if (!youtubeId) return "";
  return `https://i.ytimg.com/vi/${encodeURIComponent(youtubeId)}/hqdefault.jpg`;
}

export function getYouTubeEmbedUrl(youtubeId) {
  if (!youtubeId) return "";
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?autoplay=1&rel=0&playsinline=1`;
}

/**
 * Formata data YYYY-MM-DD para exibicao em pt-BR sem risco de deslocamento por fuso.
 */
export function formatEventDate(dateStr) {
  if (!dateStr) return { day: "--", month: "---", year: "", full: "Data a definir" };
  const parts = String(dateStr).split("-");
  if (parts.length !== 3) return { day: "--", month: "---", year: "", full: dateStr };

  const year = Number(parts[0]);
  const monthIndex = Number(parts[1]) - 1;
  const dayNum = Number(parts[2]);
  const monthsShort = ["JAN", "FEV", "MAR", "ABR", "MAI", "JUN", "JUL", "AGO", "SET", "OUT", "NOV", "DEZ"];
  const monthsFull = [
    "janeiro", "fevereiro", "março", "abril", "maio", "junho",
    "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"
  ];

  const month = monthsShort[monthIndex] || "---";
  const monthFull = monthsFull[monthIndex] || "";
  const day = String(dayNum).padStart(2, "0");

  return {
    day,
    month,
    year: String(year),
    full: `${day} de ${monthFull} de ${year}`
  };
}

/**
 * Monta o link oficial do WhatsApp Web/App com mensagem pre-preenchida.
 */
export function buildWhatsAppLink(phone, message) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "#contato";
  const text = encodeURIComponent(message || "Oss! Gostaria de agendar uma aula experimental.");
  return `https://wa.me/${digits}?text=${text}`;
}
