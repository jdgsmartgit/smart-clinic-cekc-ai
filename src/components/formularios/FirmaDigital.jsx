import React, { useRef, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Trash2, Check } from "lucide-react";

export default function FirmaDigital({ onFirma, firmaExistente = null, disabled = false }) {
  const canvasRef = useRef(null);
  const [dibujando, setDibujando] = useState(false);
  const [tieneFirma, setTieneFirma] = useState(false);
  const [firmado, setFirmado] = useState(!!firmaExistente);

  useEffect(() => {
    if (firmaExistente && canvasRef.current) {
      const img = new Image();
      img.onload = () => {
        const ctx = canvasRef.current.getContext("2d");
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        ctx.drawImage(img, 0, 0);
        setTieneFirma(true);
      };
      img.src = firmaExistente;
    }
  }, [firmaExistente]);

  const getPos = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (canvasRef.current.width / rect.width),
      y: (clientY - rect.top) * (canvasRef.current.height / rect.height)
    };
  };

  const startDraw = (e) => {
    if (disabled || firmado) return;
    e.preventDefault();
    setDibujando(true);
    const ctx = canvasRef.current.getContext("2d");
    const pos = getPos(e);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  };

  const draw = (e) => {
    if (!dibujando || disabled || firmado) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext("2d");
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1e293b";
    const pos = getPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    setTieneFirma(true);
  };

  const endDraw = () => setDibujando(false);

  const limpiar = () => {
    const ctx = canvasRef.current.getContext("2d");
    ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    setTieneFirma(false);
    setFirmado(false);
    onFirma(null);
  };

  const confirmarFirma = () => {
    const dataUrl = canvasRef.current.toDataURL("image/png");
    setFirmado(true);
    onFirma(dataUrl);
  };

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-slate-700">Firma digital</p>
      <div className="relative">
        <canvas
          ref={canvasRef}
          width={600}
          height={150}
          className={`w-full border-2 rounded-xl bg-white touch-none ${firmado ? "border-green-400 bg-green-50/30" : "border-dashed border-slate-300"} ${disabled || firmado ? "cursor-default" : "cursor-crosshair"}`}
          onMouseDown={startDraw}
          onMouseMove={draw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={draw}
          onTouchEnd={endDraw}
        />
        {!tieneFirma && !firmado && (
          <p className="absolute inset-0 flex items-center justify-center text-slate-400 text-sm pointer-events-none">
            Dibuje su firma aquí
          </p>
        )}
        {firmado && (
          <div className="absolute top-2 right-2 flex items-center gap-1.5 bg-green-100 text-green-700 text-xs px-2 py-1 rounded-full">
            <Check className="w-3 h-3" /> Firmado
          </div>
        )}
      </div>
      <div className="flex gap-2">
        {!firmado && tieneFirma && (
          <Button size="sm" onClick={confirmarFirma} className="bg-green-500 hover:bg-green-600 text-white rounded-lg gap-1.5">
            <Check className="w-3.5 h-3.5" /> Confirmar firma
          </Button>
        )}
        {!disabled && (tieneFirma || firmado) && (
          <Button size="sm" variant="outline" onClick={limpiar} className="rounded-lg gap-1.5 text-red-500 hover:text-red-600 hover:bg-red-50">
            <Trash2 className="w-3.5 h-3.5" /> Limpiar
          </Button>
        )}
      </div>
    </div>
  );
}