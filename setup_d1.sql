-- ============================================================================
-- TKST Karate-Do Shotokan Tsuyoi - Schema Cloudflare D1 (SQLite)
-- Zero pausa automatica, hospedado junto ao Worker no plano gratuito.
-- ============================================================================

CREATE TABLE IF NOT EXISTS administradores (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  nome TEXT NOT NULL DEFAULT '',
  nivel TEXT NOT NULL DEFAULT 'auxiliar' CHECK (nivel IN ('master', 'auxiliar')),
  ativo INTEGER NOT NULL DEFAULT 1,
  password_hash TEXT,
  password_salt TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  email TEXT NOT NULL,
  nivel TEXT NOT NULL CHECK (nivel IN ('master', 'auxiliar')),
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (admin_id) REFERENCES administradores(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_admin_id ON admin_sessions (admin_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON admin_sessions (expires_at);

CREATE TABLE IF NOT EXISTS site_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  conteudo TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT OR IGNORE INTO site_config (id, conteudo) VALUES (1, '{}');

CREATE TABLE IF NOT EXISTS eventos (
  id TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  data_evento TEXT NOT NULL,
  horario TEXT DEFAULT '',
  local TEXT NOT NULL,
  descricao TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Em Breve'
    CHECK (status IN ('Inscrições Abertas', 'Em Breve', 'Realizado')),
  link_inscricao TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_eventos_data ON eventos (data_evento ASC, created_at DESC);

CREATE TABLE IF NOT EXISTS fotos (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  public_id TEXT DEFAULT '',
  legenda TEXT NOT NULL DEFAULT '',
  categoria TEXT NOT NULL DEFAULT 'Treinos',
  largura INTEGER,
  altura INTEGER,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_fotos_created ON fotos (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_fotos_categoria_created ON fotos (categoria, created_at DESC);

CREATE TABLE IF NOT EXISTS videos (
  id TEXT PRIMARY KEY,
  titulo TEXT NOT NULL,
  categoria TEXT NOT NULL DEFAULT 'Treinos',
  origem TEXT NOT NULL CHECK (origem IN ('cloudinary', 'youtube')),
  url TEXT NOT NULL,
  youtube_id TEXT DEFAULT '',
  public_id TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_videos_created ON videos (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_videos_categoria_created ON videos (categoria, created_at DESC);

CREATE TABLE IF NOT EXISTS site_visitas_diarias (
  data TEXT NOT NULL,
  aba TEXT NOT NULL CHECK (aba IN ('inicio', 'eventos', 'fotos', 'videos', 'patrocinador', 'contato')),
  visitas INTEGER NOT NULL DEFAULT 0,
  acessos_unicos INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (data, aba)
);
