-- Qual ordem de compra recebida já foi considerada no custo do ingrediente (aplicada ou mantida pelo operador),
-- para a sugestão de custo pelas compras não se repetir. Só controle: não altera custos nem lança no financeiro.
ALTER TABLE public.factory_ingredients ADD COLUMN IF NOT EXISTS last_purchase_order_id uuid REFERENCES public.purchase_orders(id);
