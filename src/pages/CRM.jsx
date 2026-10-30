import ZernioMarketing from "@/components/integraciones/ZernioMarketing";
import { MessageCircle } from "lucide-react";

export default function CRM() {
  return (
    <div className="space-y-6">
      <header className="flex items-start gap-3">
        <div className="rounded-2xl bg-teal-50 p-3 text-teal-700">
          <MessageCircle className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">CRM</h1>
          <p className="mt-1 text-sm text-slate-500">Gestión centralizada de conversaciones y atención comercial omnicanal.</p>
        </div>
      </header>
      <ZernioMarketing view="inbox" />
    </div>
  );
}
