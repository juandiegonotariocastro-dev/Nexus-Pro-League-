# Matriz consolidada de referencias e implementación NEXUS
Fecha: 22 de diciembre de 2026

## Criterio de integración

NEXUS reutiliza los módulos existentes y agrega únicamente capacidades verificables que aportan valor nuevo. No se copian identidades visuales, nombres comerciales, cuotas, premios, reglas privadas ni economías de otras ligas. Los datos competitivos solo se presentan como oficiales cuando existen registros confirmados en NEXUS.

## Matriz por referencia

| Referencia | Capacidades públicas observadas | Estado NEXUS | Decisión |
|---|---|---|---|
| Virtualeagues | Ligas, copas, divisiones, BYOT, draft, calendario, tabla y estadísticas | Draft, Liga, Relámpagos, resultados y estadísticas ya existen; red global ahora expone alta y registro de competiciones | Integrado en módulos existentes; no crear otro draft ni otra liga |
| TICOPA HUB | Centro de partidos, equipos, transmisiones, noticias y acceso público | Marcador/ticker y resultados ya existen; nuevo módulo de medios oficiales por competición | Enlaces de directos, VOD y prensa publicados por administración; no simular un directo |
| VPN Mexico / Virtual Pro Network | Divisiones, jornadas, playoffs, plantillas, fichajes y estadísticas | Liga, playoffs, clubes, mercado, actas y estadísticas oficiales ya existen | Mantener el motor existente; completar red de divisiones y movimientos |
| VPN Global | Alcance internacional, países, plataformas y rankings | Metadatos de país/región/plataforma ya existen; UI de red global añadida | Directorio internacional por competición; ranking global requiere fórmula pública antes de activarse |
| XBL | Divisiones y tiers, ligas, relámpagos, rankings, XI semanal, salón de fama y reglamentos | Liga, Relámpagos, Equipo de la Semana, Vitrina de Leyendas y reglamentos ya existen | Añadir gestión auditable de ascenso/descenso; no importar cuotas ni premios |
| LigaPRO | Gestión de clubes, mercado, scouting, comunidad, estadísticas y actividad en tiempo real | Gestión, mercado, scouting y realtime ya existen; nuevo hub moderado por competición | Integrado sin duplicar directorio ni mercado |
| GO LATIN | Live Center, clubes/jugadores, mercado, fichajes, cesiones, reglamento y cartas | Mercado y perfiles ya existen; nuevo registro de cesiones, reglamentos versionados y avisos ya están en el centro competitivo | No copiar economía, precios, monedas, cartas ni tienda comercial |
| VFL / Pro Clubs Nation | Referencias compartidas con acceso incompleto o contenido histórico no verificable | No se considera verificada la funcionalidad actual | No implementar características atribuidas sin evidencia actual |

## Implementado en esta iteración

### Centro competitivo
- Reglamentos por competición con número de versión y aceptación registrada por usuario.
- Comunicados oficiales asociados a una competición.
- Expedientes disciplinarios, evidencia, resolución administrativa y apelaciones; las resoluciones sincronizan las suspensiones existentes y una apelación aceptada puede revocar una sanción ligada al expediente.
- Scouting voluntario del jugador e invitaciones a pruebas de clubes.
- Solicitudes de cesión temporal con límite de partidos, validación contra actas oficiales, consumo automático al confirmarse el partido y cierre al alcanzar el límite.
- Bandeja de notificaciones por cuenta.
- Realtime para las nuevas tablas operativas.
- Políticas RLS activadas; los usuarios solo acceden a los datos que les corresponden.

### Red global
- Directorio por ámbito local, nacional, regional e internacional.
- País ISO, región, plataforma, modalidad de inscripción, división y jerarquía.
- Creación de competición desde el Centro competitivo, con equipos existentes y aprobados.
- Inscripción de clubes por su DT mediante RPC validada en servidor.
- Generadores habilitados: liga, grupos, eliminación directa con byes y avance automático, desempate por penales y sistema suizo por rondas con prevención de rematches. El torneo suizo ya permite declarar campeón desde la tabla oficial o registrar un desempate manual justificado.

### Comunidad y medios
- Publicaciones y comentarios por competición con moderación previa.
- Enlaces oficiales de transmisiones, repeticiones, prensa y noticias.
- La plataforma no inventa canales, partidos transmitidos ni contenido externo.

### Ascensos y descensos
- Propuestas calculadas desde partidos con estado oficial finalizado.
- Desempate de la propuesta: puntos, diferencia de goles, goles a favor, partidos jugados y nombre del club.
- Cada movimiento requiere aprobación administrativa y deja registro.
- No se mueven clubes automáticamente ni se borran sus resultados históricos.

## Pendientes fundamentales antes de declarar la red competitiva completa

1. Motor de doble eliminación con cuadro superior/inferior, ruta de perdedores y final/reset.
2. Cierre de temporada de liga/división, publicación final de tabla y campeón con acta verificable.
3. Ranking global persistente: definir y publicar fórmula, ponderaciones, elegibilidad y tratamiento de resultados entre países/plataformas antes de asignar puntos.
4. Integración de estadísticas asistidas por IA/OCR solo como borrador que los DT confirman; nunca autopublicación.
5. Integración automática de calendarios o retransmisiones externos solo cuando exista fuente oficial estable y validada.

## Capacidades deliberadamente no copiadas

- Economías, monedas, precios de fichajes, presupuestos, tokens y cuotas de GO LATIN u otras ligas.
- Tiendas, sobres, cartas de pago, XP o progresión con fórmulas no verificadas.
- Premios, reglamentos y horarios particulares de ligas externas.
- Datos de jugadores, clubes, resultados o clasificaciones que no existan en NEXUS.
- Características atribuidas a VFL o Pro Clubs Nation que no pudieron verificarse en sus sitios actuales.

## Estado de publicación

Los cambios de interfaz permanecen en la rama `feature/global-pro-clubs-ecosystem` y en el PR #3. Las migraciones operativas, de medios/reglamento disciplinario, comunidad/divisiones, formatos de torneo, penales, cierre de temporada, campeón suizo, notificaciones y control de límites de cesión se probaron dentro de transacciones; los esquemas, triggers, políticas RLS y RPC quedaron aplicados al proyecto Supabase. También se ejecutaron pruebas transaccionales con datos ficticios y rollback para eliminación directa, byes, avance, penales, dos rondas suizas, ascenso y descenso; consumo y bloqueo de límites de cesión a partir de actas confirmadas. La página pública no se ha desplegado con estos cambios y el PR no se ha fusionado.


## Actualización de implementación — 22 de diciembre de 2026

### Capacidades añadidas en la rama de desarrollo

- **Comparador de jugadores:** integrado junto a las estadísticas de temporada. Compara goles, asistencias, G+A, MVP, porterías imbatidas registradas, valoración media oficial y cantidad de registros estadísticos, usando `player_match_stats` y perfiles existentes. No genera puntuaciones estimadas ni crea perfiles nuevos.
- **Centro de partidos:** vista integrada en Liga/Competición con filtros para todos, en vivo, programados y finalizados. Lee `matches`, nombres de competiciones y rondas; el estado EN VIVO solo se muestra cuando el estado almacenado corresponde a un partido en curso.
- **Historial de campeones:** añadido al palmarés existente. Solo muestra competiciones con `status='finished'` y `champion_team_id` registrado; incluye temporada y fecha cuando están disponibles.
- **Historial de transferencias:** se amplió el panel existente de Mercado, sin crear otra tabla ni otro flujo. Ahora permite buscar por jugador/club y filtrar por estado y tipo de movimiento; consulta los 100 movimientos recientes.

### Validación de esta actualización

- `src/index.js` e `index.html` quedaron sincronizados en `feature/global-pro-clubs-ecosystem`.
- El módulo Worker y los dos scripts inline de la página pasaron comprobación sintáctica después de cada actualización.
- No se añadieron migraciones ni se modificaron datos de producción para estas cuatro mejoras.
- Los cambios permanecen en el PR #3, en borrador; no se fusionaron ni desplegaron. La validación de sintaxis no sustituye las pruebas funcionales en navegador con datos reales.

### Pendientes que siguen bloqueando una declaración de plataforma completa

- Motor de doble eliminación y playoffs después de grupos.
- Fixtures funcionales aislados para todos los formatos y cierre de temporada.
- Reconciliación del historial de migraciones de Supabase antes de futuros despliegues.
- Revisión de RLS/RPC, funciones `SECURITY DEFINER`, claves foráneas sin índice y protección de contraseñas filtradas.
- Pruebas de interfaz móvil, permisos por rol, flujos de reclamación y errores de red.


## Auditoría de deriva de migraciones — 22 de diciembre de 2026

Comparación de solo lectura entre `supabase/migrations` de esta rama y `supabase migration list` del proyecto `phokjrbkdtmkpwqxrjte`:

- Archivos de migración en la rama: **51**.
- Versiones registradas en Supabase: **42**.
- Hay **14 IDs de versión de la rama que no aparecen** en el historial remoto. Cuatro corresponden a migraciones de red global que sí aparecen aplicadas con otros timestamps (`global_competition_network`, `global_competition_scheduling`, `fix_global_competition_group_rounds`, `xbl_competition_models`); los otros diez incluyen avatar de perfil y operaciones/medios/formatos/bracket/Swiss/cierre/notificaciones/límites de cesión.
- Hay **5 versiones remotas que no tienen archivo con ese mismo ID en la rama**: las cuatro migraciones globales aplicadas con timestamps distintos y `nexus_public_comparison_metrics` (20261222102051).
- Se confirmó que `matches.created_at` y `competitions.finished_at` no existen en el esquema remoto. El Centro de partidos y el Historial de campeones se corrigieron para usar columnas existentes (`match_date` y `start_date`).
- Las consultas de partidos y campeones se ejecutaron en modo lectura; ambas devolvieron cero registros, por lo que la vista preliminar debe mostrar estados vacíos y no datos ficticios.

**Bloqueo:** no ejecutar `db push`, `apply_migration`, `migration repair`, merge ni despliegue de producción hasta reconstruir el mapeo exacto de migraciones y revisar sus efectos. No marcar como aplicadas migraciones por suposición.
