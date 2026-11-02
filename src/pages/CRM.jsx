import ZernioMarketing from "@/components/integraciones/ZernioMarketing";
import { MessageCircle } from "lucide-react";

export default function CRM() {
  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-teal-50 p-3 text-teal-700">
            <MessageCircle className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800">CRM</h1>
        </div>
        <p className="text-sm text-slate-500 sm:text-right max-w-md hidden">Gestión centralizada de conversaciones y atención comercial omnicanal.</p>
      </header>
      <ZernioMarketing view="inbox" />
    </div>);

}