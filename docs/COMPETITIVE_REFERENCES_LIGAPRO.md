# Referencias competitivas y matriz de incorporación NEXUS

Actualizado: 2026-12-22

## LigaPRO — ecosistema competitivo para Clubes Pro FC26

Fuente principal identificada: https://ligapro.club/
Referencia compartida por el usuario: https://share.google/QvyqYT13WS70hdUc9
Segunda referencia compartida: https://share.google/PA4IHStIF4UOJqsGO (el enlace corto no pudo resolverse de forma independiente en la consulta actual; no se atribuyen funciones a ese destino hasta identificarlo).

La página pública de LigaPRO presenta un ecosistema que reúne torneos/ligas, rankings y estadísticas, gestión de clubes y plantillas, reportes asistidos por IA, progresión/tiers, actividad en tiempo real, mercado/scouting y comunidades/hubs con anuncios, sanciones y reglamentos. También se observan secciones de competencias y rankings. Las cifras visibles en la página consultada estaban en cero; por tanto, no se toman como prueba de actividad o volumen real.

## Matriz de reutilización — no duplicar módulos NEXUS

| Capacidad de referencia | Estado observado en NEXUS | Decisión |
|---|---|---|
| Torneos, ligas, fixtures, temporadas y formatos | Ya existe Liga/Competición y el nuevo directorio global con inscripción y calendario para formatos soportados | Ampliar el sistema existente; no crear otro módulo de torneos |
| Rankings, estadísticas de jugador/club, goleadores, asistencias, MVP y porterías imbatidas | Ya existen estadísticas de temporada, tabla, líderes, reconocimientos y Equipo de la Semana | Mejorar filtros e históricos sobre las fuentes oficiales existentes |
| Gestión de club, DT y plantilla | Ya existe registro de clubes, roles DT, perfiles y plantillas | No duplicar |
| Mercado y movimientos de jugadores | Ya existe Mercado de fichajes, agentes libres, solicitudes e historial | Incorporar scouting/tryouts como vistas y flujos dentro del mercado existente |
| Draft | Ya existe un módulo Draft independiente | No duplicar |
| Playoffs | Ya existe Top 8 con cuartos/semifinales ida-vuelta y final al mejor de tres en la liga principal | Extender a competiciones globales, sin crear segundo bracket |
| Reportes con IA a partir de capturas | NEXUS ya exige actas y confirmación de ambos DT; no se debe permitir que OCR cambie resultados oficiales | Futuro asistente opcional para extraer un borrador de datos/evidencias; siempre requiere revisión y confirmación bilateral |
| Comunidades/hubs por liga | No se encontró módulo social/hub dedicado en el HTML inspeccionado | Candidato nuevo: espacio por competición con reglamento, anuncios, comunicados y calendario |
| Publicaciones, imágenes/videos, comentarios y reacciones | No se encontró módulo social dedicado | Candidato nuevo: feed social moderado, ligado a perfiles y clubes existentes |
| Actividad en tiempo real y mensajes | No se encontró feed social/mensajería general en la vista inspeccionada | Candidato nuevo, sujeto a diseño de privacidad, moderación y notificaciones |
| XP, progresión y prestigio por temporada | No se encontró sistema de XP/niveles | Candidato nuevo, con reglas transparentes basadas solo en resultados confirmados |
| Sanciones y disciplina por comunidad | No se encontró un expediente disciplinario central | Candidato nuevo: sanciones auditables, motivo, evidencia, vigencia y apelación |

## Orden recomendado de implementación

1. Hubs de competición reutilizando competitions como entidad principal: reglamento, anuncios oficiales, comunicados y calendario.
2. Disciplina y apelaciones vinculadas a la competición, con registro de auditoría y permisos.
3. Scouting y tryouts integrados en el Mercado actual, reutilizando jugadores y clubes ya registrados.
4. Feed social de jugadores/clubes con controles de privacidad y moderación.
5. Progresión/XP calculada desde partidos y estadísticas confirmadas, nunca desde datos manuales no verificados.
6. Asistente de actas con IA solo como extracción preliminar; la confirmación oficial sigue siendo bilateral.

## Principios de integridad

- NEXUS no importa automáticamente equipos, jugadores, resultados, rankings, diseños protegidos ni contenido de LigaPRO.
- La referencia es funcional y de producto, no implica afiliación, patrocinio ni asociación.
- No se crean competiciones de muestra ni estadísticas ficticias.
- Los módulos existentes se amplían; no se crean copias paralelas de liga, mercado, draft, clubes o estadísticas.
- Toda nueva función debe probarse con datos transaccionales revertidos y validarse antes de fusionar o desplegar.