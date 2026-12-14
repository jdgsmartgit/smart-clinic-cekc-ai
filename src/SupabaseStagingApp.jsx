import React, { useState } from "react";
import { SupabaseAuthProvider, useSupabaseAuth } from "@/lib/SupabaseAuthContext";

function StagingAuthPanel() {
  const {
    client,
    configured,
    session,
    user,
    identityContext,
    isLoading,
    isLoadingIdentity,
    error: providerError,
    identityError,
    signInWithPassword,
    signOut,
  } = useSupabaseAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [formError, setFormError] = useState("");

  const handleSignIn = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setFormError("");
    try {
      await signInWithPassword({ email, password });
      setPassword("");
      setMessage("Autenticación completada. Resolviendo el contexto de identidad…");
    } catch (err) {
      setFormError(err?.message || "No fue posible iniciar sesión.");
    } finally {
      setBusy(false);
    }
  };

  const handleSetPassword = async (event) => {
    event.preventDefault();
    if (!client || newPassword.length < 10) {
      setFormError("La contraseña debe tener al menos 10 caracteres.");
      return;
    }
    setBusy(true);
    setFormError("");
    setMessage("");
    try {
      const { error: updateError } = await client.auth.updateUser({ password: newPassword });
      if (updateError) throw updateError;
      setNewPassword("");
      setMessage("Contraseña actualizada correctamente.");
    } catch (err) {
      setFormError(err?.message || "No fue posible actualizar la contraseña.");
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async () => {
    if (!client || !email.trim()) {
      setFormError("Escribe primero el correo de la cuenta.");
      return;
    }
    setBusy(true);
    setFormError("");
    setMessage("");
    try {
      const { error: resetError } = await client.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      if (resetError) throw resetError;
      setMessage("Si el correo está registrado y la recuperación está habilitada, recibirás instrucciones.");
    } catch (err) {
      setFormError(err?.message || "No fue posible solicitar la recuperación.");
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) {
    return <main className="min-h-screen grid place-items-center bg-slate-50 text-slate-700">Inicializando sesión de Supabase…</main>;
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900">
      <section className="mx-auto w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-7">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-teal-700">Smart Clinik · Migración</p>
          <h1 className="mt-2 text-2xl font-semibold">Acceso de staging</h1>
          <p className="mt-2 text-sm text-slate-600">Entorno aislado de validación de Supabase Auth e identidad. No utiliza el proveedor de autenticación de Base44.</p>
        </div>

        {!configured && (
          <div role="alert" className="mb-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            Supabase no está configurado. Verifica VITE_SUPABASE_URL y VITE_SUPABASE_PUBLISHABLE_KEY en Vercel.
          </div>
        )}

        {!session ? (
          <form onSubmit={handleSignIn} className="space-y-4">
            <label className="block text-sm font-medium">
              Correo electrónico
              <input
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
                placeholder="usuario@empresa.com"
              />
            </label>
            <label className="block text-sm font-medium">
              Contraseña
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
              />
            </label>
            <button disabled={!configured || busy} className="w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? "Validando…" : "Iniciar sesión"}
            </button>
            <button type="button" disabled={!configured || busy} onClick={handleResetPassword} className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 disabled:opacity-50">
              Solicitar recuperación de contraseña
            </button>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <p className="text-sm font-semibold text-emerald-900">Sesión Supabase autenticada</p>
              <p className="mt-1 break-all text-sm text-emerald-800">{user?.email}</p>
            </div>

            <div className="rounded-lg border border-slate-200 p-4">
              <h2 className="font-semibold">Resolución de identidad</h2>
              {isLoadingIdentity ? (
                <p className="mt-2 text-sm text-slate-600">Consultando resolver_contexto_identidad…</p>
              ) : identityError ? (
                <div role="alert" className="mt-2 text-sm text-red-700">
                  <p className="font-semibold">No se pudo resolver el contexto.</p>
                  <p className="mt-1">{identityError.message}</p>
                </div>
              ) : identityContext ? (
                <>
                  <p className="mt-2 text-sm text-emerald-700">RPC ejecutada correctamente. No se seleccionó automáticamente ninguna membresía ni sede.</p>
                  <pre className="mt-3 max-h-96 overflow-auto rounded-lg bg-slate-950 p-3 text-xs text-slate-100">{JSON.stringify(identityContext, null, 2)}</pre>
                </>
              ) : (
                <p className="mt-2 text-sm text-slate-600">La sesión está activa; esperando el resultado de identidad.</p>
              )}
            </div>

            <button onClick={() => signOut()} className="w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700">
              Cerrar sesión
            </button>
          </div>
        )}

        {(formError || providerError || message) && (
          <div className={`mt-5 rounded-lg border p-3 text-sm ${formError || providerError ? "border-red-200 bg-red-50 text-red-800" : "border-blue-200 bg-blue-50 text-blue-800"}`} role="status">
            {formError || providerError?.message || message}
          </div>
        )}

        <p className="mt-7 border-t border-slate-100 pt-4 text-xs text-slate-500">
          Staging aislado · Base44 Auth no se inicializa en esta vista · No se exponen claves privilegiadas.
        </p>
      </section>
    </main>
  );
}

export default function SupabaseStagingApp() {
  return (
    <SupabaseAuthProvider>
      <StagingAuthPanel />
    </SupabaseAuthProvider>
  );
}
