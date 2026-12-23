# NEXUS PRO LEAGUE — validación manual del preview

URL de prueba: https://deploy-preview-8--glittering-granita-052ca8.netlify.app

## Importante
El preview está conectado al proyecto Supabase actual. Hasta contar con una base de staging aislada, realizar únicamente comprobaciones de lectura. No abrir sobres, publicar noticias, editar fichas, enviar solicitudes, responder solicitudes, marcar notificaciones ni ajustar créditos. No compartir contraseñas, códigos de acceso ni tokens.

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
