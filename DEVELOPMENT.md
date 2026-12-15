# Estado del desarrollo

Última actualización: 2026-12-15. Lee esto antes de continuar en otra sesión.

## Fase actual

Las 10 fases tienen una primera versión. Lo que depende de llaves externas está escrito, pero sin probar contra servicios reales.

## Hecho y probado (sin servicios externos)

- Base: Dexie con esquema v1, papelera de 30 días, respaldo ZIP validado, JSON/CSV, PWA, español e inglés.
- Clóset: alta por foto, lote, cámara, pegar, arrastrar o a mano; todos los campos; etiquetas, grupos, colecciones, colecciones inteligentes, campos propios, filtros, edición en lote, duplicados, revisión, cuidado.
- Imagen local: recorte, pincel, contorno, luz, balance de blancos, arrugas, grano, gancho, partes unidas, enderezado, avisos de revisión, lectura de color.
- Motor de outfits local, aprendizaje por reacciones y usos, lenguaje natural ES/EN, lienzo, descubrir, cápsulas, fórmulas, retos.
- Inspiración manual, perfil, cobertura, recrear looks.
- Compras, comparación, huecos, lista de deseos.
- Análisis con filtros y gráficas que abren prendas.
- Planner como galería de outfits (sin calendario), viajes, clima por horas según la ubicación (redondeada a ~1 km; el nombre de la ciudad viene de BigDataCloud), asistente local.
- Rehacer prendas con IA: `src/ai/remake.ts` (cola que sobrevive al cierre) y `server/worker.js` (Workers AI gratis). Probado solo con respuestas simuladas.

## Escrito, sin probar con el servicio real

| Función | Necesita | Alternativa que ya funciona |
|---|---|---|
| Sugerir detalles, analizar looks, estilista externa | `ANTHROPIC_API_KEY` en el Worker | Color y patrón locales, descripción a mano, estilista local |
| Catálogo, Premium, en modelo, en mí | `OPENAI_API_KEY` en el Worker | Limpieza rápida y composición local |
| Importar desde una tienda | Worker publicado | Captura de pantalla |
| Pinterest | App aprobada + Worker + KV | Imágenes, capturas, ZIP |
| Copia en la nube | Proyecto de Supabase | Respaldo ZIP |
| Pronóstico y búsqueda de ciudad | Open-Meteo (sin llave) | Clima a mano. El entorno donde se construyó no permitía llamar a Open-Meteo |

## Decisiones

- **Uso personal y fácil de usar.** La app se llama ovnis y es para una sola persona: no agregar cuentas, registro ni textos de producto. Lo nuevo entra en modo avanzado (`settings.advanced`) salvo que se use a diario. Lo que necesita servidor no se muestra hasta configurarlo (`useBackend()`).
- **La base interna se sigue llamando `atelier`** (`src/db/db.ts`). No cambiarla: escondería la ropa ya guardada. Los respaldos con formato `atelier-backup` se siguen abriendo.

- **Local primero.** `src/lib/wardrobe.ts` es una vista indexada de solo lectura; todo lo que razona sobre ropa la recibe. Se reconstruye con cada cambio (`src/state/data.tsx`), suficiente para unas mil prendas.
- **Blobs aparte** como `ArrayBuffer` (Safari falla con `Blob` en IndexedDB). El original se guarda tal cual; hay vista de 1400 px y miniatura de 420 px.
- **Motor determinista** (`src/lib/engine.ts`): restricciones duras, puntaje ponderado visible en la interfaz, selección diversa. La misma semilla da el mismo resultado.
- **Aprendizaje derivado** (`learning.ts`): se recalcula desde las reacciones guardadas, así que borrar una borra su efecto.
- **Huecos** (`shopping.ts`): una lista de tipos de prenda se prueba contra el clóset contando combinaciones. Son hipótesis, nunca ropa tuya.
- **U²-Netp** (4.5 MB) en vez de modelos grandes: en fotos reales, silueta (44 MB) e ISNet (178 MB) fallaron en los mismos casos.
- **Textos:** la clave es la frase en inglés. `tests/ui.test.tsx` falla si falta una traducción.
- **Migraciones:** nunca editar `version(1)`; agregar `version(2).upgrade()` y subir `SCHEMA_VERSION`.

## Límites conocidos

- El recorte puede dejar ganchos anchos o perder partes de otro color. La app avisa en muchos casos, no en todos; el pincel lo corrige.
- El color se mide en la foto: con luz amarilla o poca luz, un blanco puede salir gris. Se corrige en la prenda.
- "Suavizar arrugas" local solo suaviza sombras. Quitar arrugas de verdad requiere el modelo externo.
- No hay corrección de perspectiva local, solo giro.
- Sin visión externa, el tipo de prenda se toma del nombre del archivo o se elige a mano.
- Los recordatorios de cuidado aparecen en la pantalla Cuidado; no hay notificaciones.
- La copia en la nube no fusiona dispositivos.
- Safari en iPhone no se ha probado en un equipo real.

## Siguiente

1. Probar el Worker con llaves reales y ajustar las instrucciones de imagen.
2. Probar en iPhone: cámara, instalación, memoria con fotos de 12 MP o más.
3. Corrección de perspectiva con cuatro esquinas.
4. Notificaciones de planner y cuidado.
5. Sincronización por fila.

## Publicación

Las pruebas de navegador corren junto al despliegue, no antes: correr `npm run e2e` localmente antes de subir. Mientras *Settings → Pages → Source* siga en "Deploy from a branch", GitHub publica por unos minutos el repositorio sin compilar en cada subida.
