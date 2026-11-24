import { base44 } from '@/api/base44Client';

export const EXPECTED_EMAIL = 'johndiazg07@outlook.com';
export const EXPECTED_TENANT = '69cfb3cd04d115e0f255f6a2';
export const DIAGNOSTIC_PATH = '/DiagnosticoIdentidad';
export const identityMatches = (user) => String(user?.email || '').trim().toLowerCase() === EXPECTED_EMAIL;

export function ownMembershipQuery(user) {
  if (!user?.id || !user?.email) throw new Error('SESSION_REQUIRED');
  // Mismos criterios que automatizacionBandeja (user_id y correo de la sesión),
  // incluyendo el correo normalizado que usa el acceso real. Nunca otro tenant.
  const correos = [...new Set([user.email, String(user.email).trim().toLowerCase()])];
  return { $or: [{ user_id: user.id }, ...correos.map((email) => ({ email }))] };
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
  // Con una única membresía activa visible su tenant es verificable aunque la lectura
  // por correo sin user_id quede oculta; solo la multiplicidad puede quedar incompleta.
  const resolvedTenant = active === 1 ? activePage.items[0]?.tenant_id || null : null;
  const tenantPass = Boolean(resolvedTenant) && resolvedTenant === EXPECTED_TENANT;
  const dictamen = active > 1 ? 'MULTIPLE_MEMBERSHIPS'
    : active === 1 ? (tenantPass ? 'MEMBERSHIP_PASS' : 'TENANT_MISMATCH')
    : 'IDENTITY_PASS';
  const membershipState = active > 1 ? 'MULTIPLE_MEMBERSHIPS'
    : active === 1 ? (tenantPass ? 'MEMBERSHIP_PASS' : 'TENANT_MISMATCH')
    : total === 0 ? 'MEMBERSHIP_NOT_FOUND'
    : 'MEMBERSHIP_INACTIVE';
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