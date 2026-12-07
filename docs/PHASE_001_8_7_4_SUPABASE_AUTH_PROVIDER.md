# FASE 001.8.7.4 — Proveedor Supabase Auth en paralelo

## Estado
**SDK instalado y lockfile validado; proveedor paralelo implementado y montado detrás de feature flag.** Base44 sigue siendo el proveedor de identidad activo.

## Dependencias
- `@supabase/supabase-js` añadido como dependencia directa con rango `^2`.
- Se declaró `engines.node >=22`: Supabase retiró soporte de Node 20 para sus SDK JavaScript desde el 30 de junio de 2026; el runner usado para validar dependencias opera con Node 24.
- `package-lock.json` actualizado con lockfile v3; resolución fijada en `2.120.0`.
- Dependencias transitivas de Supabase incluidas: Auth, Functions, PostgREST, Realtime, Storage, Phoenix, Iceberg y tslib.
- Validación de integridad: `npm ci --ignore-scripts --no-audit --no-fund --prefer-offline` PASS en directorio temporal aislado usando copias exactas de `package.json` y `package-lock.json` del repositorio. Se instalaron 653 paquetes; el lockfile JSON contiene 700 entradas.
- El sandbox temporal se usó solo como runner; no se modificó el código de la app Integration Lab.

## Archivos
- `src/lib/SupabaseAuthContext.jsx`: proveedor y hook paralelo.
- `src/lib/supabaseClient.js`: factory del cliente browser.
- `src/api/supabaseIdentityClient.js`: RPC de contexto invocada con access token Supabase.
- `.env.example`: variables públicas de configuración y feature flag.
- `src/App.jsx`: monta el proveedor paralelo por encima del router.

## Comportamiento
- Feature flag: `VITE_SUPABASE_AUTH_PARALLEL_ENABLED`; desactivado por defecto (`false` en `.env.example`).
- Restauración de sesión mediante `auth.getSession()`.
- Renovación automática, persistencia y PKCE gestionados por el SDK oficial.
- Login de prueba mediante `signInWithPassword`.
- Refresh manual disponible mediante `refreshSession`.
- Logout local de la sesión Supabase mediante `signOut({ scope: "local" })`.
- Recuperación de contexto mediante `resolver_contexto_identidad()`.
- Expone todas las membresías activas; no selecciona tenant, empresa ni sede automáticamente.
- Un error al resolver membresías no elimina la sesión Auth; el contexto operativo permanece sin resolver.
- No se acepta token Base44 como JWT Supabase.
- No se utiliza service_role en frontend.
- Se evitó ejecutar dos llamadas simultáneas a la RPC de identidad al procesar eventos de login/refresh.

## Integración deliberadamente no activada
- El proveedor está montado, pero permanece inerte mientras el feature flag sea `false`.
- No se cambió `AuthContext`, `TenantContext`, `PermisosContext`, LoginRedirect ni las rutas.
- No existe UI de login Supabase ni selector explícito de membresía/sede.
- No hay usuarios Auth, membresías ni sedes asignadas de prueba en el proyecto Supabase.
- El flag no se habilitó en ningún entorno.

## Configuración y pruebas pendientes
1. Configurar `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` en entorno de integración. Se verificó que el proyecto ya dispone de una publishable key activa; no se incluyó su valor en GitHub.
2. Configurar proveedor Auth y redirect URLs en Supabase.
3. Crear usuarios de prueba mediante el flujo administrativo aprobado.
4. Crear y asignar membresías, roles y sedes de prueba.
5. Habilitar el flag únicamente en integración y probar restauración, refresh, login, logout y contexto.
6. Implementar selector explícito de membership y sede.
7. Ejecutar build, lint y typecheck del repositorio completo.
8. Solo después conectar TenantContext y PermisosContext a Supabase.

## Evidencia de verificación
- Esbuild parse PASS para `SupabaseAuthContext.jsx`, `supabaseClient.js` y `App.jsx`.
- `npm ci` PASS contra copias exactas del manifiesto y lockfile.
- Build, lint, typecheck y E2E autenticado del repositorio completo aún no ejecutados.
- No se crearon usuarios, memberships ni datos productivos.
