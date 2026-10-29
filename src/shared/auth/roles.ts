/**
 * Ayudas de rol para PRESENTACIÓN.
 *
 * Deciden qué controles se muestran u ocultan en la interfaz. NO son un control
 * de seguridad: la autorización real de cada operación la aplica el backend
 * (AuthorizationPolicies + claims del JWT). Ocultar algo aquí es conveniencia de
 * UX para no mostrar opciones que el usuario no puede ejecutar.
 */

/**
 * ¿El rol corresponde a un administrador de la organización/plataforma?
 * Tolerante a los nombres reales ("Admin"), a los de la matriz de roles
 * ("Organization Admin", "Platform Super Admin", "IoT Administrator") y a
 * variantes. Un rol vacío o desconocido se trata como NO administrador.
 */
export function isAdminRole(role?: string | null): boolean {
  if (!role) return false;
  const r = role.toLowerCase();
  return r.includes('admin') || r.includes('owner') || r.includes('super');
}

/**
 * ¿El rol corresponde a un SUPERADMIN de plataforma/sistema (por encima del admin
 * de organización)? Reconoce "Superadmin", "Platform Super Admin", "System ...".
 * Fail-closed: un rol vacío o de organización (Admin/Operator/Viewer) → NO superadmin.
 * Es gating de UX para páginas de infraestructura; la autorización real la aplica el backend.
 */
export function isSuperAdminRole(role?: string | null): boolean {
  if (!role) return false;
  const r = role.toLowerCase();
  return r.includes('super') || r.includes('platform') || r.includes('system');
}
