# Conectar servicios externos

La app funciona sin nada de esto. Este servidor solo agrega: sugerir detalles desde una foto, imágenes de catálogo, ver el outfit puesto, la estilista con modelo externo, importar desde páginas de tiendas y Pinterest.

Las llaves viven en **tu** Cloudflare Worker, nunca en la página.

> Estado: el código del servidor tiene pruebas con respuestas simuladas. **No se ha probado con llaves reales**, porque no había ninguna disponible al construirlo. Haz una prueba pequeña de cada función antes de procesar muchas fotos.

## 1. Publicar el servidor

```bash
cd server
npx wrangler login
npx wrangler secret put ACCESS_TOKEN        # invéntalo: 16 caracteres o más
npx wrangler secret put ANTHROPIC_API_KEY   # visión y texto
npx wrangler secret put OPENAI_API_KEY      # imágenes
npx wrangler deploy
```

Puedes poner solo una de las dos llaves; la app muestra qué queda disponible. Revisa `ALLOWED_ORIGINS` en `wrangler.toml` si publicas en otro dominio.

## 2. Costos

En `wrangler.toml` escribe tu estimado por operación (`COST_VISION`, `COST_CHAT`, `COST_IMAGE`, `COST_IMAGE_PREMIUM`) con los precios actuales de cada proveedor. Están vacíos a propósito: sin ellos la app avisa que no hay estimado y el límite mensual no puede calcularse. Pon también un límite de gasto en la cuenta de cada proveedor.

## 3. Conectar la app

Ajustes → IA y privacidad: dirección del Worker, código de acceso, *Guardar y probar*. Ese código se guarda en el navegador; si alguien lo obtuviera podría gastar tu saldo, así que cámbialo si prestas el dispositivo.

## Cambiar de proveedor

La app solo conoce las rutas del servidor y valida cada respuesta (`src/ai/schemas.ts`). Para usar otro proveedor cambia `askModel()` o `editImage()` en `server/worker.js`. Los modelos se eligen con `VISION_MODEL` e `IMAGE_MODEL`.

## Pinterest

1. Crea una app en [developers.pinterest.com](https://developers.pinterest.com). Pinterest la revisa antes de dar acceso.
2. URI de redirección: `https://TU-WORKER.workers.dev/pinterest/callback`. Permisos: `boards:read`, `pins:read`.
3. `npx wrangler kv namespace create TOKENS` y pega el id en `wrangler.toml`.
4. `npx wrangler secret put PINTEREST_APP_ID` y `PINTEREST_APP_SECRET`, luego `npx wrangler deploy`.

Solo se importan las imágenes que devuelve su API. Sin esto: capturas, varias imágenes a la vez o un ZIP.

## Google Calendar

1. En [Google Cloud](https://console.cloud.google.com) activa *Google Calendar API* y crea un ID de cliente OAuth tipo *Aplicación web*.
2. Origen autorizado: `https://nanifranco.github.io`.
3. Pega el ID en Ajustes → Conexiones. No lleva secreto. Solo pide leer eventos y el permiso se olvida al cerrar.

Sin esto, el planner abre archivos `.ics`.
