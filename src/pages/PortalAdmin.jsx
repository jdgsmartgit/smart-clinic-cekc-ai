import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";
import { useTenant } from "@/lib/TenantContext";
import { motion } from "framer-motion";
import {
  Users, UserPlus, ShieldCheck, ShieldOff, Trash2, Pencil,
  Send, Megaphone, Activity, Clock, CheckCircle2, AlertCircle,
  Search, Filter, MoreVertical, RefreshCw, Eye, MessageSquare
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue
} from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel,
  AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle
} from "@/components/ui/alert-dialog";
import EstadoBadge from "@/components/portal-admin/EstadoBadge";
import AccesoFormDialog from "@/components/portal-admin/AccesoFormDialog";
import InvitarPacienteDialog from "@/components/portal-admin/InvitarPacienteDialog";
import NotificacionMasivaDialog from "@/components/portal-admin/NotificacionMasivaDialog";
import ChatAsesoraDialog from "@/components/portal-admin/ChatAsesoraDialog";
import { toast } from "sonner";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";

const STATS_CONFIG = [
  { key: "Activo",    label: "Accesos Activos",   icon: CheckCircle2, color: "text-green-600",  bg: "bg-green-50"  },
  { key: "Pendiente", label: "Pendientes",         icon: Clock,        color: "text-blue-600",   bg: "bg-blue-50"   },
  { key: "Suspendido",label: "Suspendidos",        icon: AlertCircle,  color: "text-yellow-600", bg: "bg-yellow-50" },
  { key: "Bloqueado", label: "Bloqueados",         icon: ShieldOff,    color: "text-red-600",    bg: "bg-red-50"    },
];

const fmt = (dt) => {
  try { return format(parseISO(dt), "dd MMM yyyy HH:mm", { locale: es }); }
  catch { return "—"; }
};

export default function PortalAdmin() {
  const { usuarioTenant, isSuperAdmin, loading: tenantLoading } = useTenant();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [filterEstado, setFilterEstado] = useState("Todos");
  const [showForm, setShowForm] = useState(false);
  const [editingAcceso, setEditingAcceso] = useState(null);
  const [invitandoAcceso, setInvitandoAcceso] = useState(null);
  const [showNotif, setShowNotif] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [chatAcceso, setChatAcceso] = useState(null);

  const { data: accesos = [], isLoading, refetch } = useQuery({
    queryKey: ["portal_accesos"],
    queryFn: () => base44.entities.PortalAcceso.list("-created_date")
  });

  // Mensajes no leídos del paciente por paciente_id
  const { data: mensajesNoLeidos = [] } = useQuery({
    queryKey: ["chat_noLeidos"],
    queryFn: () => base44.entities.MensajeChat.filter({ remitente: "Paciente", leido: false }),
    refetchInterval: 10000,
  });
  const noLeidosPorPaciente = mensajesNoLeidos.reduce((acc, m) => {
    acc[m.paciente_id] = (acc[m.paciente_id] || 0) + 1;
    return acc;
  }, {});

  const toggleEstadoMutation = useMutation({
    mutationFn: ({ id, estado }) => base44.entities.PortalAcceso.update(id, { estado }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portal_accesos"] });
      toast.success("Estado actualizado");
    }
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => base44.entities.PortalAcceso.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["portal_accesos"] });
      toast.success("Acceso eliminado");
      setDeletingId(null);
    }
  });

  const counts = STATS_CONFIG.reduce((acc, s) => {
    acc[s.key] = accesos.filter(a => a.estado === s.key).length;
    return acc;
  }, {});

  const puedeAdministrarPortal = isSuperAdmin || ["superadmin", "admin_tenant"].includes(usuarioTenant?.rol);

  const filtrados = accesos.filter(a => {
    const q = search.toLowerCase();
    const matchSearch = !search ||
      a.patient_nombre?.toLowerCase().includes(q) ||
      a.patient_email?.toLowerCase().includes(q);
    const matchEstado = filterEstado === "Todos" || a.estado === filterEstado;
    return matchSearch && matchEstado;
  });

  const estadoNext = (estado) => {
    if (estado === "Activo") return "Suspendido";
    if (estado === "Suspendido") return "Activo";
    if (estado === "Pendiente") return "Activo";
    if (estado === "Bloqueado") return "Activo";
    return "Activo";
  };

  if (tenantLoading) {
    return <div className="p-8 text-center text-slate-500">Validando permisos...</div>;
  }

  if (!puedeAdministrarPortal) {
    return <div className="p-8 text-center text-slate-600">No tienes permisos para administrar el portal de pacientes.</div>;
  }

  return (
    <div className="p-6 lg:p-8 max-w-6xl mx-auto space-y-6">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Administración Portal Pacientes</h1>
          <p className="text-slate-500 text-sm mt-1">Gestiona los accesos y permisos de tus pacientes al portal</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => refetch()} className="rounded-xl h-9 w-9">
            <RefreshCw className="w-4 h-4" />
          </Button>
          <Button variant="outline" onClick={() => setShowNotif(true)} className="rounded-xl">
            <Megaphone className="w-4 h-4 mr-2" />
            Notificar
          </Button>
          <Button onClick={() => { setEditingAcceso(null); setShowForm(true); }}
            className="bg-gradient-to-r from-teal-500 to-teal-600 hover:from-teal-600 hover:to-teal-700 text-white rounded-xl">
            <UserPlus className="w-4 h-4 mr-2" />
            Nuevo Acceso
          </Button>
        </div>
      </motion.div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {STATS_CONFIG.map(({ key, label, icon: Icon, color, bg }) => (
          <motion.div key={key} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            className="bg-white rounded-2xl p-4 border border-slate-100 shadow-sm flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl ${bg} flex items-center justify-center shrink-0`}>
              <Icon className={`w-5 h-5 ${color}`} />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-800">{counts[key] || 0}</p>
              <p className="text-xs text-slate-500">{label}</p>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <Input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por nombre o email..." className="pl-9 rounded-xl" />
        </div>
        <Select value={filterEstado} onValueChange={setFilterEstado}>
          <SelectTrigger className="w-44 rounded-xl">
            <Filter className="w-4 h-4 mr-2 text-slate-400" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {["Todos","Activo","Pendiente","Suspendido","Bloqueado"].map(e => (
              <SelectItem key={e} value={e}>{e}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-slate-200 border-t-teal-500 rounded-full animate-spin" />
        </div>
      ) : accesos.length === 0 ? (
        <div className="bg-white rounded-2xl p-16 text-center border border-slate-100 shadow-sm">
          <ShieldCheck className="w-14 h-14 mx-auto mb-3 text-slate-200" />
          <p className="font-semibold text-slate-700 text-lg">No hay accesos configurados</p>
          <p className="text-slate-400 text-sm mt-1 mb-5">Crea el primer acceso para un paciente al portal</p>
          <Button onClick={() => setShowForm(true)} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
            <UserPlus className="w-4 h-4 mr-2" /> Crear Acceso
          </Button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
          {filtrados.length === 0 && (
            <div className="text-center py-10 text-slate-400 text-sm">No se encontraron resultados</div>
          )}
          {filtrados.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50 text-xs text-slate-500 uppercase">
                    <th className="text-left py-3 px-4">Paciente</th>
                    <th className="text-left py-3 px-4">Email</th>
                    <th className="text-center py-3 px-4">Estado</th>
                    <th className="text-center py-3 px-4">Invitación</th>
                    <th className="text-left py-3 px-4">Último acceso</th>
                    <th className="py-3 px-4 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filtrados.map(acc => (
                    <tr key={acc.id} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-rose-100 to-teal-100 flex items-center justify-center text-sm font-semibold text-slate-600">
                            {acc.patient_nombre?.charAt(0) || "?"}
                          </div>
                          <span className="font-medium text-slate-800 text-sm">{acc.patient_nombre || "—"}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-sm text-slate-600">{acc.patient_email}</td>
                      <td className="py-3 px-4 text-center">
                        <EstadoBadge estado={acc.estado} />
                      </td>
                      <td className="py-3 px-4 text-center">
                        {acc.invitacion_enviada
                          ? <span className="inline-flex items-center gap-1 text-xs text-green-600">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Enviada
                            </span>
                          : <span className="text-xs text-slate-400">Pendiente</span>}
                      </td>
                      <td className="py-3 px-4 text-sm text-slate-500">
                        {acc.ultimo_acceso ? fmt(acc.ultimo_acceso) : <span className="text-slate-300">Sin acceso</span>}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg relative"
                            onClick={() => setChatAcceso(acc)} title="Chat">
                            <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
                            {noLeidosPorPaciente[acc.patient_id] > 0 && (
                              <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-rose-500 text-white rounded-full text-[9px] flex items-center justify-center font-bold">
                                {noLeidosPorPaciente[acc.patient_id]}
                              </span>
                            )}
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg"
                            onClick={() => setInvitandoAcceso(acc)} title="Enviar invitación">
                            <Send className="w-3.5 h-3.5 text-teal-600" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg"
                            onClick={() => { setEditingAcceso(acc); setShowForm(true); }} title="Editar">
                            <Pencil className="w-3.5 h-3.5 text-slate-500" />
                          </Button>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 rounded-lg">
                                <MoreVertical className="w-3.5 h-3.5 text-slate-400" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem
                                onClick={() => toggleEstadoMutation.mutate({ id: acc.id, estado: estadoNext(acc.estado) })}
                                className="text-sm"
                              >
                                {acc.estado === "Activo"
                                  ? <><ShieldOff className="w-4 h-4 mr-2 text-yellow-500" />Suspender acceso</>
                                  : <><ShieldCheck className="w-4 h-4 mr-2 text-green-500" />Activar acceso</>
                                }
                              </DropdownMenuItem>
                              {acc.estado !== "Bloqueado" && (
                                <DropdownMenuItem
                                  onClick={() => toggleEstadoMutation.mutate({ id: acc.id, estado: "Bloqueado" })}
                                  className="text-sm"
                                >
                                  <ShieldOff className="w-4 h-4 mr-2 text-red-500" />Bloquear acceso
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                onClick={() => setDeletingId(acc.id)}
                                className="text-red-600 text-sm"
                              >
                                <Trash2 className="w-4 h-4 mr-2" />Eliminar acceso
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Dialogs */}
      <AccesoFormDialog
        open={showForm}
        onClose={() => { setShowForm(false); setEditingAcceso(null); }}
        acceso={editingAcceso}
      />

      {invitandoAcceso && (
        <InvitarPacienteDialog
          open={!!invitandoAcceso}
          onClose={() => setInvitandoAcceso(null)}
          acceso={invitandoAcceso}
        />
      )}

      <ChatAsesoraDialog
        open={!!chatAcceso}
        onClose={() => setChatAcceso(null)}
        acceso={chatAcceso}
      />

      <NotificacionMasivaDialog
        open={showNotif}
        onClose={() => setShowNotif(false)}
        accesos={accesos}
      />

      <AlertDialog open={!!deletingId} onOpenChange={(o) => !o && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar acceso?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción eliminará permanentemente el acceso del paciente al portal.
              El registro del paciente en el sistema no se verá afectado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-xl">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteMutation.mutate(deletingId)}
              className="bg-red-500 hover:bg-red-600 rounded-xl"
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}