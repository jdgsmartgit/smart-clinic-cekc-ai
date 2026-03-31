import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";

const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const STATUS_COLORS = {
  Confirmada: "bg-green-100 text-green-700 border-green-200",
  Pendiente: "bg-yellow-100 text-yellow-700 border-yellow-200",
  Cancelada: "bg-red-100 text-red-700 border-red-200",
  Completada: "bg-blue-100 text-blue-700 border-blue-200",
};

export default function AgendaWeekView({ weekDates, citas, onDragEnd, onClickCita }) {
  const citasDelDia = (date) => {
    const key = date.toISOString().split("T")[0];
    return citas.filter(c => c.fecha === key).sort((a,b) => (a.hora||"").localeCompare(b.hora||""));
  };

  return (
    <DragDropContext onDragEnd={onDragEnd}>
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        {/* Header días */}
        <div className="grid grid-cols-7 border-b border-slate-100">
          {weekDates.map((d, i) => {
            const isToday = d.toDateString() === new Date().toDateString();
            return (
              <div key={i} className={`text-center py-3 text-sm font-medium ${isToday ? "bg-teal-50 text-teal-700" : "text-slate-500"}`}>
                <div>{DAYS[d.getDay()]}</div>
                <div className={`mt-1 text-lg font-bold ${isToday ? "text-teal-600" : "text-slate-800"}`}>{d.getDate()}</div>
              </div>
            );
          })}
        </div>
        {/* Columnas drag-drop */}
        <div className="grid grid-cols-7 min-h-[340px]">
          {weekDates.map((d, i) => {
            const dateKey = d.toISOString().split("T")[0];
            const isToday = d.toDateString() === new Date().toDateString();
            return (
              <Droppable droppableId={dateKey} key={dateKey}>
                {(provided, snapshot) => (
                  <div
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={`p-1.5 border-r border-slate-50 space-y-1 min-h-[340px] transition-colors ${isToday ? "bg-teal-50/30" : ""} ${snapshot.isDraggingOver ? "bg-teal-50/60" : ""}`}
                  >
                    {citasDelDia(d).map((c, idx) => (
                      <Draggable draggableId={c.id} index={idx} key={c.id}>
                        {(prov, snap) => (
                          <div
                            ref={prov.innerRef}
                            {...prov.draggableProps}
                            {...prov.dragHandleProps}
                            onClick={() => onClickCita(c)}
                            className={`rounded-lg p-2 text-xs cursor-pointer border select-none ${STATUS_COLORS[c.estado] || "bg-slate-100 text-slate-700 border-slate-200"} ${snap.isDragging ? "shadow-lg opacity-90 rotate-1" : "hover:shadow-md"}`}
                          >
                            <div className="font-semibold truncate">{c.hora} {c.paciente_nombre}</div>
                            <div className="truncate opacity-75">{c.servicio}{c.numero_sesion ? ` · S${c.numero_sesion}` : ""}</div>
                            {c.profesional && <div className="truncate opacity-60 text-[10px] mt-0.5">{c.profesional}</div>}
                          </div>
                        )}
                      </Draggable>
                    ))}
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