import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Heart, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function PortalInvitacion() {
  const urlParams = new URLSearchParams(window.location.search);
  const token = urlParams.get("token");

  const [step, setStep] = useState("validating"); // validating | ready | error
  const [error, setError] = useState("");
  const [accesoData, setAccesoData] = useState(null);

  useEffect(() => {
    if (!token) {
      setError("No se encontró un token de invitación en el enlace.");
      setStep("error");
      return;
    }
    validateToken();
  }, []);

  const validateToken = async () => {
    try {
      const res = await base44.functions.invoke("validarTokenInvitacion", { token });
      setAccesoData(res.data);
      // Marcar acceso como activo
      await base44.functions.invoke("activarAccesoPortal", {
        accesoId: res.data.accesoId,
        token,
        password: null,
      });
      setStep("ready");
      // Redirigir automáticamente al login de Base44 después de 3 segundos
      setTimeout(() => {
        base44.auth.redirectToLogin("/portal");
      }, 3000);
    } catch (err) {
      setError(err?.response?.data?.error || "El enlace es inválido o ha expirado.");
      setStep("error");
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-50 via-white to-teal-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-200 to-teal-200 flex items-center justify-center mx-auto shadow-lg mb-3">
            <Heart className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">Smart Clinic</h1>
          <p className="text-slate-500 text-sm">Portal de Pacientes</p>
        </div>

        <div className="bg-white rounded-3xl shadow-xl border border-slate-100 p-8">

          {/* Validando */}
          {step === "validating" && (
            <div className="text-center py-8">
              <Loader2 className="w-10 h-10 animate-spin text-teal-500 mx-auto mb-4" />
              <p className="text-slate-600 font-medium">Verificando tu invitación...</p>
            </div>
          )}

          {/* Error */}
          {step === "error" && (
            <div className="text-center py-6">
              <div className="w-16 h-16 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-8 h-8 text-red-500" />
              </div>
              <h2 className="text-lg font-bold text-slate-800 mb-2">Enlace inválido</h2>
              <p className="text-slate-500 text-sm">{error}</p>
              <p className="text-slate-400 text-xs mt-3">Solicita a tu clínica un nuevo enlace de invitación.</p>
            </div>
          )}

          {/* Listo para ingresar */}
          {step === "ready" && (
            <div className="py-2 text-center">
              <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8 text-green-500" />
              </div>
              <h2 className="text-xl font-bold text-slate-800 mb-2">
                ¡Bienvenida, {accesoData?.patient_nombre?.split(" ")[0]}! 🌸
              </h2>
              <p className="text-slate-500 text-sm mb-6">
                Tu acceso fue activado. En unos segundos te llevaremos a crear tu contraseña...
              </p>

              <div className="flex items-center justify-center gap-2 mb-6">
                <Loader2 className="w-4 h-4 animate-spin text-teal-500" />
                <span className="text-sm text-teal-600 font-medium">Redirigiendo al inicio de sesión...</span>
              </div>

              <div className="bg-teal-50 rounded-xl p-4 border border-teal-100 text-left mb-6">
                <p className="text-xs text-teal-700 font-semibold mb-1">💡 ¿Cómo crear tu contraseña?</p>
                <p className="text-xs text-teal-600">
                  En la pantalla de inicio de sesión, ingresa tu correo <strong>{accesoData?.patient_email}</strong> y sigue el proceso para establecer tu contraseña. También revisa tu bandeja de entrada por un email de activación.
                </p>
              </div>

              <Button
                onClick={() => base44.auth.redirectToLogin("/portal")}
                className="w-full bg-teal-500 hover:bg-teal-600 text-white rounded-xl h-11 text-base"
              >
                Ir ahora → Crear mi contraseña
              </Button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}