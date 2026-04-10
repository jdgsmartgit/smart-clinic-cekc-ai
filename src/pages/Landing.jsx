import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Heart, Users, ShoppingCart, Package, Calendar, BarChart2, Building2,
  CheckCircle, Star, ArrowRight, ChevronRight, Zap, Shield, Globe
} from "lucide-react";

const BENEFITS = [
  { icon: Users, title: "Historia Clínica", desc: "Gestiona pacientes y tratamientos.", color: "from-rose-400 to-pink-500" },
  { icon: ShoppingCart, title: "Ventas", desc: "Cotizaciones, órdenes y facturación.", color: "from-teal-400 to-cyan-500" },
  { icon: Package, title: "Inventario", desc: "Control de insumos y stock.", color: "from-violet-400 to-purple-500" },
  { icon: Calendar, title: "Agenda", desc: "Control de sesiones y citas.", color: "from-amber-400 to-orange-500" },
  { icon: BarChart2, title: "Reportes", desc: "Seguimiento del negocio.", color: "from-blue-400 to-indigo-500" },
  { icon: Building2, title: "Multisede", desc: "Administra varias sedes.", color: "from-emerald-400 to-teal-500" },
];

const PLANES = [
  { nombre: "Básico", precio: "---", features: ["Hasta 2 usuarios", "Historia clínica", "Agenda básica", "Soporte por email"] },
  { nombre: "Profesional", precio: "---", features: ["Hasta 10 usuarios", "Ventas y facturación", "Inventario", "Reportes", "Soporte prioritario"], highlight: true },
  { nombre: "Empresarial", precio: "---", features: ["Usuarios ilimitados", "Multisede", "API acceso", "Soporte dedicado", "Personalización"] },
];

const TESTIMONIOS = [
  { nombre: "Dra. María López", clinica: "Centro Estético Vida", texto: "Smart Clinic transformó la forma en que gestionamos nuestra clínica. Ahora todo está en un solo lugar.", estrellas: 5 },
  { nombre: "Dr. Carlos Ruiz", clinica: "Clínica Renovar", texto: "El módulo de historia clínica es increíblemente completo. Nuestros pacientes notan la diferencia.", estrellas: 5 },
  { nombre: "Andrea Gómez", clinica: "Spa & Bienestar", texto: "La facturación y el POS nos ahorraron horas de trabajo manual. Totalmente recomendado.", estrellas: 5 },
];

export default function Landing() {
  const [showRegister, setShowRegister] = useState(false);
  const [loading, setLoading] = useState(false);
  const [form, setForm] = useState({ nombre_clinica: "", nombre_admin: "", email: "", telefono: "", ciudad: "", password: "" });

  const handleChange = (e) => setForm(p => ({ ...p, [e.target.name]: e.target.value }));

  const handleRegistro = async (e) => {
    e.preventDefault();
    if (!form.nombre_clinica || !form.email || !form.nombre_admin) return toast.error("Completa los campos obligatorios");
    setLoading(true);
    try {
      const today = new Date().toISOString().split("T")[0];
      const tenant = await base44.entities.Tenant.create({
        nombre_clinica: form.nombre_clinica,
        ciudad: form.ciudad,
        fecha_creacion: today,
        estado: "Activo",
        telefono: form.telefono,
        plan: "Básico"
      });
      await base44.entities.UsuarioTenant.create({
        nombre: form.nombre_admin,
        email: form.email,
        telefono: form.telefono,
        rol: "administrador",
        tenant_id: tenant.id,
        ciudad: form.ciudad
      });
      toast.success("¡Clínica creada exitosamente! Redirigiendo...");
      setTimeout(() => { base44.auth.redirectToLogin(); }, 1500);
    } catch (err) {
      toast.error("Error al crear la clínica. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="min-h-screen bg-white font-sans">

      {/* NAV */}
      <nav className="fixed top-0 left-0 right-0 z-50 bg-white/90 backdrop-blur-xl border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-300 to-teal-400 flex items-center justify-center shadow">
              <Heart className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-slate-800 text-lg">Smart Clinic <span className="text-teal-600 font-semibold">MERP</span></span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => scrollTo("planes")} className="text-sm text-slate-600 hover:text-slate-900 hidden md:block">Planes</button>
            <button onClick={() => scrollTo("demo")} className="text-sm text-slate-600 hover:text-slate-900 hidden md:block">Demo</button>
            <Button variant="outline" size="sm" className="rounded-xl" onClick={() => base44.auth.redirectToLogin()}>Iniciar sesión</Button>
            <Button size="sm" className="rounded-xl bg-teal-600 hover:bg-teal-700" onClick={() => { setShowRegister(true); scrollTo("registro"); }}>Crear cuenta</Button>
          </div>
        </div>
      </nav>

      {/* HERO */}
      <section className="pt-32 pb-24 px-6 bg-gradient-to-br from-slate-50 via-white to-rose-50/40">
        <div className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-teal-50 border border-teal-100 text-teal-700 text-xs font-semibold px-4 py-1.5 rounded-full mb-6">
            <Zap className="w-3.5 h-3.5" /> Software clínico todo en uno
          </div>
          <h1 className="text-5xl md:text-6xl font-extrabold text-slate-900 leading-tight mb-5">
            ERP clínico SaaS para<br />
            <span className="bg-gradient-to-r from-rose-400 to-teal-500 bg-clip-text text-transparent">clínicas estéticas, spa, wellness, fitness y más</span>
          </h1>
          <p className="text-xl text-slate-500 mb-10 max-w-2xl mx-auto">
            Crea tu clínica digital en minutos. Historia clínica, ventas, agenda e inventario en una sola plataforma.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Button size="lg" className="rounded-2xl bg-teal-600 hover:bg-teal-700 text-white px-8 gap-2 text-base" onClick={() => { setShowRegister(true); setTimeout(() => scrollTo("registro"), 100); }}>
              Crear cuenta gratis <ArrowRight className="w-4 h-4" />
            </Button>
            <Button size="lg" variant="outline" className="rounded-2xl px-8 gap-2 text-base" onClick={() => base44.auth.redirectToLogin()}>
              Iniciar sesión <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-xs text-slate-400 mt-5">Sin tarjeta de crédito · Cancela cuando quieras</p>
        </div>
      </section>

      {/* BENEFICIOS */}
      <section className="py-20 px-6 bg-white">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-slate-900 mb-3">Todo lo que necesita tu clínica</h2>
            <p className="text-slate-500">Módulos completos diseñados para el sector de salud y estética</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {BENEFITS.map(({ icon: Icon, title, desc, color }) => (
              <div key={title} className="group p-6 rounded-2xl border border-slate-100 hover:shadow-lg hover:-translate-y-1 transition-all duration-200 bg-white">
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center mb-4 shadow`}>
                  <Icon className="w-6 h-6 text-white" />
                </div>
                <h3 className="font-bold text-slate-800 mb-1">{title}</h3>
                <p className="text-slate-500 text-sm">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* REGISTRO MULTITENANT */}
      <section id="registro" className="py-20 px-6 bg-gradient-to-br from-teal-50 to-slate-50">
        <div className="max-w-xl mx-auto">
          <div className="text-center mb-10">
            <h2 className="text-3xl font-bold text-slate-900 mb-3">Crea tu clínica ahora</h2>
            <p className="text-slate-500">Completa el formulario y empieza en minutos</p>
          </div>
          <div className="bg-white rounded-3xl shadow-xl border border-slate-100 p-8">
            {!showRegister ? (
              <div className="text-center py-6">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-200 to-teal-200 flex items-center justify-center mx-auto mb-4">
                  <Heart className="w-8 h-8 text-white" />
                </div>
                <p className="text-slate-600 mb-6">Únete a las clínicas que ya digitalizaron su gestión</p>
                <Button className="rounded-xl bg-teal-600 hover:bg-teal-700 px-8" onClick={() => setShowRegister(true)}>Comenzar registro</Button>
              </div>
            ) : (
              <form onSubmit={handleRegistro} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Nombre de la Clínica *</label>
                  <Input name="nombre_clinica" value={form.nombre_clinica} onChange={handleChange} placeholder="Ej. Centro Estético Vida" className="rounded-xl" required />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Nombre Administrador *</label>
                  <Input name="nombre_admin" value={form.nombre_admin} onChange={handleChange} placeholder="Tu nombre completo" className="rounded-xl" required />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Email *</label>
                  <Input name="email" type="email" value={form.email} onChange={handleChange} placeholder="admin@tuclinica.com" className="rounded-xl" required />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Teléfono</label>
                    <Input name="telefono" value={form.telefono} onChange={handleChange} placeholder="+57 300 000 0000" className="rounded-xl" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Ciudad</label>
                    <Input name="ciudad" value={form.ciudad} onChange={handleChange} placeholder="Bogotá" className="rounded-xl" />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-500 uppercase mb-1 block">Contraseña</label>
                  <Input name="password" type="password" value={form.password} onChange={handleChange} placeholder="Mínimo 8 caracteres" className="rounded-xl" />
                </div>
                <Button type="submit" disabled={loading} className="w-full rounded-xl bg-teal-600 hover:bg-teal-700 text-white h-11 mt-2">
                  {loading ? "Creando tu clínica..." : "Crear mi clínica →"}
                </Button>
                <p className="text-xs text-center text-slate-400">Al registrarte aceptas nuestros <span className="text-teal-600 cursor-pointer hover:underline">Términos</span> y <span className="text-teal-600 cursor-pointer hover:underline">Política de privacidad</span></p>
              </form>
            )}
          </div>
        </div>
      </section>

      {/* PLANES */}
      <section id="planes" className="py-20 px-6 bg-white">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-slate-900 mb-3">Planes</h2>
            <div className="inline-flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-700 text-sm font-semibold px-4 py-1.5 rounded-full">
              🚀 Próximamente suscripciones
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {PLANES.map(({ nombre, precio, features, highlight }) => (
              <div key={nombre} className={`rounded-2xl border p-7 relative ${highlight ? "border-teal-300 bg-teal-50 shadow-lg shadow-teal-100" : "border-slate-100 bg-white"}`}>
                {highlight && <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-teal-500 text-white text-xs font-bold px-4 py-1 rounded-full">Más popular</div>}
                <h3 className={`font-bold text-lg mb-1 ${highlight ? "text-teal-700" : "text-slate-800"}`}>Plan {nombre}</h3>
                <p className="text-3xl font-extrabold text-slate-900 mb-1">{precio}</p>
                <p className="text-xs text-slate-400 mb-5">Precio por anunciar</p>
                <ul className="space-y-2 mb-6">
                  {features.map(f => (
                    <li key={f} className="flex items-center gap-2 text-sm text-slate-600">
                      <CheckCircle className="w-4 h-4 text-teal-500 shrink-0" /> {f}
                    </li>
                  ))}
                </ul>
                <Button variant={highlight ? "default" : "outline"} className={`w-full rounded-xl ${highlight ? "bg-teal-600 hover:bg-teal-700" : ""}`} disabled>
                  Próximamente
                </Button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* DEMO */}
      <section id="demo" className="py-20 px-6 bg-slate-900">
        <div className="max-w-3xl mx-auto text-center">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-rose-400 to-teal-400 flex items-center justify-center mx-auto mb-6">
            <Globe className="w-8 h-8 text-white" />
          </div>
          <h2 className="text-3xl font-bold text-white mb-4">¿Quieres verlo en acción?</h2>
          <p className="text-slate-400 mb-8">Explora la demo pública y descubre todas las funcionalidades de Smart Clinic ERP</p>
          <Button size="lg" className="rounded-2xl bg-white text-slate-900 hover:bg-slate-100 px-10 gap-2 text-base font-bold" onClick={() => base44.auth.redirectToLogin()}>
            Ver Demo <ArrowRight className="w-4 h-4" />
          </Button>
        </div>
      </section>

      {/* TESTIMONIOS */}
      <section className="py-20 px-6 bg-slate-50">
        <div className="max-w-5xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-slate-900 mb-3">Lo que dicen nuestros clientes</h2>
            <p className="text-slate-500">Clínicas que ya transformaron su gestión</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {TESTIMONIOS.map(({ nombre, clinica, texto, estrellas }) => (
              <div key={nombre} className="bg-white rounded-2xl p-6 border border-slate-100 shadow-sm">
                <div className="flex gap-1 mb-3">
                  {Array.from({ length: estrellas }).map((_, i) => <Star key={i} className="w-4 h-4 fill-amber-400 text-amber-400" />)}
                </div>
                <p className="text-slate-600 text-sm mb-4 italic">"{texto}"</p>
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-gradient-to-br from-rose-200 to-teal-200 flex items-center justify-center font-bold text-slate-700 text-sm">
                    {nombre.charAt(0)}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-800 text-sm">{nombre}</p>
                    <p className="text-xs text-slate-400">{clinica}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA FINAL */}
      <section className="py-24 px-6 bg-gradient-to-br from-rose-50 to-teal-50">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-4xl font-extrabold text-slate-900 mb-4">Empieza hoy tu clínica digital</h2>
          <p className="text-slate-500 mb-8 text-lg">Sin instalaciones. Sin complicaciones. Listo en minutos.</p>
          <Button size="lg" className="rounded-2xl bg-teal-600 hover:bg-teal-700 text-white px-10 gap-2 text-base font-bold" onClick={() => { setShowRegister(true); setTimeout(() => scrollTo("registro"), 100); }}>
            Crear cuenta gratis <ArrowRight className="w-4 h-4" />
          </Button>
          <div className="flex items-center justify-center gap-6 mt-8 text-sm text-slate-400">
            <div className="flex items-center gap-1.5"><Shield className="w-4 h-4 text-teal-500" /> Datos seguros</div>
            <div className="flex items-center gap-1.5"><CheckCircle className="w-4 h-4 text-teal-500" /> Sin tarjeta</div>
            <div className="flex items-center gap-1.5"><Zap className="w-4 h-4 text-teal-500" /> Listo en minutos</div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-slate-900 py-12 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-300 to-teal-400 flex items-center justify-center">
                <Heart className="w-5 h-5 text-white" />
              </div>
              <span className="font-bold text-white text-lg">Smart Clinic<span className="text-teal-400">ERP</span></span>
            </div>
            <div className="flex flex-wrap items-center gap-6 text-sm text-slate-400">
              {["Privacidad", "Términos", "Contacto", "Soporte"].map(l => (
                <a key={l} href="#" className="hover:text-white transition-colors">{l}</a>
              ))}
            </div>
          </div>
          <div className="border-t border-slate-800 mt-8 pt-6 text-center text-xs text-slate-600">
            © {new Date().getFullYear()} Smart Clinic ERP. Todos los derechos reservados.
          </div>
        </div>
      </footer>

    </div>
  );
}