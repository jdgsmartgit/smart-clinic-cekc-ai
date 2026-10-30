import {
  Instagram,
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

const CANALES = {
  instagram: { nombre: "Instagram", Icon: Instagram },
  facebook: { nombre: "Facebook", Icon: Facebook },
  whatsapp: { nombre: "WhatsApp", Icon: MessageCircle },
  tiktok: { nombre: "TikTok", Icon: Music2 },
  youtube: { nombre: "YouTube", Icon: Youtube },
  linkedin: { nombre: "LinkedIn", Icon: Linkedin },
  twitter: { nombre: "X", Icon: Twitter },
  threads: { nombre: "Threads", Icon: AtSign },
  pinterest: { nombre: "Pinterest", Icon: Pin },
  googlebusiness: { nombre: "Google Business", Icon: Store },
  telegram: { nombre: "Telegram", Icon: Send },
  imessage: { nombre: "iMessage", Icon: MessageSquare },
  sms: { nombre: "SMS", Icon: MessageSquare },
  bluesky: { nombre: "Bluesky", Icon: MessagesSquare },
  reddit: { nombre: "Reddit", Icon: MessagesSquare },
};

export const ESTADOS_SEGUIMIENTO = ["Pendiente", "Resuelta"];

export function canalInfo(id) {
  return CANALES[id] || { nombre: id ? id.toUpperCase() : "Canal", Icon: MessagesSquare };
}

export function inicialDe(nombre) {
  return (nombre || "?").trim().charAt(0).toUpperCase();
}