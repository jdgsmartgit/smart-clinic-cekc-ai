import { useQuery } from "@tanstack/react-query";
import { base44 } from "@/api/base44Client";

// Lee una entidad completa por páginas de 500 (límite de consulta de la plataforma).
async function cargarPaginas(entidad, query, orden) {
  const todo = [];
  for (let pagina = 0; pagina < 10; pagina++) {
    const lote = await base44.entities[entidad].filter(query, orden, 500, pagina * 500);
    const filas = Array.isArray(lote) ? lote : (lote?.items ?? []);
    todo.push(...filas);
    if (filas.length < 500) break;
  }
  return todo;
}

// Catálogo para los selectores del módulo. Los servicios invasivos no se muestran en ninguna vista.
export function useCatalogoPromociones(tenantId) {
  return useQuery({
    queryKey: ["catalogo_promociones", tenantId],
    enabled: !!tenantId,
    staleTime: 60000,
    queryFn: async () => {
      const [servicios, productosLegacy, inventario, empresas, sedes] = await Promise.all([
        cargarPaginas("Servicio", { tenant_id: tenantId }, "nombre"),
        cargarPaginas("Producto", { tenant_id: tenantId }, "nombre"),
        cargarPaginas("Inventario", { tenant_id: tenantId, venta_publica: true }, "nombre"),
        cargarPaginas("Empresa", { tenant_id: tenantId }, "nombre"),
        cargarPaginas("Sede", { tenant_id: tenantId }, "nombre"),
      ]);
      // El selector incluye el catálogo comercial actual (Inventario) y conserva productos legacy.
      const productos = [...productosLegacy, ...inventario.filter((p) => p.venta_publica === true)];
      const serviciosVisibles = servicios.filter((s) => s.is_invasive !== true && s.archivado !== true && s.tipo_servicio_especial !== "COMODIN_AGENDA");
      const categorias = [...new Set([
        ...serviciosVisibles.map((s) => s.tipo_servicio),
        ...productos.map((p) => p.categoria),
      ].filter(Boolean))].sort().map((c) => ({ value: c, label: c }));
      return {
        servicios: serviciosVisibles.map((s) => ({ value: s.id, label: s.nombre })),
        productos: productos.map((p) => ({ value: p.id, label: p.nombre })),
        categorias,
        empresas: empresas.map((e) => ({ value: e.id, label: e.nombre || e.nombre_comercial || e.razon_social || e.id })),
        sedes,
      };
    },
  });
}