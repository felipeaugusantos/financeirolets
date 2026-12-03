// Decompõe o nó `benefits` do pedido da API iFood (GET /order/v1.0/orders/{id}).
// Função pura, somente leitura: nunca lança no financeiro nem altera DRE/Dashboard.
export type BenefitTarget = 'CART' | 'DELIVERY_FEE' | 'ITEM' | string;
export interface IfoodSponsorship { name: string; value: number | string; description?: string }
export interface IfoodBenefit { value?: number | string; target?: BenefitTarget; targetId?: string; sponsorshipValues?: IfoodSponsorship[] }

export interface BenefitsBreakdown {
  total: number;
  merchantPromo: number; // bancado pela loja (reduz a margem)
  ifoodPromo: number; // bancado pelo iFood (reembolsado no repasse)
  otherPromo: number; // outros patrocinadores (ex.: marca parceira)
  deliveryMerchant: number;
  deliveryIfood: number;
  itemsMerchant: number;
  itemsIfood: number;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export function parseBenefits(benefits: IfoodBenefit[] | null | undefined): BenefitsBreakdown {
  const out = { merchantPromo: 0, ifoodPromo: 0, otherPromo: 0, deliveryMerchant: 0, deliveryIfood: 0, itemsMerchant: 0, itemsIfood: 0 };
  for (const b of Array.isArray(benefits) ? benefits : []) {
    const target = String(b?.target ?? '').toUpperCase();
    const sponsors = Array.isArray(b?.sponsorshipValues) ? b.sponsorshipValues : [];
    if (!sponsors.length) { out.otherPromo += num(b?.value); continue; }
    for (const s of sponsors) {
      const v = num(s?.value);
      const who = String(s?.name ?? '').toUpperCase();
      if (who === 'MERCHANT') {
        out.merchantPromo += v;
        if (target === 'DELIVERY_FEE') out.deliveryMerchant += v; else out.itemsMerchant += v;
      } else if (who === 'IFOOD') {
        out.ifoodPromo += v;
        if (target === 'DELIVERY_FEE') out.deliveryIfood += v; else out.itemsIfood += v;
      } else out.otherPromo += v;
    }
  }
  const res = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, r2(v)])) as Omit<BenefitsBreakdown, 'total'>;
  return { ...res, total: r2(res.merchantPromo + res.ifoodPromo + res.otherPromo) };
}
