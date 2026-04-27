import { useState, useEffect } from "react";
import { base44 } from "@/api/base44Client";
import { Heart, Loader2, CheckCircle2, AlertCircle, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function PortalInvitacion() {
  const urlParams = new URLSearchParams(window.location.search);
  const token = urlParams.get("token");

  const [step, setStep] = useState("validating"); // validating | form | success | error
  const [error, setError] = useState("");
  const [accesoData, setAccesoData] = useState(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);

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
      setStep("form");
    } catch (err) {
      setError(err?.response?.data?.error || "El enlace es inválido o ha expirado.");
      setStep("error");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      // Guardar la contraseña e invalidar el token
      await base44.functions.invoke("activarAccesoPortal", {
        accesoId: accesoData.accesoId,
        token,
        password,
      });
      setStep("success");
    } catch (err) {
      setError(err?.response?.data?.error || "Ocurrió un error al activar tu cuenta.");
    } finally {
      setLoading(false);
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

          {/* Formulario de activación */}
          {step === "form" && (
            <>
              <div className="mb-6">
                <h2 className="text-xl font-bold text-slate-800">¡Bienvenida, {accesoData?.patient_nombre}!</h2>
                <p className="text-slate-500 text-sm mt-1">
                  Crea tu contraseña para activar tu acceso al portal.
                </p>
              </div>

              <div className="bg-teal-50 rounded-xl p-3 mb-5 border border-teal-100">
                <p className="text-xs text-teal-700">
                  <span className="font-semibold">Correo de acceso:</span> {accesoData?.patient_email}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1.5 block">Nueva contraseña</label>
                  <div className="relative">
                    <Input
                      type={showPass ? "text" : "password"}
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="rounded-xl pr-10"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass(s => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                    >
                      {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium text-slate-700 mb-1.5 block">Confirmar contraseña</label>
                  <Input
                    type="password"
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    placeholder="Repite tu contraseña"
                    className="rounded-xl"
                    required
                  />
                </div>

                {error && (
                  <p className="text-sm text-red-500 bg-red-50 rounded-xl px-3 py-2">{error}</p>
                )}

                <Button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-teal-500 hover:bg-teal-600 text-white rounded-xl h-11"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Activar mi cuenta
                </Button>
              </form>
            </>
          )}

          {/* Éxito */}
          {step === "success" && (
            <div className="text-center py-6">
              <div className="w-16 h-16 rounded-full bg-green-50 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8 text-green-500" />
              </div>
              <h2 className="text-lg font-bold text-slate-800 mb-2">¡Contraseña guardada!</h2>
              <p className="text-slate-500 text-sm">
                Tu acceso ha sido configurado. Ingresa con tu correo y la contraseña que acabas de crear.
              </p>
              <div className="mt-4 bg-teal-50 rounded-xl p-3 border border-teal-100 text-left">
                <p className="text-xs text-teal-700 font-semibold mb-1">📧 Tu correo de acceso:</p>
                <p className="text-sm text-teal-800 font-mono">{accesoData?.patient_email}</p>
              </div>
              <Button
                onClick={() => base44.auth.redirectToLogin("/portal")}
                className="mt-5 w-full bg-teal-500 hover:bg-teal-600 text-white rounded-xl h-11"
              >
                Iniciar sesión en el Portal
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}