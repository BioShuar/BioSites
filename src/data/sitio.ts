import type { ImageMetadata } from 'astro';
import lista from './experiencias.json';

export const sitio = {
  nombre: 'BioShuar',
  lema: 'Centro de Conocimiento Cultural y Turístico',
  telefono: '+593993881872',
  telefonoVisible: '099 388 1872',
  whatsapp: '593993881872',
  tiktok: 'https://www.tiktok.com/@bio.shuar',
  instagram: 'https://www.instagram.com/bio_shuar/',
  facebook: 'https://www.facebook.com/p/BioShuar-100088873056213/',
  mapa: 'https://www.google.com/maps/search/?api=1&query=Bio+Shuar+Gualaquiza',
};
export const experiencias = lista;
export type Experiencia = (typeof lista)[number];
export const wa = (texto: string) => `https://wa.me/${sitio.whatsapp}?text=${encodeURIComponent(texto)}`;
export const precio = (n: number | null) => (n == null ? 'A medida' : `$${n}`);

const modulos = import.meta.glob<{ default: ImageMetadata }>('../assets/fotos/*.jpg', { eager: true });
export function foto(nombre: string): ImageMetadata {
  const m = modulos[`../assets/fotos/${nombre}.jpg`];
  if (!m) throw new Error(`No existe la foto "${nombre}" en src/assets/fotos`);
  return m.default;
}
