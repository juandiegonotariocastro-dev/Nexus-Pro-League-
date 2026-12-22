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
- Export SQL generado por Cloudflare: 26c9d9c5-d1db-45fd-886d-9796eb1d83f5-00000016-00000000-00005149-3524e233e6b6623051ff8b5634ea23c0.sql
- Bookmark del export: 00000016-00000000-00005149-3524e233e6b6623051ff8b5634ea23c0
- Estado del export: complete
- Nota: el archivo SQL está alojado temporalmente en Cloudflare R2 mediante URL firmada; descargarlo localmente sigue pendiente. La consulta de inventario de D1 devolvió num_tables=0, dato que debe aclararse antes de considerar verificado el respaldo de datos.

## Supabase
- Proyecto: Nexus Pro League
- Project ref: phokjrbkdtmkpwqxrjte
- Estado observado: ACTIVE_HEALTHY
- El esquema public tiene migraciones registradas en el proyecto y los archivos de migración están incluidos en el snapshot Git.
- No se generó un dump completo de PostgreSQL ni de Auth/Storage; el respaldo integral de Supabase queda pendiente.

## Alcance
Este respaldo es preventivo. No se ejecutaron cambios de esquema, datos, autenticación, Worker, Pages ni configuración de producción.
