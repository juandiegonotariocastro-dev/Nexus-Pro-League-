# NEXUS PRO LEAGUE — Guía de pruebas de seguridad

## Enlaces

- Laboratorio visual aislado: `https://deploy-preview-8--glittering-granita-052ca8.netlify.app/nexus-qa.html`
- Deploy Preview de la aplicación: `https://deploy-preview-8--glittering-granita-052ca8.netlify.app/`
- Pull request de trabajo (no fusionar durante QA): `https://github.com/juandiegonotariocastro-dev/Nexus-Pro-League-/pull/8`

## Antes de comenzar: límites importantes

El Deploy Preview comparte el proyecto Supabase con producción. Por eso, las pruebas de autenticación/lectura deben hacerse sin crear, editar ni borrar registros oficiales. No crear partidos, reportes, resultados, evidencias, equipos o usuarios ficticios en la aplicación real. No ejecutar SQL de escritura ni probar funciones administrativas que publiquen resultados.

El laboratorio `/nexus-qa.html` es solo una simulación local: no prueba RLS, Storage, RPC, OAuth ni la base de datos real. Sus datos se guardan en el navegador y se pueden borrar con **Restablecer datos de prueba**.

Las pruebas de integración de base de datos se ejecutan en el proyecto Supabase **Nexus QA Aislado**, separado de producción. El Deploy Preview no se usa para escrituras. Consulta `docs/NEXUS-INTEGRATION-VALIDATION.md` para conocer qué flujos ya se probaron y cuáles siguen pendientes.

No compartas contraseñas, códigos OTP, tokens, claves API ni capturas que los muestren.

## Fase 1 — Familiarización sin riesgo (laboratorio local)

1. Abre el laboratorio en el enlace de arriba.
2. Cambia entre Administrador, Director técnico, Jugador y Visitante.
3. Como DT, intenta guardar un reporte: selecciona exactamente 11 titulares, añade estadísticas y elige un archivo de prueba. El archivo no se sube; solo se conserva su nombre localmente.
4. Como jugador y visitante, revisa que no aparezcan controles para enviar reportes o registrar resultados.
5. Como administrador simulado, registra resultados de ejemplo y revisa la tabla/playoffs.
6. Pulsa **Restablecer datos de prueba** al terminar.

Resultado esperado: el laboratorio permite recorrer la interfaz, pero sus roles son simulados y no constituyen una prueba de seguridad real.

## Fase 2 — Comprobaciones reales de solo lectura en Deploy Preview

Usa cuentas de prueba ya existentes. Abre una sesión normal y otra ventana privada/incógnito para separar cuentas. No crees cuentas nuevas solo para esta prueba.

### A. Visitante sin iniciar sesión

- [ ] Abre la aplicación en una ventana privada sin iniciar sesión.
- [ ] Comprueba que no se muestran reportes privados ni enlaces de evidencias.
- [ ] Comprueba que no puedes abrir una URL de evidencia que alguien te haya compartido anteriormente.
- [ ] Resultado observado / mensaje: ______________________________

### B. Jugador autenticado que no participa en el partido

- [ ] Inicia sesión como jugador que no sea DT de ninguno de los equipos del partido.
- [ ] Abre la sección donde se muestran partidos/reportes.
- [ ] Comprueba que no aparecen reportes privados ni evidencias de ese encuentro.
- [ ] Resultado observado / mensaje: ______________________________

### C. DT participante

Realiza esta comprobación solo si ya existe un partido real con reporte y evidencia legítimos; no generes uno nuevo.

- [ ] Inicia sesión como DT de uno de los equipos participantes.
- [ ] Comprueba que puede consultar el reporte autorizado del partido.
- [ ] Si ya existe evidencia adjunta, comprueba que el enlace temporal abre el archivo.
- [ ] Espera más de cinco minutos y vuelve a cargar el enlace anterior: debe expirar. Recarga la vista autorizada para obtener un enlace temporal nuevo.
- [ ] Resultado observado / mensaje: ______________________________

### D. DT no participante

- [ ] Inicia sesión como DT de un equipo que no participa en ese partido.
- [ ] Comprueba que no puede leer el reporte ni abrir las evidencias de ese encuentro.
- [ ] Resultado observado / mensaje: ______________________________

### E. Controles administrativos visibles

- [ ] Como jugador, confirma que no aparecen controles de administración.
- [ ] Como DT, confirma que no aparecen controles para registrar resultados oficiales de Relámpagos.
- [ ] Como visitante, confirma que solo aparecen vistas públicas.
- [ ] Como administrador, confirma que la sesión conserva su rol y que el acceso administrativo está disponible.
- [ ] No pulses botones que creen, aprueben, publiquen, cierren o eliminen registros durante esta ronda.
- [ ] Resultado observado / mensaje: ______________________________

## Fase 3 — Pruebas que requieren un entorno de datos aislado

Estas pruebas NO deben hacerse sobre el Deploy Preview actual porque comparte la base de datos con producción. Se dejan pendientes hasta disponer de un proyecto/entorno aislado autorizado:

- [ ] Intentar insertar o modificar directamente `player_match_stats` como DT y verificar denegación por RLS.
- [ ] Probar la carga real de un archivo de evidencia con un partido de prueba.
- [ ] Verificar lectura permitida para los dos DT participantes y denegada para un tercero.
- [ ] Probar RPC administrativos y comprobar que usuarios anónimos/no autorizados reciben denegación.
- [ ] Probar los flujos legítimos de confirmación de reportes, actualización de estadísticas y avance de competición.
- [ ] Repetir las comprobaciones con roles reales y revisar los registros de Auth, Storage y Postgres.

## Cómo reportar los resultados

Para cada punto, indica **Correcto**, **Falló** o **No se pudo probar**. Si algo falla, comparte una captura recortada del mensaje y la pantalla, ocultando correo, gamertag privado, códigos y cualquier dato personal. Indica qué rol estabas usando y qué paso realizaste; nunca envíes credenciales ni tokens.

## Criterio para cerrar QA

No se considera validada la seguridad solo porque la interfaz o el Deploy Preview carguen. Se requiere evidencia de las denegaciones para visitantes/usuarios ajenos, acceso correcto para participantes autorizados, rechazo de modificaciones no autorizadas y funcionamiento de los flujos legítimos en un entorno aislado.

El PR #8 debe permanecer abierto y sin fusionar hasta completar las pruebas y revisar cualquier incidencia.
