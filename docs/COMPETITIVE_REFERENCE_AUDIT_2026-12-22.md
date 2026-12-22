# Auditoría integral de plataformas de referencia — NEXUS PRO LEAGUE

Fecha: 22 de diciembre de 2026  
Rama de trabajo: `feature/global-pro-clubs-ecosystem`

## Alcance y criterio

Esta auditoría reúne las referencias compartidas por el propietario de NEXUS. Se separan funciones verificadas en fuentes públicas, señales históricas/no confirmadas y capacidades ya presentes en NEXUS. No se importan datos, equipos, marcas, reglas comerciales, cuotas, premios ni contenido de terceros. Las reglas de una liga de referencia solo sirven como plantilla configurable; no se convierten en reglas predeterminadas de NEXUS.

## Referencias revisadas

| Referencia | Fuente identificada | Capacidades observadas | Confianza / cautela |
|---|---|---|---|
| Virtualeagues | https://www.virtualeagues.com/ | Centro de partidos, ligas y divisiones, copas, torneos BYOT, drafts, tabla, calendario, resultados, directorio de jugadores, estadísticas por temporada, Team of the Week, transferencias y herramientas para managers/organizadores. | Alta: sitio y ficha oficial de la app consultados. |
| TICOPA HUB | https://ticopaentertainment.com/ | Hub público visitable sin login, noticias/sala de prensa, transmisiones Twitch/Kick, acceso a comunidad, identidad de equipos y experiencia ES/EN. | Alta para los módulos visibles; la propia página mostraba secciones sin contenido o en desarrollo. No copiar promesas de funciones incompletas. |
| VPN México / VPN Global | https://virtualpronetwork.com/mx | Ligas, divisiones, copas, clasificatorios, playoffs, calendarios, resultados, tabla, estadísticas individuales, trofeos, líderes, rankings de clubes y selecciones, temporadas, registro de equipos y transferencias. | Alta: páginas públicas y noticias oficiales consultadas. Cuotas, horarios y requisitos cambian por temporada y país. |
| XBL / Xolobal Battle Leagues | https://xolobal.net/Contacto (página pública: menú Ligas, Relámpagos, Equipos, Jugadores, Rankings, XI 11 de la Semana, Salón de la Fama, Trivias y Reglamentos) | Modelos diferenciados de competición (Ascensión/desarrollo, Premier, Masters y e-MX), requisitos de elegibilidad, crossplay/plataforma, calendario por jornadas, ida-vuelta, premios condicionados y formatos de clasificación; además, directorio de equipos/jugadores, rankings, XI de la semana, salón de la fama, trivias, reglamentos, transmisiones, difusión social y colección de cartas/reconocimientos digitales. | Alta para la página pública consultada; reglas y premios deben versionarse por edición. |
| Pro Clubs Nation (PCN) | https://proclubsnation.com | Comunidad, liga y copas; pruebas/tryouts, mercado de jugadores libres, perfiles y estadísticas, tiers, streaming, reconocimientos y contenido comunitario según perfiles públicos e históricos. Evidencia adicional describe una carrera de jugador con valor de mercado que puede aumentar por rendimiento y atraer ofertas de clubes de tiers superiores. | Media: el dominio compartido no expuso suficiente contenido indexado; parte de la evidencia es histórica. No asumir que todas las funciones siguen activas. |
| VFL | https://the-vfl.com/ | La URL proporcionada no pudo asociarse con certeza a una plataforma 11v11 EA FC Pro Clubs durante esta revisión. Los resultados encontrados para otras entidades llamadas VFL describen una liga de otro videojuego/deporte. | No importar funciones hasta resolver la identidad exacta del sitio compartido. |
| LigaPRO | https://ligapro.club/ | Torneos y ligas, rankings, estadísticas avanzadas, gestión de club, DT/SubDT, roster, reportes asistidos por IA, progresión/tiers, actividad en vivo, mercado/scouting, hubs, anuncios, sanciones y reglamentos. | Alta para las funciones anunciadas en su web; algunos indicadores públicos aparecían en cero, así que no prueban actividad real. |
| LigaPRO (segundo enlace) | https://share.google/PA4IHStIF4UOJqsGO | No se pudo resolver inequívocamente el destino. | Pendiente de identificación; no atribuir funciones. |
| GO LATIN | https://go-latin.com/home | Centro de partidos y Live Center, ligas/divisiones (Clásica, Next, Premier, MX y Relámpago), calendario y resultados, rankings, perfiles de jugadores, directorio de clubes, mercado/transferencias, agentes libres, cesiones, reglamentos, cartas/coleccionables y contenido comunitario. | Alta para los módulos visibles y las páginas internas que respondieron; auditoría parcial: algunas rutas cargan datos dinámicos y devolvieron estados de sesión expirada o contenido incompleto. No asumir como verificados todos sus flujos transaccionales. |
| LigaPRO MX (homónimo) | https://ligapro.com.mx/ | Herramientas generales de administración de ligas, categorías, grupos, sedes, calendario, resultados, estadísticas y branding. | No asumir relación con ligapro.club; es una entidad distinta. |

## Inventario NEXUS verificado en la rama de trabajo

### Ya existe; no crear de nuevo

- Registro de perfiles y clubes; rol de DT por equipo y gestión de plantillas.
- Perfil de jugador, posiciones, dorsal y foto de perfil.
- Liga/Competición y temporadas.
- Directorio de competiciones globales con ámbito, país, región, plataforma, modalidad, divisiones y jerarquía.
- Inscripción de clubes y calendario para formatos liga, round robin y grupos.
- Relámpagos con grupos, playoffs y progresión propia.
- Calendario, fixtures, marcadores y resultados.
- Tabla y líderes/estadísticas de temporada; goles, asistencias, MVP, porterías imbatidas, tarjetas y premios.
- Mercado de fichajes, agentes libres, solicitudes e historial.
- Draft con registro, orden, picks y controles transaccionales.
- Actas/reportes de partido con confirmación de ambos equipos, disputa y bloqueo de alineaciones.
- Alineaciones y registros de plantillas por partido.
- Equipo de la Semana y reconocimientos.
- Sanciones de tarjetas rojas/suspensiones.
- Membresías y slots adicionales de plantillas.

## Brechas fundamentales que requieren implementación o ampliación

Estas brechas se deducen al comparar el inventario anterior con las capacidades públicas de las referencias. Antes de cada implementación se debe volver a comprobar que no exista una versión en otro archivo, RPC o flujo de la aplicación.

### Prioridad P0 — integridad competitiva

1. **Motor de formatos globales completo.** El generador global actual admite liga, round robin y grupos; aún no habilita single elimination, double elimination ni Swiss. Se necesita calendario/bracket, byes, avance de ganadores, desempates, agregado de ida-vuelta, penales y cierre de campeón, con pruebas de tamaños pares e impares.
2. **Cierre de temporada y movimientos deportivos.** Ejecutar ascensos/descensos solo con tablas finales verificadas, respetando plazas configuradas, equipos retirados y reglas de la competición. Crear historial de temporada y dejar auditoría.
3. **Reglamento versionado y aceptación.** Cada competición debe conservar versión, fecha de vigencia y aceptación de DT/equipo; los cambios no deben reescribir reglas pasadas.
4. **Disciplina y apelaciones auditables.** Centralizar sanciones vinculadas a partido/competición, evidencia, duración, estado, autoridad que resuelve y apelación. Reutilizar las suspensiones actuales, no crear una segunda fuente.
5. **Reconciliación de actas.** Mantener confirmación bilateral. Las capturas/OCR/IA solo pueden generar un borrador que el DT revise; nunca publicar automáticamente un marcador o estadísticas.

### Prioridad P1 — operación diaria de ligas

6. **Hub de cada competición.** Una vista integrada al módulo actual con resumen, reglamento vigente, anuncios oficiales, calendario, resultados, tabla, líderes y contactos. No crear una entidad paralela de ligas.
7. **Anuncios oficiales.** Publicaciones por competición con autor, rol, fecha, fijado, visibilidad y registro de edición. Moderación y permisos estrictos.
8. **Scouting y tryouts dentro del Mercado existente.** Filtros por posición, plataforma, disponibilidad, nivel/experiencia declarada, estado de agente libre y solicitudes de prueba. No duplicar mercado ni crear estadísticas no verificadas.
9. **Directorio y tarjetas competitivas.** Mejorar filtros por plataforma, posición, club, país y temporada; mostrar historial y estadísticas que provengan de partidos confirmados.
10. **Notificaciones operativas.** Avisos internos de partido próximo, solicitud de fichaje, acta pendiente, disputa, anuncio y cambio de calendario. Preferencias y control de frecuencia; evitar notificaciones duplicadas.

### Prioridad P2 — comunidad y crecimiento

11. **Feed social moderado.** Publicaciones de clubes/jugadores, imágenes/clips, comentarios y reacciones con privacidad, reportes, límites anti-spam y herramientas de moderación.
12. **Transmisiones y prensa.** Espacios para enlaces oficiales de Twitch/YouTube/Kick, próximos directos, noticias y resúmenes. Solo mostrar emisiones cuando un administrador haya registrado una URL válida.
13. **Reconocimientos coleccionables.** Cartas/hitos visuales de temporada, XI de la semana, salón de la fama y trivias, reutilizando premios y estadísticas existentes; los desbloqueos deben depender de logros confirmados.
13. **Rankings persistentes y reputación.** Rankings de clubes/jugadores por temporada y globales, con fórmula pública, puntos solo desde resultados confirmados y mecanismos contra manipulación.
14. **Progresión/XP.** Solo después de definir una fórmula transparente; basarla en actividad oficial y no convertir XP en sustituto de resultados o habilidad real.
15. **Reconocimientos y contenido.** Premios, jugador de la jornada, equipo de la semana, clips y récords históricos, reutilizando el módulo de premios/Team of the Week actual.

## Funciones que NO deben copiarse automáticamente

- Cuotas, pagos, premios monetarios, suscripciones o patrocinios de otras ligas.
- Horarios específicos de otras regiones/temporadas.
- Restricciones de plataforma, cupos, tamaños de plantilla o elegibilidad de una liga ajena.
- Nombres, escudos, plantillas, noticias, clips, estadísticas o resultados de otras plataformas.
- Sistemas de propiedad/venta de franquicias de una VFL que podría no ser la misma entidad de EA FC Pro Clubs.
- Juego 3D/metaverso o integraciones externas que estén anunciadas como “en desarrollo” y no tengan una utilidad demostrada.

## Validaciones técnicas detectadas

- La rama `feature/global-pro-clubs-ecosystem` contiene la franja animada de resultados oficiales añadida al inicio de la portada. Se validó el parseo JavaScript. La franja consulta resultados finalizados/en vivo de Supabase; si no hay registros, muestra un estado vacío real.
- Las migraciones globales y XBL aparecen en el historial de migraciones del proyecto Supabase de producción. El proyecto actualmente muestra 0 equipos, 0 competiciones y 0 partidos; por tanto, no hay datos competitivos para validar de extremo a extremo en producción.
- El generador global de calendario todavía no habilita eliminación directa, doble eliminación ni Swiss.
- Supabase Advisors señala: protección de contraseñas filtradas desactivada, cinco funciones SECURITY DEFINER ejecutables por authenticated (deben mantenerse solo si sus controles internos de rol están correctos) y cinco claves foráneas sin índices. Revisar y corregir con pruebas; no eliminar permisos necesarios sin revisar el modelo de autorización.
- No se ha fusionado ni desplegado esta rama. La portada pública no contiene necesariamente estos cambios.

## Orden seguro de trabajo

1. Resolver identidad/estado de referencias ambiguas y guardar enlaces canónicos.
2. Completar inventario de UI, RPC, tablas, políticas RLS y triggers de NEXUS.
3. P0: motor de formatos, cierre de temporada, reglas versionadas, disciplina y actas.
4. P1: hub y anuncios, scouting/tryouts, directorio y notificaciones.
5. P2: comunidad, prensa/transmisiones y progresión.
6. Pruebas automatizadas y transaccionales con rollback, seguridad RLS/RPC, móvil, y revisión visual.
7. Solo después de aprobar todas las pruebas, preparar integración y despliegue; no tocar producción durante la fase de desarrollo.

## Fuentes públicas consultadas

- Virtualeagues: https://www.virtualeagues.com/ ; https://www.virtualeagues.com/leagues ; https://www.virtualeagues.com/directory ; https://apps.apple.com/mx/app/virtualeagues/id6803334052
- TICOPA HUB: https://ticopaentertainment.com/
- VPN México: https://virtualpronetwork.com/mx ; https://virtualpronetwork.com/mx/competitions/30/fmvp-pro ; https://virtualpronetwork.com/mx/national-teams/nations
- XBL: https://xolobal.net/Contacto
- PCN: https://proclubsnation.com ; https://www.linkedin.com/company/proclubsnation ; https://www.youtube.com/@proclubsnation
- VFL enlace aportado: https://the-vfl.com/
- LigaPRO: https://ligapro.club/
- LigaPRO MX (homónimo separado): https://ligapro.com.mx/

## Auditoría directa adicional: GO LATIN

Se accedió a la web pública mediante recuperación directa de páginas, no solo a través de resultados de búsqueda. Se revisaron la portada, torneos, ficha pública de liga, historial de fichajes, cesiones, reglamento y perfiles de ejemplo.

- Portada: https://go-latin.com/home
- Torneos: https://go-latin.com/torneos
- Liga pública de ejemplo: https://go-latin.com/ver-liga-publico/2116
- Historial de fichajes: https://go-latin.com/historico-fichajes
- Historial de cesiones: https://go-latin.com/historial-cesiones
- Reglamento: https://go-latin.com/reglamento-contacto
- Perfil de jugador de ejemplo: https://go-latin.com/jugador/3377

La revisión confirma una estructura de divisiones y partidos, perfiles con estadísticas y valoraciones, transferencias, cesiones, reglamento, coleccionables y contenido. El reglamento visible organiza 36 reglas en cinco artículos. Algunas páginas de jugadores, partidos en vivo y tiendas no entregaron contenido interno estable; no se dan por auditadas al completo.

## Implementación iniciada en la rama de trabajo

Se añadió al HTML servido por Cloudflare Worker y al archivo fuente index.html un Centro competitivo NEXUS integrado como vista de la aplicación (no como una segunda plataforma). Incluye interfaces para:

- Reglamento versionado y aceptación por perfil.
- Comunicados oficiales por competición.
- Expedientes disciplinarios, decisiones y apelaciones.
- Fichas voluntarias de scouting y solicitudes de prueba.
- Solicitudes de cesión temporal.
- Notificaciones internas.
- Prensa, artículos, resúmenes y enlaces de transmisiones oficiales.

Migraciones nuevas en la rama:
- supabase/migrations/20261222100000_nexus_competition_operations_hub.sql
- supabase/migrations/20261222110000_competition_media_and_workflows.sql

La cesión se resuelve mediante una función que autoriza al DT del club receptor o a administración. Las sanciones decididas se sincronizan con los campos activos existentes profiles.red_card_ban, red_card_reason, red_card_date y red_card_source; el expediente conserva el historial y no crea un segundo contador de suspensiones.

## Validación y límites actuales

- El JavaScript completo de la página servida por el Worker pasó validación sintáctica.
- src/index.js e index.html quedaron sincronizados en la rama para que el Worker entregue la misma interfaz.
- La comprobación de estado de Supabase detectó que las tablas de operaciones, comunidad, medios, movimientos de división, bracket y byes Swiss existen con RLS activo. También existen los RPC de generación de calendarios globales, eliminación directa y rondas Swiss. Sin embargo, esos objetos no aparecen registrados en supabase_migrations.schema_migrations; hay que reconciliar ese historial antes de futuros despliegues. El RPC de revisión de cesiones, la sincronización de sanciones con profiles, el desempate por penales y el cierre de temporada siguen en migraciones de la rama y no se verificaron activos en Supabase.
- No se fusionó ni desplegó la página; la presencia de tablas en Supabase no significa que la interfaz nueva esté publicada.
- Se implementó en la rama el motor de eliminación directa con byes, avance automático de ganadores, validación de penales y campeón; también emparejamientos Swiss por puntos, sin repetir rivales y con byes fuera de las estadísticas de partidos; y cierre de temporada con campeón calculado para liga, round-robin, Swiss y eliminación directa. Los movimientos de división se proponen desde la tabla final y requieren aprobación. Las migraciones nuevas pasaron pruebas transaccionales aisladas, pero todavía faltan fixtures funcionales controlados. Siguen pendientes doble eliminación, playoffs después de grupos y pruebas integrales de cada flujo.

### Motor de eliminación directa

Se añadió la migración supabase/migrations/20261222120000_single_elimination_bracket_engine.sql. Reutiliza matches y competition_rounds, crea relaciones de progresión para el bracket, genera rondas y byes, avanza automáticamente a los ganadores, exige desempate por penales cuando el marcador termina igualado y guarda el campeón en competitions.champion_team_id. La interfaz administrativa permite generar el bracket y registrar penales. El generador se probó en una transacción de validación con ROLLBACK; todavía falta la prueba funcional con clubes de prueba aislados.

### Swiss y cierre de temporada

- Migración supabase/migrations/20261222130000_swiss_round_engine.sql: crea rondas Swiss por puntos, diferencia de goles y goles a favor; evita enfrentamientos repetidos; registra el bye en una tabla separada para no alterar estadísticas de partidos.
- Migración supabase/migrations/20261222140000_global_season_closure.sql: valida que no haya partidos pendientes y calcula campeón para liga, round-robin, Swiss y eliminación directa. La fase de grupos requiere playoffs y la doble eliminación se mantiene bloqueada hasta completar su motor.
- La interfaz de competiciones permite generar rondas Swiss sucesivas y el Centro competitivo permite cerrar la temporada y preparar propuestas de ascenso/descenso.


## Actualización de estado — 22 de diciembre de 2026

Se amplió el inventario de NEXUS sin duplicar las capacidades ya existentes:

1. Comparador de jugadores conectado a las estadísticas oficiales de temporada, incluida la valoración media cuando existen registros.
2. Centro de partidos con filtros de estado y lectura de partidos oficiales.
3. Historial de campeones conectado al cierre oficial de competiciones.
4. Historial de transferencias ampliado con búsqueda y filtros sobre `league_transfers`.

Las cuatro mejoras están en la rama `feature/global-pro-clubs-ecosystem`, con `src/index.js` e `index.html` sincronizados. El código Worker y los scripts inline pasaron validación sintáctica. No se han fusionado ni desplegado estos cambios. Quedan pendientes las pruebas funcionales en navegador, los formatos de doble eliminación y playoffs de grupos, la reconciliación de migraciones y la auditoría de seguridad descrita arriba.


## Auditoría de deriva de migraciones — 22 de diciembre de 2026

Comparación de solo lectura entre `supabase/migrations` de esta rama y `supabase migration list` del proyecto `phokjrbkdtmkpwqxrjte`:

- Archivos de migración en la rama: **51**.
- Versiones registradas en Supabase: **42**.
- Hay **14 IDs de versión de la rama que no aparecen** en el historial remoto. Cuatro corresponden a migraciones de red global que sí aparecen aplicadas con otros timestamps (`global_competition_network`, `global_competition_scheduling`, `fix_global_competition_group_rounds`, `xbl_competition_models`); los otros diez incluyen avatar de perfil y operaciones/medios/formatos/bracket/Swiss/cierre/notificaciones/límites de cesión.
- Hay **5 versiones remotas que no tienen archivo con ese mismo ID en la rama**: las cuatro migraciones globales aplicadas con timestamps distintos y `nexus_public_comparison_metrics` (20261222102051).
- Se confirmó que `matches.created_at` y `competitions.finished_at` no existen en el esquema remoto. El Centro de partidos y el Historial de campeones se corrigieron para usar columnas existentes (`match_date` y `start_date`).
- Las consultas de partidos y campeones se ejecutaron en modo lectura; ambas devolvieron cero registros, por lo que la vista preliminar debe mostrar estados vacíos y no datos ficticios.

**Bloqueo:** no ejecutar `db push`, `apply_migration`, `migration repair`, merge ni despliegue de producción hasta reconstruir el mapeo exacto de migraciones y revisar sus efectos. No marcar como aplicadas migraciones por suposición.
