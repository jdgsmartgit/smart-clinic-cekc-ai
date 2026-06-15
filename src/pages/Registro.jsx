import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, CheckCircle, AlertCircle } from "lucide-react";

const initialForm = {
  nombre_completo: "",
  email: "",
  whatsapp: "",
  nombre_negocio: "",
};

export default function Registro() {
  const navigate = useNavigate();
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(false);
  const [exito, setExito] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    setForm(p => ({ ...p, [e.target.name]: e.target.value }));
    setError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!form.nombre_completo || !form.email || !form.nombre_negocio) {
      setError("Por favor completa todos los campos obligatorios.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(form.email)) {
      setError("Ingresa un correo electrónico válido.");
      return;
    }

    setLoading(true);
    try {
      const response = await base44.functions.invoke("registrarNuevoInquilino", {
        nombre_completo: form.nombre_completo,
        email: form.email.toLowerCase().trim(),
        whatsapp: form.whatsapp,
        nombre_negocio: form.nombre_negocio.trim(),
      });

      if (response.data?.success) {
        setExito(true);
      } else {
        setError(response.data?.error || "Ocurrió un error al registrarse. Intenta de nuevo.");
      }
    } catch (err) {
      setError(err?.response?.data?.error || "Error de conexión. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  if (exito) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-teal-50 to-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl shadow-xl p-10 max-w-md w-full text-center space-y-4">
          <div className="w-16 h-16 bg-teal-100 rounded-full flex items-center justify-center mx-auto">
            <CheckCircle className="w-8 h-8 text-teal-600" />
          </div>
          <h2 className="text-2xl font-bold text-slate-800">¡Registro exitoso!</h2>
          <p className="text-slate-500 text-sm leading-relaxed">
            Hemos enviado un correo a <strong>{form.email}</strong> para activar tu cuenta.<br />
            Tu trial gratuito de <strong>30 días</strong> ya está activo.
          </p>
          <p className="text-xs text-slate-400">
            Revisa tu bandeja de entrada (y carpeta de spam).
          </p>
          <Button onClick={() => base44.auth.redirectToLogin(window.location.origin + '/')} variant="outline" className="rounded-xl w-full mt-2">
            Iniciar sesión
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 to-slate-100 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-xl p-8 max-w-md w-full space-y-6">
        {/* Header */}
        <div className="text-center space-y-1">
          <div className="w-12 h-12 bg-gradient-to-br from-teal-400 to-teal-600 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <span className="text-white font-bold text-lg">SC</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-800">Crea tu cuenta</h1>
          <p className="text-slate-500 text-sm">30 días gratis · Sin tarjeta de crédito</p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label className="text-xs font-medium text-slate-600">Nombre completo *</Label>
            <Input
              name="nombre_completo"
              value={form.nombre_completo}
              onChange={handleChange}
              placeholder="Ej: María Fernández"
              className="mt-1.5 rounded-xl h-10"
              autoComplete="name"
            />
          </div>

          <div>
            <Label className="text-xs font-medium text-slate-600">Correo electrónico *</Label>
            <Input
              name="email"
              type="email"
              value={form.email}
              onChange={handleChange}
              placeholder="tu@correo.com"
              className="mt-1.5 rounded-xl h-10"
              autoComplete="email"
            />
          </div>

          <div>
            <Label className="text-xs font-medium text-slate-600">WhatsApp</Label>
            <Input
              name="whatsapp"
              value={form.whatsapp}
              onChange={handleChange}
              placeholder="+57 300 000 0000"
              className="mt-1.5 rounded-xl h-10"
              autoComplete="tel"
            />
          </div>

          <div>
            <Label className="text-xs font-medium text-slate-600">Nombre de tu negocio *</Label>
            <Input
              name="nombre_negocio"
              value={form.nombre_negocio}
              onChange={handleChange}
              placeholder="Ej: Clínica Vida Sana"
              className="mt-1.5 rounded-xl h-10"
            />
            <p className="text-xs text-slate-400 mt-1">Puedes cambiarlo después desde configuración.</p>
          </div>

          {error && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl p-3">
              <AlertCircle className="w-4 h-4 text-red-500 mt-0.5 shrink-0" />
              <p className="text-sm text-red-600">{error}</p>
            </div>
          )}

          <Button
            type="submit"
            disabled={loading}
            className="w-full h-11 bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl font-medium"
          >
            {loading ? <><Loader2 className="w-4 h-4 animate-spin mr-2" />Creando tu cuenta...</> : "Crear cuenta gratis"}
          </Button>
        </form>

        <p className="text-center text-xs text-slate-400">
          ¿Ya tienes cuenta?{" "}
          <button
            onClick={() => base44.auth.redirectToLogin(window.location.origin + '/')}
            className="text-teal-600 hover:underline font-medium"
          >
            Inicia sesión
          </button>
        </p>

        <p className="text-center text-xs text-slate-300 leading-relaxed">
          Al registrarte aceptas nuestros términos de servicio y política de privacidad.
        </p>
      </div>
    </div>
  );
}