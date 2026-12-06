// Lectura de la base de conocimiento en Notion para el agente del CRM Inbox.
const NOTION_BASE = "https://api.notion.com/v1";
const NOTION_VERSION = "2025-09-03";
export const MAX_NOTION_FUENTES = 8;
const MAX_NOTION_CARACTERES_POR_FUENTE = 4500;
const MAX_NOTION_CARACTERES_TOTAL = 24000;
const MAX_NOTION_PAGINAS_BLOQUES = 10;
const MAX_NOTION_PROFUNDIDAD = 3;
const NOTION_MAESTRO_SERVICIOS_ID = "e4d8d521b437421192abbcbdba523639";
const NOTION_MAESTRO_SERVICIOS_DATA_SOURCE = "8ca4d231-a8e7-4f46-917b-ce67d481b816";

const texto = (valor) => String(valor ?? "").trim();

function idDeNotion(fuente) {
  const limpio = texto(fuente);
  const sinGuiones = limpio.match(/([0-9a-fA-F]{32})/);
  if (sinGuiones) return sinGuiones[1];
  const conGuiones = limpio.match(/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/);
  return conGuiones ? conGuiones[1] : "";
}

async function notionFetch(path, token, options = {}) {
  const response = await fetch(`${NOTION_BASE}${path}`, {
    ...options,
    signal: AbortSignal.timeout(15000),
    headers: {
      Authorization: `Bearer ${token}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  if (!response.ok) {
    const detalle = await response.text();
    throw new Error(`Notion ${response.status}: ${detalle.slice(0, 180)}`);
  }
  return response.json();
}

function textoRich(rich) {
  return (Array.isArray(rich) ? rich : []).map((item) => item?.plain_text || "").join("").trim();
}

function textoPropiedad(prop) {
  if (!prop) return "";
  if (prop.type === "title") return textoRich(prop.title);
  if (prop.type === "rich_text") return textoRich(prop.rich_text);
  if (prop.type === "number") return prop.number == null ? "" : String(prop.number);
  if (prop.type === "select") return prop.select?.name || "";
  if (prop.type === "status") return prop.status?.name || "";
  if (prop.type === "multi_select") return (prop.multi_select || []).map((o) => o.name).join(", ");
  if (prop.type === "date") return prop.date?.start || "";
  if (prop.type === "checkbox") return prop.checkbox ? "sí" : "no";
  if (prop.type === "url") return prop.url || "";
  if (prop.type === "email") return prop.email || "";
  if (prop.type === "phone_number") return prop.phone_number || "";
  if (prop.type === "formula") {
    const formula = prop.formula || {};
    if (formula.string != null) return formula.string;
    if (formula.number != null) return String(formula.number);
    if (formula.boolean != null) return formula.boolean ? "sí" : "no";
    return formula.date?.start || "";
  }
  if (prop.type === "rollup") {
    const rollup = prop.rollup || {};
    if (rollup.type === "number") return rollup.number == null ? "" : String(rollup.number);
    if (rollup.type === "date") return rollup.date?.start || "";
    if (rollup.type === "array") return (rollup.array || []).map(textoPropiedad).filter(Boolean).join(", ");
    return "";
  }
  if (prop.type === "relation") return (prop.relation || []).map((item) => item.id).join(", ");
  if (prop.type === "people") return (prop.people || []).map((item) => item.name || item.id).join(", ");
  if (prop.type === "files") return (prop.files || []).map((item) => item.name).filter(Boolean).join(", ");
  if (prop.type === "created_by" || prop.type === "last_edited_by") return prop[prop.type]?.name || "";
  if (prop.type === "created_time" || prop.type === "last_edited_time") return prop[prop.type] || "";
  if (prop.type === "unique_id") return prop.unique_id ? [prop.unique_id.prefix, prop.unique_id.number].filter(Boolean).join("-") : "";
  return "";
}

function tituloDePagina(pagina) {
  const props = Object.values(pagina?.properties || {});
  const titulo = props.find((prop) => prop?.type === "title");
  return textoPropiedad(titulo) || "";
}

async function leerBloques(id, token, profundidad = 0) {
  const lineas = [];
  let cursor = "";
  let paginas = 0;
  do {
    const query = new URLSearchParams({ page_size: "100" });
    if (cursor) query.set("start_cursor", cursor);
    const data = await notionFetch("/blocks/" + id + "/children?" + query.toString(), token);
    for (const bloque of data?.results || []) {
      const tipo = String(bloque?.type || "");
      const contenido = textoRich(bloque?.[tipo]?.rich_text);
      if (contenido) {
        lineas.push(tipo.startsWith("heading") ? "## " + contenido : tipo.startsWith("bulleted") || tipo.startsWith("numbered") ? "- " + contenido : contenido);
      }
      if (bloque?.has_children && profundidad < MAX_NOTION_PROFUNDIDAD) {
        const hijos = await leerBloques(bloque.id, token, profundidad + 1);
        if (hijos) lineas.push(hijos);
      }
    }
    cursor = data?.has_more ? data?.next_cursor || "" : "";
    paginas += 1;
  } while (cursor && paginas < MAX_NOTION_PAGINAS_BLOQUES);
  if (cursor) lineas.push("[Aviso: contenido adicional no leído por límite de paginación]");
  return lineas.join("\n").trim();
}

export async function leerFuenteNotion(fuente, token) {
  const id = idDeNotion(fuente);
  if (!id) throw new Error("Enlace o ID de Notion no reconocido.");

  let pagina = null;
  let errorPagina = null;
  try { pagina = await notionFetch(`/pages/${id}`, token); } catch (error) { errorPagina = error; }
  if (pagina) {
    const cuerpo = await leerBloques(id, token);
    const titulo = tituloDePagina(pagina) || "Página de Notion";
    return {
      titulo, contenido: cuerpo, url: pagina.url || "", tipo: "Página",
      registros: 1, data_sources: 0, propiedades: 0,
      diagnostico: cuerpo ? "Página y bloques leídos correctamente." : "La página existe, pero no contiene bloques de texto legibles.",
    };
  }

  let base = null;
  let errorBase = null;
  try { base = await notionFetch(`/databases/${id}`, token); } catch (error) { errorBase = error; }
  if (!base) {
    const detalle = texto(errorBase?.message || errorPagina?.message);
    throw new Error(detalle || "No se pudo leer la página ni la base de datos. Verifica el enlace y los permisos de la integración.");
  }

  const fuentes = Array.isArray(base.data_sources) ? base.data_sources : [];
  if (!fuentes.length) {
    return {
      titulo: `Base de datos ${textoRich(base.title) || "de Notion"}`, contenido: "", url: base.url || "",
      tipo: "Base de datos", registros: 0, data_sources: 0, propiedades: 0,
      diagnostico: "La base existe, pero la API no devolvió data sources. Revisa el acceso y la estructura de la base.",
    };
  }

  const filas = [];
  let totalRegistros = 0;
  let totalPropiedades = 0;
  let truncado = false;
  const diagnosticos = [];
  for (const ds of fuentes.slice(0, 5)) {
    let esquema = null;
    try { esquema = await notionFetch("/data_sources/" + ds.id, token); } catch (error) {
      diagnosticos.push("No se pudo leer el esquema de una fuente: " + texto(error?.message).slice(0, 140));
    }
    totalPropiedades += Object.keys(esquema?.properties || {}).length;
    let cursor = "";
    let paginas = 0;
    do {
      const consulta = await notionFetch("/data_sources/" + ds.id + "/query", token, {
        method: "POST",
        body: JSON.stringify({ page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) }),
      });
      for (const fila of consulta?.results || []) {
        totalRegistros += 1;
        const valores = Object.entries(fila?.properties || {}).map(([nombre, propiedad]) => {
          const valor = textoPropiedad(propiedad);
          return valor ? nombre + ": " + valor : "";
        }).filter(Boolean);
        const tituloFila = tituloDePagina(fila);
        if (tituloFila && !valores.some((v) => v.includes(tituloFila))) valores.unshift("Nombre: " + tituloFila);
        filas.push(valores.length ? valores.join(" · ") : "[Registro sin propiedades de texto compatibles]");
      }
      cursor = consulta?.has_more ? consulta?.next_cursor || "" : "";
      paginas += 1;
    } while (cursor && paginas < 5);
    if (cursor) {
      truncado = true;
      filas.push("[Aviso: base de datos truncada por límite de paginación]");
    }
  }
  const contenido = filas.join("\n").trim();
  const diagnostico = diagnosticos.join(" ") || (totalRegistros
    ? `${totalRegistros} registros consultados; ${totalPropiedades} propiedades detectadas.`
    : "La base fue accesible, pero no devolvió registros. Comprueba que tenga filas y que la integración pueda verlas.");
  return {
    titulo: `Base de datos ${textoRich(base.title) || "de Notion"}`,
    contenido, url: base.url || "", tipo: "Base de datos",
    registros: totalRegistros, data_sources: fuentes.length, propiedades: totalPropiedades,
    truncado, diagnostico,
  };
}

export async function tokenNotion(base44) {
  try {
    const conexion = await base44.asServiceRole.connectors.getConnection("notion");
    return conexion?.accessToken || "";
  } catch {
    return "";
  }
}

export async function contextoNotion(base44, config) {
  const fuentesConfiguradas = (Array.isArray(config?.notion_fuentes) ? config.notion_fuentes : []).map(texto).filter(Boolean).slice(0, MAX_NOTION_FUENTES);
  const fuentes = fuentesConfiguradas.filter((fuente) => idDeNotion(fuente).toLowerCase() !== NOTION_MAESTRO_SERVICIOS_ID);
  if (!fuentes.length) return { conectado: false, contenido: "", etiquetas: [], fuentes_leidas: 0, fuentes_configuradas: fuentesConfiguradas.length, errores: [] };

  const token = await tokenNotion(base44);
  if (!token) return { conectado: false, contenido: "", etiquetas: [], fuentes_leidas: 0, fuentes_configuradas: fuentesConfiguradas.length, errores: ["No hay conexión OAuth disponible con Notion."] };

  const partes = [];
  const etiquetas = [];
  const errores = [];
  let total = 0;
  let truncado = false;
  for (const fuente of fuentes) {
    try {
      const leido = await leerFuenteNotion(fuente, token);
      if (!leido?.contenido) {
        errores.push("La fuente " + (leido?.titulo || fuente) + " no contiene texto legible.");
        continue;
      }
      const disponible = Math.max(0, MAX_NOTION_CARACTERES_TOTAL - total);
      if (!disponible) {
        truncado = true;
        continue;
      }
      const limiteFuente = Math.min(MAX_NOTION_CARACTERES_POR_FUENTE, disponible);
      const recorte = leido.contenido.slice(0, limiteFuente);
      if (recorte.length < leido.contenido.length) truncado = true;
      partes.push("### " + leido.titulo + "\n" + recorte);
      etiquetas.push({ tipo: "Notion", etiqueta: leido.titulo });
      total += recorte.length;
    } catch (error) {
      errores.push("No se pudo leer " + fuente + ": " + texto(error?.message).slice(0, 180));
    }
  }
  let contenidoSeguro = partes.join("\n\n");
  // Defensa en profundidad: retirar de Notion cualquier línea que mencione servicios invasivos del tenant.
  try {
    const invasivos = await base44.asServiceRole.entities.Servicio.filter({ tenant_id: config?.tenant_id, is_invasive: true }, null, 500);
    const nombresInvasivos = (invasivos || []).map((servicio) => texto(servicio?.nombre).toLocaleLowerCase()).filter(Boolean);
    if (nombresInvasivos.length) {
      contenidoSeguro = contenidoSeguro.split("\n").filter((linea) => !nombresInvasivos.some((nombre) => linea.toLocaleLowerCase().includes(nombre))).join("\n");
    }
  } catch (error) {
    // Ante fallo de lectura, el prompt conserva la restricción absoluta; no se expone el catálogo invasivo.
    console.error("No se pudo aplicar el filtro de servicios invasivos a Notion:", texto(error?.message));
    contenidoSeguro = "";
  }
  return {
    conectado: true,
    contenido: contenidoSeguro,
    etiquetas,
    fuentes_leidas: etiquetas.length,
    fuentes_configuradas: fuentesConfiguradas.length,
    fuentes_contexto_general: fuentes.length,
    errores,
    truncado,
    maestro_seleccionado_por_ficha: true,
  };
}

export async function contextoNotionServicio(base44, config, servicio) {
  const servicioId = texto(servicio?.id);
  if (!servicioId || !config?.tenant_id) {
    return { contenido: "", estado: "SIN_SERVICIO_IDENTIFICADO", registros: 0, motivo: "No existe un servicio Smart Clinik identificado para correlacionar con el Maestro." };
  }
  if (texto(servicio?.tenant_id) !== texto(config.tenant_id)) {
    return { contenido: "", estado: "TENANT_NO_COINCIDE", registros: 0, servicio_id: servicioId, motivo: "El servicio no pertenece al tenant de la configuración; se bloquea la consulta al Maestro." };
  }
  const fuentes = (Array.isArray(config?.notion_fuentes) ? config.notion_fuentes : []).map(texto);
  if (!fuentes.some((fuente) => idDeNotion(fuente).toLowerCase() === NOTION_MAESTRO_SERVICIOS_ID)) {
    return { contenido: "", estado: "MAESTRO_NO_CONFIGURADO", registros: 0, motivo: "El Maestro oficial no está incluido en notion_fuentes." };
  }
  const token = await tokenNotion(base44);
  if (!token) return { contenido: "", estado: "SIN_CONEXION", registros: 0, motivo: "No hay conexión OAuth disponible con Notion." };

  try {
    const respuesta = await notionFetch("/data_sources/" + NOTION_MAESTRO_SERVICIOS_DATA_SOURCE + "/query", token, {
      method: "POST",
      body: JSON.stringify({ page_size: 2, filter: { property: "ID Smart Clinik", rich_text: { equals: servicioId } } }),
    });
    const filas = Array.isArray(respuesta?.results) ? respuesta.results : [];
    if (filas.length === 0) return { contenido: "", estado: "NO_ENCONTRADO", registros: 0, servicio_id: servicioId, motivo: "No existe una ficha en el Maestro oficial con este ID Smart Clinik." };
    if (filas.length !== 1) return { contenido: "", estado: "DUPLICADO", registros: filas.length, servicio_id: servicioId, motivo: "El ID Smart Clinik tiene más de una ficha; se bloquea la incorporación ambigua." };

    const fila = filas[0];
    const propiedades = Object.entries(fila?.properties || {}).map(([nombre, propiedad]) => {
      const valor = textoPropiedad(propiedad);
      return valor ? nombre + ": " + valor : "";
    }).filter(Boolean);
    const titulo = tituloDePagina(fila);
    const incluye = textoPropiedad(fila?.properties?.Incluye);
    const estado = textoPropiedad(fila?.properties?.Estado);
    const estadoConocimiento = textoPropiedad(fila?.properties?.["Estado de conocimiento"]);
    const contenido = [
      "FICHA INDIVIDUAL DEL MAESTRO OFICIAL DE SERVICIOS CEKC",
      "ID Smart Clinik coincidente: " + servicioId,
      titulo ? "Nombre comercial: " + titulo : "",
      ...propiedades,
      "Regla de fuente: precio, disponibilidad comercial, sesiones y agenda se contrastan con Smart Clinik.",
    ].filter(Boolean).join("\n").slice(0, 8000);
    return { contenido, estado: "ENCONTRADO", registros: 1, servicio_id: servicioId, notion_page_id: fila.id || "", notion_url: fila.url || "", nombre: titulo, incluye, estado_maestro: estado, estado_conocimiento: estadoConocimiento, caracteres: contenido.length, fuente: "Maestro de servicios CEKC" };
  } catch (error) {
    return { contenido: "", estado: "ERROR", registros: 0, servicio_id: servicioId, motivo: "Falló la consulta selectiva del Maestro: " + texto(error?.message).slice(0, 180) };
  }
}