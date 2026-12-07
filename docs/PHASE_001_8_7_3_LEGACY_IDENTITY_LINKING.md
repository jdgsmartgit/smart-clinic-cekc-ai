# FASE 001.8.7.3 — Registro de vinculación de identidades legacy

## Estado
**Migración 024 aplicada.** Se creó la estructura de correspondencia entre identidades Base44 y Supabase Auth, pero no se vinculó ningún usuario.

## Modelo
- Tabla `legacy_identity_links`: sistema de origen, ID legacy, UUID Auth, método de verificación, fecha de verificación, actor y revocación.
- Tabla `legacy_identity_link_events`: historial append-only de creación y revocación de vínculos.
- Un solo vínculo activo por ID legacy y por UUID Auth dentro del sistema de origen.
- Un vínculo revocado conserva su historial y permite una nueva vinculación controlada.
- No se almacena correo electrónico como clave de correspondencia.
- No se permite acceso directo desde `anon` o `authenticated`; el flujo administrativo futuro debe usar backend privilegiado y registrar actor/motivo.
- La eliminación de usuarios Auth queda restringida mientras existan vínculos.

## Política de vinculación
**No vincular cuentas únicamente por coincidencia de correo.** La futura operación deberá exigir autenticación verificada de la cuenta Supabase y confirmación del ID legacy por un proceso administrativo controlado. Los usuarios no podrán autoasignarse un ID legacy.

## Verificación
- Migración Supabase: `20261207222844_024_legacy_identity_link_registry`.
- RLS habilitado en ambas tablas.
- Grants directos revocados a `public`, `anon` y `authenticated`.
- Solo backend `service_role` tiene permisos de tabla.
- No se insertaron vínculos ni eventos; el proyecto continúa sin usuarios Auth.

## Pendiente
Implementar el flujo administrativo seguro para crear y revocar vínculos, con autorización explícita, evidencia de verificación y auditoría. No habilitar sincronización de usuarios hasta completar ese flujo.
