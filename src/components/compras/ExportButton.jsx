import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function toCSV(rows, headers) {
  const escape = (v) => {
    const s = String(v ?? "");
    return s.includes(",") || s.includes('"') || s.includes("\n")
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const lines = [
    headers.map(h => escape(h.label)).join(","),
    ...rows.map(row => headers.map(h => escape(row[h.key])).join(",")),
  ];
  return lines.join("\r\n");
}

function toExcel(rows, headers) {
  const ths = headers.map(h => `<th>${h.label}</th>`).join("");
  const trs = rows.map(row =>
    `<tr>${headers.map(h => `<td>${row[h.key] ?? ""}</td>`).join("")}</tr>`
  ).join("");
  return `<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
}

function download(content, filename, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ExportButton({ data, headers, filename = "exportacion" }) {
  const handleCSV = () => {
    download(toCSV(data, headers), `${filename}.csv`, "text/csv;charset=utf-8;");
  };

  const handleExcel = () => {
    download(
      "\uFEFF" + toExcel(data, headers),
      `${filename}.xls`,
      "application/vnd.ms-excel;charset=utf-8;"
    );
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="rounded-xl gap-2 text-xs h-9 border-slate-200">
          <Download className="w-3.5 h-3.5" /> Exportar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuItem onClick={handleCSV} className="text-sm cursor-pointer">
          CSV (.csv)
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleExcel} className="text-sm cursor-pointer">
          Excel (.xls)
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}