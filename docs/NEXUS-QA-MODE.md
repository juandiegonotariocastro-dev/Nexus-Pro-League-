# Laboratorio de pruebas NEXUS PRO LEAGUE

## Acceso
En el Deploy Preview de la rama de trabajo, abre:

`/nexus-qa.html`

## Alcance
El laboratorio reproduce, con la identidad visual de NEXUS, los flujos de:
- roles de administrador, DT, jugador y visitante (roles simulados);
- tabla de Liga, jornadas y resultados;
- reporte DT con selección exacta de 11 titulares;
- captura de goles, asistencias y MVP por jugador;
- asignación automática de porterías imbatidas a PO y defensas cuando el rival no marca;
- selección local de archivos de evidencia (solo se conserva el nombre);
- registro administrativo de resultados de Relámpagos y tabla independiente;
- registro de resultado de semifinal y avance del ganador;
- estadísticas individuales y vistas limitadas según rol.

## Aislamiento
Esta página no carga Supabase, no autentica usuarios reales, no consulta ni modifica tablas oficiales, no sube archivos y no envía correos. Los datos ficticios se guardan únicamente en `localStorage` bajo la clave `nexus_qa_local_v1` del navegador. El botón **Restablecer datos de prueba** devuelve el escenario a su estado inicial.

## Entornos separados
- Este simulador permite probar interacción, presentación y reglas de interfaz con datos ficticios; sus datos viven únicamente en `localStorage`.
- Las pruebas de RLS, RPC, triggers, Storage y persistencia se realizan en el proyecto Supabase **Nexus QA Aislado**, ya provisionado y separado de producción. No crear otro proyecto ni habilitar servicios de pago.
- El Netlify Deploy Preview de la aplicación sigue conectado al proyecto Supabase compartido con producción. Úsalo solo para revisión visual y lecturas; no ejecutar allí acciones que creen, actualicen o eliminen datos.

## Límites de QA
El simulador local no valida OAuth, RLS, RPC, triggers, Storage ni persistencia real. Las pruebas de base de datos se documentan por separado en `docs/NEXUS-INTEGRATION-VALIDATION.md`.

## Seguridad operativa
- No introducir datos personales ni credenciales reales.
- No subir evidencias confidenciales.
- No usar resultados de este laboratorio como resultados oficiales.
- El PR #8 permanece abierto; este cambio no publica la función en producción.
