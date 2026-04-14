import React, { useState } from "react";
import { DragDropContext, Droppable, Draggable } from "@hello-pangea/dnd";
import { Plus, Trash2, GripVertical, ChevronDown, ChevronUp, Type, AlignLeft, CheckSquare, Circle, List, ToggleLeft, Hash, Calendar, Minus, Edit3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

const TIPOS_CAMPO = [
  { id: "texto_corto", label: "Texto corto", icon: Type },
  { id: "texto_largo", label: "Texto largo", icon: AlignLeft },
  { id: "numero", label: "Número", icon: Hash },
  { id: "fecha", label: "Fecha", icon: Calendar },
  { id: "seleccion_unica", label: "Selección única", icon: Circle },
  { id: "seleccion_multiple", label: "Selección múltiple", icon: CheckSquare },
  { id: "lista_desplegable", label: "Lista desplegable", icon: List },
  { id: "si_no", label: "Sí / No", icon: ToggleLeft },
  { id: "texto_enriquecido", label: "Bloque de texto", icon: Edit3 },
  { id: "separador", label: "Separador", icon: Minus },
];

const genId = () => Math.random().toString(36).slice(2, 9);

function CampoEditor({ campo, onChange, onDelete, esEvaluacion }) {
  const [expanded, setExpanded] = useState(true);
  const tipoInfo = TIPOS_CAMPO.find(t => t.id === campo.tipo);
  const TipoIconEl = tipoInfo?.icon || Type;

  const addOpcion = () => onChange({ ...campo, opciones: [...(campo.opciones || []), ""] });
  const updateOpcion = (i, val) => {
    const ops = [...(campo.opciones || [])];
    ops[i] = val;
    onChange({ ...campo, opciones: ops });
  };
  const removeOpcion = (i) => onChange({ ...campo, opciones: campo.opciones.filter((_, idx) => idx !== i) });

  const isSeparadorOTexto = campo.tipo === "separador" || campo.tipo === "texto_enriquecido";

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 bg-slate-50 cursor-pointer" onClick={() => setExpanded(!expanded)}>
        <GripVertical className="w-4 h-4 text-slate-300 shrink-0" />
        <TipoIconEl className="w-4 h-4 text-teal-500 shrink-0" />
        <span className="text-sm font-medium text-slate-700 flex-1 truncate">{campo.etiqueta || "(Sin etiqueta)"}</span>
        <Badge variant="outline" className="text-xs">{TIPOS_CAMPO.find(t => t.id === campo.tipo)?.label || campo.tipo}</Badge>
        <Badge variant="outline" className={`text-xs ${campo.ancho === "half" ? "bg-blue-50" : campo.ancho === "third" ? "bg-purple-50" : "bg-slate-50"}`}>
          {campo.ancho === "half" ? "½" : campo.ancho === "third" ? "⅓" : "Completo"}
        </Badge>
        <button onClick={(e) => { e.stopPropagation(); onDelete(); }} className="p-1 hover:bg-red-50 rounded text-slate-400 hover:text-red-500">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
        {expanded ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </div>

      {expanded && (
        <div className="p-4 space-y-3">
          {!isSeparadorOTexto && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs">Etiqueta *</Label>
                <Input value={campo.etiqueta || ""} onChange={e => onChange({ ...campo, etiqueta: e.target.value })} className="mt-1 h-8 text-sm rounded-lg" placeholder="Ej: Nombre completo" />
              </div>
              <div>
                <Label className="text-xs">Placeholder</Label>
                <Input value={campo.placeholder || ""} onChange={e => onChange({ ...campo, placeholder: e.target.value })} className="mt-1 h-8 text-sm rounded-lg" placeholder="Texto de ayuda..." />
              </div>
            </div>
          )}

          {campo.tipo === "texto_enriquecido" && (
            <div>
              <Label className="text-xs">Contenido del bloque de texto</Label>
              <Textarea value={campo.contenido_texto || ""} onChange={e => onChange({ ...campo, contenido_texto: e.target.value })} className="mt-1 text-sm rounded-lg" rows={4} placeholder="Escribe aquí el texto, cláusulas, instrucciones..." />
            </div>
          )}

          <div className="flex items-center gap-4 flex-wrap">
            <div>
              <Label className="text-xs">Ancho</Label>
              <Select value={campo.ancho || "full"} onValueChange={v => onChange({ ...campo, ancho: v })}>
                <SelectTrigger className="mt-1 h-8 text-xs rounded-lg w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="full">Completo (100%)</SelectItem>
                  <SelectItem value="half">Mitad (50%)</SelectItem>
                  <SelectItem value="third">Tercio (33%)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {!isSeparadorOTexto && (
              <div className="flex items-center gap-2 mt-4">
                <Switch checked={!!campo.requerido} onCheckedChange={v => onChange({ ...campo, requerido: v })} />
                <Label className="text-xs">Obligatorio</Label>
              </div>
            )}
            {esEvaluacion && !isSeparadorOTexto && (
              <div>
                <Label className="text-xs">Puntaje</Label>
                <Input type="number" value={campo.puntaje || ""} onChange={e => onChange({ ...campo, puntaje: parseFloat(e.target.value) || 0 })} className="mt-1 h-8 text-xs rounded-lg w-20" placeholder="0" />
              </div>
            )}
          </div>

          {(campo.tipo === "seleccion_unica" || campo.tipo === "seleccion_multiple" || campo.tipo === "lista_desplegable") && (
            <div>
              <Label className="text-xs mb-2 block">Opciones</Label>
              <div className="space-y-2">
                {(campo.opciones || []).map((op, i) => (
                  <div key={i} className="flex gap-2">
                    <Input value={op} onChange={e => updateOpcion(i, e.target.value)} className="h-8 text-sm rounded-lg flex-1" placeholder={`Opción ${i + 1}`} />
                    {esEvaluacion && (
                      <div className="flex items-center gap-1">
                        <input type="radio" name={`correcta_${campo.id}`} checked={campo.respuesta_correcta === op} onChange={() => onChange({ ...campo, respuesta_correcta: op })} />
                        <span className="text-xs text-slate-500">Correcta</span>
                      </div>
                    )}
                    <button onClick={() => removeOpcion(i)} className="p-1 hover:bg-red-50 rounded text-slate-400 hover:text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
                <button onClick={addOpcion} className="flex items-center gap-1 text-xs text-teal-600 hover:text-teal-700 font-medium">
                  <Plus className="w-3.5 h-3.5" /> Agregar opción
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SeccionEditor({ seccion, onChange, onDelete, esEvaluacion, seccionIndex }) {
  const [collapsed, setCollapsed] = useState(false);

  const addCampo = (tipo) => {
    const nuevoCampo = { id: genId(), tipo, etiqueta: "", placeholder: "", requerido: false, opciones: [], ancho: "full" };
    onChange({ ...seccion, campos: [...(seccion.campos || []), nuevoCampo] });
  };

  const updateCampo = (idx, campo) => {
    const campos = [...(seccion.campos || [])];
    campos[idx] = campo;
    onChange({ ...seccion, campos });
  };

  const deleteCampo = (idx) => {
    onChange({ ...seccion, campos: seccion.campos.filter((_, i) => i !== idx) });
  };

  const onDragEnd = (result) => {
    if (!result.destination) return;
    const campos = [...(seccion.campos || [])];
    const [moved] = campos.splice(result.source.index, 1);
    campos.splice(result.destination.index, 0, moved);
    onChange({ ...seccion, campos });
  };

  return (
    <div className="border-2 border-slate-200 rounded-2xl overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3 bg-gradient-to-r from-slate-50 to-slate-100">
        <div className="w-7 h-7 rounded-lg bg-teal-100 text-teal-700 text-xs font-bold flex items-center justify-center">{seccionIndex + 1}</div>
        <Input
          value={seccion.titulo || ""}
          onChange={e => onChange({ ...seccion, titulo: e.target.value })}
          className="h-8 text-sm font-semibold bg-transparent border-0 shadow-none flex-1 p-0 focus-visible:ring-0 placeholder:font-normal"
          placeholder="Título de la sección..."
          onClick={e => e.stopPropagation()}
        />
        <button onClick={onDelete} className="p-1.5 hover:bg-red-50 rounded-lg text-slate-400 hover:text-red-500"><Trash2 className="w-4 h-4" /></button>
        <button onClick={() => setCollapsed(!collapsed)} className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-400">
          {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
        </button>
      </div>

      {!collapsed && (
        <div className="p-4 space-y-3">
          <Input value={seccion.descripcion || ""} onChange={e => onChange({ ...seccion, descripcion: e.target.value })} className="h-8 text-sm rounded-lg text-slate-500" placeholder="Descripción opcional de la sección..." />

          <DragDropContext onDragEnd={onDragEnd}>
            <Droppable droppableId={seccion.id}>
              {(provided) => (
                <div ref={provided.innerRef} {...provided.droppableProps} className="space-y-2">
                  {(seccion.campos || []).map((campo, idx) => (
                    <Draggable key={campo.id} draggableId={campo.id} index={idx}>
                      {(prov) => (
                        <div ref={prov.innerRef} {...prov.draggableProps} {...prov.dragHandleProps}>
                          <CampoEditor
                            campo={campo}
                            onChange={(c) => updateCampo(idx, c)}
                            onDelete={() => deleteCampo(idx)}
                            esEvaluacion={esEvaluacion}
                          />
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            <p className="w-full text-xs text-slate-400 font-medium uppercase">Agregar campo:</p>
            {TIPOS_CAMPO.map(({ id, label, icon: CampoIcon }) => (
              <button
                key={id}
                onClick={() => addCampo(id)}
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-slate-200 hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 text-slate-600 transition-colors"
              >
                <CampoIcon className="w-3.5 h-3.5" /> {label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function FormularioConstructor({ secciones = [], onChange, esEvaluacion = false }) {
  const addSeccion = () => {
    const nueva = { id: genId(), titulo: "", descripcion: "", campos: [] };
    onChange([...secciones, nueva]);
  };

  const updateSeccion = (idx, sec) => {
    const updated = [...secciones];
    updated[idx] = sec;
    onChange(updated);
  };

  const deleteSeccion = (idx) => onChange(secciones.filter((_, i) => i !== idx));

  return (
    <div className="space-y-4">
      {secciones.map((sec, idx) => (
        <SeccionEditor
          key={sec.id}
          seccion={sec}
          seccionIndex={idx}
          onChange={(s) => updateSeccion(idx, s)}
          onDelete={() => deleteSeccion(idx)}
          esEvaluacion={esEvaluacion}
        />
      ))}
      <button
        onClick={addSeccion}
        className="w-full py-3 border-2 border-dashed border-slate-200 rounded-2xl text-sm text-slate-500 hover:border-teal-300 hover:text-teal-600 hover:bg-teal-50 transition-colors flex items-center justify-center gap-2"
      >
        <Plus className="w-4 h-4" /> Agregar sección
      </button>
    </div>
  );
}