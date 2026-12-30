import Integrate from './pages/Integrate';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import { WriteVisibilityProvider } from '@/contexts/WriteVisibilityContext';
import { ThemeProvider } from "@/contexts/ThemeContext";
import { AppLayout } from "@/components/AppLayout";
import { RoleRoute } from "@/components/RoleRoute";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { KaikinProvider } from "@/components/kaikin/KaikinProvider";
import { KaikinFab } from "@/components/kaikin/KaikinFab";
import { KaikinSheet } from "@/components/kaikin/KaikinSheet";
import Login from "./pages/Login";
import ResetPassword from "./pages/ResetPassword";
const Dashboard = lazy(() => import("./pages/Dashboard"));
const Transactions = lazy(() => import("./pages/Transactions"));
const AccountingTransactions = lazy(() => import("./pages/AccountingTransactions"));
const Crm = lazy(() => import("./pages/Crm"));
const Helpdesk = lazy(() => import("./pages/Helpdesk"));
const Manual = lazy(() => import("./pages/Manual"));
const Accounts = lazy(() => import("./pages/Accounts"));
const FiscalInvoices = lazy(() => import("./pages/FiscalInvoices"));
const Reports = lazy(() => import("./pages/Reports"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));
const AuditPage = lazy(() => import("./pages/AuditPage"));
const BankRegistration = lazy(() => import("./pages/BankRegistration"));
const BankReconciliation = lazy(() => import("./pages/BankReconciliation"));
const ReconciliationRules = lazy(() => import("./pages/ReconciliationRules"));
const CardReconciliation = lazy(() => import("./pages/CardReconciliation"));

const Ifood = lazy(() => import("./pages/Ifood"));
const IfoodOperation = lazy(() => import("./pages/IfoodOperation"));
const Factory = lazy(() => import("./pages/Factory"));
const StoreSalesPage = lazy(() => import("./pages/StoreSalesPage"));
const Releases = lazy(() => import("./pages/Releases"));
import { migrateLegacyUrl } from "@/lib/factoryAreas";
import NotFound from "./pages/NotFound";

function PageFallback() {
  return (
    <div role="status" className="min-h-screen flex items-center justify-center bg-background">
      <img src="/logo-circle.jpg" alt="Carregando" className="h-12 w-12 rounded-full animate-pulse" />
    </div>
  );
}

// Old /fabrica links (bookmarks, shared URLs) open the page that now holds the tab, keeping filters.
function LegacyFactoryRedirect() {
  const { pathname, search } = useLocation();
  return <Navigate to={migrateLegacyUrl(pathname) + search} replace />;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();
  if (loading) return <PageFallback />;
  if (!user) return <Navigate to="/login" replace />;
  return (
    <WriteVisibilityProvider key={user.id}>
    <AppLayout>
      <RoleRoute>
        <ErrorBoundary resetKey={pathname}>
          <Suspense fallback={<p role="status" className="p-8 text-center text-muted-foreground">Carregando…</p>}>{children}</Suspense>
        </ErrorBoundary>
      </RoleRoute>
    </AppLayout>
    </WriteVisibilityProvider>
  );
}

const App = () => (
  <ThemeProvider>
    <AuthProvider>
      <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <KaikinProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/lancamentos" element={<ProtectedRoute><Transactions /></ProtectedRoute>} />
            <Route path="/lancamentos-contabeis" element={<ProtectedRoute><AccountingTransactions /></ProtectedRoute>} />
            <Route path="/chamados" element={<ProtectedRoute><Helpdesk /></ProtectedRoute>} />
            <Route path="/manual" element={<ProtectedRoute><Manual /></ProtectedRoute>} />
            <Route path="/crm" element={<Navigate to="/crm/agenda" replace />} />
            <Route path="/crm/agenda" element={<ProtectedRoute><Crm /></ProtectedRoute>} />
            <Route path="/crm/eventos" element={<ProtectedRoute><Crm /></ProtectedRoute>} />
            <Route path="/crm/buscar" element={<ProtectedRoute><Crm /></ProtectedRoute>} />
            <Route path="/crm/empresas" element={<ProtectedRoute><Crm /></ProtectedRoute>} />
            <Route path="/crm/empresas/:companyId" element={<ProtectedRoute><Crm /></ProtectedRoute>} />
            <Route path="/crm/funil" element={<ProtectedRoute><Crm /></ProtectedRoute>} />
            <Route path="/crm/pedidos" element={<Navigate to="/logistica/pedidos" replace />} />
            <Route path="/crm/clientes" element={<ProtectedRoute><Crm /></ProtectedRoute>} />
            <Route path="/crm/produtos" element={<Navigate to="/producao/produtos" replace />} />
            <Route path="/contas" element={<ProtectedRoute><Accounts /></ProtectedRoute>} />
            <Route path="/gestao/pagar" element={<Navigate to="/contas?tab=pagar" replace />} />
            <Route path="/gestao/receber" element={<Navigate to="/contas?tab=receber" replace />} />
            <Route path="/gestao/notas" element={<ProtectedRoute><FiscalInvoices /></ProtectedRoute>} />
            <Route path="/relatorios" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
            <Route path="/configuracoes" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />
            <Route path="/conciliacao" element={<Navigate to="/conciliacao/conciliar" replace />} />
            <Route path="/conciliacao/bancos" element={<ProtectedRoute><BankRegistration /></ProtectedRoute>} />
            <Route path="/conciliacao/conciliar" element={<ProtectedRoute><BankReconciliation /></ProtectedRoute>} />
            <Route path="/conciliacao/regras" element={<ProtectedRoute><ReconciliationRules /></ProtectedRoute>} />
            <Route path="/conciliacao/cartao" element={<ProtectedRoute><CardReconciliation /></ProtectedRoute>} />

            <Route path="/producao/alteracoes-preco" element={<Navigate to="/relatorios?r=alteracoes-preco" replace />} />
            <Route path="/producao" element={<ProtectedRoute><Factory /></ProtectedRoute>} />
            <Route path="/producao/:tab" element={<ProtectedRoute><Factory /></ProtectedRoute>} />
            <Route path="/suprimentos" element={<ProtectedRoute><Factory /></ProtectedRoute>} />
            <Route path="/suprimentos/:tab" element={<ProtectedRoute><Factory /></ProtectedRoute>} />
            <Route path="/logistica" element={<ProtectedRoute><Factory /></ProtectedRoute>} />
            <Route path="/logistica/:tab" element={<ProtectedRoute><Factory /></ProtectedRoute>} />
            <Route path="/vendas-lojas" element={<ProtectedRoute><StoreSalesPage /></ProtectedRoute>} />
            <Route path="/vendas-lojas/:tab" element={<ProtectedRoute><StoreSalesPage /></ProtectedRoute>} />
            <Route path="/fabrica" element={<LegacyFactoryRedirect />} />
            <Route path="/fabrica/:tab" element={<LegacyFactoryRedirect />} />
            <Route path="/integrar" element={<ProtectedRoute><Integrate /></ProtectedRoute>} />
            <Route path="/ifood" element={<ProtectedRoute><Ifood /></ProtectedRoute>} />
            <Route path="/ifood/operacao" element={<ProtectedRoute><IfoodOperation /></ProtectedRoute>} />
            <Route path="/novidades" element={<ProtectedRoute><Releases /></ProtectedRoute>} />
            <Route path="/auditoria" element={<ProtectedRoute><AuditPage /></ProtectedRoute>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
          <KaikinFab />
          <KaikinSheet />
        </KaikinProvider>
      </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </ThemeProvider>
);

export default App;
