import { useRef, useState } from "react";
import { Download, Upload, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel
} from "@/components/ui/dropdown-menu";
import { base44 } from "@/api/base44Client";
import { toast } from "sonner";

// columns: [{ key, label }]
// data: array of objects
// onImport(rows): called with parsed rows after import
export default function ImportExportButtons({ columns, data = [], onImport, entityName = "datos", iconOnlyOnMobile = false, importToast = true }) {
  const fileRef = useRef();
  const [importing, setImporting] = useState(false);

  // ── Export CSV ──────────────────────────────────────────────────────────────
  const exportCSV = () => {
    const header = columns.map(c => `"${c.label}"`).join(",");
    const rows = data.map(row =>
      columns.map(c => {
        const val = row[c.key] ?? "";
        return `"${String(val).replace(/"/g, '""')}"`;
      }).join(",")
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    downloadBlob(blob, `${entityName}.csv`);
    toast.success("CSV exportado");
  };

  // ── Export Excel (HTML table → .xls) ───────────────────────────────────────
  const exportExcel = () => {
    const th = columns.map(c => `<th>${c.label}</th>`).join("");
    const trs = data.map(row =>
      "<tr>" + columns.map(c => `<td>${row[c.key] ?? ""}</td>`).join("") + "</tr>"
    ).join("");
    const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"/></head><body><table>${th ? "<tr>" + th + "</tr>" : ""}${trs}</table></body></html>`;
    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8;" });
    downloadBlob(blob, `${entityName}.xls`);
    toast.success("Excel exportado");
  };

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Import ──────────────────────────────────────────────────────────────────
  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    fileRef.current.value = "";
    setImporting(true);
    try {
      const { file_url } = await base44.integrations.Core.UploadFile({ file });
      const jsonSchema = {
        type: "object",
        properties: Object.fromEntries(columns.map(c => [c.key, { type: "string", title: c.label }]))
      };
      const result = await base44.integrations.Core.ExtractDataFromUploadedFile({ file_url, json_schema: jsonSchema });
      if (result.status !== "success") throw new Error(result.details || "Error al procesar el archivo");
      const rows = Array.isArray(result.output) ? result.output : [result.output];
      await onImport(rows);
      if (importToast) toast.success(`${rows.length} registros importados`);
    } catch (err) {
      toast.error("Error al importar: " + err.message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="flex gap-2">
      {/* Export */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" aria-label="Exportar" title="Exportar" className={`rounded-xl gap-2 ${iconOnlyOnMobile ? "max-lg:h-9 max-lg:w-9 max-lg:px-0 max-lg:gap-0" : ""}`}>
            <Download className="w-4 h-4" />{iconOnlyOnMobile ? <span className="hidden lg:inline">Exportar</span> : " Exportar"}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel className="text-xs text-slate-500">Formato</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={exportCSV}>
            <FileSpreadsheet className="w-4 h-4 mr-2 text-green-600" /> Exportar CSV
          </DropdownMenuItem>
          <DropdownMenuItem onClick={exportExcel}>
            <FileSpreadsheet className="w-4 h-4 mr-2 text-blue-600" /> Exportar Excel (.xls)
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Import */}
      <Button
        variant="outline"
        size="sm"
        className={`rounded-xl gap-2 ${iconOnlyOnMobile ? "max-lg:h-9 max-lg:w-9 max-lg:px-0 max-lg:gap-0" : ""}`}
        aria-label="Importar"
        title="Importar"
        disabled={importing}
        onClick={() => fileRef.current?.click()}
      >
        {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
        {iconOnlyOnMobile ? <span className="hidden lg:inline">Importar</span> : "Importar"}
      </Button>
      <input
        ref={fileRef}
        type="file"
        accept=".csv,.xls,.xlsx"
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}