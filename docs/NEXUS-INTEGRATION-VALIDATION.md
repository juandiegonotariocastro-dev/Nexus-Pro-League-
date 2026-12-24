# NEXUS PRO LEAGUE — resultados de validación de integración

Fecha: 23–24 de diciembre de 2026
Rama: `feature/nexus-platform-completion`
PR: #8 (permanece abierto y en borrador)

## Entornos y seguridad

- Las pruebas de base de datos se ejecutaron en el proyecto Supabase Nexus QA Aislado.
- Los datos de prueba se crearon dentro de transacciones y se revirtieron; no se dejaron resultados, plantillas, partidos ni anuncios ficticios persistentes.
- No se ejecutaron escrituras en Supabase de producción.
- El Deploy Preview comparte el backend de producción y se mantuvo fuera de las pruebas de escritura.
- El simulador `/nexus-qa.html` solo valida interfaz local y no sustituye las pruebas de base de datos.

## Pruebas ejecutadas

| Área | Casos comprobados | Resultado |
|---|---|---|
| Calendarios de Liga | Ida/vuelta para 2, 3 y 4 equipos; 2, 6 y 12 partidos respectivamente; sin duplicados | Correcto |
| Playoffs de Liga | 2 equipos: final directa; 3: segundo contra tercero y primero con pase directo; 4: dos semifinales; final y campeón | Correcto |
| Penales | Marcadores empatados o fuera del rango 0–30 rechazados; marcador válido registra ganador y campeón | Correcto |
| Actas de Liga | Exactamente 11 titulares; DT participante; marcador discrepante rechazado; confirmación cruzada de ambos DT | Correcto |
| Estadísticas y tabla | 22 registros de participación, goles/MVP, marcador final, fixture y clasificación actualizados al confirmar el acta | Correcto |
| Relámpagos | Solo administración puede registrar resultados; marcadores 0–99; recorrido completo de 8 equipos: 12 partidos de grupo, 8 clasificados, 4 cuartos, 2 semifinales, final y campeón; progresión automática desde cada resultado administrativo | Correcto |
| Avance de Relámpagos | Ejecución directa del RPC denegada a `anon` y `authenticated`; el flujo administrativo interno sigue funcionando | Correcto |
| Plantilla | Límite 18 aplicado a INSERT y UPDATE de `team_members`; jugador 18 permitido y jugador 19 rechazado | Correcto |
| Límite de plantilla y fichajes | Selección/fichaje del jugador 18 permitido; intento de incorporar al 19 rechazado | Correcto |
| Temporadas | Se rechaza crear una segunda temporada abierta para la misma Liga oficial | Correcto |
| Inscripciones | DT no puede insertar directamente una inscripción en una Liga oficial; operación reservada a administración | Correcto |
| Newsroom | Administración puede publicar; visitante ve publicaciones publicadas, no las privadas; jugador no puede publicar | Correcto |
| Seguir jugador | Inserción/eliminación desde la propia cuenta; auto-seguimiento e inserción a nombre de otra cuenta rechazados | Correcto |
| Scouting | DT puede solicitar perfiles activos; el jugador destinatario puede aceptar/rechazar solo una solicitud pendiente; no puede cambiar equipo, solicitante ni mensaje; perfiles pausados no admiten nuevas solicitudes | Correcto |
| Notificaciones | El usuario puede marcar las propias como leídas, pero no alterar título, cuerpo, destino ni tipo | Correcto |
| Perfil | La cuenta puede modificar su propia nacionalidad; no puede modificar el perfil de otra persona | Correcto |
| Evidencias | Bucket privado de 15 MB con MIME permitido; carga limitada a DT participante; adjunto debe corresponder al usuario/partido y existir en Storage | Correcto en pruebas de política y metadatos |

## Correcciones incorporadas durante la validación

1. Se añadió un trigger de base de datos que aplica el límite de 18 jugadores en todas las rutas de escritura de `team_members`, incluidas altas administrativas y cambios de rol.
2. Se restringió el RPC de avance manual de Relámpagos; la progresión se mantiene dentro de flujos confiables iniciados por administración.
3. La interfaz valida cantidad, tipo y tamaño de evidencias antes de crear el acta, evitando dejar reportes pendientes cuando el archivo no es válido.
4. La política de Storage limita las cargas de evidencia a DT participantes y permite limpiar cargas huérfanas sin borrar archivos ya adjuntos.
5. La rutina que adjunta evidencias comprueba que el archivo exista en el bucket privado, pertenezca al usuario y corresponda al partido y al reporte aún pendiente.
6. Se eliminaron restos de estado/copy de membresías de pago en la interfaz.
7. Se restringieron las respuestas de Scouting a cambios de estado permitidos y se protegió el contenido de las notificaciones frente a ediciones del destinatario.

## Economía de Cartas Nexus validada en QA

- Recompensa de Liga Nexus: **200 Fichas Nexus por integrante** del equipo campeón, incluidos jugadores, DT y co-DT.
- La entrega usa el registro privado único por temporada y perfil; repetir la actualización del campeón no duplica recompensas.
- Los torneos Relámpago no generan Fichas Nexus.
- Precios de paquetes: **1 sobre = 500 fichas; 5 sobres = 800 fichas; 10 sobres = 1,300 fichas**.
- El trigger de nuevas ediciones crea las tres ofertas; el RPC de apertura valida que cantidad y precio correspondan a una oferta oficial.
- Pruebas transaccionales en QA con 13 integrantes (11 jugadores, DT y co-DT): 13 recompensas, co-DT incluido y sin duplicados. Se comprobó también la exclusión de Relámpagos. Todos los datos sintéticos se revirtieron.
- Prueba transaccional de una edición sintética: se generaron exactamente las tres ofertas con precios 500/800/1,300; los datos se revirtieron.
- No hay compra de fichas con dinero real ni pasarela de pago.

## Pendiente de validación integral

- Prueba visual y funcional E2E en navegador con cuentas separadas de visitante, jugador, DT y administrador.
- Subida real de archivos binarios y apertura de enlaces firmados entre DTs participantes; las pruebas de Storage realizadas comprobaron políticas y metadatos sintéticos, no un archivo binario real.
- Confirmación de correo, inicio/cierre de sesión y recuperación de perfil en el navegador.
- Revisión de navegación responsive en móvil y escritorio.
- Pruebas concurrentes reales de dos operaciones simultáneas de fichaje/inscripción; el bloqueo por fila/advisory se revisó en código y se probó el comportamiento secuencial, no una carrera concurrente real.

## CI y publicación

- GitHub Actions `NEXUS validation`: **SUCCESS** para push y pull request en el head `64950d5c9464e11634507f5e6bd64ab20bb21e10`.
- El workflow actual es estático: valida sintaxis JavaScript, whitespace y carga de módulos; no sustituye las pruebas de integración anteriores.
- El Deploy Preview está disponible, pero no se pudo realizar la revisión visual automatizada en esta sesión por indisponibilidad del navegador de pruebas.
- PR #8 continúa abierto, en borrador y sin fusionar. Producción permanece sin cambios.

## Actualización de validación — 24 de diciembre de 2026

- Corregida la carga de Supabase JS: el bundle local vendor/supabase.js se carga antes de los módulos; ya no se depende de una etiqueta de script que estaba dentro de CSS.
- Corregido el filtrado de navegación para que visitantes/jugadores no vean accesos privados; DT conserva «Mi equipo» y «Bajas y solicitudes»; administración conserva tanto los módulos públicos como su grupo de administración.
- CI #563: **18/18 pruebas Playwright aprobadas**. La suite usa respuestas Supabase simuladas y no escribe en producción. Incluye navegación de módulos, permisos, reloj/zona horaria, seis anchos de pantalla, cuatro páginas SEO y tablas de Liga para jugador/DT.
- QA: prueba concurrente de plantilla con 17 jugadores y dos altas simultáneas; una alta aceptada y otra rechazada; total final 18. Se eliminó el fixture de prueba.
- QA: retirada Draft y de funciones de pago verificada. Se detectó una sobrecarga remanente nexus_request_extra_slots(smallint), que no coincidía con la firma retirada por la migración anterior. Se añadió y aplicó en QA la migración 20261224110000_nexus_remove_remaining_paid_rpc; quedan cero funciones relacionadas con Premium/plazas extra/pago.

Las pruebas con sesiones reales independientes de jugador, DT y administrador, además de la carga binaria y descarga real de evidencia privada, no forman parte de la suite simulada y siguen necesitando sesiones QA autenticadas. No se usó la base de datos de producción para pruebas de escritura.
