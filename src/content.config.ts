import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const coleccion = (carpeta: string) => defineCollection({
  loader: glob({ pattern: '*.md', base: `./src/content/${carpeta}` }),
  schema: z.object({
    titulo: z.string(),
    tituloSeo: z.string().max(65),
    descripcion: z.string().max(160),
    resumen: z.string(),
    foto: z.string(),
    alt: z.string(),
    orden: z.number(),
    publicado: z.string(),
    actualizado: z.string(),
    experiencia: z.string().default('tarimiat'),
    video: z.string().optional(),
    preguntas: z.array(z.object({ p: z.string(), r: z.string() })).default([]),
    fuentes: z.array(z.object({ nombre: z.string(), url: z.string() })).default([]),
  }),
});
export const collections = { guias: coleccion('guias'), guiasEn: coleccion('guias-en') };
