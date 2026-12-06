# Identidad de pacientes archivados y consolidación asistida por SILOH IA

**Estado:** deuda funcional documentada para una fase posterior.  
**Fecha:** 2026-12-06.  
**Alcance inmediato aplicado:** reconocer como alias únicamente un registro archivado cuya nota de consolidación identifica un paciente maestro existente y activo. No se implementa reactivación ni fusión automática.

## Regla de negocio

Un paciente con estado `Archivado` sigue siendo un registro histórico y debe contar como paciente registrado. No se debe excluir de la búsqueda de identidad ni asumir que está disponible para crear un paciente nuevo.

Cuando SILOH IA identifique un contacto asociado a un paciente archivado, debe:
1. Recuperar el registro archivado y reconocerlo como existente.
2. Consultar si existe un paciente maestro activo relacionado mediante una consolidación previa verificable.
3. Si existe una consolidación previa válida, resolver el contacto hacia el maestro y utilizar el historial ya migrado.
4. Si no existe maestro o la relación no es concluyente, detener la operación transaccional y solicitar revisión humana; no crear otro paciente ni fusionar por coincidencia aislada de teléfono, correo o nombre.
5. Ofrecer al usuario una explicación clara de que encontró un registro histórico y que debe recuperarse o consolidarse antes de gestionar la cita.

## Operación futura: reactivar y consolidar

Diseñar un flujo asistido por SILOH IA para que, con autorización y controles:
- Identifique el paciente archivado y busque posibles pacientes activos relacionados.
- Presente candidatos, evidencias de identidad y diferencias (documento, nombre, fecha de nacimiento, teléfonos, correo).
- Permita seleccionar el registro maestro o reactivar el archivado como maestro cuando corresponda.
- Inventarie y migre todas las relaciones históricas al maestro: ventas/facturas, órdenes, pagos, citas, planes, sesiones, consentimientos, notas clínicas, evoluciones, mediciones, fotografías, conversaciones, mensajes, portal y demás entidades que referencien al paciente.
- Preserve fechas, estados, importes, trazabilidad, sedes y tenant; no duplique movimientos financieros ni altere resultados históricos.
- Trate por separado accesos/credenciales del portal: no copiar ni exponer credenciales; definir una política segura de reasignación y recuperación de acceso.
- Registre snapshot previo, autorización, relaciones migradas, conteos antes/después, errores y verificación en un caso de consolidación auditable.
- Ejecute con idempotencia, control de concurrencia, validación de tenant/empresa/sede, permisos RBAC, RLS y mecanismo de reversión/compensación.
- Archive el origen solo después de verificar todas las relaciones y conservar un vínculo explícito al maestro.

## Criterios de aceptación

- Un paciente archivado no se interpreta como inexistente.
- Un registro archivado previamente consolidado hacia un maestro activo no genera falso positivo de identidad ambigua.
- Un paciente archivado sin vínculo de consolidación verificable sí participa en la validación y bloquea la gestión si hay ambigüedad.
- SILOH nunca crea automáticamente un paciente nuevo cuando encuentra un registro archivado coincidente.
- No se confirma ni modifica una cita hasta resolver identidad y verificar la operación en Agenda.
- La consolidación deja auditoría completa y permite verificar que ventas, citas y demás historial permanecen accesibles desde el maestro.

## Caso de referencia CEKC

- Maestro activo: `6b134849d2dbbec620a3783b` — John Jairo Diaz Gonzalez.
- Origen archivado: `69dd50478527f7417162ac43` — John Diaz.
- Caso de consolidación: `6b14d88b111fbbae7d41042c`.
- El origen tiene nota explícita que lo vincula al maestro. Sus relaciones revisadas se migraron al maestro y fueron verificadas.
- La prueba posterior detectó ambos registros por coincidencia de correo/teléfono y volvió a bloquear el agente. La corrección inmediata reconoce el origen archivado como alias solo porque el vínculo al maestro activo está explícito y verificable.

## Fuera del alcance inmediato

No se implementa en esta corrección:
- Reactivación automática de pacientes archivados.
- Selección conversacional de maestro y ejecución de una fusión general.
- Migración automática de historiales todavía no inventariados.
- Resolución de identidades entre canales o números distintos sin evidencia suficiente.
