import { base44 } from '@/api/base44Client';

export const EXPECTED_EMAIL = 'johndiazg07@outlook.com';
export const EXPECTED_TENANT = '69cfb3cd04d115e0f255f6a2';
export const DIAGNOSTIC_PATH = '/DiagnosticoIdentidad';
export const identityMatches = (user) => String(user?.email || '').trim().toLowerCase() === EXPECTED_EMAIL;

export function ownMembershipQuery(user) {
  if (!user?.id || !user?.email) throw new Error('SESSION_REQUIRED');
  // Mismos criterios exactos que automatizacionBandeja, sin ejecutar esa función.
  return { $or: [{ user_id: user.id }, { email: user.email }] };
}

export function readMembershipPage(user, cursor) {
  return base44.entities.UsuarioTenant.filter(ownMembershipQuery(user), {
    sort: 'id', limit: 50, ...(cursor ? { cursor } : {}),
  });
}

export async function readMembershipDiagnosis(user) {
  const query = ownMembershipQuery(user);
  const activeQuery = { ...query, activo: { $ne: false } };
  const [total, active, page, activePage] = await Promise.all([
    base44.entities.UsuarioTenant.count(query),
    base44.entities.UsuarioTenant.count(activeQuery),
    readMembershipPage(user),
    base44.entities.UsuarioTenant.filter(activeQuery, { sort: 'id', limit: 2 }),
  ]);
  // La RLS actual solo garantiza la lectura por correo sin user_id al admin nativo.
  // No se amplían permisos ni se interpreta un resultado vacío como ausencia global.
  const complete = user.role === 'admin';
  const resolvedTenant = complete && active === 1 ? activePage.items[0]?.tenant_id || null : null;
  const tenantPass = resolvedTenant === EXPECTED_TENANT;
  const dictamen = active > 1 ? 'MULTIPLE_MEMBERSHIPS'
    : !complete || active === 0 ? 'IDENTITY_PASS'
    : tenantPass ? 'MEMBERSHIP_PASS' : 'TENANT_MISMATCH';
  const membershipState = !complete ? 'LECTURA_LIMITADA_POR_RLS'
    : total === 0 ? 'MEMBERSHIP_NOT_FOUND'
    : active === 0 ? 'MEMBERSHIP_INACTIVE'
    : active > 1 ? 'MULTIPLE_MEMBERSHIPS'
    : tenantPass ? 'MEMBERSHIP_PASS' : 'TENANT_MISMATCH';
  return { total, active, page, complete, resolvedTenant, tenantPass, dictamen, membershipState };
}

export async function readSessionIdentity() {
  const user = await base44.auth.me();
  if (!user?.id || !user?.email) throw new Error('SESSION_REQUIRED');
  return { id: user.id, email: user.email, role: user.role };
}

export async function assertSameSession(identity) {
  const current = await readSessionIdentity();
  if (current.id !== identity.id || current.email !== identity.email || current.role !== identity.role) {
    throw new Error('SESSION_CHANGED');
  }
}