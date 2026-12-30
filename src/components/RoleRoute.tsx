import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useCurrentUserRoles } from '@/hooks/useUserRoles';
import { canAccessPath } from '@/lib/routeAccess';
import { RolesError } from '@/components/RolesError';

/** Bloqueia a rota quando o papel do usuário não cobre o caminho (ver routeAccess.ts). */
export function RoleRoute({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { roles, loading, error } = useCurrentUserRoles();
  if (loading) return <p role="status" className="p-8 text-center text-muted-foreground">Carregando…</p>;
  if (!canAccessPath(pathname, roles)) {
    if (error) return <RolesError />;
    return (
      <div role="alert" className="space-y-3 p-8 text-center text-muted-foreground">
        <h1 className="font-heading text-xl font-bold text-card-foreground">Acesso negado</h1>
        <p>Você não tem permissão para acessar esta área.</p>
        <Button asChild variant="outline" size="sm" className="rounded-xl">
          <Link to="/">Voltar para o Dashboard</Link>
        </Button>
      </div>
    );
  }
  return <>{children}</>;
}
