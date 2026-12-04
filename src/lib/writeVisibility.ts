/** Presentation only; database policies remain the authorization boundary. */
export function isReadOnlyProfile(roles: readonly string[], loading = false): boolean {
  return loading || roles.includes('consulta');
}