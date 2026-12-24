# NEXUS PRO LEAGUE — validación manual del preview

URL de prueba: https://deploy-preview-8--glittering-granita-052ca8.netlify.app

## Importante
El Deploy Preview está conectado al proyecto Supabase compartido con producción. Las pruebas que guarden resultados, alineaciones, evidencias, inscripciones o cambios de temporada escribirían datos persistentes; no ejecutar esas acciones desde el preview. No crear torneos o partidos ficticios sobre competiciones oficiales. No compartir contraseñas, códigos de acceso ni tokens.

Las pruebas de integración de base de datos se ejecutan por separado en el proyecto **Nexus QA Aislado** y sus fixtures se revierten dentro de transacciones. Consulta `docs/NEXUS-INTEGRATION-VALIDATION.md` para el alcance y los resultados. El laboratorio `/nexus-qa.html` sigue siendo una simulación local y no sustituye esas pruebas.

## 1. Visitante (sin iniciar sesión)
- [ ] La página abre y la navegación no se desacomoda en móvil.
- [ ] Aparecen Newsroom, Cartas Nexus, Scouting, Calendario y Notificaciones.
- [ ] Administración Nexus no aparece.
- [ ] Nexus Newsroom muestra comunicados y contenido multimedia publicados; los formularios de publicación no aparecen.
- [ ] Calendario Nexus muestra competiciones y eventos publicados vigentes; el formulario de administración no aparece a visitantes.
- [ ] Scouting permite consultar perfiles y no habilita solicitudes de prueba para cuentas de jugador.
- [ ] Competiciones muestra exactamente las tres ligas oficiales: Liga Mexicana Nexus, Nexus Premier League y Nexus Mundial.
- [ ] El panel de ligas indica que las tres definiciones están conectadas y que aún no hay temporadas creadas.
- [ ] Newsroom carga sin error de permisos. Si no hay publicaciones, debe mostrar un estado vacío.
- [ ] Cartas Nexus muestra el catálogo y los sobres; el catálogo actual tiene 106 cartas y 51 sobres activos.
- [ ] Calendario carga los eventos publicados; actualmente hay 56.
- [ ] Scouting puede mostrar un directorio vacío sin considerarlo un error.

## 2. Cuenta de jugador (solo lectura)
- [ ] Iniciar sesión con la cuenta de jugador habitual.
- [ ] Confirmar que el perfil y el rol se muestran correctamente.
- [ ] Abrir Cartas Nexus y confirmar saldo/colección propios.
- [ ] Abrir Scouting y comprobar que se ve la ficha propia si existe.
- [ ] Abrir Notificaciones y confirmar que solo aparecen las propias.
- [ ] Confirmar que no aparece Administración Nexus.

No guardar la ficha ni ejecutar acciones de colección durante esta revisión.

## 3. Cuenta DT (solo lectura)
- [ ] Iniciar sesión con una cuenta que tenga permisos de DT.
- [ ] Confirmar que aparece el panel Mi equipo.
- [ ] Abrir Scouting y comprobar que la interfaz carga sin errores.
- [ ] Confirmar que no aparece Administración Nexus.

No enviar invitaciones ni responder solicitudes.

## 4. Cuenta administradora (solo lectura)
- [ ] Confirmar que aparece Administración Nexus.
- [ ] Comprobar que el panel de módulos y las métricas cargan.
- [ ] Confirmar que aparece el formulario de publicación de Newsroom.
- [ ] Confirmar que aparece el panel de ajuste de créditos.

No publicar contenido ni ajustar créditos.

## 5. Ligas oficiales Nexus (solo lectura)
- [ ] Abrir Competiciones y cambiar entre las tres ligas.
- [ ] Confirmar que cada una aparece por separado y que no comparte temporada, inscripciones o clasificación.
- [ ] Confirmar que no aparecen ligas adicionales y que Relámpago Draft sigue separado de estas tres.
- [ ] Confirmar que las temporadas oficiales no aparecen como temporada del Draft ni alteran sus turnos, inscripciones o resultados.

No crear temporadas, inscribir equipos, confirmar participantes, generar calendarios, publicar comunicados, crear eventos, abrir sobres ni enviar solicitudes desde el preview: esas acciones escribirían en el proyecto Supabase actual. El calendario de ida/vuelta se genera solo cuando existan equipos aprobados e inscripciones confirmadas. Las eliminatorias se adaptan al número de equipos confirmados: con 2 equipos hay final directa; con 3, el segundo y el tercero juegan una semifinal y el primero pasa directamente a la final; con 4 o más, los cuatro primeros disputan semifinales y final a partido único.

## Nota sobre Cloudflare
El Worker de `src/index.js` conserva un backend D1 legado separado de Supabase y el proxy `_worker.js` dirige `/api` a ese servicio. Su preview no se habilita apuntándolo a la base D1 de producción. La vista principal actual se valida mediante Netlify Preview y Supabase; la migración o retirada del backend D1 requiere una revisión aparte para no perder datos ni abrir un segundo sistema de cuentas.

## Qué reportar
Indicar el rol usado, el módulo abierto y el mensaje exacto de cualquier error. Se pueden adjuntar capturas de pantalla de la interfaz, ocultando correos, gamertags privados y cualquier dato de cuenta.

## 6. Reporte de partidos de Ligas oficiales
- [ ] Como DT, abrir Mi Equipo y localizar un partido de Liga pendiente.
- [ ] Seleccionar exactamente 11 titulares de la plantilla registrada; añadir suplentes si corresponde.
- [ ] Guardar la formación y comprobar que un jugador que no pertenece al equipo o está sancionado no puede ser alineado.
- [ ] Marcar quiénes jugaron realmente; registrar goles, asistencias, MVP y tarjetas rojas solo para quienes participaron.
- [ ] Adjuntar hasta 8 evidencias (JPG, PNG, WEBP o PDF; máximo 15 MB cada una).
- [ ] Enviar el acta; confirmar que queda pendiente de la revisión del rival.
- [ ] Como DT rival, revisar marcador, alineación, estadísticas y archivos; confirmar o disputar el acta.
- [ ] Confirmar que el resultado solo se publica cuando ambos DT confirman marcadores coincidentes.
- [ ] Comprobar que el calendario, clasificación y playoffs avanzan; las porterías a cero se asignan automáticamente solo a porteros/defensas que jugaron.
- [ ] En la página de la Liga, comprobar que visitantes/jugadores ven los primeros lugares y los DTs ven tabla completa, jugadores participantes y estadísticas individuales.
- [ ] Cambiar de Liga y temporada; comprobar que no se mezclan estadísticas.

## 7. Relámpagos (Night Session / Midnight Session)
- [ ] Como DT, comprobar que solo aparece la opción de inscripción durante el periodo abierto.
- [ ] Como jugador normal o visitante, comprobar que solo aparece la tabla de primeros lugares.
- [ ] Como DT, comprobar que no existe un formulario para reportar marcador ni estadísticas individuales.
- [ ] Como administrador, abrir un Relámpago activo y registrar el resultado desde los controles de cada partido.
- [ ] Confirmar que el calendario y la tabla se actualizan automáticamente.
- [ ] Al completar una fase, comprobar que el cuadro de playoffs crea la siguiente ronda y avanza al ganador.
- [ ] Confirmar que no se solicitan pruebas ni estadísticas individuales en Relámpagos.
- [ ] Confirmar que un DT no puede insertar un acta de Relámpago aunque intente llamar el flujo de reportes.

## Automated browser and database checks — 24 December 2026

- Playwright CI run **#563**: **18/18 tests passed**; the Supabase API is intercepted/mocked so the suite performs no production writes.
- Coverage includes visitor/player/DT/admin permissions, visitor and administrator module navigation, the DT menu, residence clock and Mexican timezone suggestions, responsive widths 360/390/420/768/1024/1440 px, four SEO landing pages, and official league standings/statistics.
- The official league view test confirms players see only the first three standings, goalscorers, assisters and MVPs; DTs can see the full tables.
- QA roster-cap race test: a team with 17 players received two concurrent player additions; exactly one succeeded, the other was rejected, and the final roster remained at 18. The temporary QA team and memberships were deleted afterward.
- QA Draft/paid-feature checks: Draft tables retain RLS and are unreadable to anon/authenticated; legacy Draft RPCs are absent; paid membership/extra-slot tables are not readable; the remaining nexus_request_extra_slots(smallint) overload was found and removed by migration 20261224110000_nexus_remove_remaining_paid_rpc. Follow-up query found zero remaining paid-related functions.

Still not covered by this mocked browser suite: sign-in using real separate player/DT/admin accounts, a real binary upload to the private evidence bucket, and a real signed-URL download. Those require isolated authenticated QA sessions and must not be simulated against production.
