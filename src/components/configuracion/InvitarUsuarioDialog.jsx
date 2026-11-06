import { useEffect, useMemo, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Mail, ShieldCheck } from "lucide-react";

const ALL_SITES = "__all_sites__";

export default function InvitarUsuarioDialog({ open, onClose, onInvited }) {
  const { tenant, empresa, sede, usuarioTenant } = useTenant();
  const inviterRole = usuarioTenant?.rol || "";
  const [email, setEmail] = useState("");
  const [nombre, setNombre] = useState("");
  const [rol, setRol] = useState("operador");
  const [empresaId, setEmpresaId] = useState("");
  const [sedeId, setSedeId] = useState(ALL_SITES);
  const [empresas, setEmpresas] = useState([]);
  const [sedes, setSedes] = useState([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [loading, setLoading] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());

  const allowedRoles = useMemo(() => {
    if (inviterRole === "admin_tenant") return ["admin_empresa", "admin_sede", "operador"];
    if (inviterRole === "admin_empresa") return ["admin_sede", "operador"];
    if (inviterRole === "admin_sede") return ["operador"];
    return [];
  }, [inviterRole]);

  useEffect(() => {
    if (!open || !tenant?.id) return;
    let active = true;
    setLoadingOptions(true);
    Promise.all([
      base44.entities.Empresa.filter({ tenant_id: tenant.id }),
    ]).then(([rows]) => {
      if (!active) return;
      let scoped = rows || [];
      if (inviterRole === "admin_empresa" || inviterRole === "admin_sede") {
        scoped = scoped.filter((item) => item.id === usuarioTenant?.empresa_id);
      }
      setEmpresas(scoped);
      const initialCompany = (inviterRole === "admin_empresa" || inviterRole === "admin_sede")
        ? usuarioTenant?.empresa_id
        : (empresa?.id || usuarioTenant?.empresa_id || scoped[0]?.id || "");
      setEmpresaId(initialCompany || "");
      if (inviterRole === "admin_sede") setSedeId(usuarioTenant?.sede_id || ALL_SITES);
      else setSedeId(ALL_SITES);
    }).catch((error) => {
      toast.error(error?.message || "No fue posible cargar las empresas del Tenant.");
    }).finally(() => {
      if (active) setLoadingOptions(false);
    });
    return () => { active = false; };
  }, [open, tenant?.id, empresa?.id, usuarioTenant?.empresa_id, usuarioTenant?.sede_id, inviterRole]);

  useEffect(() => {
    if (!open || !empresaId) {
      setSedes([]);
      return;
    }
    let active = true;
    base44.entities.Sede.filter({ tenant_id: tenant?.id, empresa_id: empresaId })
      .then((rows) => {
        if (!active) return;
        let scoped = rows || [];
        if (inviterRole === "admin_sede") scoped = scoped.filter((item) => item.id === usuarioTenant?.sede_id);
        setSedes(scoped);
        if (inviterRole === "admin_sede") setSedeId(usuarioTenant?.sede_id || ALL_SITES);
        else if (rol === "admin_empresa") setSedeId(ALL_SITES);
        else if (sedeId !== ALL_SITES && !scoped.some((item) => item.id === sedeId)) setSedeId(ALL_SITES);
      })
      .catch((error) => toast.error(error?.message || "No fue posible cargar las sedes."));
    return () => { active = false; };
  }, [open, tenant?.id, empresaId, inviterRole, usuarioTenant?.sede_id]);

  useEffect(() => {
    if (rol === "admin_empresa") setSedeId(ALL_SITES);
    if (rol === "admin_sede" && inviterRole !== "admin_sede") setSedeId("");
    if (inviterRole === "admin_sede") setSedeId(usuarioTenant?.sede_id || "");
  }, [rol, inviterRole, usuarioTenant?.sede_id]);

  const resetForm = () => {
    setEmail("");
    setNombre("");
    setRol("operador");
    setSedeId(ALL_SITES);
    setRequestId(crypto.randomUUID());
  };

  const close = () => {
    if (loading) return;
    resetForm();
    onClose?.();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      toast.error("El correo electrónico es obligatorio.");
      return;
    }
    if (!empresaId) {
      toast.error("Selecciona la empresa a la que pertenecerá el usuario.");
      return;
    }
    if (rol === "admin_sede" && (!sedeId || sedeId === ALL_SITES)) {
      toast.error("Selecciona la sede para el administrador de sede.");
      return;
    }

    setLoading(true);
    try {
      const response = await base44.functions.invoke("gestionarInvitacionesTenant", {
        action: "crear",
        request_id: requestId,
        email: normalizedEmail,
        nombre: nombre.trim(),
        rol,
        empresa_id: empresaId,
        sede_id: sedeId === ALL_SITES ? null : sedeId,
      });
      const result = response?.data ?? response;
      if (!result?.ok) throw new Error(result?.error || "No fue posible crear la invitación.");

      if (result.notification_sent) {
        toast.success(`Invitación enviada a ${normalizedEmail}.`);
      } else if (result.existing_app_user) {
        toast.success("Invitación registrada. El usuario deberá iniciar sesión para completar su vinculación.");
      } else {
        toast.success("Invitación registrada correctamente.");
      }
      resetForm();
      onInvited?.();
      onClose?.();
    } catch (error) {
      const message = error?.response?.data?.error || error?.message || "No fue posible enviar la invitación.";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) close(); }}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-teal-600" />
            Invitar usuario al Tenant
          </DialogTitle>
          <p className="text-xs text-slate-500">
            La invitación asignará una membresía dentro de {tenant?.nombre_clinica || "este Tenant"}.
          </p>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div>
            <Label className="text-xs text-slate-600">Correo electrónico *</Label>
            <Input
              type="email"
              value={email}
              onChange={(event) => { setEmail(event.target.value); setRequestId(crypto.randomUUID()); }}
              className="mt-1 rounded-xl"
              placeholder="usuario@dominio.com"
              autoComplete="email"
              required
            />
          </div>

          <div>
            <Label className="text-xs text-slate-600">Nombre del usuario</Label>
            <Input
              value={nombre}
              onChange={(event) => setNombre(event.target.value)}
              className="mt-1 rounded-xl"
              placeholder="Nombre completo"
              autoComplete="name"
            />
          </div>

          <div>
            <Label className="text-xs text-slate-600">Empresa *</Label>
            <Select value={empresaId} onValueChange={(value) => { setEmpresaId(value); setSedeId(ALL_SITES); setRequestId(crypto.randomUUID()); }}>
              <SelectTrigger className="mt-1 rounded-xl">
                <SelectValue placeholder={loadingOptions ? "Cargando empresas..." : "Seleccionar empresa"} />
              </SelectTrigger>
              <SelectContent>
                {empresas.filter((item) => item.estado === "Activa").map((item) => (
                  <SelectItem key={item.id} value={item.id}>{item.nombre}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-xs text-slate-600">Rol dentro del Tenant *</Label>
            <Select value={rol} onValueChange={(value) => { setRol(value); setRequestId(crypto.randomUUID()); }}>
              <SelectTrigger className="mt-1 rounded-xl">
                <SelectValue placeholder="Seleccionar rol" />
              </SelectTrigger>
              <SelectContent>
                {allowedRoles.includes("admin_empresa") && <SelectItem value="admin_empresa">Administrador de empresa</SelectItem>}
                {allowedRoles.includes("admin_sede") && <SelectItem value="admin_sede">Administrador de sede</SelectItem>}
                {allowedRoles.includes("operador") && <SelectItem value="operador">Operador</SelectItem>}
              </SelectContent>
            </Select>
          </div>

          {rol !== "admin_empresa" && (
            <div>
              <Label className="text-xs text-slate-600">Sede {rol === "admin_sede" ? "*" : "(opcional)"}</Label>
              <Select value={sedeId} onValueChange={(value) => { setSedeId(value); setRequestId(crypto.randomUUID()); }} disabled={loadingOptions || !empresaId || inviterRole === "admin_sede"}>
                <SelectTrigger className="mt-1 rounded-xl">
                  <SelectValue placeholder="Seleccionar sede" />
                </SelectTrigger>
                <SelectContent>
                  {rol !== "admin_sede" && <SelectItem value={ALL_SITES}>Todas las sedes de la empresa</SelectItem>}
                  {sedes.filter((item) => item.estado === "Activa").map((item) => (
                    <SelectItem key={item.id} value={item.id}>{item.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-3 flex gap-2.5">
            <ShieldCheck className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
            <p className="text-xs text-teal-900 leading-relaxed">
              El usuario ingresará con rol de plataforma estándar. Sus permisos se determinarán por su membresía y los roles asignados dentro del Tenant.
            </p>
          </div>

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={close} disabled={loading} className="rounded-xl">
              Cancelar
            </Button>
            <Button type="submit" disabled={loading || loadingOptions || !tenant?.id || !allowedRoles.includes(rol)} className="bg-teal-600 hover:bg-teal-700 text-white rounded-xl">
              {loading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Enviar invitación
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
