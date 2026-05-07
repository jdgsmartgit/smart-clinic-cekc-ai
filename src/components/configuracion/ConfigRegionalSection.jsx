import { useState, useEffect } from "react";
import { Globe, Save, Loader2, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useRegional } from "@/lib/RegionalContext";

const PAISES = [
  { codigo: "CO", nombre: "Colombia", idioma: "es-CO", moneda: "COP", simbolo: "$", formatoFecha: "DD/MM/YYYY", separadorDecimal: ",", separadorMiles: ".", primerDia: "lunes" },
  { codigo: "MX", nombre: "México", idioma: "es-MX", moneda: "MXN", simbolo: "$", formatoFecha: "DD/MM/YYYY", separadorDecimal: ".", separadorMiles: ",", primerDia: "lunes" },
  { codigo: "AR", nombre: "Argentina", idioma: "es-AR", moneda: "ARS", simbolo: "$", formatoFecha: "DD/MM/YYYY", separadorDecimal: ",", separadorMiles: ".", primerDia: "lunes" },
  { codigo: "CL", nombre: "Chile", idioma: "es-CL", moneda: "CLP", simbolo: "$", formatoFecha: "DD-MM-YYYY", separadorDecimal: ",", separadorMiles: ".", primerDia: "lunes" },
  { codigo: "PE", nombre: "Perú", idioma: "es-PE", moneda: "PEN", simbolo: "S/", formatoFecha: "DD/MM/YYYY", separadorDecimal: ".", separadorMiles: ",", primerDia: "lunes" },
  { codigo: "EC", nombre: "Ecuador", idioma: "es-EC", moneda: "USD", simbolo: "$", formatoFecha: "DD/MM/YYYY", separadorDecimal: ".", separadorMiles: ",", primerDia: "lunes" },
  { codigo: "VE", nombre: "Venezuela", idioma: "es-VE", moneda: "VES", simbolo: "Bs.", formatoFecha: "DD/MM/YYYY", separadorDecimal: ",", separadorMiles: ".", primerDia: "lunes" },
  { codigo: "ES", nombre: "España", idioma: "es-ES", moneda: "EUR", simbolo: "€", formatoFecha: "DD/MM/YYYY", separadorDecimal: ",", separadorMiles: ".", primerDia: "lunes" },
  { codigo: "US", nombre: "Estados Unidos", idioma: "en-US", moneda: "USD", simbolo: "$", formatoFecha: "MM/DD/YYYY", separadorDecimal: ".", separadorMiles: ",", primerDia: "domingo" },
];

const IDIOMAS = [
  { codigo: "es-CO", label: "Español (Colombia)" },
  { codigo: "es-MX", label: "Español (México)" },
  { codigo: "es-AR", label: "Español (Argentina)" },
  { codigo: "es-ES", label: "Español (España)" },
  { codigo: "en-US", label: "English (US)" },
];

const MONEDAS = [
  { codigo: "COP", nombre: "Peso colombiano", simbolo: "$" },
  { codigo: "MXN", nombre: "Peso mexicano", simbolo: "$" },
  { codigo: "ARS", nombre: "Peso argentino", simbolo: "$" },
  { codigo: "CLP", nombre: "Peso chileno", simbolo: "$" },
  { codigo: "PEN", nombre: "Sol peruano", simbolo: "S/" },
  { codigo: "USD", nombre: "Dólar estadounidense", simbolo: "$" },
  { codigo: "EUR", nombre: "Euro", simbolo: "€" },
  { codigo: "VES", nombre: "Bolívar venezolano", simbolo: "Bs." },
];

const FORMATOS_FECHA = [
  { valor: "DD/MM/YYYY", label: "DD/MM/AAAA", ejemplo: "07/05/2026" },
  { valor: "MM/DD/YYYY", label: "MM/DD/AAAA", ejemplo: "05/07/2026" },
  { valor: "YYYY-MM-DD", label: "AAAA-MM-DD (ISO)", ejemplo: "2026-05-07" },
  { valor: "DD-MM-YYYY", label: "DD-MM-AAAA", ejemplo: "07-05-2026" },
  { valor: "DD MMM YYYY", label: "DD Mmm AAAA", ejemplo: "07 May 2026" },
];

const SEPARADORES = [
  { dec: ",", miles: ".", label: "1.000.000,00 (Europa/LATAM)" },
  { dec: ".", miles: ",", label: "1,000,000.00 (EEUU)" },
  { dec: ".", miles: " ", label: "1 000 000.00 (ISO)" },
];

const DIAS_SEMANA = [
  { valor: "lunes", label: "Lunes" },
  { valor: "domingo", label: "Domingo" },
  { valor: "sabado", label: "Sábado" },
];

const LOCAL_KEY = "smartclinic_config_regional";

const DEFAULT_CONFIG = {
  pais: "CO",
  idioma: "es-CO",
  moneda: "COP",
  simbolo_moneda: "$",
  formato_fecha: "DD/MM/YYYY",
  separador_decimal: ",",
  separador_miles: ".",
  primer_dia_semana: "lunes",
  zona_horaria: "America/Bogota",
  formato_hora: "12h",
  prefijo_telefono: "+57",
};

function PreviewCard({ config }) {
  const monedaInfo = MONEDAS.find(m => m.codigo === config.moneda);
  const simbolo = monedaInfo?.simbolo || config.simbolo_moneda || "$";

  const hoy = new Date(2026, 4, 7); // 7 mayo 2026
  let fechaEjemplo = "";
  const d = String(hoy.getDate()).padStart(2, "0");
  const m = String(hoy.getMonth() + 1).padStart(2, "0");
  const y = hoy.getFullYear();
  const meses = ["", "Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
  switch (config.formato_fecha) {
    case "DD/MM/YYYY": fechaEjemplo = `${d}/${m}/${y}`; break;
    case "MM/DD/YYYY": fechaEjemplo = `${m}/${d}/${y}`; break;
    case "YYYY-MM-DD": fechaEjemplo = `${y}-${m}-${d}`; break;
    case "DD-MM-YYYY": fechaEjemplo = `${d}-${m}-${y}`; break;
    case "DD MMM YYYY": fechaEjemplo = `${d} ${meses[parseInt(m)]} ${y}`; break;
    default: fechaEjemplo = `${d}/${m}/${y}`;
  }

  const numEjemplo = `${simbolo} 1${config.separador_miles}234${config.separador_miles}567${config.separador_decimal}89`;

  return (
    <div className="bg-gradient-to-br from-teal-50 to-slate-50 border border-teal-100 rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-2 text-xs font-semibold text-teal-700 uppercase tracking-wide">
        <Info className="w-3.5 h-3.5" /> Vista previa
      </div>
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <p className="text-xs text-slate-400 mb-0.5">Fecha de hoy</p>
          <p className="font-semibold text-slate-800">{fechaEjemplo}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400 mb-0.5">Monto ejemplo</p>
          <p className="font-semibold text-teal-700">{numEjemplo}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400 mb-0.5">Formato hora</p>
          <p className="font-semibold text-slate-800">{config.formato_hora === "12h" ? "3:45 PM" : "15:45"}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400 mb-0.5">Semana inicia</p>
          <p className="font-semibold text-slate-800 capitalize">{config.primer_dia_semana}</p>
        </div>
      </div>
    </div>
  );
}

const SUGERENCIAS = [
  { icono: "🕐", titulo: "Formato de hora", desc: "12h (AM/PM) o 24h — ya incluido abajo." },
  { icono: "🌍", titulo: "Zona horaria", desc: "Importante para citas, recordatorios y registros de auditoría." },
  { icono: "📞", titulo: "Prefijo telefónico", desc: "Para validar y formatear números de contacto de pacientes." },
  { icono: "📄", titulo: "Formato de documentos de identidad", desc: "Reglas de validación según tipo de doc. del país (CC, DNI, RUT, etc.)." },
  { icono: "📊", titulo: "Número de decimales", desc: "Definir cuántos decimales se muestran en precios e inventario." },
  { icono: "📅", titulo: "Año fiscal", desc: "Mes de inicio del año fiscal para reportes contables." },
  { icono: "✉️", titulo: "Idioma de comunicaciones", desc: "Idioma para emails y mensajes automáticos a pacientes." },
  { icono: "⚖️", titulo: "Unidades del sistema", desc: "Métrico (kg/cm) o imperial (lb/in) para medidas corporales." },
];

export default function ConfigRegionalSection() {
  const { config: configCtx, recargar } = useRegional();
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [registroId, setRegistroId] = useState(null);
  const [saving, setSaving] = useState(false);

  // Sincronizar estado local con lo que carga el contexto (BD)
  useEffect(() => {
    setConfig({ ...DEFAULT_CONFIG, ...configCtx });
  }, [configCtx]);

  const set = (key, val) => setConfig(p => ({ ...p, [key]: val }));

  const handlePaisChange = (codigo) => {
    const pais = PAISES.find(p => p.codigo === codigo);
    if (!pais) return;
    setConfig(p => ({
      ...p,
      pais: codigo,
      idioma: pais.idioma,
      moneda: pais.moneda,
      simbolo_moneda: pais.simbolo,
      formato_fecha: pais.formatoFecha,
      separador_decimal: pais.separadorDecimal,
      separador_miles: pais.separadorMiles,
      primer_dia_semana: pais.primerDia,
    }));
  };

  const handleGuardar = async () => {
    setSaving(true);
    try {
      // Buscar si ya existe un registro en BD
      const registros = await base44.entities.ConfiguracionRegional.list();
      const { id: _id, created_date: _cd, updated_date: _ud, created_by: _cb, ...dataSinMeta } = config;
      if (registros && registros.length > 0) {
        await base44.entities.ConfiguracionRegional.update(registros[0].id, dataSinMeta);
      } else {
        await base44.entities.ConfiguracionRegional.create(dataSinMeta);
      }
      // Actualizar localStorage como caché rápido
      localStorage.setItem(LOCAL_KEY, JSON.stringify(dataSinMeta));
      // Refrescar contexto global para que todo el sistema se actualice
      await recargar();
      toast.success("Configuración regional guardada y aplicada al sistema");
    } catch (e) {
      toast.error("Error al guardar: " + e.message);
    }
    setSaving(false);
  };

  const monedaActual = MONEDAS.find(m => m.codigo === config.moneda);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center">
          <Globe className="w-5 h-5 text-teal-600" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-800">Configuración Regional</h2>
          <p className="text-xs text-slate-500">Adapta el sistema a tu país, idioma y formatos locales.</p>
        </div>
      </div>

      {/* Atajo rápido por país */}
      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2">
        <Label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">
          🌎 Configuración rápida por País
        </Label>
        <p className="text-xs text-slate-400">Selecciona tu país para autocompletar todos los campos con los valores recomendados.</p>
        <Select value={config.pais} onValueChange={handlePaisChange}>
          <SelectTrigger className="rounded-xl mt-1 bg-white">
            <SelectValue placeholder="Selecciona un país..." />
          </SelectTrigger>
          <SelectContent>
            {PAISES.map(p => (
              <SelectItem key={p.codigo} value={p.codigo}>
                {p.nombre}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Vista previa */}
      <PreviewCard config={config} />

      {/* Grid de configuraciones */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

        <div>
          <Label className="text-xs">Idioma del sistema</Label>
          <Select value={config.idioma} onValueChange={v => set("idioma", v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              {IDIOMAS.map(i => <SelectItem key={i.codigo} value={i.codigo}>{i.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs">Moneda</Label>
          <Select value={config.moneda} onValueChange={v => {
            const mon = MONEDAS.find(m => m.codigo === v);
            setConfig(p => ({ ...p, moneda: v, simbolo_moneda: mon?.simbolo || p.simbolo_moneda }));
          }}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              {MONEDAS.map(m => (
                <SelectItem key={m.codigo} value={m.codigo}>
                  <span className="font-mono text-teal-600 mr-2">{m.simbolo}</span>{m.codigo} · {m.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {monedaActual && (
            <p className="text-xs text-slate-400 mt-1">Símbolo: <span className="font-mono font-bold text-teal-600">{monedaActual.simbolo}</span></p>
          )}
        </div>

        <div>
          <Label className="text-xs">Formato de fecha</Label>
          <Select value={config.formato_fecha} onValueChange={v => set("formato_fecha", v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              {FORMATOS_FECHA.map(f => (
                <SelectItem key={f.valor} value={f.valor}>
                  <span className="font-mono text-xs">{f.label}</span>
                  <span className="text-slate-400 ml-2 text-xs">· ej: {f.ejemplo}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs">Separadores numéricos</Label>
          <Select
            value={`${config.separador_decimal}|${config.separador_miles}`}
            onValueChange={v => {
              const [dec, miles] = v.split("|");
              setConfig(p => ({ ...p, separador_decimal: dec, separador_miles: miles }));
            }}
          >
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              {SEPARADORES.map((s, i) => (
                <SelectItem key={i} value={`${s.dec}|${s.miles}`}>
                  <span className="font-mono text-xs">{s.label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-slate-400 mt-1">
            Decimal: <span className="font-mono font-bold">{config.separador_decimal}</span>
            {" · "}Miles: <span className="font-mono font-bold">{config.separador_miles}</span>
          </p>
        </div>

        <div>
          <Label className="text-xs">Primer día de la semana</Label>
          <Select value={config.primer_dia_semana} onValueChange={v => set("primer_dia_semana", v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              {DIAS_SEMANA.map(d => <SelectItem key={d.valor} value={d.valor}>{d.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs">Formato de hora</Label>
          <Select value={config.formato_hora} onValueChange={v => set("formato_hora", v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="12h">12 horas (3:45 PM)</SelectItem>
              <SelectItem value="24h">24 horas (15:45)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs">Zona horaria</Label>
          <Select value={config.zona_horaria} onValueChange={v => set("zona_horaria", v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="America/Bogota">América/Bogotá (UTC-5)</SelectItem>
              <SelectItem value="America/Mexico_City">América/Ciudad de México (UTC-6)</SelectItem>
              <SelectItem value="America/Buenos_Aires">América/Buenos Aires (UTC-3)</SelectItem>
              <SelectItem value="America/Santiago">América/Santiago (UTC-4)</SelectItem>
              <SelectItem value="America/Lima">América/Lima (UTC-5)</SelectItem>
              <SelectItem value="America/Guayaquil">América/Guayaquil (UTC-5)</SelectItem>
              <SelectItem value="America/Caracas">América/Caracas (UTC-4)</SelectItem>
              <SelectItem value="Europe/Madrid">Europa/Madrid (UTC+1)</SelectItem>
              <SelectItem value="America/New_York">América/Nueva York (UTC-5)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-xs">Prefijo telefónico del país</Label>
          <Select value={config.prefijo_telefono} onValueChange={v => set("prefijo_telefono", v)}>
            <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="+57">+57 Colombia</SelectItem>
              <SelectItem value="+52">+52 México</SelectItem>
              <SelectItem value="+54">+54 Argentina</SelectItem>
              <SelectItem value="+56">+56 Chile</SelectItem>
              <SelectItem value="+51">+51 Perú</SelectItem>
              <SelectItem value="+593">+593 Ecuador</SelectItem>
              <SelectItem value="+58">+58 Venezuela</SelectItem>
              <SelectItem value="+34">+34 España</SelectItem>
              <SelectItem value="+1">+1 Estados Unidos</SelectItem>
            </SelectContent>
          </Select>
        </div>

      </div>

      {/* Guardar */}
      <div className="pt-4 border-t border-slate-100">
        <Button onClick={handleGuardar} disabled={saving} className="bg-teal-500 hover:bg-teal-600 text-white rounded-xl">
          {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
          Guardar Configuración Regional
        </Button>
      </div>

      {/* Sugerencias */}
      <div className="border border-amber-100 bg-amber-50/50 rounded-2xl p-4 space-y-3">
        <p className="text-xs font-semibold text-amber-700 uppercase tracking-wide">💡 Otras configuraciones recomendadas para esta sección</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {SUGERENCIAS.map((s, i) => (
            <div key={i} className="flex items-start gap-2.5 p-2.5 bg-white rounded-xl border border-amber-100">
              <span className="text-lg leading-none">{s.icono}</span>
              <div>
                <p className="text-xs font-semibold text-slate-700">{s.titulo}</p>
                <p className="text-xs text-slate-400 mt-0.5">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}