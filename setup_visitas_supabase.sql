-- ============================================================================
-- TKST - Contador de Visitas do Site (Exclusivo Painel do Mestre)
-- ============================================================================
-- Como ativar no Supabase:
-- 1. Acesse o painel do Supabase -> "SQL Editor" -> "New query".
-- 2. Cole todo este arquivo e clique em "Run".
-- Não altera nenhuma tabela existente (eventos, fotos, videos, site_config).
-- ============================================================================

-- Tabela agregada por dia e aba (zero IPs, zero dados pessoais, leve e rapida)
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

-- Leitura restrita exclusivamente ao Mestre Principal autenticado
CREATE POLICY "visitas_select_master"
  ON public.site_visitas_diarias FOR SELECT
  TO authenticated
  USING ((SELECT public.tkst_is_master()));

-- Bloqueia gravacao direta; somente a funcao segura abaixo pode incrementar
REVOKE ALL ON public.site_visitas_diarias FROM anon, authenticated;
GRANT SELECT ON public.site_visitas_diarias TO authenticated;

-- Funcao atomica para registrar visita anonima sem expor dados de leitura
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
