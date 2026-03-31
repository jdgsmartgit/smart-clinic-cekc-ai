import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";

const DAYS_HEADER = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const STATUS_COLORS = {
  Confirmada: "bg-green-100 text-green-700",
  Pendiente: "bg-yellow-100 text-yellow-700",
  Cancelada: "bg-red-100 text-red-700",
  Completada: "bg-blue-100 text-blue-700",
};

function getMonthDays(date) {
  const year = date.getFullYear();
  const month = date.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const days = [];
  for (let i = 0; i < firstDay; i++) days.push(null);
  for (let d = 1; d <= daysInMonth; d++) days.push(new Date(year, month, d));
  return days;
}

export default function AgendaMonthView({ currentDate, citas, onDragEnd, onClickCita }) {
  const days = getMonthDays(currentDate);

  const citasDelDia = (date) => {
    if (!date) return [];
    const key = date.toISOString().split("T")[0];
    return citas.filter(c => c.fecha === key).sort((a,b) => (a.hora||"").localeCompare(b.hora||""));
  };

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        {/* Days header */}
        <div className="grid grid-cols-7 border-b border-slate-100">
          {DAYS_HEADER.map(d => (
            <div key={d} className="text-center py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide">{d}</div>
          ))}
        </div>
        {/* Grid */}
        <div className="grid grid-cols-7">
          {days.map((d, i) => {
            if (!d) return <div key={`empty-${i}`} className="min-h-[110px] border-r border-b border-slate-50 bg-slate-50/40" />;
            const dateKey = d.toISOString().split("T")[0];
            const isToday = d.toDateString() === new Date().toDateString();
            const dayCitas = citasDelDia(d);
            return (
              <Droppable droppableId={dateKey} key={dateKey}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={`min-h-[110px] p-1.5 border-r border-b border-slate-100 transition-colors ${isToday ? "bg-teal-50/40" : ""} ${snapshot.isDraggingOver ? "bg-teal-50" : ""}`}
                  >
                    <div className={`text-xs font-semibold mb-1 w-6 h-6 flex items-center justify-center rounded-full ${isToday ? "bg-teal-500 text-white" : "text-slate-600"}`}>{d.getDate()}</div>
                    {dayCitas.slice(0, 3).map((c, idx) => (
                      <Draggable draggableId={c.id} index={idx} key={c.id}>
                        {(prov, snap) => (
                          <div
                            ref={prov.innerRef}
                            {...prov.draggableProps}
                            {...prov.dragHandleProps}
                            onClick={() => onClickCita(c)}
                            className={`rounded px-1.5 py-0.5 text-[10px] mb-0.5 cursor-pointer truncate font-medium ${STATUS_COLORS[c.estado] || "bg-slate-100 text-slate-700"} ${snap.isDragging ? "shadow-md opacity-90" : "hover:opacity-80"}`}
                          >
                            {c.hora} {c.paciente_nombre}
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {dayCitas.length > 3 && <div className="text-[10px] text-slate-400 pl-1">+{dayCitas.length - 3} más</div>}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            );
          })}
        </div>
      </div>
    </DragDropContext>
  );
}