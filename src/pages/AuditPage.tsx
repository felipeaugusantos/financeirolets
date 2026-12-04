import { useNavigate } from 'react-router-dom';
import AuditSettings from './settings/AuditSettings';
import { useCurrentUserRoles } from '@/hooks/useUserRoles';

export default function AuditPage() {
  const navigate = useNavigate();
  const { isAdmin: adminRole, isConsulta, loading } = useCurrentUserRoles();
  if (loading) return null;
  const isAdmin = adminRole || isConsulta;
  if (!isAdmin) {
    return (
      <div className="p-8 text-center text-muted-foreground">
        Acesso restrito a administradores.
      </div>
    );
  }
  return <AuditSettings onBack={() => navigate('/')} />;
}