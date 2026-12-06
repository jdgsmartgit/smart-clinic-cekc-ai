import { useMemo, useState } from "react";
import { Search, ArrowDownAZ, Layers3, ChevronDown, ChevronRight, Plug, CreditCard, MessageCircle, Megaphone, Globe, Bot, Smartphone, BookOpen, Mail, CalendarDays, BarChart3, Database, ExternalLink, CheckCircle2, Clock3, Settings2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import ZernioMarketing from "@/components/integraciones/ZernioMarketing";

const CATALOG = [
  { id:"mercado-pago", name:"Mercado Pago", category:"Pagos", description:"Recepción de pagos en línea para el tenant.", method:"API / Checkout", status:"Pendiente de integración", requirements:["Credenciales de aplicación (Access Token y Public Key)","Webhooks de pagos y reembolsos","Validación de firma, idempotencia y conciliación"], note:"No se encontró un flujo de conexión activo en el código revisado." },
  { id:"stripe", name:"Stripe", category:"Pagos", description:"Procesamiento de pagos y eventos de pago.", method:"API / SDK", status:"Parcial · dependencias presentes", requirements:["Publishable Key y Secret Key","Webhook signing secret","Estados de pago, reembolsos y conciliación"], note:"El proyecto incluye dependencias Stripe, pero no se identificó un flujo tenant-facing completo." },
  { id:"payu", name:"PayU", category:"Pagos", description:"Recepción y confirmación de pagos para el tenant.", method:"API / Webhooks", status:"Pendiente de integración", requirements:["API Key, Merchant ID y Account ID","URL de confirmación","Validación de firma y estados"], note:"No se encontró implementación activa." },
  { id:"zernio", name:"Zernio", category:"Comunicaciones", description:"Conecta canales sociales y centraliza conversaciones y automatizaciones.", method:"OAuth / API", status:"Integración operativa", requirements:["Perfil de marketing por tenant","Autorización OAuth de cada canal","Permisos de mensajería y automatización"], note:"Incluye Instagram, Facebook, WhatsApp, TikTok, YouTube, LinkedIn, X, Threads, Pinterest, Google Business y Telegram.", live:true },
  { id:"meta-ads", name:"Meta Ads", category:"Ads", description:"Gestión y atribución de campañas publicitarias de Meta.", method:"MCP o API", status:"Parcial · atribución disponible", requirements:["Elegir modalidad: MCP o Graph API","Business Manager, cuenta publicitaria y permisos","Tokens, scopes y webhooks cuando apliquen"], note:"Ya existe tratamiento de datos de atribución de anuncios Meta en CRM/Zernio. La administración de campañas requiere conexión y configuración específica." },
  { id:"tiktok-ads", name:"TikTok Ads", category:"Ads", description:"Conexión con cuentas publicitarias y campañas de TikTok.", method:"API / OAuth", status:"Pendiente de integración", requirements:["TikTok Business Center","App y permisos de Marketing API","OAuth, tokens y cuenta publicitaria"], note:"TikTok como canal social de Zernio no equivale a una integración de TikTok Ads." },
  { id:"wix", name:"Wix", category:"Web", description:"Sitio web, formularios y posible comercio electrónico.", method:"API / OAuth / Webhooks", status:"Pendiente de integración", requirements:["Sitio y cuenta Wix","API credentials y permisos","Mapeo de productos, pedidos, leads y eventos"], note:"No se encontró un conector Wix activo en esta app." },
  { id:"chatgpt", name:"ChatGPT / OpenAI", category:"IA", description:"Modelos OpenAI para asistentes y automatizaciones.", method:"API", status:"Configuración existente", requirements:["OPENAI_API_KEY como secreto de backend","Selección de modelo y límites de uso","Políticas de datos y trazabilidad"], note:"La automatización de respuestas de Zernio ya contempla OpenAI y exige la clave para activar el procesamiento automático." },
  { id:"claude", name:"Claude", category:"IA", description:"Modelos de Anthropic para asistentes y tareas de IA.", method:"API", status:"Pendiente de integración", requirements:["ANTHROPIC_API_KEY como secreto de backend","Modelos habilitados y límites","Pruebas, control de costos y auditoría"], note:"No se encontró implementación activa." },
  { id:"openrouter", name:"OpenRouter", category:"IA", description:"Acceso unificado a modelos de distintos proveedores.", method:"API", status:"Configuración existente · pruebas", requirements:["OPENROUTER_API_KEY como secreto de backend","Modelo y proveedor permitido","Política de fallback, costos y disponibilidad"], note:"Ya se utiliza en pruebas manuales de respuestas automáticas. No habilita por sí solo la ejecución automática." },
  { id:"gemini", name:"Gemini", category:"IA", description:"Modelos de Google para generación y asistencia.", method:"API", status:"Pendiente de integración", requirements:["GEMINI_API_KEY como secreto de backend","Modelo, cuotas y límites","Pruebas y políticas de datos"], note:"No se encontró implementación activa." },
  { id:"esmeralda", name:"Esmeralda", category:"Portal pacientes", description:"Portal de pacientes de Smart Clinik en español.", method:"Aplicación vinculada / SSO o API", status:"Por desarrollar", requirements:["Definir arquitectura y autenticación compartida","Vinculación segura paciente–tenant","Permisos, consentimiento y acceso a información"], note:"Nombre definido para el portal de pacientes; no existe aún un conector implementado." },
  { id:"notion", name:"Notion", category:"Conocimiento", description:"Fuentes de conocimiento para respuestas asistidas por IA.", method:"Conector / API", status:"Configuración existente", requirements:["Conexión de Notion disponible en el entorno","Compartir páginas o bases requeridas","Configurar fuentes en automatización"], note:"La automatización de respuestas ya permite verificar y consultar fuentes Notion." },
  { id:"whatsapp", name:"WhatsApp", category:"Comunicaciones", description:"Canal de mensajería con pacientes.", method:"A través de Zernio / Meta", status:"Disponible vía Zernio", requirements:["Vincular cuenta desde Zernio","Permisos y plantillas según el proveedor","Validar números y consentimiento"], note:"La app lo utiliza como canal de Zernio; no se encontró un conector independiente de WhatsApp Cloud API." },
  { id:"email-smtp", name:"Email / SMTP", category:"Comunicaciones", description:"Correos transaccionales y notificaciones.", method:"SMTP / proveedor de correo", status:"Catálogo legado · conexión no verificada", requirements:["Host, puerto y TLS","Usuario y contraseña como secretos","Remitente validado y pruebas de entrega"], note:"Aparece en el catálogo legado, pero no se verificó persistencia ni envío real desde esa pantalla." },
  { id:"google-calendar", name:"Google Calendar", category:"Productividad", description:"Sincronización de agenda y citas.", method:"OAuth / API", status:"Catálogo legado · conexión no verificada", requirements:["Proyecto Google Cloud y OAuth","Scopes de Calendar","Mapeo de calendarios y reglas de sincronización"], note:"Aparece en el catálogo legado, pero no se verificó un flujo de conexión funcional." },
  { id:"google-business", name:"Google Business Profile", category:"Marketing", description:"Presencia local y canal social.", method:"Vía Zernio", status:"Disponible vía Zernio", requirements:["Conectar perfil desde Zernio","Permisos de la ubicación","Validar publicación y mensajería"], note:"Está listado como canal de Zernio; no es una integración independiente." },
];

const CATEGORY_META = {
  "Pagos": { icon:CreditCard, description:"Pasarelas que reciben pagos del tenant." },
  "Comunicaciones": { icon:MessageCircle, description:"Mensajería y canales de contacto." },
  "Ads": { icon:Megaphone, description:"Publicidad y gestión de campañas." },
  "Web": { icon:Globe, description:"Sitio web, formularios y comercio." },
  "IA": { icon:Bot, description:"Proveedores de modelos y servicios de inteligencia artificial." },
  "Portal pacientes": { icon:Smartphone, description:"Aplicaciones conectadas a la experiencia del paciente." },
  "Conocimiento": { icon:BookOpen, description:"Fuentes de conocimiento para asistentes." },
  "Productividad": { icon:CalendarDays, description:"Herramientas de agenda y productividad." },
  "Marketing": { icon:BarChart3, description:"Perfiles y canales de presencia digital." },
};

const STATUS_STYLE = {
  "Integración operativa":"bg-emerald-50 text-emerald-700",
  "Configuración existente":"bg-sky-50 text-sky-700",
  "Configuración existente · pruebas":"bg-sky-50 text-sky-700",
  "Disponible vía Zernio":"bg-sky-50 text-sky-700",
  "Parcial · dependencias presentes":"bg-amber-50 text-amber-700",
  "Parcial · atribución disponible":"bg-amber-50 text-amber-700",
  "Catálogo legado · conexión no verificada":"bg-amber-50 text-amber-700",
  "Pendiente de integración":"bg-slate-100 text-slate-600",
  "Por desarrollar":"bg-slate-100 text-slate-600",
};

export default function IntegracionesCatalogo() {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("az");
  const [grouped, setGrouped] = useState(true);
  const [expanded, setExpanded] = useState("zernio");
  const [showZernio, setShowZernio] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase("es");
    return CATALOG.filter(x => !q || [x.name,x.category,x.description,x.status].join(" ").toLocaleLowerCase("es").includes(q))
      .sort((a,b) => sort === "az" ? a.name.localeCompare(b.name,"es") : b.name.localeCompare(a.name,"es"));
  }, [search,sort]);

  const categories = useMemo(() => [...new Set(filtered.map(x=>x.category))].sort((a,b)=>a.localeCompare(b,"es")), [filtered]);
  const renderCard = (item) => {
    const Icon = item.category === "Pagos" ? CreditCard : item.category === "Comunicaciones" ? MessageCircle : item.category === "Ads" ? Megaphone : item.category === "Web" ? Globe : item.category === "IA" ? Bot : item.category === "Portal pacientes" ? Smartphone : item.category === "Conocimiento" ? BookOpen : item.category === "Productividad" ? CalendarDays : item.category === "Marketing" ? BarChart3 : Plug;
    const open = expanded === item.id;
    return <article key={item.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <button onClick={()=>setExpanded(open ? "" : item.id)} className="flex w-full items-center gap-3 p-4 text-left hover:bg-slate-50">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700"><Icon className="h-5 w-5"/></span>
        <span className="min-w-0 flex-1"><span className="block font-semibold text-slate-800">{item.name}</span><span className="mt-0.5 block text-xs text-slate-500">{item.description}</span></span>
        <span className={`hidden rounded-full px-2.5 py-1 text-[11px] font-medium sm:inline-flex ${STATUS_STYLE[item.status] || "bg-slate-100 text-slate-600"}`}>{item.status}</span>
        {open ? <ChevronDown className="h-4 w-4 text-slate-400"/> : <ChevronRight className="h-4 w-4 text-slate-400"/>}
      </button>
      <div className="px-4 pb-3 sm:hidden"><span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${STATUS_STYLE[item.status] || "bg-slate-100 text-slate-600"}`}>{item.status}</span></div>
      {open && <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 p-4">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500"><Settings2 className="h-3.5 w-3.5"/> Modalidad: <b className="text-slate-700">{item.method}</b></div>
        <div><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Configuración requerida</p><ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{item.requirements.map(x=><li key={x}>{x}</li>)}</ul></div>
        <p className="text-xs leading-relaxed text-slate-500">{item.note}</p>
        {item.live && (
          <div className="space-y-3">
            <Button size="sm" onClick={()=>setShowZernio(v=>!v)} aria-expanded={showZernio} className="rounded-lg bg-teal-700 text-white hover:bg-teal-800">
              {showZernio ? "Ocultar configuración" : "Abrir configuración de canales"}
            </Button>
            {showZernio && (
              <section className="scroll-mt-4 space-y-3 rounded-xl border border-teal-200 bg-white p-3 sm:p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-800">Zernio · Configuración de canales</h3>
                  <Button size="sm" variant="ghost" onClick={()=>setShowZernio(false)}>Cerrar</Button>
                </div>
                <ZernioMarketing view="channels"/>
              </section>
            )}
          </div>
        )}
      </div>}
    </article>;
  };

  return <div className="space-y-5">
    <div><h2 className="text-lg font-semibold text-slate-800">Catálogo de integraciones</h2><p className="mt-1 text-sm text-slate-500">Directorio central de proveedores y aplicaciones conectables al tenant. Las etiquetas distinguen conexiones existentes de integraciones pendientes.</p></div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-2xl font-bold text-slate-800">{CATALOG.length}</p><p className="text-xs text-slate-500">Integraciones catalogadas</p></div>
      <div className="rounded-xl border border-slate-200 bg-white p-3"><p className="text-2xl font-bold text-slate-800">{CATALOG.filter(x=>["Integración operativa","Configuración existente","Configuración existente · pruebas","Disponible vía Zernio"].includes(x.status)).length}</p><p className="text-xs text-slate-500">Con soporte existente</p></div>
      <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-3 sm:col-span-1"><p className="text-2xl font-bold text-slate-800">{CATALOG.filter(x=>["Pendiente de integración","Por desarrollar"].includes(x.status)).length}</p><p className="text-xs text-slate-500">Por implementar</p></div>
    </div>
    <div className="flex flex-col gap-2 sm:flex-row">
      <div className="relative flex-1"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"/><Input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar integración..." className="rounded-xl pl-9"/></div>
      <Button variant="outline" onClick={()=>setSort(v=>v==="az"?"za":"az")} className="justify-center rounded-xl gap-2"><ArrowDownAZ className="h-4 w-4"/>{sort==="az"?"A → Z":"Z → A"}</Button>
      <Button variant="outline" onClick={()=>setGrouped(v=>!v)} className="justify-center rounded-xl gap-2"><Layers3 className="h-4 w-4"/>{grouped?"Por categoría":"Lista alfabética"}</Button>
    </div>
    {grouped ? categories.map(category => { const Meta=CATEGORY_META[category] || {icon:Plug,description:""}; const Icon=Meta.icon; return <section key={category} className="space-y-2"><div className="flex items-center gap-2 border-b border-slate-200 pb-2"><Icon className="h-4 w-4 text-teal-700"/><div className="flex-1"><h3 className="font-semibold text-slate-800">{category}</h3><p className="text-xs text-slate-500">{Meta.description}</p></div><span className="text-xs text-slate-400">{filtered.filter(x=>x.category===category).length}</span></div><div className="space-y-2">{filtered.filter(x=>x.category===category).map(renderCard)}</div></section>; }) : <section className="space-y-2">{filtered.map(renderCard)}</section>}
    {!filtered.length && <p className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">No se encontraron integraciones.</p>}
  </div>;
}
