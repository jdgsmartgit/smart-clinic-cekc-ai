import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Heart, Building2, MapPin, CheckCircle, ArrowRight, ArrowLeft, Sparkles } from "lucide-react";
import { useTenant } from "@/lib/TenantContext";

const STEPS = [
  { id: 1, title: "Tu Empresa", icon: Building2, desc: "Datos de la empresa o razón social" },
  { id: 2, title: "Primera Sede", icon: MapPin, desc: "Configura tu primera sede o sucursal" },
  { id: 3, title: "¡Todo listo!", icon: CheckCircle, desc: "Tu espacio de trabajo está configurado" },
];

export default function Onboarding() {
  const navigate = useNavigate();
  const { tenant, setContexto } = useTenant();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);

  const [clinica, setClinica] = useState({ nombre_clinica: "", plan: "Básico" });
  const [empresa, setEmpresa] = useState({ nombre: "", nit: "", ciudad: "", telefono: "", email: "" });
  const [sede, setSede] = useState({ nombre: "", ciudad: "", direccion: "", telefono: "" });
  const [created, setCreated] = useState({ empresa: null, sede: null });

  const handleCrearEmpresa = async () => {
    if (!clinica.nombre_clinica.trim()) { toast.error("El nombre de la clínica es obligatorio"); return; }
    if (!empresa.nombre.trim()) { toast.error("El nombre de la empresa es obligatorio"); return; }
    setSaving(true);
    try {
      const user = await base44.auth.me();

      // 1. Crear Tenant
      const nuevoTenant = await base44.entities.Tenant.create({
        nombre_clinica: clinica.nombre_clinica,
        plan: clinica.plan,
        ciudad: empresa.ciudad,
        telefono: empresa.telefono,
        email_contacto: empresa.email,
        estado: "Activo",
      });

      // 2. Crear Empresa vinculada al Tenant
      const nuevaEmpresa = await base44.entities.Empresa.create({
        ...empresa,
        tenant_id: nuevoTenant.id,
        estado: "Activa",
      });

      // 3. Vincular UsuarioTenant con el nuevo Tenant + Empresa
      // Buscar primero por user_id, luego por email
      let uts = await base44.entities.UsuarioTenant.filter({ user_id: user.id }, null, 1);
      if (uts.length === 0) {
        uts = await base44.entities.UsuarioTenant.filter({ email: user.email }, null, 1);
      }
      if (uts.length > 0) {
        await base44.entities.UsuarioTenant.update(uts[0].id, {
          user_id: user.id,
          tenant_id: nuevoTenant.id,
          empresa_id: nuevaEmpresa.id,
        });
      } else {
        await base44.entities.UsuarioTenant.create({
          user_id: user.id,
          email: user.email,
          nombre: user.full_name || user.email,
          tenant_id: nuevoTenant.id,
          empresa_id: nuevaEmpresa.id,
          rol: "admin_tenant",
          activo: true,
        });
      }

      setCreated(c => ({ ...c, tenant: nuevoTenant, empresa: nuevaEmpresa }));
      // Actualizar contexto en memoria
      setContexto(prev => ({ ...prev, tenant: nuevoTenant, empresa: nuevaEmpresa }));
      setStep(2);
    } catch (e) {
      toast.error("Error en la configuración: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleCrearSede = async () => {
    if (!sede.nombre.trim()) { toast.error("El nombre de la sede es obligatorio"); return; }
    setSaving(true);
    try {
      const nuevaSede = await base44.entities.Sede.create({
        ...sede,
        empresa_id: created.empresa.id,
        tenant_id: tenant?.id || null,
        es_principal: true,
        estado: "Activa",
      });
      setCreated(c => ({ ...c, sede: nuevaSede }));

      // Actualizar UsuarioTenant con empresa y sede
      const user = await base44.auth.me();
      let uts2 = await base44.entities.UsuarioTenant.filter({ user_id: user.id }, null, 1);
      if (uts2.length === 0) {
        uts2 = await base44.entities.UsuarioTenant.filter({ email: user.email }, null, 1);
      }
      if (uts2.length > 0) {
        await base44.entities.UsuarioTenant.update(uts2[0].id, {
          user_id: user.id,
          empresa_id: created.empresa.id,
          sede_id: nuevaSede.id,
        });
      }

      // Actualizar contexto en memoria
      setContexto({ tenant, empresa: created.empresa, sede: nuevaSede });
      setStep(3);
    } catch (e) {
      toast.error("Error creando sede: " + e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleFinalizar = () => {
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-rose-50 via-white to-teal-50 flex items-center justify-center p-4">
      <div className="w-full max-w-xl">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-rose-200 to-teal-200 shadow-lg mb-4">
            <Heart className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">Bienvenido a Smart Clinic</h1>
          <p className="text-slate-500 mt-1 text-sm">Vamos a configurar tu espacio de trabajo en unos pasos</p>
        </div>

        {/* Steps indicator */}
        <div className="flex items-center justify-center gap-2 mb-8">
          {STEPS.map((s, i) => (
            <div key={s.id} className="flex items-center gap-2">
              <div className={`flex items-center justify-center w-8 h-8 rounded-full text-sm font-semibold transition-all ${
                step > s.id ? "bg-teal-500 text-white" :
                step === s.id ? "bg-teal-600 text-white ring-4 ring-teal-100" :
                "bg-slate-200 text-slate-400"
              }`}>
                {step > s.id ? <CheckCircle className="w-4 h-4" /> : s.id}
              </div>
              {i < STEPS.length - 1 && (
                <div className={`w-12 h-0.5 ${step > s.id ? "bg-teal-400" : "bg-slate-200"}`} />
              )}
            </div>
          ))}
        </div>

        {/* Card */}
        <div className="bg-white rounded-2xl shadow-xl border border-slate-100 p-8">
          {/* Step 1: Empresa */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center">
                  <Building2 className="w-5 h-5 text-teal-600" />
                </div>
                <div>
                  <h2 className="font-semibold text-slate-800">Configura tu Clínica</h2>
                  <p className="text-xs text-slate-500">Información principal de tu organización</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {/* Datos del Tenant */}
                <div className="col-span-2">
                  <Label className="text-xs font-medium text-slate-600">Nombre de la clínica *</Label>
                  <Input className="mt-1" placeholder="Ej: KC Estética" value={clinica.nombre_clinica} onChange={e => setClinica(p => ({ ...p, nombre_clinica: e.target.value }))} />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs font-medium text-slate-600">Plan</Label>
                  <select className="mt-1 w-full border border-input rounded-md px-3 py-2 text-sm bg-transparent focus:outline-none focus:ring-1 focus:ring-ring" value={clinica.plan} onChange={e => setClinica(p => ({ ...p, plan: e.target.value }))}>
                    {["Básico","Profesional","Empresarial"].map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
                <div className="col-span-2 border-t border-slate-100 pt-3">
                  <p className="text-xs text-slate-400 mb-3 font-medium uppercase tracking-wide">Datos de la empresa / razón social</p>
                </div>
                <div className="col-span-2">
                  <Label className="text-xs font-medium text-slate-600">Razón social *</Label>
                  <Input className="mt-1" placeholder="Ej: Clínica Estética XYZ S.A.S" value={empresa.nombre} onChange={e => setEmpresa(p => ({ ...p, nombre: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs font-medium text-slate-600">NIT</Label>
                  <Input className="mt-1" placeholder="900.000.000-0" value={empresa.nit} onChange={e => setEmpresa(p => ({ ...p, nit: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs font-medium text-slate-600">Ciudad</Label>
                  <Input className="mt-1" placeholder="Bogotá" value={empresa.ciudad} onChange={e => setEmpresa(p => ({ ...p, ciudad: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs font-medium text-slate-600">Teléfono</Label>
                  <Input className="mt-1" placeholder="+57 300 000 0000" value={empresa.telefono} onChange={e => setEmpresa(p => ({ ...p, telefono: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs font-medium text-slate-600">Email</Label>
                  <Input className="mt-1" placeholder="contacto@empresa.com" value={empresa.email} onChange={e => setEmpresa(p => ({ ...p, email: e.target.value }))} />
                </div>
              </div>
              <Button onClick={handleCrearEmpresa} disabled={saving} className="w-full bg-teal-600 hover:bg-teal-700 text-white h-11 mt-2">
                {saving ? "Creando..." : (<>Continuar <ArrowRight className="w-4 h-4 ml-1" /></>)}
              </Button>
            </div>
          )}

          {/* Step 2: Sede */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="flex items-center gap-3 mb-2">
                <div className="w-9 h-9 rounded-xl bg-rose-50 flex items-center justify-center">
                  <MapPin className="w-5 h-5 text-rose-500" />
                </div>
                <div>
                  <h2 className="font-semibold text-slate-800">Tu Primera Sede</h2>
                  <p className="text-xs text-slate-500">Podrás agregar más sedes después desde Configuración</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <Label className="text-xs font-medium text-slate-600">Nombre de la sede *</Label>
                  <Input className="mt-1" placeholder="Ej: Sede Principal" value={sede.nombre} onChange={e => setSede(p => ({ ...p, nombre: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs font-medium text-slate-600">Ciudad</Label>
                  <Input className="mt-1" placeholder="Bogotá" value={sede.ciudad} onChange={e => setSede(p => ({ ...p, ciudad: e.target.value }))} />
                </div>
                <div>
                  <Label className="text-xs font-medium text-slate-600">Teléfono</Label>
                  <Input className="mt-1" placeholder="+57 300 000 0000" value={sede.telefono} onChange={e => setSede(p => ({ ...p, telefono: e.target.value }))} />
                </div>
                <div className="col-span-2">
                  <Label className="text-xs font-medium text-slate-600">Dirección</Label>
                  <Input className="mt-1" placeholder="Cra 10 # 20-30, Piso 2" value={sede.direccion} onChange={e => setSede(p => ({ ...p, direccion: e.target.value }))} />
                </div>
              </div>
              <div className="flex gap-3 mt-2">
                <Button variant="outline" onClick={() => setStep(1)} className="flex-1 h-11">
                  <ArrowLeft className="w-4 h-4 mr-1" /> Atrás
                </Button>
                <Button onClick={handleCrearSede} disabled={saving} className="flex-1 bg-teal-600 hover:bg-teal-700 text-white h-11">
                  {saving ? "Creando..." : (<>Continuar <ArrowRight className="w-4 h-4 ml-1" /></>)}
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Listo */}
          {step === 3 && (
            <div className="text-center space-y-5 py-4">
              <div className="w-16 h-16 bg-teal-50 rounded-full flex items-center justify-center mx-auto">
                <Sparkles className="w-8 h-8 text-teal-500" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-800">¡Configuración completa!</h2>
                <p className="text-slate-500 mt-2 text-sm">Tu espacio de trabajo ha sido configurado exitosamente.</p>
              </div>
              <div className="bg-slate-50 rounded-xl p-4 text-left space-y-2">
                <div className="flex items-center gap-2 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500 shrink-0" />
                  <span className="text-slate-700">Empresa: <strong>{created.empresa?.nombre}</strong></span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <CheckCircle className="w-4 h-4 text-teal-500 shrink-0" />
                  <span className="text-slate-700">Sede: <strong>{created.sede?.nombre}</strong></span>
                </div>
              </div>
              <Button onClick={handleFinalizar} className="w-full bg-teal-600 hover:bg-teal-700 text-white h-11">
                Ir al Dashboard <ArrowRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          )}
        </div>

        {/* Tenant info */}
        {created.tenant && (
          <p className="text-center text-xs text-slate-400 mt-4">
            Configurando: <span className="font-medium text-slate-500">{created.tenant.nombre_clinica}</span>
          </p>
        )}
      </div>
    </div>
  );
}