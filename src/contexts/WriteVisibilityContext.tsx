import { createContext, useContext, type ReactNode } from 'react';
import { useCurrentUserRoles } from '@/hooks/useUserRoles';
import { isReadOnlyProfile } from '@/lib/writeVisibility';

export const WriteVisibilityContext = createContext(false);
export const useReadOnlyProfile = () => useContext(WriteVisibilityContext);

export function WriteVisibilityProvider({ children }: { children: ReactNode }) {
  const { roles, loading } = useCurrentUserRoles();
  return <WriteVisibilityContext.Provider value={isReadOnlyProfile(roles, loading)}>{children}</WriteVisibilityContext.Provider>;
}