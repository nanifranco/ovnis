# ovnis

Mi clóset personal. Es una app para una sola persona, no un producto para el público: fotografío mi ropa, quita el fondo en mi dispositivo y arma outfits solo con lo que tengo.

**Uso diario:** *Hoy* muestra qué ponerse, *+* agrega ropa y *Outfits* arma uno con un toque. Lo demás está en *Más*; cápsulas, fórmulas, retos, IA y conexiones aparecen con *Ajustes → Mostrar herramientas avanzadas*.

**App:** https://nanifranco.github.io/ovnis/

Todo vive en tu navegador (IndexedDB). No hay cuentas ni servidor, y **este repositorio no contiene ropa, fotos ni datos personales**. Haz respaldos: Ajustes → Datos y respaldo.

## Qué incluye

| | |
|---|---|
| Clóset | Fotos en lote, cámara, pegar o arrastrar; más de 60 campos, campos propios, etiquetas, colecciones normales e inteligentes, filtros Y / O / NO, edición en lote, archivo y papelera de 30 días |
| Foto | Recorte local con U²-Netp, pincel, enderezado, luz, arrugas, gancho, partes unidas. El original nunca se modifica |
| Estudio | Motor de outfits local, peticiones en español o inglés, fijar y cambiar prendas, lienzo, descubrir con gestos, cápsulas, fórmulas, retos |
| Inspiración | Tableros, capturas, ZIP, paleta automática, recrear un look con tu ropa |
| Compras | Siempre da ideas: parecidas a lo que gustó y opciones generales; buscador y categorías para algo específico, con búsqueda en tiendas |
| Planner | Galería de outfits: los que gustaron, los que me quiero poner y los ya usados. Sin calendario |
| Clima | De donde esté el dispositivo (Open-Meteo), hora por hora; sin permiso de ubicación usa Ciudad de México |
| Para qué te vistes | Casual, Smart casual, Formal o Elegante, de día o de noche. Reglas en `src/lib/dress.ts`; con la IA conectada, ella elige entre esas combinaciones |
| Compras | Siempre da ideas: parecidas a lo que gustó y opciones generales; buscador y categorías para algo específico, con búsqueda en tiendas |
| Rehacer prendas | Analiza la foto y hace la misma prenda como foto de tienda, con Cloudflare Workers AI gratis (docs/AI_SETUP.md) |
| Ropa de ejemplo | 17 fotos de dominio público (public/sample), se borran con un botón |
| Análisis | Composición, color, estilo, uso y dinero, con filtros y gráficas que abren las prendas |
| App | Español e inglés, sin conexión, instalable |

Lo que necesita un servicio externo está en [docs/AI_SETUP.md](docs/AI_SETUP.md) y [docs/CLOUD_SYNC.md](docs/CLOUD_SYNC.md). El estado exacto del proyecto, con límites conocidos, está en [DEVELOPMENT.md](DEVELOPMENT.md).

## Desarrollo

Requiere Node 22 o posterior.

```bash
npm install
npm run dev        # http://localhost:5173/ovnis/
npm test           # unidad, base de datos, motor, servidor y componentes
npm run e2e        # navegador real: flujos, sin conexión, accesibilidad, 3 tamaños
npm run build      # genera dist/
```

Para `npm run e2e` hace falta Chrome, o `npx playwright install chromium`.

**Cambiar el nombre:** `VITE_APP_NAME` al compilar, o `src/config/app.ts`.

## Publicar

Cada `push` a `main` corre las pruebas y publica con `.github/workflows/deploy.yml`. Una sola vez: *Settings → Pages → Build and deployment → Source: GitHub Actions*. Las rutas usan `#`, así que recargar cualquier pantalla funciona en GitHub Pages.

Si el repositorio cambia de nombre, el flujo usa el nuevo nombre solo. Ojo: los datos del navegador pertenecen al dominio `nanifranco.github.io`; si cambias de dominio, descarga antes un respaldo y restáuralo en el nuevo.

## Respaldos

- **ZIP completo:** todas las tablas y fotos. Al restaurar se valida el archivo entero y se reemplaza en una sola transacción; si algo falla, el clóset actual queda igual.
- **JSON y CSV:** solo datos, para usarlos en otro lado.
- El código de acceso del servidor y la llave de Supabase no se incluyen.

## App móvil o de escritorio

Compila con `VITE_BASE=./ npm run build`.

- **Capacitor:** `npm i @capacitor/core @capacitor/cli`, `npx cap init ovnis mx.ovnis.app --web-dir dist`, `npx cap add ios`. El código ya evita depender del service worker. Pasos pendientes: cambiar la descarga de archivos (`download()` en `src/db/backup.ts`) por el plugin Filesystem + Share.
- **Tauri:** `npm create tauri-app`, con `frontendDist: "../dist"`. Mismo ajuste para guardar archivos.
- Los datos se pasan con un respaldo ZIP.

## Licencias de terceros

Modelo de recorte U²-Netp (Apache 2.0, Xuebin Qin et al., distribuido por [rembg](https://github.com/danielgatis/rembg)), ONNX Runtime Web (MIT), Bodoni Moda y DM Sans (OFL). Pronóstico de [Open-Meteo](https://open-meteo.com) (CC BY 4.0, uso no comercial en su plan gratuito).
