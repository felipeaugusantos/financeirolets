ALTER TABLE public.ofx_import_rules
  ADD COLUMN IF NOT EXISTS origin text NOT NULL DEFAULT 'extrato'
  CONSTRAINT ofx_import_rules_origin_check CHECK (origin IN ('extrato', 'cartao'));
COMMENT ON COLUMN public.ofx_import_rules.origin IS 'Onde a regra foi criada: extrato (banco) ou cartao (fatura). Regras de cartao nao valem para o extrato.';