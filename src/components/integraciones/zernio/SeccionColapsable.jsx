import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

export default function SeccionColapsable({ icon: Icon, titulo, badge, defaultOpen = true, sectionId, children }) {
  const [abierta, setAbierta] = useState(defaultOpen);

  return (
    <section id={sectionId} className={`rounded-xl border border-sage-200 bg-white shadow-sm shadow-sage-100/50 ${abierta ? "overflow-visible" : "overflow-hidden"}`}>
      <button
        type="button"
        onClick={() => setAbierta((v) => !v)}
        aria-expanded={abierta}
        className={`w-full flex items-center gap-2 px-3.5 py-2.5 text-left hover:bg-sage-50/70 transition-colors ${abierta ? "rounded-t-xl" : "rounded-xl"}`}
      >
        {Icon && <Icon className="w-4 h-4 text-sage-500 shrink-0" />}
        <span className="flex-1 text-[13px] font-semibold text-slate-700 truncate">{titulo}</span>
        {badge}
        {abierta ?
          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> :
          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
      </button>
      {abierta && <div className="px-3.5 pb-3.5 pt-3 border-t border-sage-100 space-y-3">{children}</div>}
    </section>
  );
}