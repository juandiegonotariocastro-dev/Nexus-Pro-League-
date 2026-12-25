# NEXUS PRO LEAGUE — matriz integral de pruebas

Actualización: 25 de diciembre de 2026

## Objetivo y reglas de ejecución

Esta matriz separa las comprobaciones ya documentadas de las que aún deben ejecutarse. Una prueba de navegación, un mock de Supabase o una comprobación estática no se contabilizan como prueba de una operación real.

- **Producción:** únicamente navegación, renderizado, accesibilidad y comprobaciones de solo lectura. La suite intercepta el tráfico de Supabase; no registra cuentas ni modifica datos.
- **QA Supabase:** toda escritura, autenticación de prueba, concurrencia y Storage binario. Usar cuentas y datos exclusivos de QA, con limpieza/reversión.
- **Roles:** visitante, jugador, DT y administrador. Verificar tanto permisos permitidos como denegaciones.
- **Navegadores:** Chromium, Firefox, WebKit (Safari desktop), WebKit móvil (iPhone 13), Chromium móvil (Pixel 7) y Microsoft Edge. La emulación no sustituye pruebas físicas en dispositivos Android/iOS.
- **Evidencia:** cada ejecución debe guardar commit, navegador, rol, caso, resultado y artefacto de diagnóstico. No marcar como aprobada una prueba no ejecutada.

## Estado de cobertura

| Dominio | Casos incluidos | Estado según evidencia disponible | Próxima validación requerida |
|---|---|---|---|
| Arranque y carga de módulos | Scripts, Supabase JS, errores de consola, vistas lazy | Parcial: CI estático y smoke E2E simulado | Ejecutar matriz de navegadores y revisar errores por vista |
| Navegación | Menú, cierre, cambio de vista, responsive | Parcial: Playwright simulado; PR #37 amplía perfiles | Confirmar resultados de los cuatro perfiles y tamaños |
| Autenticación | Registro email, confirmación, login, logout, restauración, recuperación | Pendiente E2E con sesión real | Cuentas QA separadas por rol; flujos completos |
| Google OAuth administrador | Visibilidad exclusiva admin, callback y restauración de rol | Código y UI estática revisados; OAuth real pendiente | Prueba manual controlada con cuenta admin QA y callback |
| Perfil y residencia | Lectura/edición propia, persistencia, zona horaria | Parcial: reglas/RPC y pruebas simuladas | E2E autenticado de lectura, actualización y recarga |
| Equipos y plantilla | Crear/editar equipo, solicitudes, bajas, límite 18 | QA DB documenta límite y operaciones principales | Flujos UI autenticados por DT y denegaciones por otros roles |
| Fichajes y mercado | Solicitudes, aceptar/rechazar, restricciones, límite de plantilla | QA DB documenta reglas y validaciones secuenciales | E2E UI y carrera concurrente real en QA |
| Scouting | Solicitud, aceptación/rechazo, pausa y privacidad | QA DB documenta reglas | Flujo UI jugador/DT y casos de acceso cruzado |
| Ligas | Calendarios, inscripción, temporadas, fixtures y permisos | QA DB documenta calendarios y reglas | Flujos UI admin/DT, persistencia y denegaciones |
| Actas de Liga | 11 titulares, DT, confirmación cruzada, marcador | QA DB documenta validaciones | E2E UI con dos DT QA y actualización posterior |
| Playoffs | Clasificación, cruces, resultados, campeón | QA DB documenta formatos de 2–4 equipos | E2E UI de ciclo completo y casos de borde |
| Estadísticas | Goles, asistencias, MVP, tabla y goleadores | QA DB documenta cálculos | Comprobar presentación y consistencia tras acta confirmada |
| Relámpagos | Creación, grupos, eliminatorias, progresión y campeón | QA DB documenta torneo de 8 equipos | E2E admin de ciclo completo; probar que DT no reporta resultados |
| Fichas y Cartas Nexus | Recompensas, deduplicación, sobres y precios | QA DB documenta transacciones y economía | E2E UI y saldo persistente por perfil elegible |
| Newsroom y medios | Publicar, editar, publicar/ocultar, noticias, prensa y directos | QA DB documenta permisos; smoke público simulado | E2E admin y lectura pública; adjuntos si existen |
| Calendario y notificaciones | Eventos, destinatario, lectura y privacidad | QA DB documenta notificaciones | E2E UI con dos cuentas y aislamiento entre usuarios |
| Evidencias / Storage | MIME, tamaño, propietario, partido, bucket privado | Políticas y metadatos documentados; binario real pendiente | Subir binario real desde DT QA, generar URL firmada, descargar y denegar a no participante |
| Administración | Paneles, registros, auditoría y controles | Smoke UI y permisos simulados parciales | Ejecutar todas las acciones administrativas en QA y validar auditoría |
| Seguridad de acceso | RLS, RPC privilegiadas, rol y acceso cruzado | Validaciones de DB documentadas | Pruebas negativas con anon/player/DT y verificación de no exposición |
| Concurrencia | Altas simultáneas de plantilla | QA documenta 17 + 2 altas simultáneas | Repetir y ampliar a fichajes/inscripciones concurrentes |
| Responsive y accesibilidad | 360–1440 px, overflow, nombres accesibles | Parcial: seis anchos y smoke | Matriz multi-browser, teclado, foco, contraste y lector de pantalla |
| Rendimiento y estabilidad | Errores JS, carga, recursos y navegación repetida | Parcial | Presupuesto de rendimiento y prueba prolongada; registrar métricas |

## Suites y criterios

### A. Smoke de producción (solo lectura)

Se ejecuta tras deploy, por horario y manualmente. Debe limitarse a:
- carga de páginas públicas y navegación;
- ausencia de errores JS no controlados;
- renderizado de módulos públicos;
- visibilidad de controles según el estado simulado;
- responsive y metadatos públicos.

No debe enviar formularios ni ejecutar RPC/REST mutantes en producción. La interceptación de Supabase debe permanecer activa.

### B. E2E de interfaz con mocks

Ejecutar los flujos visuales en Chromium, Firefox, WebKit, Edge, iPhone 13 y Pixel 7. Los mocks sirven para estados, errores y validaciones de interfaz; no prueban persistencia, RLS ni autenticación real.

### C. E2E autenticado en QA

Requiere identidades QA independientes para jugador y DT. El administrador no tiene contraseña ni OTP: el panel administrativo se prueba con un fixture de rol, mientras que la autenticación administrativa real se valida por separado mediante Google OAuth. Cubrir:
- alta y confirmación de correo;
- inicio/cierre de sesión y restauración tras recarga;
- permisos por rol;
- operaciones CRUD permitidas y denegaciones;
- persistencia después de cerrar y volver a abrir;
- dos cuentas distintas para probar aislamiento y confirmaciones cruzadas.

No usar cuentas ni datos de producción. No guardar contraseñas en el repositorio. Si se requieren secretos de CI, deben añadirse por el propietario como secretos de GitHub, nunca en código o chat.

### D. Integración de base de datos y Storage en QA

Usar el proyecto QA aislado. Cada caso debe preparar fixtures identificables y limpiarlos o revertirlos. Verificar:
- restricciones y triggers;
- políticas RLS y RPC;
- consistencia entre tablas derivadas;
- Storage con archivo binario real, URL firmada, expiración y denegaciones;
- concurrencia con operaciones realmente simultáneas.

### E. Criterio de aprobación

Una función se considera cubierta solo cuando:
1. el caso está identificado y tiene precondiciones reproducibles;
2. se ejecutó en el entorno adecuado;
3. se comprobó resultado positivo y, cuando aplica, denegación;
4. se verificó persistencia o ausencia de escritura indebida;
5. se guardó evidencia del resultado.

Los estados válidos son **Aprobada**, **Fallida**, **Bloqueada** o **Pendiente**. "Pendiente" no se presenta como aprobado.

## Bloqueos conocidos

- Las sesiones QA reales de jugador y DT no están disponibles todavía; los casos autenticados correspondientes siguen bloqueados. El panel admin se valida con fixture, no como sesión real.
- La subida y descarga de evidencia binaria aún no se ha validado de extremo a extremo.
- El callback de Google del administrador requiere una prueba OAuth real controlada.
- La matriz de navegadores de PR #37 debe terminar y revisarse antes de integrar cambios.
