-- ============================================================================
-- TKST Karate-Do Shotokan Tsuyoi - Script Completo de Configuracao Supabase
-- ============================================================================
-- Como usar:
-- 1. Acesse o painel do Supabase -> "SQL Editor" -> "New query".
-- 2. Cole todo este codigo e clique em "Run".
-- 3. Em "Authentication" -> "Users", crie o usuario (e-mail e senha) do Mestre.
--    No primeiro login em /admin, esse e-mail sera promovido a Mestre Principal.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. TABELA: administradores
-- Reconhece o Mestre Principal e os Auxiliares cadastrados para ajudar.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.administradores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  nome TEXT NOT NULL DEFAULT '',
  nivel TEXT NOT NULL DEFAULT 'auxiliar'
    CHECK (nivel IN ('master', 'auxiliar')),
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Normaliza e-mails sempre em minusculas
CREATE OR REPLACE FUNCTION public.tkst_normalize_admin_email()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.email = lower(trim(NEW.email));
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_admin_normalize_email ON public.administradores;
CREATE TRIGGER trg_admin_normalize_email
  BEFORE INSERT OR UPDATE ON public.administradores
  FOR EACH ROW
  EXECUTE FUNCTION public.tkst_normalize_admin_email();

-- Funcoes auxiliares de autorizacao (executam com privilegio seguro)
CREATE OR REPLACE FUNCTION public.tkst_is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.role() = 'authenticated'
    AND (
      NOT EXISTS (SELECT 1 FROM public.administradores)
      OR EXISTS (
        SELECT 1
        FROM public.administradores
        WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
          AND ativo = true
      )
    );
$$;

CREATE OR REPLACE FUNCTION public.tkst_is_master()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    auth.role() = 'authenticated'
    AND (
      NOT EXISTS (SELECT 1 FROM public.administradores)
      OR EXISTS (
        SELECT 1
        FROM public.administradores
        WHERE lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
          AND nivel = 'master'
          AND ativo = true
      )
    );
$$;

-- ----------------------------------------------------------------------------
-- 2. TABELA: site_config (CMS completo editavel na Area do Mestre)
-- Armazena todos os textos, logos, imagem do Hero, unidades, horarios e links.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_config (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  conteudo JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.tkst_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_site_config_updated_at ON public.site_config;
CREATE TRIGGER trg_site_config_updated_at
  BEFORE UPDATE ON public.site_config
  FOR EACH ROW
  EXECUTE FUNCTION public.tkst_set_updated_at();

-- Insere registro inicial vazio se ainda nao existir
INSERT INTO public.site_config (id, conteudo)
VALUES (1, '{}'::jsonb)
ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. TABELA: eventos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.eventos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo TEXT NOT NULL CHECK (char_length(trim(titulo)) >= 2),
  data_evento DATE NOT NULL,
  horario TEXT DEFAULT '',
  local TEXT NOT NULL CHECK (char_length(trim(local)) >= 2),
  descricao TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Em Breve'
    CHECK (status IN ('Inscrições Abertas', 'Em Breve', 'Realizado')),
  link_inscricao TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_eventos_data
  ON public.eventos (data_evento ASC, created_at DESC);

DROP TRIGGER IF EXISTS trg_eventos_updated_at ON public.eventos;
CREATE TRIGGER trg_eventos_updated_at
  BEFORE UPDATE ON public.eventos
  FOR EACH ROW
  EXECUTE FUNCTION public.tkst_set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. TABELA: fotos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fotos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  url TEXT NOT NULL CHECK (url ~* '^https?://'),
  public_id TEXT DEFAULT '',
  legenda TEXT NOT NULL DEFAULT '',
  categoria TEXT NOT NULL DEFAULT 'Treinos'
    CHECK (char_length(trim(categoria)) >= 2),
  largura INTEGER,
  altura INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fotos_created
  ON public.fotos (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_fotos_categoria_created
  ON public.fotos (categoria, created_at DESC);

-- ----------------------------------------------------------------------------
-- 5. TABELA: videos
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  titulo TEXT NOT NULL CHECK (char_length(trim(titulo)) >= 2),
  categoria TEXT NOT NULL DEFAULT 'Treinos'
    CHECK (char_length(trim(categoria)) >= 2),
  origem TEXT NOT NULL CHECK (origem IN ('cloudinary', 'youtube')),
  url TEXT NOT NULL CHECK (url ~* '^https?://'),
  youtube_id TEXT DEFAULT '',
  public_id TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_videos_created
  ON public.videos (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_videos_categoria_created
  ON public.videos (categoria, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. SEGURANCA (ROW LEVEL SECURITY - RLS)
-- ----------------------------------------------------------------------------
ALTER TABLE public.administradores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.eventos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fotos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.videos ENABLE ROW LEVEL SECURITY;

-- Limpa politicas anteriores para reexecucao segura
DROP POLICY IF EXISTS "admin_select_self_or_team" ON public.administradores;
DROP POLICY IF EXISTS "admin_insert_master" ON public.administradores;
DROP POLICY IF EXISTS "admin_update_master" ON public.administradores;
DROP POLICY IF EXISTS "admin_delete_master" ON public.administradores;

DROP POLICY IF EXISTS "site_config_select_public" ON public.site_config;
DROP POLICY IF EXISTS "site_config_insert_master" ON public.site_config;
DROP POLICY IF EXISTS "site_config_update_master" ON public.site_config;

DROP POLICY IF EXISTS "eventos_select_public" ON public.eventos;
DROP POLICY IF EXISTS "eventos_insert_auth" ON public.eventos;
DROP POLICY IF EXISTS "eventos_update_auth" ON public.eventos;
DROP POLICY IF EXISTS "eventos_delete_auth" ON public.eventos;

DROP POLICY IF EXISTS "fotos_select_public" ON public.fotos;
DROP POLICY IF EXISTS "fotos_insert_auth" ON public.fotos;
DROP POLICY IF EXISTS "fotos_update_auth" ON public.fotos;
DROP POLICY IF EXISTS "fotos_delete_auth" ON public.fotos;

DROP POLICY IF EXISTS "videos_select_public" ON public.videos;
DROP POLICY IF EXISTS "videos_insert_auth" ON public.videos;
DROP POLICY IF EXISTS "videos_update_auth" ON public.videos;
DROP POLICY IF EXISTS "videos_delete_auth" ON public.videos;

-- Politicas: administradores (invisivel ao publico anonimo)
CREATE POLICY "admin_select_self_or_team"
  ON public.administradores FOR SELECT
  TO authenticated
  USING (public.tkst_is_admin());

CREATE POLICY "admin_insert_master"
  ON public.administradores FOR INSERT
  TO authenticated
  WITH CHECK (public.tkst_is_master());

CREATE POLICY "admin_update_master"
  ON public.administradores FOR UPDATE
  TO authenticated
  USING (public.tkst_is_master())
  WITH CHECK (public.tkst_is_master());

CREATE POLICY "admin_delete_master"
  ON public.administradores FOR DELETE
  TO authenticated
  USING (public.tkst_is_master());

-- Politicas: site_config (leitura publica, edicao apenas Mestre Principal)
CREATE POLICY "site_config_select_public"
  ON public.site_config FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "site_config_insert_master"
  ON public.site_config FOR INSERT
  TO authenticated
  WITH CHECK (public.tkst_is_master());

CREATE POLICY "site_config_update_master"
  ON public.site_config FOR UPDATE
  TO authenticated
  USING (public.tkst_is_master())
  WITH CHECK (public.tkst_is_master());

-- Politicas: eventos (leitura publica, escrita por Master ou Auxiliar ativo)
CREATE POLICY "eventos_select_public"
  ON public.eventos FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "eventos_insert_auth"
  ON public.eventos FOR INSERT
  TO authenticated
  WITH CHECK (public.tkst_is_admin());

CREATE POLICY "eventos_update_auth"
  ON public.eventos FOR UPDATE
  TO authenticated
  USING (public.tkst_is_admin())
  WITH CHECK (public.tkst_is_admin());

CREATE POLICY "eventos_delete_auth"
  ON public.eventos FOR DELETE
  TO authenticated
  USING (public.tkst_is_admin());

-- Politicas: fotos
CREATE POLICY "fotos_select_public"
  ON public.fotos FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "fotos_insert_auth"
  ON public.fotos FOR INSERT
  TO authenticated
  WITH CHECK (public.tkst_is_admin());

CREATE POLICY "fotos_update_auth"
  ON public.fotos FOR UPDATE
  TO authenticated
  USING (public.tkst_is_admin())
  WITH CHECK (public.tkst_is_admin());

CREATE POLICY "fotos_delete_auth"
  ON public.fotos FOR DELETE
  TO authenticated
  USING (public.tkst_is_admin());

-- Politicas: videos
CREATE POLICY "videos_select_public"
  ON public.videos FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "videos_insert_auth"
  ON public.videos FOR INSERT
  TO authenticated
  WITH CHECK (public.tkst_is_admin());

CREATE POLICY "videos_update_auth"
  ON public.videos FOR UPDATE
  TO authenticated
  USING (public.tkst_is_admin())
  WITH CHECK (public.tkst_is_admin());

CREATE POLICY "videos_delete_auth"
  ON public.videos FOR DELETE
  TO authenticated
  USING (public.tkst_is_admin());

-- ----------------------------------------------------------------------------
-- 7. PERMISSOES DE SCHEMA
-- ----------------------------------------------------------------------------
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.site_config, public.eventos, public.fotos, public.videos TO anon;
GRANT ALL ON public.administradores, public.site_config, public.eventos, public.fotos, public.videos TO authenticated;

-- ----------------------------------------------------------------------------
-- 8. CONTADOR DE VISITAS DO SITE (EXCLUSIVO MESTRE PRINCIPAL)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_visitas_diarias (
  data DATE NOT NULL DEFAULT (now() AT TIME ZONE 'America/Sao_Paulo')::date,
  aba TEXT NOT NULL
    CHECK (aba IN ('inicio', 'eventos', 'fotos', 'videos', 'patrocinador', 'contato')),
  visitas BIGINT NOT NULL DEFAULT 0 CHECK (visitas >= 0),
  acessos_unicos BIGINT NOT NULL DEFAULT 0 CHECK (acessos_unicos >= 0),
  PRIMARY KEY (data, aba)
);

ALTER TABLE public.site_visitas_diarias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "visitas_select_master" ON public.site_visitas_diarias;

CREATE POLICY "visitas_select_master"
  ON public.site_visitas_diarias FOR SELECT
  TO authenticated
  USING ((SELECT public.tkst_is_master()));

REVOKE ALL ON public.site_visitas_diarias FROM anon, authenticated;
GRANT SELECT ON public.site_visitas_diarias TO authenticated;

CREATE OR REPLACE FUNCTION public.tkst_registrar_visita(
  p_aba TEXT,
  p_nova_sessao BOOLEAN DEFAULT false
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_aba TEXT := lower(trim(coalesce(p_aba, '')));
  v_hoje DATE := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF v_aba NOT IN ('inicio', 'eventos', 'fotos', 'videos', 'patrocinador', 'contato') THEN
    RETURN;
  END IF;

  INSERT INTO public.site_visitas_diarias (data, aba, visitas, acessos_unicos)
  VALUES (v_hoje, v_aba, 1, CASE WHEN coalesce(p_nova_sessao, false) THEN 1 ELSE 0 END)
  ON CONFLICT (data, aba)
  DO UPDATE SET
    visitas = public.site_visitas_diarias.visitas + 1,
    acessos_unicos = public.site_visitas_diarias.acessos_unicos + CASE WHEN coalesce(p_nova_sessao, false) THEN 1 ELSE 0 END;
END;
$$;

REVOKE ALL ON FUNCTION public.tkst_registrar_visita(TEXT, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.tkst_registrar_visita(TEXT, BOOLEAN) TO anon, authenticated;
