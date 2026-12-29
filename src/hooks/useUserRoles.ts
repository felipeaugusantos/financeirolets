import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';

export type AppRole = 'admin' | 'financeiro' | 'gerente_unidade' | 'operador' | 'vendedor' | 'consulta';

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: 'Administrador',
  financeiro: 'Financeiro',
  gerente_unidade: 'Gerente de Unidade',
  operador: 'Operador',
  vendedor: 'Vendedor',
  consulta: 'Consulta total (somente leitura)',
};

export const ROLE_OPTIONS: { value: AppRole; label: string }[] = [
  { value: 'admin', label: ROLE_LABELS.admin },
  { value: 'financeiro', label: ROLE_LABELS.financeiro },
  { value: 'gerente_unidade', label: ROLE_LABELS.gerente_unidade },
  { value: 'operador', label: ROLE_LABELS.operador },
  { value: 'vendedor', label: ROLE_LABELS.vendedor },
  { value: 'consulta', label: ROLE_LABELS.consulta },
];

export interface UserWithRoles {
  id: string;
  email: string | null;
  full_name: string;
  roles: AppRole[];
  unit_ids: string[];
}

export function useUserRoles() {
  const [users, setUsers] = useState<UserWithRoles[]>([]);
  const [loading, setLoading] = useState(true);
  /** Falha ao listar: a lista vazia não significa que não há usuários. */
  const [loadError, setLoadError] = useState<string | null>(null);
  const { toast } = useToast();

  /** `silent` recarrega sem esqueleto, mantendo a lista na tela (usado depois de gravar). */
  const fetchAll = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    const [{ data: profiles, error: pErr }, { data: roles, error: rErr }, { data: uu, error: uErr }] =
      await Promise.all([
        supabase.from('profiles').select('id, email, full_name'),
        supabase.from('user_roles').select('user_id, role'),
        supabase.from('user_units').select('user_id, unit_id'),
      ]);

    if (pErr || rErr || uErr) {
      const message = (pErr || rErr || uErr)!.message;
      toast({ title: 'Erro ao carregar usuários', description: message, variant: 'destructive' });
      setLoadError(message);
      setUsers([]);
      setLoading(false);
      return;
    }

    const mapped: UserWithRoles[] = (profiles ?? []).map((p) => ({
      id: p.id,
      email: p.email,
      full_name: p.full_name || '(sem nome)',
      roles: (roles ?? []).filter((r) => r.user_id === p.id).map((r) => r.role as AppRole),
      unit_ids: (uu ?? []).filter((u) => u.user_id === p.id).map((u) => u.unit_id),
    }));
    setUsers(mapped);
    setLoading(false);
  }, [toast]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  /**
   * Deixa as linhas do usuário iguais a `wanted`. Inclui o que falta antes de excluir o que sobra:
   * uma falha no meio nunca deixa o usuário sem perfil ou unidade. Devolve a mensagem de erro, se houver.
   */
  const syncRows = async (table: 'user_roles' | 'user_units', column: 'role' | 'unit_id', userId: string, wanted: string[]) => {
    const { data, error } = await supabase.from(table).select(column).eq('user_id', userId);
    if (error) return error.message;
    const current = (data as unknown as Record<string, string>[]).map((row) => row[column]);
    const missing = wanted.filter((v) => !current.includes(v));
    if (missing.length > 0) {
      const { error: insErr } = await supabase
        .from(table)
        .insert(missing.map((v) => ({ user_id: userId, [column]: v })) as never);
      if (insErr) return insErr.message;
    }
    const extra = current.filter((v) => !wanted.includes(v));
    if (extra.length > 0) {
      const { error: delErr } = await supabase.from(table).delete().eq('user_id', userId).in(column, extra as never);
      if (delErr) return delErr.message;
    }
    return null;
  };

  // Unidades antes dos perfis: quem remove o próprio perfil de admin perde o direito de gravar logo em seguida.
  const saveAccess = async (userId: string, newRoles: AppRole[], unitIds: string[]) => {
    let title = 'Erro ao salvar unidades';
    let message = await syncRows('user_units', 'unit_id', userId, unitIds);
    if (!message) {
      title = 'Erro ao salvar perfis';
      message = await syncRows('user_roles', 'role', userId, newRoles);
    }
    if (message) toast({ title, description: message, variant: 'destructive' });
    else toast({ title: 'Perfis e unidades atualizados' });
    await fetchAll({ silent: true });
    return !message;
  };

  return { users, loading, loadError, fetchAll, saveAccess };
}

export function useCurrentUserRoles() {
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (!userData.user) {
        if (!cancelled) {
          setError(!!userError);
          setRoles([]);
          setLoading(false);
        }
        return;
      }
      const { data, error: rolesError } = await supabase.from('user_roles').select('role').eq('user_id', userData.user.id);
      if (!cancelled) {
        setError(!!rolesError);
        setRoles((data ?? []).map((r) => r.role as AppRole));
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const isAdmin = roles.includes('admin');
  const isFinanceiro = roles.includes('financeiro');
  const isConsulta = roles.includes('consulta');
  return { roles, loading, error, isAdmin, isFinanceiro, isConsulta };
}
