# NEXUS PRO LEAGUE — respaldo de seguridad
Fecha: 2026-12-22 (UTC)

## Código fuente
- Repositorio: https://github.com/juandiegonotariocastro-dev/Nexus-Pro-League-
- Rama de respaldo: backup/current-2026-12-22
- Rama base: main
- Commit de referencia observado: 3fdea6163873bb9ea4dbc833d01bfbff9a096d00
- Esta rama es una copia Git de la rama main al momento de crearla. No se modificó producción.

## Cloudflare Pages
- Proyecto: nexus-pro-league
- URL pública: https://nexus-pro-league-ewu.pages.dev
- Deployment de producción conservado: 79a66d30-5a98-4c4c-913f-71487aeb1ad6
- Estado reportado por Cloudflare: deploy success
- No se cambió ni se reemplazó el deployment.

## Cloudflare Worker
- Script: nexus-pro-league
- Se recuperó el contenido desplegado mediante la API de Cloudflare para inspección.
- El código desplegado es voluminoso; esta rama respalda el repositorio Git, no constituye por sí sola un export binario del Worker.

## Cloudflare D1
- Base: nexus-pro-league-db
- Database ID: 26c9d9c5-d1db-45fd-886d-9796eb1d83f5
- Export SQL generado por Cloudflare: 26c9d9c5-d1db-45fd-886d-9796eb1d83f5-00000017-00000000-00005149-e0201b817c61c3c8ff3d3fdc0922bb31.sql
- Bookmark del export: 00000017-00000000-00005149-e0201b817c61c3c8ff3d3fdc0922bb31
- Estado del export: complete
- Inventario en vivo de sqlite_master: 13 tablas de aplicación (más índices y objetos internos); la metadata resumida de la API reportó num_tables=0, pero la consulta directa confirmó las tablas.
- Estado del export SQL: complete (Cloudflare confirmó que terminó y generó el archivo). El archivo descargable está disponible mediante URL firmada temporal de Cloudflare (vigencia de una hora desde su generación).

## Supabase
- Proyecto: Nexus Pro League
- Project ref: phokjrbkdtmkpwqxrjte
- Estado observado: ACTIVE_HEALTHY
- 37 migraciones registradas en el proyecto; los archivos de migración están incluidos en el snapshot Git.
- El proyecto tiene 30 tablas en el esquema public, con RLS activo según la inspección previa.
- Organización Supabase: plan FREE. No hay copias diarias descargables del proyecto en este plan.
- Se archivó el código de la Edge Function activa `fc27-ea-test` y se generaron tipos TypeScript de `public` dentro de esta carpeta.
- No se generó un dump PostgreSQL completo de roles, esquema y datos ni copia de objetos Storage. Este punto sigue pendiente porque el conector disponible no expone `pg_dump` ni el archivo de backup descargable; se documentó el procedimiento oficial con Supabase CLI en `SUPABASE_EXPORT_REQUIRED.md`.
- No se copiaron usuarios, hashes de contraseña, tokens de sesión ni datos personales al repositorio público.

## Alcance
Este respaldo es preventivo. No se ejecutaron cambios de esquema, datos, autenticación, Worker, Pages ni configuración de producción.
