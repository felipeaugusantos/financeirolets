import { LayoutDashboard, Receipt, CreditCard, BarChart3, Menu } from 'lucide-react';
import { useSidebar } from '@/components/ui/sidebar';
import { Link, useLocation } from 'react-router-dom';
import { useReadOnlyProfile } from '@/contexts/WriteVisibilityContext';

const tabs = [
  { label: 'Início', url: '/', icon: LayoutDashboard },
  { label: 'Lançar', url: '/lancamentos', icon: Receipt },
  { label: 'Contas', url: '/contas', icon: CreditCard },
  { label: 'DRE', url: '/relatorios', icon: BarChart3 },
];

export function BottomTabs() {
  const readOnly = useReadOnlyProfile();
  const location = useLocation();
  const { openMobile, setOpenMobile } = useSidebar();

  return (
    <nav className="bottom-tabs md:hidden border-border shadow-elevated">
      {tabs.map((tab) => {
        const active = !openMobile && location.pathname === tab.url;
        return (
          <Link
            key={tab.url}
            to={tab.url}
            aria-current={location.pathname === tab.url ? 'page' : undefined}
            className={`bottom-tab ${active ? 'active' : ''}`}
          >
            <tab.icon className="h-5 w-5" />
            <span>{readOnly && tab.url === '/lancamentos' ? 'Consultar' : tab.label}</span>
          </Link>
        );
      })}
      {/* Full process menu (Vendas, Compras, Produção…) lives in the sidebar sheet on mobile. */}
      <button type="button" onClick={() => setOpenMobile(!openMobile)} aria-expanded={openMobile} className={`bottom-tab ${openMobile ? 'active' : ''}`}>
        <Menu className="h-5 w-5" />
        <span>Menu</span>
      </button>
    </nav>
  );
}
