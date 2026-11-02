import ZernioMarketing from "@/components/integraciones/ZernioMarketing";
import { MessageCircle } from "lucide-react";

export default function CRM() {
  return (
    <div className="h-full min-h-0 overflow-hidden">
      <header className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between hidden">
        <div className="flex items-center gap-3">
          <div className="rounded-2xl bg-teal-50 p-3 text-teal-700">
            <MessageCircle className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold text-slate-800 hidden">CRM</h1>
        </div>
        
      </header>
      <ZernioMarketing view="inbox" />
    </div>);

}