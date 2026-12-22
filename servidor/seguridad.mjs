import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
const derivar = promisify(scrypt);
const OPC = { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
export const HORAS_SESION = 12;

export async function crearHash(clave) {
  const sal = randomBytes(16);
  const h = await derivar(clave.normalize('NFKC'), sal, 32, OPC);
  return `s1$${sal.toString('base64url')}$${h.toString('base64url')}`;
}
export async function comprobarHash(clave, guardado) {
  const [v, sal, hash] = String(guardado).split('$');
  if (v !== 's1') return false;
  const h = await derivar(clave.normalize('NFKC'), Buffer.from(sal, 'base64url'), 32, OPC);
  return timingSafeEqual(h, Buffer.from(hash, 'base64url'));
}
function secreto() {
  const s = process.env.SESSION_SECRET ?? '';
  if (s.length < 32) throw new Error('Falta SESSION_SECRET (mínimo 32 caracteres)');
  return s;
}
export const firmar = (texto) => createHmac('sha256', secreto()).update(texto).digest('base64url');
export const iguales = (a, b) => {
  const x = Buffer.from(firmar(`cmp:${a}`)), y = Buffer.from(firmar(`cmp:${b}`));
  return timingSafeEqual(x, y);
};
export function crearSesion(u) {
  const cuerpo = Buffer.from(JSON.stringify({ id: u.id, v: u.version, exp: Date.now() + HORAS_SESION * 3600e3 })).toString('base64url');
  return `${cuerpo}.${firmar(`sesion:${cuerpo}`)}`;
}
export function leerSesion(token) {
  const [cuerpo, firma] = String(token ?? '').split('.');
  if (!cuerpo || !firma || !iguales(firma, firmar(`sesion:${cuerpo}`))) return null;
  try {
    const d = JSON.parse(Buffer.from(cuerpo, 'base64url').toString());
    return d.exp > Date.now() ? d : null;
  } catch { return null; }
}
