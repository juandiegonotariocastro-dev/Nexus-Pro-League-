# Completar exportación de Supabase — NEXUS PRO LEAGUE

Proyecto: `phokjrbkdtmkpwqxrjte`  
Host: `db.phokjrbkdtmkpwqxrjte.supabase.co`  
PostgreSQL: 17.12  
Plan actual observado: FREE

## Estado
La rama de respaldo ya conserva el código, 37 migraciones registradas en el proyecto, los archivos de migración que están en Git, el código fuente de la Edge Function activa `fc27-ea-test` y los tipos TypeScript generados para `public`.

El proyecto FREE no ofrece las copias diarias descargables del plan Pro. El conector conectado permite consultas SQL y operaciones de proyecto, pero no permite ejecutar `pg_dump` ni descargar un dump de PostgreSQL. Por eso no se afirma que el respaldo de Supabase esté completo.

## Exportación lógica oficial (hacer en un equipo local)
1. Instala Supabase CLI y Docker Desktop.
2. En Supabase Dashboard abre el proyecto, pulsa **Connect** y copia la cadena de conexión de PostgreSQL. No compartas la contraseña en ChatGPT ni la subas a GitHub.
3. En terminal configura la cadena de conexión como variable de entorno local `SUPABASE_DB_URL` (no la guardes en archivos del repositorio).
4. Ejecuta los tres comandos oficiales:

```bash
supabase db dump --db-url "$SUPABASE_DB_URL" -f roles.sql --role-only
supabase db dump --db-url "$SUPABASE_DB_URL" -f schema.sql
supabase db dump --db-url "$SUPABASE_DB_URL" -f data.sql --use-copy --data-only
```

Estos archivos incluyen roles, esquema, políticas RLS, funciones, triggers y datos de Auth (incluido `auth.users`). Trátalos como información confidencial: guárdalos en un disco privado/cifrado y NO los subas a este repositorio público.

## Storage y configuración
El dump SQL no contiene los objetos binarios almacenados mediante Supabase Storage. En este proyecto, el inventario observado mostró un bucket y cero objetos, pero hay que comprobarlo de nuevo antes de cerrar la etapa. Las claves API, JWT secrets, proveedores OAuth, SMTP y ajustes de proyecto se deben guardar aparte en un gestor de contraseñas seguro; no incluirlos en Git.

## Validación
- Verifica que `roles.sql`, `schema.sql` y `data.sql` existan y tengan contenido.
- Conserva el resultado de `supabase migration list --db-url "$SUPABASE_DB_URL"` como evidencia de migraciones aplicadas.
- No ejecutes restauraciones sobre producción durante esta etapa.
- Haz una restauración de prueba únicamente en un entorno aislado antes de dar el respaldo por validado.

Documentación oficial:
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/docs/reference/cli/supabase-db-dump
