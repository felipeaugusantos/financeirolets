-- Perda esperada da batelada de massas e recheios (%): o custo da batelada se divide só pelo rendimento aproveitável.
-- Só vale para preparos (kind = 'preparo'); nos demais insumos fica em zero. Não lança no financeiro.
ALTER TABLE public.factory_ingredients ADD COLUMN IF NOT EXISTS loss_pct numeric NOT NULL DEFAULT 0 CHECK (loss_pct >= 0 AND loss_pct < 100);
