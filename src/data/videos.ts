// Portadas reales de TikTok (@bio.shuar). Las vistas se tomaron del perfil en diciembre de 2026.
import type { ImageMetadata } from 'astro';
const portadas = import.meta.glob<{ default: ImageMetadata }>('../assets/tiktok/*.jpg', { eager: true });
export const portada = (id: string) => portadas[`../assets/tiktok/${id}.jpg`]?.default;
export const tiktok = { seguidores: '98,9 mil', masVisto: '1,9 millones' };
export const videos = [
  { id: '7688056503642672391', titulo: 'Antes de juzgar, conozcámonos', vistas: '1,9 M' },
  { id: '7687032817317891335', titulo: 'El nijiamanch, chicha de yuca', vistas: '1,1 M' },
  { id: '7695929681735912722', titulo: 'Mamá Verónica, conversaciones con nuestra madre', vistas: '35,4 mil' },
  { id: '7666199557029596424', titulo: 'Suwa, tinte natural', vistas: '518,7 mil' },
  { id: '7685870832693890322', titulo: 'Así pelamos el plátano', vistas: '416,1 mil' },
  { id: '7688048450587397394', titulo: 'Naum', vistas: '223 mil' },
  { id: '7670681022513696008', titulo: 'Kushinkiap, cacao silvestre', vistas: '190,1 mil' },
  { id: '7665123365073603847', titulo: 'Sua, tinte para el cabello', vistas: '155,9 mil' },
  { id: '7668103306685746440', titulo: 'Parantsa, chicha de maduro', vistas: '152,3 mil' },
  { id: '7694446187214130440', titulo: 'Yunkurak o ayampaco', vistas: '87,4 mil' },
  { id: '7665401744817507602', titulo: 'Principios fundamentales de la selva', vistas: '56,9 mil' },
];
