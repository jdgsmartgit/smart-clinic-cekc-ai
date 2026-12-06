import React, { useState } from "react";
import { Dialog, DialogContent } from "@/components/ui/dialog";

/**
 * Imagen ampliable para avatares y fotografías de perfil.
 * Abre una vista modal adaptable a escritorio y móvil.
 */
export default function PhotoLightbox({ src, alt = "Fotografía", className = "", imageClassName = "" }) {
  const [open, setOpen] = useState(false);
  if (!src) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Ampliar fotografía de ${alt}`}
        title="Ampliar fotografía"
        className={`inline-flex shrink-0 cursor-zoom-in rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 ${className}`}
      >
        <img src={src} alt={alt} className={imageClassName || "h-full w-full rounded-full object-cover"} />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          aria-label={`Fotografía ampliada: ${alt}`}
          className="flex h-[min(92dvh,900px)] w-[calc(100vw-1.5rem)] max-w-5xl items-center justify-center overflow-hidden border-0 bg-black/95 p-3 shadow-2xl sm:w-[calc(100vw-3rem)] sm:p-6"
        >
          <img
            src={src}
            alt={alt}
            className="max-h-[calc(92dvh-3rem)] max-w-full object-contain"
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
