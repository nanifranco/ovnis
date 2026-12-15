# Copia en la nube con Supabase (opcional)

Guarda **una** copia completa por cuenta. No fusiona cambios de dos dispositivos: la última copia reemplaza a la anterior. Probado con respuestas simuladas, no con un proyecto real.

1. Crea un proyecto en [supabase.com](https://supabase.com) y tu usuario en *Authentication → Users*. Desactiva el registro público.
2. En *SQL Editor* ejecuta:

```sql
insert into storage.buckets (id, name, public) values ('wardrobes', 'wardrobes', false);

create policy "own wardrobe" on storage.objects for all to authenticated
  using (bucket_id = 'wardrobes' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'wardrobes' and (storage.foldername(name))[1] = auth.uid()::text);
```

3. En la app, Ajustes → Conexiones: dirección del proyecto y llave **pública** (anon o publishable). La app rechaza llaves secretas.

Revisa el tamaño máximo de archivo de tu plan: un clóset con muchas fotos originales puede rebasarlo. Desactivar *Conservar originales a tamaño completo* ayuda.

## Para varios usuarios

`src/lib/sync.ts` define `SyncAdapter`. Todas las filas ya tienen id estable y fechas, así que una sincronización por fila puede reemplazar a la copia completa sin tocar la interfaz.
