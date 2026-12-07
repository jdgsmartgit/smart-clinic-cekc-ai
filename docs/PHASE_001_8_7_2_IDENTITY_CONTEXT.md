# FASE 001.8.7.2 — Resolver de identidad y membresías

## Estado
**RPC de contexto y adaptador frontend inicial creados.** No se habilitó Supabase Auth como login de la aplicación; Base44 sigue siendo la identidad activa hasta preparar usuarios y configuración Auth.

## Migración 023
- Versión Supabase: `20261207222805`
- Nombre: `023_authenticated_membership_context`
- RPC: `public.resolver_contexto_identidad()`
- Requiere `auth.uid()`; rechaza llamadas sin identidad.
- Solo `authenticated` tiene EXECUTE. `anon` y `service_role` no pueden ejecutarla.
- Devuelve todas las membresías activas del usuario, tenant, empresa, asignaciones explícitas de sedes, roles y permisos.
- No recibe tenant/empresa/sede desde el navegador.
- No elige la primera membresía ni la primera sede.
- Incluye `is_platform_admin` mediante `private.is_platform_admin()`.

## Adaptador frontend
- `src/api/supabaseIdentityClient.js`
- `resolverContextoIdentidad({ accessToken })` invoca la RPC con JWT Supabase Auth.
- `validarSeleccionContexto(...)` valida la selección explícita para UX y exige membership y sede.
- La validación del adaptador no es una frontera de seguridad: las RPC operativas vuelven a validar el alcance en servidor.
- No convierte ni acepta tokens Base44 como JWT Supabase.

## Decisiones de seguridad
- Se mantienen separados los proveedores de identidad durante la transición.
- No se cambia `AuthContext`, `TenantContext`, login ni rutas de aplicación.
- No se habilita acceso por `user_metadata`, `rol_legacy` ni `assigned_roles`.
- El frontend solo podrá consumir la lista de membresías del usuario autenticado; cualquier operación protegida valida el scope con `auth.uid()` en base de datos.

## Pendientes antes del cambio de login
1. Definir el flujo de alta/invitación y vinculación de usuarios Base44 existentes con UUID de Supabase Auth.
2. Configurar proveedor de acceso y URLs de redirección en Supabase Auth.
3. Crear usuarios de prueba y membresías mediante el proceso administrativo seguro.
4. Probar usuarios con cero, una y múltiples membresías; múltiples sedes y permisos diferenciados.
5. Implementar selector explícito de tenant/empresa/sede, sin fallback a primera opción.
6. Añadir Supabase Auth SDK como dependencia directa y generar/actualizar `package-lock.json` desde entorno de build.
7. Implementar proveedor Auth paralelo bajo feature flag; no reemplazar Base44 hasta pasar pruebas.
8. Probar renovación de sesión, cierre de sesión, expiración y revocación.

## Advertencia
El proyecto Supabase aún no tiene usuarios Auth ni membresías reales. No se puede validar la RPC con un JWT real ni ejecutar el flujo completo de selección en este momento.
