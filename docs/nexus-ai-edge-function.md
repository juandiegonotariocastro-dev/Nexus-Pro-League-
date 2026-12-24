# NEXUS AI — Edge Function (fase inicial)

## Alcance implementado

- Endpoint autenticado `POST /functions/v1/nexus-ai`.
- Verifica el JWT con Supabase Auth y obtiene el perfil desde `public.profiles`.
- Resuelve el rol desde datos del servidor: `profiles.role = admin`; de lo contrario, consulta membresías `head_coach/co_coach` para identificar DT; los demás perfiles se tratan como jugador.
- Envía el mensaje a OpenAI mediante la Responses API.
- No habilita herramientas, consultas arbitrarias, funciones de escritura ni acceso a datos de competición.
- Usa `store: false`, límite de entrada de 4.000 caracteres y máximo de 800 tokens de salida.
- La clave `OPENAI_API_KEY` permanece exclusivamente como secreto del servidor.

## Secretos y variables

Obligatorio:
- `OPENAI_API_KEY`: clave de OpenAI Platform, configurada en Supabase Edge Function Secrets.
- `SUPABASE_URL` y `SUPABASE_ANON_KEY` (o `SUPABASE_PUBLISHABLE_KEY`): variables del entorno de Supabase.

Opcionales:
- `NEXUS_AI_MODEL`: modelo de OpenAI. Por defecto `gpt-6.3-astra`.
- `NEXUS_ALLOWED_ORIGINS`: orígenes adicionales separados por comas. La función también permite el dominio principal de Cloudflare Pages y previews del mismo proyecto.

## Solicitud

```http
POST /functions/v1/nexus-ai
Authorization: Bearer <supabase-access-token>
Content-Type: application/json

{
  "module": "assistant",
  "message": "¿Cómo funciona la fase de grupos de una Liga Nexus?"
}
```

Módulos aceptados: `assistant`, `analytics`, `scout`, `support`.

Respuesta:
```json
{
  "answer": "...",
  "module": "assistant",
  "role": "player",
  "model": "..."
}
```

## Integración frontend pendiente

El cliente debe enviar el access token de la sesión activa de `window.nexusSupabase.auth.getSession()` en el encabezado Bearer y llamar al endpoint. No debe incluir la clave OpenAI ni usar una clave service-role en el navegador.

## Seguridad y límites de esta fase

- Esta función no lee estadísticas, equipos, ligas, partidos ni fichas; los módulos Analytics y Scout todavía son orientación conversacional, no análisis de datos en vivo.
- No cambia resultados, calendarios, clasificaciones, fichas, premios, sanciones, inscripciones ni perfiles.
- No se habilita en producción hasta validar la autenticación, el secreto y las pruebas en un entorno de preview.
- No ejecutar migraciones ni cambios de esquema para esta fase.
