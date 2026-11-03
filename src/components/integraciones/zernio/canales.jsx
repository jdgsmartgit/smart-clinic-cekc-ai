import {
  Facebook,
  MessageCircle,
  Music2,
  Youtube,
  Linkedin,
  Twitter,
  AtSign,
  Pin,
  Store,
  Send,
  MessageSquare,
  MessagesSquare,
} from "lucide-react";

// Icono de Instagram con trazo degradado y fondo transparente, inspirado en su marca.
function InstagramGradientIcon({ className, ...props }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true" {...props}>
      <defs>
        <linearGradient id="instagram-gradient-stroke" x1="3" y1="21" x2="21" y2="3" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FCAF45" />
          <stop offset="0.32" stopColor="#F77737" />
          <stop offset="0.62" stopColor="#E1306C" />
          <stop offset="1" stopColor="#833AB4" />
        </linearGradient>
      </defs>
      <rect x="3" y="3" width="18" height="18" rx="5" stroke="url(#instagram-gradient-stroke)" strokeWidth="2.1" />
      <circle cx="12" cy="12" r="4.1" stroke="url(#instagram-gradient-stroke)" strokeWidth="2.1" />
      <circle cx="17.55" cy="6.55" r="1.2" fill="#C13584" />
    </svg>
  );
}

// Color de la burbuja de los mensajes enviados, según la plataforma del canal.
const CANALES = {
  instagram: { nombre: "Instagram", Icon: InstagramGradientIcon, burbuja: "bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white" },
  facebook: { nombre: "Facebook", Icon: Facebook, burbuja: "bg-[#1877F2] text-white" },
  whatsapp: { nombre: "WhatsApp", Icon: MessageCircle, burbuja: "bg-[#128C7E] text-white" },
  tiktok: { nombre: "TikTok", Icon: Music2, burbuja: "bg-slate-900 text-white" },
  youtube: { nombre: "YouTube", Icon: Youtube, burbuja: "bg-[#FF0000] text-white" },
  linkedin: { nombre: "LinkedIn", Icon: Linkedin, burbuja: "bg-[#0A66C2] text-white" },
  twitter: { nombre: "X", Icon: Twitter, burbuja: "bg-slate-900 text-white" },
  threads: { nombre: "Threads", Icon: AtSign, burbuja: "bg-slate-900 text-white" },
  pinterest: { nombre: "Pinterest", Icon: Pin, burbuja: "bg-[#E60023] text-white" },
  googlebusiness: { nombre: "Google Business", Icon: Store, burbuja: "bg-[#4285F4] text-white" },
  telegram: { nombre: "Telegram", Icon: Send, burbuja: "bg-[#229ED9] text-white" },
  imessage: { nombre: "iMessage", Icon: MessageSquare, burbuja: "bg-[#0B93F6] text-white" },
  sms: { nombre: "SMS", Icon: MessageSquare, burbuja: "bg-slate-600 text-white" },
  bluesky: { nombre: "Bluesky", Icon: MessagesSquare, burbuja: "bg-[#0085FF] text-white" },
  reddit: { nombre: "Reddit", Icon: MessagesSquare, burbuja: "bg-[#FF4500] text-white" },
};

export const ESTADOS_SEGUIMIENTO = ["Pendiente", "Resuelta"];

export function canalInfo(id) {
  return CANALES[id] || {
    nombre: id ? id.toUpperCase() : "Canal",
    Icon: MessagesSquare,
    burbuja: "bg-teal-600 text-white",
  };
}

export function inicialDe(nombre) {
  return (nombre || "?").trim().charAt(0).toUpperCase();
}