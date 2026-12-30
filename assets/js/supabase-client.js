/**
 * Cliente de dados e autenticacao nativo sobre Cloudflare D1 (mesma origem).
 * Mantem a interface compativel com as chamadas existentes sem depender do CDN do Supabase.
 */

import { CONFIG } from "../../config.js?v=20261218e";

const PLACEHOLDER_MARKERS = ["SEU-PROJETO", "SUA_CHAVE", "SEU_CLOUD_NAME", "SEU_UPLOAD_PRESET"];
const TOKEN_STORAGE_KEY = "tkst_d1_admin_token_v1";
const USER_STORAGE_KEY = "tkst_d1_admin_user_v1";
const PRODUCTION_API_BASE = "https://site-tkst.albino-kira.workers.dev";

function hasPlaceholder(value) {
  if (!value || typeof value !== "string") return true;
  const trimmed = value.trim();
  if (!trimmed) return true;
  return PLACEHOLDER_MARKERS.some((marker) => trimmed.includes(marker));
}

function getApiBase() {
  const host = window.location.hostname;
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    window.location.protocol === "file:"
  ) {
    return PRODUCTION_API_BASE;
  }
  return "";
}

function readStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveSession(token, user) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_STORAGE_KEY, token);
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(user || null));
    } else {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
      localStorage.removeItem(USER_STORAGE_KEY);
    }
  } catch {
    // Ignora falha de storage
  }
}

export function isSupabaseConfigured() {
  return true;
}

export function isCloudinaryConfigured() {
  return (
    !hasPlaceholder(CONFIG.CLOUDINARY_CLOUD_NAME) &&
    !hasPlaceholder(CONFIG.CLOUDINARY_UPLOAD_PRESET)
  );
}

const authListeners = new Set();

function notifyAuthListeners(event, session) {
  authListeners.forEach((cb) => {
    try {
      cb(event, session);
    } catch {
      // Ignora erro isolado de listener
    }
  });
}

function buildSessionObj(token, user) {
  if (!token || !user?.email) return null;
  return {
    access_token: token,
    user
  };
}

const authApi = {
  async getSession() {
    const token = readStoredToken();
    if (!token) return { data: { session: null }, error: null };

    try {
      const res = await fetch(`${getApiBase()}/api/auth/session`, {
        method: "GET",
        cache: "no-store",
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401 || res.status === 403) {
        saveSession("", null);
        return { data: { session: null }, error: null };
      }
      if (!res.ok) {
        const cachedUser = readStoredUser();
        return { data: { session: buildSessionObj(token, cachedUser) }, error: null };
      }
      const data = await res.json().catch(() => null);
      if (!data?.ok || !data?.user) {
        saveSession("", null);
        return { data: { session: null }, error: null };
      }
      saveSession(token, data.user);
      return { data: { session: buildSessionObj(token, data.user) }, error: null };
    } catch {
      const cachedUser = readStoredUser();
      return { data: { session: buildSessionObj(token, cachedUser) }, error: null };
    }
  },

  async signInWithPassword({ email, password }) {
    try {
      const res = await fetch(`${getApiBase()}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || !data?.access_token) {
        return {
          data: { session: null, user: null },
          error: {
            message: data?.error || "E-mail ou senha inválidos.",
            status: res.status
          }
        };
      }
      saveSession(data.access_token, data.user);
      const session = buildSessionObj(data.access_token, data.user);
      notifyAuthListeners("SIGNED_IN", session);
      return { data: { session, user: data.user }, error: null };
    } catch {
      return {
        data: { session: null, user: null },
        error: {
          message: "Não foi possível conectar ao servidor agora. Verifique sua internet e tente novamente.",
          status: 0
        }
      };
    }
  },

  async signOut() {
    const token = readStoredToken();
    saveSession("", null);
    if (token) {
      try {
        await fetch(`${getApiBase()}/api/auth/logout`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` }
        });
      } catch {
        // Ignora erro de rede ao sair
      }
    }
    notifyAuthListeners("SIGNED_OUT", null);
    return { error: null };
  },

  onAuthStateChange(callback) {
    if (typeof callback === "function") {
      authListeners.add(callback);
    }
    return {
      data: {
        subscription: {
          unsubscribe() {
            authListeners.delete(callback);
          }
        }
      }
    };
  }
};

export async function setAdminPassword(adminId, password) {
  const token = readStoredToken();
  if (!token) {
    return { ok: false, error: "Sessão administrativa ausente." };
  }
  try {
    const res = await fetch(`${getApiBase()}/api/auth/set-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ adminId, password })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || "Não foi possível definir a senha." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Erro de conexão ao definir a senha." };
  }
}

class D1QueryBuilder {
  constructor(table) {
    this._table = table;
    this._action = "select";
    this._columns = "*";
    this._filters = [];
    this._order = [];
    this._limit = null;
    this._range = null;
    this._count = null;
    this._maybeSingle = false;
    this._payload = null;
  }

  select(columns = "*", options = {}) {
    if (this._action === "select") {
      this._columns = columns || "*";
    }
    if (options && options.count === "exact") {
      this._count = "exact";
    }
    return this;
  }

  insert(payload) {
    this._action = "insert";
    this._payload = payload;
    return this;
  }

  update(payload) {
    this._action = "update";
    this._payload = payload;
    return this;
  }

  upsert(payload) {
    this._action = "upsert";
    this._payload = payload;
    return this;
  }

  delete() {
    this._action = "delete";
    return this;
  }

  eq(col, value) {
    this._filters.push({ op: "eq", col, value });
    return this;
  }

  in(col, values) {
    this._filters.push({ op: "in", col, value: Array.isArray(values) ? values : [] });
    return this;
  }

  order(col, { ascending = true } = {}) {
    this._order.push({ col, ascending: ascending !== false });
    return this;
  }

  limit(n) {
    this._limit = n;
    return this;
  }

  range(from, to) {
    this._range = [from, to];
    return this;
  }

  maybeSingle() {
    this._maybeSingle = true;
    return this;
  }

  single() {
    this._maybeSingle = true;
    return this;
  }

  async _execute() {
    const token = readStoredToken();
    const headers = { "Content-Type": "application/json" };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    try {
      const res = await fetch(`${getApiBase()}/api/db/query`, {
        method: "POST",
        cache: "no-store",
        headers,
        body: JSON.stringify({
          table: this._table,
          action: this._action,
          columns: this._columns,
          filters: this._filters,
          order: this._order,
          limit: this._limit,
          range: this._range,
          count: this._count,
          maybeSingle: this._maybeSingle,
          payload: this._payload
        })
      });

      const body = await res.json().catch(() => null);
      if (!res.ok || body?.error) {
        return {
          data: null,
          count: null,
          error: body?.error || { message: `HTTP ${res.status}`, code: String(res.status) }
        };
      }

      return {
        data: body?.data ?? null,
        count: typeof body?.count === "number" ? body.count : null,
        error: null
      };
    } catch (err) {
      return {
        data: null,
        count: null,
        error: { message: err?.message || "Erro de conexão com o banco de dados." }
      };
    }
  }

  then(resolve, reject) {
    return this._execute().then(resolve, reject);
  }

  catch(reject) {
    return this._execute().catch(reject);
  }

  finally(cb) {
    return this._execute().finally(cb);
  }
}

const d1Client = {
  auth: authApi,
  from(table) {
    return new D1QueryBuilder(table);
  }
};

export function getSupabaseClient() {
  return d1Client;
}
