import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { StoreSales } from '@/components/sales/StoreSales';
import { ItemSalesAnalysis } from '@/components/sales/ItemSalesAnalysis';
import { DistributionFunnel } from '@/components/factory/DistributionFunnel';
import { migrateLegacyUrl, operationAreas, tabUrl } from '@/lib/factoryAreas';

const area = operationAreas.find(a => a.key === 'vendas')!;

export default function StoreSalesPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const tab = location.pathname.split('/')[2] || area.tabs[0].key;
  const [units, setUnits] = useState<{ id: string; name: string }[]>([]);
  useEffect(() => {
    void supabase.from('units').select('id,name').eq('active', true).order('name').then(({ data }) => setUnits(data ?? []));
  }, []);
  // No celular as abas ficam em uma linha que rola para o lado; a aba aberta precisa estar à vista.
  const tabsRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    tabsRef.current?.querySelector('[data-state="active"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }, [tab]);
  // Uma aba de outra área abre na página a que pertence, mantendo os filtros; uma inexistente volta ao início.
  if (!area.tabs.some(t => t.key === tab)) {
    const here = location.pathname + location.search;
    const moved = migrateLegacyUrl(here);
    return <Navigate to={moved === here ? area.base : moved} replace />;
  }
  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-heading text-2xl font-bold"><BarChart3 className="h-6 w-6 text-primary" /> {area.title}</h1>
        <p className="text-sm text-muted-foreground">{area.description}</p>
      </div>
      <Tabs value={tab} onValueChange={v => navigate(tabUrl(area, v))}>
        <TabsList ref={tabsRef} className="flex h-auto w-full justify-start overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:inline-flex sm:w-auto sm:flex-wrap">
          {area.tabs.map(t => <TabsTrigger key={t.key} value={t.key} className="shrink-0">{t.label}</TabsTrigger>)}
        </TabsList>
        <TabsContent value="canais"><StoreSales units={units} /></TabsContent>
        <TabsContent value="itens"><ItemSalesAnalysis units={units} /></TabsContent>
        <TabsContent value="funil"><DistributionFunnel /></TabsContent>
      </Tabs>
    </div>
  );
}
