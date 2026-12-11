import { useSearchParams } from 'react-router-dom';
import { Star } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useMenuFavorites } from '@/hooks/useMenuFavorites';
import { reportUrl } from '@/lib/reportViews';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FileText, TrendingUp, Columns3, GitCompare, BarChart3, CalendarRange, History } from 'lucide-react';
import DreReport from '@/components/reports/DreReport';
import CashFlowReport from '@/components/reports/CashFlowReport';
import DreComparativo from '@/components/reports/DreComparativo';
import ReconciliationReport from '@/components/reports/ReconciliationReport';
import DreGerencial from '@/components/reports/DreGerencial';
import CashFlowByUnit from '@/components/reports/CashFlowByUnit';
import TreasuryReport from '@/components/reports/TreasuryReport';
import { PriceChangeReport } from '@/components/reports/PriceChangeReport';

type View = 'menu' | 'dre' | 'dre-gerencial' | 'cashflow' | 'dre-comparativo' | 'reconciliacao' | 'cashflow-unidade' | 'tesouraria' | 'alteracoes-preco';

export default function Reports() {
  const [params, setParams] = useSearchParams();
  const view = (params.get('r') as View) || 'menu';
  const setView = (v: View) => setParams(v === 'menu' ? {} : { r: v });
  const { user } = useAuth();
  const { isFavorite, toggle } = useMenuFavorites(user?.id);
  const star = (v: View, title: string) => {
    const url = reportUrl(v);
    const fav = isFavorite(url);
    return (
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); toggle(url); }}
        aria-label={fav ? `Remover ${title} dos favoritos` : `Favoritar ${title}`}
        title={fav ? 'Remover dos favoritos' : 'Favoritar'}
        className="ml-auto rounded-md p-1.5 hover:bg-muted"
      >
        <Star className={`h-4 w-4 ${fav ? 'fill-accent text-accent' : 'text-muted-foreground'}`} />
      </button>
    );
  };

  if (view === 'dre') return <DreReport onBack={() => setView('menu')} />;
  if (view === 'dre-gerencial') return <DreGerencial onBack={() => setView('menu')} />;
  if (view === 'dre-comparativo') return <DreComparativo onBack={() => setView('menu')} />;
  if (view === 'cashflow') return <CashFlowReport onBack={() => setView('menu')} />;
  if (view === 'cashflow-unidade') return <CashFlowByUnit onBack={() => setView('menu')} />;
  if (view === 'tesouraria') return <TreasuryReport onBack={() => setView('menu')} />;
  if (view === 'alteracoes-preco') return <PriceChangeReport onBack={() => setView('menu')} />;
  if (view === 'reconciliacao') return <ReconciliationReport onBack={() => setView('menu')} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-card-foreground">Relatórios</h1>
        <p className="text-sm text-muted-foreground">DRE, fluxo de caixa e análises</p>
      </div>

      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card
          className="shadow-card rounded-2xl border-border cursor-pointer hover:shadow-elevated transition-shadow"
          onClick={() => setView('cashflow-unidade')}
        >
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-xl bg-secondary/10">
              <TrendingUp className="h-5 w-5 text-secondary" />
            </div>
            <div>
              <CardTitle className="text-base font-heading">Fluxo de Caixa por Unidade</CardTitle>
              <p className="text-xs text-muted-foreground">Receitas e despesas por unidade</p>
            </div>
            {star('cashflow-unidade', 'Fluxo de Caixa por Unidade')}
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Unidades lado a lado e evolução mês a mês, realizado e previsto, com rateios aplicados.
            </p>
          </CardContent>
        </Card>

        <Card
          className="shadow-card rounded-2xl border-border cursor-pointer hover:shadow-elevated transition-shadow"
          onClick={() => setView('dre')}
        >
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10">
              <FileText className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base font-heading">DRE & Fluxo Gerencial</CardTitle>
              <p className="text-xs text-muted-foreground">Resultado e caixa retido em 8 grupos</p>
            </div>
            {star('dre', 'DRE & Fluxo Gerencial')}
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Resultado da operação e sobra de caixa, por unidade ou consolidado, com EBITDA, ponto de equilíbrio e visão mês a mês.
            </p>
          </CardContent>
        </Card>

        <Card
          className="shadow-card rounded-2xl border-border cursor-pointer hover:shadow-elevated transition-shadow"
          onClick={() => setView('dre-gerencial')}
        >
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-xl bg-secondary/10">
              <BarChart3 className="h-5 w-5 text-secondary" />
            </div>
            <div>
              <CardTitle className="text-base font-heading">DRE Contábil (CPC 26)</CardTitle>
              <p className="text-xs text-muted-foreground">Padrão societário, para contador e bancos</p>
            </div>
            {star('dre-gerencial', 'DRE Contábil (CPC 26)')}
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Receita Líquida, Lucro Bruto, EBITDA e Lucro Líquido com margens e comparação de períodos.
            </p>
          </CardContent>
        </Card>

        <Card
          className="shadow-card rounded-2xl border-border cursor-pointer hover:shadow-elevated transition-shadow"
          onClick={() => setView('dre-comparativo')}
        >
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10">
              <Columns3 className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base font-heading">DRE Comparativo</CardTitle>
              <p className="text-xs text-muted-foreground">Unidades lado a lado</p>
            </div>
            {star('dre-comparativo', 'DRE Comparativo')}
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Compare o resultado de todas as unidades em colunas lado a lado.
            </p>
          </CardContent>
        </Card>

        <Card
          className="shadow-card rounded-2xl border-border cursor-pointer hover:shadow-elevated transition-shadow"
          onClick={() => setView('cashflow')}
        >
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-xl bg-secondary/10">
              <TrendingUp className="h-5 w-5 text-secondary" />
            </div>
            <div>
              <CardTitle className="text-base font-heading">Fluxo de Caixa</CardTitle>
              <p className="text-xs text-muted-foreground">Entradas, saídas e saldo</p>
            </div>
            {star('cashflow', 'Fluxo de Caixa')}
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Visualize entradas, saídas e saldo acumulado por período e unidade.
            </p>
          </CardContent>
        </Card>

        <Card
          className="shadow-card rounded-2xl border-border cursor-pointer hover:shadow-elevated transition-shadow"
          onClick={() => setView('tesouraria')}
        >
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10">
              <CalendarRange className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base font-heading">Projeção de Caixa — 13 semanas</CardTitle>
              <p className="text-xs text-muted-foreground">Tesouraria e ciclo financeiro</p>
            </div>
            {star('tesouraria', 'Projeção de Caixa — 13 semanas')}
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Saldo previsto semana a semana, aviso de caixa negativo e prazos médios de recebimento, estoque e pagamento.
            </p>
          </CardContent>
        </Card>

        <Card
          className="shadow-card rounded-2xl border-border cursor-pointer hover:shadow-elevated transition-shadow"
          onClick={() => setView('reconciliacao')}
        >
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-xl bg-primary/10">
              <GitCompare className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base font-heading">Reconciliação</CardTitle>
              <p className="text-xs text-muted-foreground">Dashboard ↔ DRE</p>
            </div>
            {star('reconciliacao', 'Reconciliação')}
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Veja por que o Dashboard, o DRE Competência e o DRE Caixa divergem (provisionados, deslocamento entre competência e pagamento).
            </p>
          </CardContent>
        </Card>

        <Card
          className="shadow-card rounded-2xl border-border cursor-pointer hover:shadow-elevated transition-shadow"
          onClick={() => setView('alteracoes-preco')}
        >
          <CardHeader className="flex flex-row items-center gap-3">
            <div className="p-2 rounded-xl bg-secondary/10">
              <History className="h-5 w-5 text-secondary" />
            </div>
            <div>
              <CardTitle className="text-base font-heading">Alterações de preço</CardTitle>
              <p className="text-xs text-muted-foreground">Quem mudou, de quanto para quanto</p>
            </div>
            {star('alteracoes-preco', 'Alterações de preço')}
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Toda troca de preço ou custo de ingredientes e produtos, com valor antigo, valor novo, data e responsável.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
