import React, { useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { CheckCircle2, Loader2, ShieldCheck, UserRound } from "lucide-react";

const CONSENT_TEXT = "Autorizo de manera previa, expresa e informada a Centro Estético Karo Cruz para recolectar, almacenar y utilizar mis datos personales con la finalidad de gestionar mi solicitud, contactarme y dar seguimiento comercial a los servicios de mi interés. Conozco que puedo consultar la política de tratamiento de datos y ejercer mis derechos a través de los canales allí indicados.";

export default function RegistroLead() {
  const token = useMemo(() => new URLSearchParams(window.location.search).get("token") || "", []);
  const [form, setForm] = useState({ document_type: "CC", document_number: "", first_name: "", last_name: "", phone: "", email: "", consent: false });
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  const change = (field, value) => setForm((prev) => ({ ...prev, [field]: value }));
  const submit = async (event) => {
    event.preventDefault();
    if (loading || !token) return;
    setLoading(true);
    setError("");
    try {
      const response = await base44.functions.invoke("gestionarCapturaLead", { action: "enviar", token, ...form });
      const data = response?.data ?? response;
      if (!data?.success) throw new Error(data?.error || "No fue posible registrar tus datos.");
      setResult(data);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "No fue posible registrar tus datos. Inténtalo nuevamente.");
    } finally {
      setLoading(false);
    }
  };

  const inputClass = "w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-rose-300 focus:ring-4 focus:ring-rose-100";
  const labelClass = "mb-1.5 block text-sm font-medium text-slate-700";

  if (!token) return <main className="flex min-h-screen items-center justify-center bg-slate-50 p-5"><section className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-sm"><h1 className="text-xl font-semibold text-slate-900">Enlace no válido</h1><p className="mt-2 text-sm text-slate-500">Solicita al asesor de CEKC un nuevo enlace de registro.</p></section></main>;
  if (result?.success) return <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-rose-50 via-white to-pink-50 p-5"><section className="w-full max-w-md rounded-3xl border border-rose-100 bg-white p-8 text-center shadow-xl shadow-rose-100/50"><div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"><CheckCircle2 className="h-8 w-8" /></div><h1 className="mt-5 text-2xl font-semibold text-slate-900">¡Registro completado!</h1><p className="mt-2 text-sm leading-6 text-slate-600">{result.message || "Tus datos fueron registrados correctamente."}</p><p className="mt-5 text-xs text-slate-400">Ya puedes regresar a la conversación con nuestro equipo.</p></section></main>;

  return (
    <main className="min-h-screen bg-gradient-to-br from-rose-50 via-white to-pink-50 px-4 py-8 sm:py-12">
      <section className="mx-auto w-full max-w-xl overflow-hidden rounded-3xl border border-rose-100 bg-white shadow-xl shadow-rose-100/50">
        <header className="bg-gradient-to-r from-rose-700 to-pink-600 px-6 py-7 text-white sm:px-8">
          <div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15"><UserRound className="h-6 w-6" /></div><div><p className="text-xs font-medium uppercase tracking-[0.18em] text-white/75">Centro Estético</p><h1 className="text-xl font-semibold">Karo Cruz</h1></div></div>
          <h2 className="mt-6 text-2xl font-semibold">Completa tu registro</h2>
          <p className="mt-2 max-w-md text-sm leading-6 text-white/85">Comparte tus datos para que nuestro equipo pueda continuar atendiéndote.</p>
        </header>
        <form onSubmit={submit} className="space-y-5 p-6 sm:p-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><label className={labelClass} htmlFor="document_type">Tipo de documento *</label><select id="document_type" className={inputClass} value={form.document_type} onChange={(e) => change("document_type", e.target.value)} required><option value="CC">Cédula de ciudadanía (CC)</option><option value="CE">Cédula de extranjería (CE)</option><option value="TI">Tarjeta de identidad (TI)</option><option value="PA">Pasaporte (PA)</option><option value="RC">Registro civil (RC)</option></select></div>
            <div className="sm:col-span-2"><label className={labelClass} htmlFor="document_number">Número de identificación *</label><input id="document_number" className={inputClass} value={form.document_number} onChange={(e) => change("document_number", e.target.value)} autoComplete="off" maxLength={30} required placeholder="Número de documento" /></div>
            <div><label className={labelClass} htmlFor="first_name">Nombres *</label><input id="first_name" className={inputClass} value={form.first_name} onChange={(e) => change("first_name", e.target.value)} autoComplete="given-name" maxLength={100} required placeholder="Nombres" /></div>
            <div><label className={labelClass} htmlFor="last_name">Apellidos *</label><input id="last_name" className={inputClass} value={form.last_name} onChange={(e) => change("last_name", e.target.value)} autoComplete="family-name" maxLength={100} required placeholder="Apellidos" /></div>
            <div><label className={labelClass} htmlFor="phone">Celular *</label><input id="phone" type="tel" className={inputClass} value={form.phone} onChange={(e) => change("phone", e.target.value)} autoComplete="tel" maxLength={30} required placeholder="+57 300 000 0000" /></div>
            <div><label className={labelClass} htmlFor="email">Correo electrónico *</label><input id="email" type="email" className={inputClass} value={form.email} onChange={(e) => change("email", e.target.value)} autoComplete="email" maxLength={180} required placeholder="correo@ejemplo.com" /></div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-800"><ShieldCheck className="h-4 w-4 text-rose-600" /> Autorización de tratamiento de datos</div>
            <p className="mt-2 text-xs leading-5 text-slate-600">{CONSENT_TEXT}</p>
            <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm text-slate-700"><input type="checkbox" checked={form.consent} onChange={(e) => change("consent", e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-rose-600" required /><span>He leído y autorizo el tratamiento de mis datos personales. *</span></label>
          </div>
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}
          <button type="submit" disabled={loading || !form.consent} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-rose-700 to-pink-600 px-5 py-3.5 text-sm font-semibold text-white shadow-lg shadow-rose-200 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60">{loading ? <><Loader2 className="h-4 w-4 animate-spin" /> Enviando...</> : "Enviar mis datos"}</button>
          <p className="text-center text-[11px] leading-5 text-slate-400">Tus datos se utilizarán únicamente para gestionar tu solicitud y la atención comercial relacionada.</p>
        </form>
      </section>
    </main>
  );
}
