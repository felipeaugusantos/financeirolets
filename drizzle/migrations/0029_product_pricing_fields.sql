ALTER TABLE public.crm_products
  ADD COLUMN IF NOT EXISTS factory_price numeric CHECK (factory_price IS NULL OR factory_price >= 0),
  ADD COLUMN IF NOT EXISTS transport_pack_cost numeric NOT NULL DEFAULT 0 CHECK (transport_pack_cost >= 0),
  ADD COLUMN IF NOT EXISTS store_finish_cost numeric NOT NULL DEFAULT 0 CHECK (store_finish_cost >= 0),
  ADD COLUMN IF NOT EXISTS store_pack_cost numeric NOT NULL DEFAULT 0 CHECK (store_pack_cost >= 0);