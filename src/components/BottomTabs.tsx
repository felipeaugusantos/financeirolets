import { LayoutDashboard, Receipt, CreditCard, BarChart3, Settings, Building2 } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useReadOnlyProfile } from '@/contexts/WriteVisibilityContext';

const tabs = [
  { label: 'Início', url: '/', icon: LayoutDashboard },
  { label: 'Lançar', url: '/lancamentos', icon: Receipt },
  { label: 'Contas', url: '/contas', icon: CreditCard },
  { label: 'DRE', url: '/relatorios', icon: BarChart3 },
  { label: 'Config', url: '/configuracoes', icon: Settings },
  { label: 'CRM', url: '/crm/agenda', icon: Building2 },
];

export function BottomTabs() {
  const readOnly = useReadOnlyProfile();
  const location = useLocation();

  return (
    <nav className="bottom-tabs md:hidden border-border shadow-elevated">
      {tabs.map((tab) => {
        const active = tab.label === 'CRM' ? location.pathname.startsWith('/crm') : location.pathname === tab.url;
        return (
          <Link
            key={tab.url}
            to={tab.url}
            className={`bottom-tab ${active ? 'active' : ''}`}
          >
            <tab.icon className="h-5 w-5" />
            <span>{readOnly && tab.url === '/lancamentos' ? 'Consultar' : tab.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
