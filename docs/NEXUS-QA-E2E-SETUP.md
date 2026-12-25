# Configuración de pruebas E2E autenticadas de NEXUS QA

Esta suite usa exclusivamente el proyecto aislado **Nexus QA Aislado** (ref: scekksbsbjypganheiyy). Nunca debe ejecutarse contra producción.

## Estado de QA detectado

- El proyecto QA está activo.
- QA ALFA y QA BETA tienen 11 jugadores cada uno y un DT en sus plantillas.
- QA tiene 12 partidos y dos reportes de prueba. Se creó además un partido reservado para E2E: 974cb185-8505-4e2a-81de-31b4bfdbdd16 (QA ALFA vs QA BETA, programado para el 26 de diciembre de 2026).
- No hay usuarios en auth.users; los perfiles y membresías sembrados no tienen sesiones de Auth asociadas. Por eso todavía no es posible probar un login real ni Storage autenticado sin cuentas QA.

## Preparar las cuentas QA

En el Dashboard de **Nexus QA Aislado**, abre Authentication → Users y crea cuentas separadas para:
1. Jugador QA: correo de pruebas propio, contraseña de al menos 12 caracteres y correo confirmado.
2. DT QA: correo de pruebas propio, contraseña de al menos 12 caracteres y correo confirmado.
3. Administrador QA: cuenta separada para verificación de rol/RLS. El acceso de administrador de NEXUS sigue siendo exclusivamente Google; no se habilita contraseña en la interfaz.

No reutilices cuentas de producción. No pongas contraseñas en el repositorio ni en mensajes de chat.

Después de crear las tres cuentas, comparte conmigo únicamente sus correos (nunca las contraseñas). Puedo consultar sus UUID en auth.users y vincularlos desde la conexión administrativa del proyecto QA:
- Jugador: profiles.role = player.
- DT: perfil de jugador y la membresía head_coach de QA ALFA.
- Administrador: profiles.role = admin.

El partido de evidencia ya está reservado: 974cb185-8505-4e2a-81de-31b4bfdbdd16. El equipo QA ALFA conserva sus once jugadores de prueba. No borres tablas, fixtures ni módulos. La prueba de evidencia crea/actualiza el reporte pendiente de ese partido, verifica la descarga firmada, desvincula el archivo y elimina solo el objeto binario temporal. El reporte de QA permanece como fixture.

## Secretos de GitHub Actions

En el repositorio abre Settings → Secrets and variables → Actions y agrega:

- NEXUS_QA_PLAYER_EMAIL
- NEXUS_QA_PLAYER_PASSWORD
- NEXUS_QA_DT_EMAIL
- NEXUS_QA_DT_PASSWORD
- NEXUS_QA_ADMIN_EMAIL
- NEXUS_QA_ADMIN_PASSWORD

El ID del partido reservado está fijado en el workflow. La URL y la publishable/anon key de QA son valores públicos de cliente y están definidas en el workflow. No se utiliza service_role ni ninguna credencial de producción.

## Ejecutar

En GitHub → Actions → **NEXUS authenticated QA browser tests** → selecciona la rama test/full-browser-matrix → Run workflow. El workflow verifica que estén configurados los seis secretos antes de iniciar; si falta uno, falla explícitamente en vez de reportar una suite incompleta como exitosa.

La suite se ejecuta en Chromium, Firefox, WebKit, Microsoft Edge, emulación iPhone 13 (Safari) y Pixel 7. El workflow es manual para que los secretos no se expongan a ejecuciones de pull requests externos. Si faltan credenciales, los casos correspondientes se omiten y nunca se cuentan como aprobados.

## Cobertura

- Login real de jugador y DT con correo/contraseña.
- Rol cargado en la sesión de la aplicación y en Supabase Auth.
- Permisos de interfaz y ausencia de navegación administrativa para jugador/DT.
- Cierre de sesión real.
- Google visible solo para selección de administrador; el callback OAuth real requiere una prueba manual controlada con la cuenta Google QA.
- Subida de PNG binario real al bucket privado match-evidence, asociación al reporte QA, URL firmada, descarga HTTP 200 y verificación de bytes, desvinculación y eliminación del archivo temporal.

El acceso de administrador sigue reservado a Google. La suite comprueba visibilidad/aislamiento de Google, pero no simula el callback externo.
