# Deuda técnica — DT-CRM-001
## Idempotencia concurrente en ofertas interactivas de horarios

- **Aplicación:** Smart Clinik CEKC
- **Módulo:** CRM Inbox / Automatización IA / Ofertas interactivas de horarios
- **Estado:** DIFERIDA — aceptada temporalmente
- **Prioridad:** Media para la operación de pruebas; alta para garantizar integridad bajo concurrencia
- **Fecha de registro:** 2026-12-05
- **Componentes relacionados:**
  - `base44/functions/gestionarOfertasHorarios/entry.ts`
  - Entidad `ZernioOfertaHorarios`
  - Campo `idempotency_key`

### Descripción

La generación de ofertas consulta si ya existe una oferta activa para la clave de idempotencia y, si no encuentra una, crea el registro. Base44 no garantiza una restricción UNIQUE ni una operación transaccional/atómica que haga indivisibles la consulta y la creación.

Por tanto, dos ejecuciones concurrentes con la misma clave pueden consultar simultáneamente, no encontrar una oferta y crear registros duplicados. La idempotencia implementada reduce duplicados en ejecuciones secuenciales, pero no garantiza exclusión mutua bajo concurrencia.

### Impacto y riesgo

- Posible creación de dos o más ofertas para el mismo mensaje/conversación.
- Posible envío de opciones duplicadas o contradictorias al cliente si ambas ejecuciones avanzan al envío.
- La clave de idempotencia almacenada no equivale por sí sola a una garantía de unicidad.

### Decisión temporal

Se acepta esta limitación como deuda técnica y **no bloquea la continuación de las pruebas funcionales de WhatsApp e Instagram con los clientes/conversaciones expresamente autorizados**.

Las pruebas deben respetar las allowlists y el alcance de tenant, empresa, sede, cuenta y conversación ya configurado. No se deben ampliar los clientes autorizados ni interpretar estas pruebas como validación de concurrencia.

Facebook Messenger permanece fuera del alcance actual.

### Solución pendiente

Diseñar e implementar un mecanismo de reclamación atómica por clave de idempotencia, compatible con las capacidades reales de persistencia de Base44, o externalizar esa garantía a un componente que sí soporte unicidad/transacciones. No asumir que una consulta previa seguida de creación resuelve la carrera.

### Criterios de cierre

1. Existe una reclamación exclusiva por clave que impide que dos ejecuciones concurrentes creen la misma oferta.
2. Las ejecuciones repetidas devuelven la misma oferta o un resultado idempotente equivalente.
3. Se verifica el comportamiento ante concurrencia, reintentos y fallos entre creación y envío.
4. Se demuestra que no se generan ni envían ofertas duplicadas.
5. Se documenta el mecanismo y sus límites operativos.

### Nota de validación

La compilación y el análisis estático anteriores no prueban la idempotencia concurrente. La deuda solo se considerará resuelta después de pruebas específicas de concurrencia y evidencia verificable.
