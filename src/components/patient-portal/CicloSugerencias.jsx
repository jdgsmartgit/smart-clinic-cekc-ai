import { useState } from "react";
import { Heart, Utensils, Dumbbell, Zap, Star, Bell } from "lucide-react";

// ─── BANCO DE SUGERENCIAS POR FASE ───────────────────────────────────────────

const BANCO = {
  Menstruación: {
    animo: [
      ["Tu cuerpo hace algo increíble hoy. Date el permiso de sentirte exactamente como estás. 💛", "Mereces todo el descanso del mundo. No hay nada que demostrar hoy. 🌸", "Eres más fuerte de lo que crees, incluso cuando todo duele. 🔥"],
      ["Este momento también pasará. Mientras tanto, te mereces el mayor mimo. 🫶", "Honrar tu ciclo es honrarte a ti misma. Respira profundo, linda. 🌺", "No tienes que ser productiva hoy. Solo tienes que estar. ✨"],
      ["Tu sensibilidad en estos días es una superpotencia, no una debilidad. 💜", "Hazte el favor más grande: descansar sin culpa. Mañana te lo agradecerás. 🤍", "Eres una diosa en fase de renovación. Permítete soltar. 🌙"],
    ],
    alimentacion: [
      ["🫐 Frutos rojos antiinflamatorios", "🍫 Chocolate oscuro +70% (magnesio)", "🥑 Aguacate (grasas saludables)", "🫚 Aceite de oliva", "🫖 Té de jengibre o canela"],
      ["🥩 Carnes magras o legumbres (hierro)", "🌿 Espinacas y acelgas", "🍌 Banano (calambres)", "🥜 Almendras y nueces", "🍵 Manzanilla o valeriana"],
      ["🐟 Salmón o sardinas (omega-3)", "🥕 Zanahoria y remolacha", "🍊 Vitamina C para absorber hierro", "🫘 Lentejas", "💧 Mucha agua tibia"],
    ],
    ejercicios: [
      ["🧘 Yoga restaurativo (posturas suaves)", "🚶 Caminata ligera 20 min", "😮‍💨 Respiración diafragmática", "💆 Automasaje abdominal circular"],
      ["🌊 Estiramientos de cadera y lumbar", "🧸 Postura fetal en el piso (alivia cólicos)", "🛁 Baño tibio + estiramientos suaves", "🌬️ Meditación guiada 10 min"],
      ["🪷 Yin yoga (posturas largas y pasivas)", "🦋 Postura de mariposa recostada", "☁️ Ejercicio gentil de movilidad articular", "🎵 Bailar suavemente si el cuerpo lo pide"],
    ],
    colicos: [
      ["💊 Ibuprofeno 400mg con comida si el médico lo aprueba", "🌡️ Bolsa de agua caliente en el abdomen 15-20 min", "🧘 Postura de niño (yoga)", "🍵 Infusión de jengibre con miel"],
      ["🫚 Masaje circular con aceite de lavanda en el vientre", "🏋️ Postura fetal + respiración 4-7-8", "🦵 Elevar las piernas en pared (viparita karani)", "🌿 Té de manzanilla + calor local"],
      ["🩺 Si el dolor es 8/10 o más, consulta a tu médico", "🛀 Baño caliente de 15 min", "🤸 Postura de paloma (abre caderas)", "💨 Respiración lenta y profunda durante 5 minutos"],
    ],
    recomendaciones: [
      ["🔕 Reduce compromisos al mínimo estos días", "🛏️ Duerme más de lo habitual si puedes", "📵 Limita redes sociales (amplifican emociones)", "👟 Usa ropa cómoda y suelta"],
      ["🩸 Registra la intensidad del flujo para detectar patrones", "🧴 Hidrátate extra (pierdes líquidos)", "☀️ Evita el frío directo en el vientre", "📓 Escribe cómo te sientes: es terapéutico"],
      ["🌙 Este es el mejor momento para introspección", "🎨 Actividades creativas y tranquilas", "🤝 Pide ayuda sin culpa — es válido", "🧹 No hagas cambios grandes de vida estos días"],
    ],
  },

  Folicular: {
    animo: [
      ["¡Estás entrando en tu mejor etapa del mes! La energía se renueva. 🌱", "Tu mente está más clara y creativa que nunca. ¡Úsalo a tu favor! ✨", "Cada día en esta fase eres más tú misma. Brilla con todo. 💚"],
      ["Esto que sientes — esa chispa — es tu biología diciéndote que puedes con todo. 🔥", "Eres semilla que ya está brotando. El crecimiento ya empezó. 🌿", "Mente fresca, cuerpo agradecido. Es tu momento de comenzar. 🌞"],
      ["Planea, crea, inicia. Tu energía ascendente te respalda. 💪", "La confianza que sientes ahora es real. Actúa desde ella. 🎯", "Tú eres primavera. Todo florece cuando tú decides dar el paso. 🌸"],
    ],
    alimentacion: [
      ["🥦 Brócoli y coles de Bruselas (estrógenos saludables)", "🫘 Legumbres variadas", "🌾 Granos enteros (quinoa, avena)", "🥗 Ensaladas coloridas", "🫐 Frutas frescas de temporada"],
      ["🥚 Huevos (colina para el cerebro)", "🐓 Pollo o pavo magro", "🫛 Edamame", "🥕 Vegetales fermentados (kéfir, kimchi)", "🍋 Cítricos para energía"],
      ["🐟 Atún o salmón", "🧄 Ajo y cebolla (antiinflamatorios)", "🍠 Batata o ñame", "🥜 Mix de frutos secos", "🫖 Té verde para foco mental"],
    ],
    ejercicios: [
      ["🏃 Cardio moderado (30-45 min)", "💪 Fuerza progresiva: es el mejor momento para cargas", "🚴 Ciclismo o elíptica", "🤸 Pilates dinámico"],
      ["🏊 Natación o aquaeróbics", "⛹️ Deportes en equipo", "🧗 Escalada o retos nuevos", "🎾 Tenis o baile energético"],
      ["🏋️ Levantamiento de pesas (tu cuerpo recupera mejor)", "🌄 Senderismo o caminata en naturaleza", "🤼 CrossFit o HIIT moderado", "🧘 Yoga vinyasa o flow"],
    ],
    colicos: [
      ["✅ En esta fase los cólicos son raros. ¡Aprovecha que te sientes bien!", "🏃 El ejercicio regular en esta fase reduce cólicos el próximo mes", "🥗 Come anti-inflamatorio ahora para preparar tu próximo ciclo"],
      ["🌿 Incluye omega-3 en tu dieta para reducir prostaglandinas (causantes del dolor)", "🫚 Masaje preventivo en zona lumbar 2x semana", "😴 Buen sueño = menos dolor el próximo período"],
      ["💊 Si tomás anticonceptivos, sigue las indicaciones médicas", "📋 Anota en tu diario si hubo cólicos el ciclo pasado y qué ayudó", "🧘 Yoga de cadera regular = menos tensión futura"],
    ],
    recomendaciones: [
      ["📅 Planea proyectos importantes en estos días", "🎓 Aprende algo nuevo: absorbes mejor la información", "💬 Socializa — tienes energía para conectar", "🎨 Expresa tu creatividad en proyectos concretos"],
      ["🏥 Es buen momento para citas médicas o estéticas", "📝 Escribe tus metas del mes", "🔦 Establece hábitos nuevos: la adherencia es más fácil", "💼 Toma decisiones importantes con confianza"],
      ["🌱 Empieza rutinas de ejercicio que quieras mantener", "🧖 Hazte tratamientos de belleza (piel responde mejor)", "📚 Lee, estudia, investiga — tu mente está en modo expansión", "🤝 Propone reuniones y conversaciones importantes"],
    ],
  },

  Ovulación: {
    animo: [
      ["Hoy irradias. Tu energía es magnética y contagiosa. ¡Sal al mundo! ✨", "Estás en tu punto más brillante del mes. La gente lo nota. 💫", "Tu carisma está por las nubes. Úsalo para conectar y crear. 🌟"],
      ["Este es tu pico de poder. Todo lo que toques hoy florece. 🌺", "Sientes que puedes con todo — porque puedes. Es tu naturaleza. 💪", "Hoy tu energía inspira a quienes te rodean. Brilla sin miedo. 🔆"],
      ["Tu mejor versión no es un destino, es lo que eres hoy. 🎯", "Estás en el top de tu energía física y mental. ¡Aprovéchalo! 🏆", "El mundo es más colorido cuando tú estás en este momento del ciclo. 🌈"],
    ],
    alimentacion: [
      ["🥗 Fibra alta (frutas, verduras, legumbres)", "🫒 Grasas saludables (aceite de oliva, aguacate)", "🐟 Omega-3 para equilibrio hormonal", "🫐 Antioxidantes (moras, arándanos)", "💧 Hidratación óptima"],
      ["🥦 Crucíferas para metabolizar estrógenos", "🌾 Carbohidratos complejos (arroz integral)", "🥚 Proteína de calidad", "🍋 Limón y cítricos", "🫖 Agua con electrolitos"],
      ["🐓 Proteína magra", "🥕 Zanahoria y remolacha (antioxidantes)", "🌿 Hierbas frescas (albahaca, cilantro)", "🍒 Frutas rojas", "🧉 Kombucha o kéfir (microbioma)"],
    ],
    ejercicios: [
      ["🏋️ Máximo rendimiento en fuerza y cardio", "🎯 Prueba PRs (marcas personales)", "🏃 Carreras de velocidad o HIIT intenso", "⛹️ Deportes competitivos"],
      ["🧗 Actividades de reto físico o mental", "🚴 Ciclismo o spinning intenso", "🏊 Natación de distancia", "🤸 Acrobacia, parkour, danza energética"],
      ["🌄 Senderismo exigente", "💃 Zumba, salsa, baile intenso", "🎾 Competencias deportivas", "🥊 Kickboxing o artes marciales"],
    ],
    colicos: [
      ["✅ Esta fase no genera cólicos. Disfruta tu energía plena.", "🏃 El ejercicio intenso de hoy protege tu próximo ciclo", "🌿 Mantén dieta anti-inflamatoria como inversión futura"],
      ["📋 Documenta qué comes y cómo te sientes para identificar patrones", "🧘 Un poco de yoga sigue siendo beneficioso aunque no duela nada", "💊 Sin medicamentos necesarios — tu cuerpo está en equilibrio"],
      ["🔬 Si sientes molestia en un lado (mittelschmerz) es normal: es la ovulación", "🌡️ La temperatura basal sube levemente — señal de que ovulaste", "📱 Registra en tu app de ciclo para mejor seguimiento"],
    ],
    recomendaciones: [
      ["🎤 Presenta proyectos, da presentaciones, habla en público", "💬 Ten conversaciones difíciles que venías postergando", "🤝 Citas importantes, entrevistas, negociaciones", "🎉 Organiza reuniones sociales o eventos"],
      ["🧖 Tratamientos estéticos faciales dan mejores resultados hoy", "📸 Si necesitas fotos o apariciones, hazlo hoy", "🌟 Sal de tu zona de confort — tienes el coraje", "🎁 Comparte tu energía con los que amas"],
      ["🏥 Excelente para citas médicas no urgentes", "📅 Planea los siguientes días de la fase lútea (que se vienen)", "🧠 Toma decisiones importantes ahora que estás en tu pico", "📖 Aprende habilidades que requieren práctica física"],
    ],
  },

  Lútea: {
    animo: [
      ["Lo que sientes ahora es real y válido. Tu sensibilidad es un don, no un defecto. 💜", "Sé gentil contigo misma. Esta fase te pide introspección, no rendimiento. 🌙", "No tienes que estar bien todo el tiempo. Hoy está bien no estar bien. 🤍"],
      ["Tu intuición está agudísima estos días. Confía en lo que sientes. 🔮", "Si te sientes irritable, recuerda: es hormonal. Tú sigues siendo tú. 💛", "El descanso que te das ahora es una inversión, no una pereza. 🛋️"],
      ["Mereces espacio, calma y compasión. Especialmente de ti misma. 🌸", "Esta semana, menos lista de tareas y más lista de cuidados. ✅", "Tu ciclo te regresa a ti misma. Escucha lo que te dice. 🦋"],
    ],
    alimentacion: [
      ["🍫 Chocolate oscuro (serotonina y magnesio)", "🥑 Aguacate (progesterona natural)", "🥜 Nueces (omega-3 y triptófano)", "🍌 Banano (potasio + ánimo)", "🫖 Infusiones relajantes (pasiflora, manzanilla)"],
      ["🌾 Carbohidratos complejos (ansias de dulce: cómelos saludable)", "🥗 Verduras de hoja verde (hinchazón)", "🐟 Salmón (omega-3 contra irritabilidad)", "🍒 Frutas rojas (antioxidantes)", "💧 Extra hidratación (retención de líquidos)"],
      ["🫘 Lentejas (hierro + saciedad)", "🥚 Huevos (proteína + colina)", "🧄 Ajo y cúrcuma (antiinflamatorio)", "🍠 Batata (llenadora + vitaminas)", "🫐 Arándanos (contra el deseo de azúcar)"],
    ],
    ejercicios: [
      ["🧘 Yoga suave o yin yoga", "🚶 Caminatas tranquilas en naturaleza", "💆 Pilates de bajo impacto", "🌊 Natación suave o hidromasaje"],
      ["🤸 Estiramientos de 20-30 min", "🎵 Baile libre y espontáneo en casa", "🛤️ Caminata meditativa", "🧸 Ejercicios en el suelo (core suave)"],
      ["🌿 Tai chi o chi kung", "😮‍💨 Respiración profunda + movilidad", "📿 Meditación + estiramiento", "🛁 Movilidad en baño caliente"],
    ],
    colicos: [
      ["🌡️ Bolsa de agua caliente en vientre o lumbar (15 min)", "💊 Ibuprofeno preventivo si sabes que duele (consulta tu médico)", "🫖 Infusión de frambuesa roja o jengibre", "🧘 Postura de niño o mariposa"],
      ["🫚 Masaje con aceite de lavanda + calor", "🦵 Elevar piernas 90° contra la pared 10 min", "💨 Respiración 4-4-4 (inhala 4, sostén 4, exhala 4)", "🌿 Cúrcuma con pimienta negra (antiinflamatorio natural)"],
      ["🩺 Consulta si el dolor dura más de 3 días o es incapacitante", "🍵 Té de canela (reduce prostaglandinas)", "🛀 Baño tibio con sal de epsom", "🤸 Postura de paloma yoga (abre cadera)"],
    ],
    recomendaciones: [
      ["📵 Reduce compromisos sociales — no tienes que decir sí a todo", "🛏️ Duerme más temprano", "📓 Journaling: escribe lo que quieres soltar", "🎨 Actividades creativas y solitarias"],
      ["🧹 Organiza tu espacio (energía de cierre)", "🤝 Comunica tus necesidades a personas cercanas", "🧖 Automasaje, baño largo, ritual de cuidado", "🔕 Limita pantallas y ruido en las noches"],
      ["💌 Escribe cartas (no tienes que enviarlas) — procesa emociones", "📚 Lectura ligera o podcast relajante", "🌙 Prepara tu mente para el descanso del próximo ciclo", "🕯️ Ritual de autocuidado nocturno"],
    ],
  },
};

// Avisos de próxima fase (con 2 días de anticipación)
const AVISOS_PROXIMA = {
  Menstruación: {
    titulo: "🔔 Tu período llega en ~2 días",
    msg: "Prepara tus productos de higiene, ten a mano el ibuprofeno, pon tu bolsa de agua caliente lista y hazte un espacio de descanso en tu agenda.",
  },
  Folicular: {
    titulo: "🌱 ¡La energía está llegando!",
    msg: "En 2 días terminará tu período. Empieza a planear cosas que quieras iniciar: el ciclo folicular es tu ventana de motivación y claridad mental.",
  },
  Ovulación: {
    titulo: "✨ La ovulación se acerca",
    msg: "En 2 días llegarás a tu pico de energía. Agenda cosas importantes: presentaciones, decisiones grandes, citas sociales o tratamientos estéticos.",
  },
  Lútea: {
    titulo: "🌙 Prepárate para la fase lútea",
    msg: "En 2 días entra la fase lútea. Reduce compromisos, ten listos snacks saludables, chocolatito oscuro y tu kit de autocuidado.",
  },
};

const CATEGORIAS = [
  { key: "animo", label: "Estado de ánimo", icon: Heart, color: "text-rose-500", bg: "bg-rose-50 border-rose-100" },
  { key: "alimentacion", label: "Alimentación", icon: Utensils, color: "text-emerald-500", bg: "bg-emerald-50 border-emerald-100" },
  { key: "ejercicios", label: "Ejercicio & Actividad", icon: Dumbbell, color: "text-blue-500", bg: "bg-blue-50 border-blue-100" },
  { key: "colicos", label: "Manejo de cólicos", icon: Zap, color: "text-amber-500", bg: "bg-amber-50 border-amber-100" },
  { key: "recomendaciones", label: "Recomendaciones", icon: Star, color: "text-purple-500", bg: "bg-purple-50 border-purple-100" },
];

function getVariationIndex(diaCiclo) {
  // Rota las variantes según el día del ciclo para dar variedad mensual
  return Math.floor((diaCiclo - 1) / 3) % 3;
}

export default function CicloSugerencias({ faseActual, fasesConFechas }) {
  const [catAbierta, setCatAbierta] = useState(null);

  if (!faseActual) return null;

  const banco = BANCO[faseActual.nombre];
  if (!banco) return null;

  const idx = getVariationIndex(faseActual.dia);

  // Detectar si estamos a 2 días o menos del inicio de la siguiente fase
  const proximaFaseIdx = (["Menstruación", "Folicular", "Ovulación", "Lútea"].indexOf(faseActual.nombre) + 1) % 4;
  const proximaFase = fasesConFechas[proximaFaseIdx];
  const diasParaProxima = proximaFase
    ? Math.ceil((proximaFase.inicio - new Date()) / (1000 * 60 * 60 * 24))
    : null;
  const mostrarAviso = diasParaProxima !== null && diasParaProxima >= 0 && diasParaProxima <= 2;
  const avisoProxima = AVISOS_PROXIMA[proximaFase?.nombre];

  return (
    <div className="space-y-3">
      {/* Aviso de próxima fase */}
      {mostrarAviso && avisoProxima && (
        <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-4">
          <div className="flex items-start gap-2">
            <Bell className="w-4 h-4 text-indigo-500 mt-0.5 shrink-0" />
            <div>
              <p className="text-xs font-bold text-indigo-700 mb-1">{avisoProxima.titulo}</p>
              <p className="text-xs text-indigo-600">{avisoProxima.msg}</p>
            </div>
          </div>
        </div>
      )}

      <p className="text-xs font-semibold text-slate-500 uppercase px-1">
        Consejos para hoy · Día {faseActual.dia} · {faseActual.emoji} {faseActual.nombre}
      </p>

      {CATEGORIAS.map(cat => {
        const items = banco[cat.key]?.[idx] || [];
        const abierta = catAbierta === cat.key;
        const Icon = cat.icon;
        return (
          <div key={cat.key} className={`rounded-2xl border ${cat.bg} overflow-hidden`}>
            <button
              className="w-full flex items-center gap-3 px-4 py-3 text-left"
              onClick={() => setCatAbierta(abierta ? null : cat.key)}
            >
              <Icon className={`w-4 h-4 ${cat.color} shrink-0`} />
              <span className="text-sm font-semibold text-slate-700 flex-1">{cat.label}</span>
              <span className="text-slate-400 text-lg leading-none">{abierta ? "−" : "+"}</span>
            </button>
            {abierta && (
              <div className="px-4 pb-4 space-y-2">
                {items.map((item, i) => (
                  <div key={i} className="flex items-start gap-2 bg-white/70 rounded-xl px-3 py-2">
                    <span className="text-sm text-slate-700 leading-relaxed">{item}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}