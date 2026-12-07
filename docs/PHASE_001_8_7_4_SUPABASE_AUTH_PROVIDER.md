# FASE 001.8.7.4 — Proveedor Supabase Auth en paralelo

## Estado
**SDK instalado en el manifiesto y lockfile; proveedor paralelo implementado detrás de feature flag.** Base44 sigue siendo el proveedor de identidad activo. No se modificaron las rutas ni se reemplazó `AuthContext`.

## Dependencias
- `@supabase/supabase-js` añadido como dependencia directa con rango `^2`.
- `package-lock.json` actualizado con lockfile v3; resolución actual fijada en `2.120.0`.
- Dependencias de Supabase incluidas en el lockfile: Auth, Functions, PostgREST, Realtime, Storage, Phoenix, Iceberg y tslib.
- El lockfile existente se conservó y se incorporaron las entradas del SDK; falta validar `npm ci` en el pipeline del repositorio.

## Archivos
- `src/lib/SupabaseAuthContext.jsx`: proveedor y hook paralelo.
- `src/lib/supabaseClient.js`: factory del cliente browser.
- `src/api/supabaseIdentityClient.js`: RPC de contexto ya existente, invocada con el access token de Supabase.
- `.env.example`: variables públicas de configuración y feature flag.

## Comportamiento
- Feature flag: `VITE_SUPABASE_AUTH_PARALLEL_ENABLED`, desactivado por defecto.
- Sesión: restauración mediante `auth.getSession()`.
- Renovación automática y persistencia gestionadas por el SDK oficial.
- Login de prueba mediante `signInWithPassword`.
- Logout local de la sesión Supabase mediante `signOut({ scope: "local" })`.
- Recuperación de contexto mediante `resolver_contexto_identidad()`.
- El proveedor expone todas las membresías; no selecciona tenant, empresa ni sede automáticamente.
- Un error al resolver membresías no elimina ni convierte la sesión Auth; el contexto operativo queda sin resolver y debe bloquearse en la futura integración.
- No se utiliza ni se acepta token Base44 como JWT Supabase.
- No se usa service_role en frontend.

## Integración deliberadamente no activada
- El proveedor está creado y se puede montar en paralelo, pero aún no se monta desde `App.jsx`.
- No se cambió `AuthContext`, `TenantContext`, `PermisosContext`, LoginRedirect ni rutas.
- No existe UI de login Supabase ni selector de membresía/sede.
- No hay usuarios Auth, membresías ni sedes asignadas de prueba en el proyecto Supabase.
- No se ha habilitado el feature flag en ningún entorno.

## Configuración pendiente
1. Configurar `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY` en el entorno de pruebas.
2. Configurar proveedor Auth, redirect URLs y política de contraseñas en Supabase.
3. Crear usuarios de prueba mediante el flujo administrativo aprobado.
4. Crear y asignar membresías/roles/sedes con datos de prueba.
5. Montar el proveedor bajo feature flag en el entorno de integración y probar restauración, refresh, login, logout y contexto.
6. Implementar selector explícito de membership y sede.
7. Validar `npm ci`, build, lint y typecheck desde el repositorio.
8. Solo después conectar TenantContext y PermisosContext a Supabase.

## Riesgo / limitación de verificación
La generación del lockfile se hizo sobre el lockfile actual, incorporando las dependencias transitivas de `@supabase/supabase-js@2.120.0`. Aún no se ha ejecutado `npm ci` contra el repositorio completo ni build/lint/typecheck, por lo que no se declara validación de compilación.
