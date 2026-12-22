import { randomInt } from 'node:crypto';
import experiencias from '../src/data/experiencias.json' with { type: 'json' };
import { obtenerBase } from './db.mjs';
import { HORAS_SESION, comprobarHash, crearHash, crearSesion, firmar, iguales, leerSesion } from './seguridad.mjs';

const ESTADOS = ['pendiente', 'confirmada', 'completada', 'cancelada', 'no_asistio'];
const OCUPAN = `('pendiente','confirmada','completada')`;
// El camping usa el cupo de su fecha en la agenda, y una propuesta académica no aparta el día hasta confirmarse.
const CON_AGENDA = `(${experiencias.filter((e) => e.agenda).map((e) => `'${e.id}'`).join(',')})`;
const CUENTA_DIA = `estado IN ${OCUPAN} AND experiencia NOT IN ${CON_AGENDA} AND NOT (experiencia='academica' AND estado='pendiente')`;
const porId = new Map(experiencias.map((e) => [e.id, e]));
const COOKIE = 'bs_sesion';

class Fallo extends Error {
  constructor(estado, mensaje, campo) { super(mensaje); this.estado = estado; this.campo = campo; }
}
const json = (datos, estado = 200, cab = {}) =>
  new Response(JSON.stringify(datos), { status: estado, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex', ...cab } });

// ---------- validación ----------
const txt = (v, campo, { min = 0, max = 200, nombre = campo } = {}) => {
  const s = typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f]/g, '').trim() : '';
  if (s.length < min) throw new Fallo(422, min <= 1 ? `Completa ${nombre}.` : `Revisa ${nombre}: es demasiado corto.`, campo);
  if (s.length > max) throw new Fallo(422, `Revisa ${nombre}: máximo ${max} caracteres.`, campo);
  return s;
};
const ent = (v, campo, min, max, nombre = campo) => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  if (!Number.isInteger(n) || n < min || n > max) throw new Fallo(422, `Revisa ${nombre}: debe estar entre ${min} y ${max}.`, campo);
  return n;
};
const fecha = (v, campo = 'fecha') => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Fallo(422, 'Elige una fecha válida.', campo);
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(+d) || d.toISOString().slice(0, 10) !== v) throw new Fallo(422, 'Elige una fecha válida.', campo);
  return v;
};
const correo = (v, obligatorio) => {
  const s = txt(v, 'correo', { min: obligatorio ? 1 : 0, max: 160, nombre: 'el correo' }).toLowerCase();
  if (s && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) throw new Fallo(422, 'El correo no parece válido.', 'correo');
  return s;
};
const telefono = (v) => {
  const s = txt(v, 'telefono', { min: 1, max: 30, nombre: 'el teléfono' });
  const n = s.replace(/\D/g, '');
  if (n.length < 7 || n.length > 15) throw new Fallo(422, 'El teléfono no parece válido. Incluye el código de país si no es de Ecuador.', 'telefono');
  return (s.startsWith('+') ? '+' : '') + n;
};
const enlace = (v, campo, dominios) => {
  const s = txt(v, campo, { max: 400 });
  if (!s) return '';
  let u; try { u = new URL(s); } catch { throw new Fallo(422, 'El enlace no es válido.', campo); }
  const ok = u.protocol === 'https:' && dominios.some((d) => u.hostname === d || u.hostname.endsWith(`.${d}`) || (d.endsWith('.*') && new RegExp(`(^|\\.)${d.slice(0, -2)}\\.[a-z.]{2,6}$`).test(u.hostname)));
  if (!ok) throw new Fallo(422, `El enlace debe ser https y de ${dominios[0].replace('.*', '.com')}.`, campo);
  return u.href;
};
// Ecuador continental es UTC-5 todo el año.
export const hoyEc = (ms = Date.now()) => new Date(ms - 5 * 3600e3).toISOString().slice(0, 10);
const masDias = (f, n) => new Date(Date.parse(`${f}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const id = (v) => ent(v, 'id', 1, 2147483647);

async function cuerpo(req) {
  if (!(req.headers.get('content-type') ?? '').startsWith('application/json')) throw new Fallo(415, 'Formato no admitido.');
  const t = await req.text();
  if (t.length > 20000) throw new Fallo(413, 'El envío es demasiado grande.');
  try { const d = JSON.parse(t); if (d && typeof d === 'object' && !Array.isArray(d)) return d; } catch { /* abajo */ }
  throw new Fallo(400, 'No pudimos leer los datos enviados.');
}
function mismoOrigen(req) {
  const o = req.headers.get('origin');
  if (o && new URL(o).host !== (req.headers.get('host') ?? new URL(req.url).host)) throw new Fallo(403, 'Origen no permitido.');
}

// ---------- consultas compartidas ----------
async function ajustes(q) {
  const r = await q('SELECT clave, valor FROM ajustes');
  const a = Object.fromEntries(r.map((x) => [x.clave, x.valor]));
  return { capacidad: Number(a.capacidad_diaria ?? 40), horas: Number(a.horas_anticipacion ?? 24), tripadvisor: a.tripadvisor_url || '', google: a.google_url || '' };
}
const COL_RES = `id, codigo, experiencia, to_char(fecha,'YYYY-MM-DD') AS fecha, adultos, ninos, edades, nombre, telefono, correo, procedencia, mensaje, estado, total::float8 AS total, origen, nota_interna, creado`;
const auditar = (q, u, accion, detalle = '') => q('INSERT INTO auditoria (usuario, accion, detalle) VALUES ($1,$2,$3)', [u.correo, accion, String(detalle).slice(0, 300)]);
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const codigo = () => 'BS-' + Array.from({ length: 6 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');

const quedan = (personas, libres) => {
  if (personas > libres) throw new Fallo(409, libres > 0 ? `Para esa fecha quedan ${libres} cupos. Cambia la fecha o el número de personas.` : 'Esa fecha ya está completa. Elige otra.', 'fecha');
};
const COL_AG = `a.id, a.experiencia, to_char(a.inicio,'YYYY-MM-DD') AS inicio, to_char(a.fin,'YYYY-MM-DD') AS fin, a.cupo, a.precio::float8 AS precio, a.nota, a.abierta,
  (SELECT COALESCE(SUM(r.adultos+r.ninos),0)::int FROM reservas r WHERE r.experiencia=a.experiencia AND r.fecha=a.inicio AND r.estado IN ${OCUPAN}) AS ocupados`;
async function ocupar(q, e, f, personas, { excluir = 0, forzar = false } = {}) {
  // Bloqueo por fecha: dos reservas simultáneas nunca superan el cupo.
  await q('SELECT pg_advisory_xact_lock($1)', [Number(f.replaceAll('-', ''))]);
  if (e.agenda) {
    const [a] = await q('SELECT cupo, precio::float8 AS precio, abierta FROM agenda WHERE experiencia=$1 AND inicio=$2', [e.id, f]);
    if (forzar) return a;
    if (!a?.abierta) throw new Fallo(409, `${e.nombre} solo se realiza en las fechas de la agenda. Elige una de ellas.`, 'fecha');
    const [{ n }] = await q(`SELECT COALESCE(SUM(adultos+ninos),0)::int AS n FROM reservas WHERE experiencia=$1 AND fecha=$2 AND id<>$3 AND estado IN ${OCUPAN}`, [e.id, f, excluir]);
    quedan(personas, a.cupo - n); return a;
  }
  if (forzar) return;
  const [b] = await q('SELECT 1 AS x FROM fechas_bloqueadas WHERE fecha=$1', [f]);
  if (b) throw new Fallo(409, 'Ese día no recibimos visitas. Elige otra fecha.', 'fecha');
  const { capacidad } = await ajustes(q);
  const [{ n }] = await q(`SELECT COALESCE(SUM(adultos+ninos),0)::int AS n FROM reservas WHERE fecha=$1 AND id<>$2 AND ${CUENTA_DIA}`, [f, excluir]);
  quedan(personas, capacidad - n);
}
function leerReserva(d) {
  const e = porId.get(d.experiencia);
  if (!e) throw new Fallo(422, 'Elige una experiencia.', 'experiencia');
  const adultos = ent(d.adultos, 'adultos', 1, 200, 'el número de adultos');
  const ninos = ent(d.ninos || 0, 'ninos', 0, 200, 'el número de niños');
  return { e, adultos, ninos, total: e.precio == null ? null : adultos * e.precio + ninos * e.precioNinos,
    nombre: txt(d.nombre, 'nombre', { min: 2, max: 120, nombre: 'tu nombre' }), telefono: telefono(d.telefono), correo: correo(d.correo),
    edades: ninos ? txt(d.edades, 'edades', { max: 120, nombre: 'las edades' }) : '', procedencia: txt(d.procedencia, 'procedencia', { max: 120 }), mensaje: txt(d.mensaje, 'mensaje', { max: 1000, nombre: 'el mensaje' }) };
}
// Una fecha de agenda puede tener su propio precio, igual para todas las personas.
const tarifa = (r, a) => { if (a?.precio != null) r.total = (r.adultos + r.ninos) * a.precio; };
async function insertarReserva(q, f, r, estado, origen) {
  const [n] = await q(`INSERT INTO reservas (codigo,experiencia,fecha,adultos,ninos,edades,nombre,telefono,correo,procedencia,mensaje,estado,total,origen)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING ${COL_RES}`,
    [codigo(), r.e.id, f, r.adultos, r.ninos, r.edades, r.nombre, r.telefono, r.correo, r.procedencia, r.mensaje, estado, r.total, origen]);
  return n;
}

// ---------- rutas públicas ----------
const pub = {
  'GET disponibilidad': async ({ db, url }) => {
    const mes = url.searchParams.get('mes') ?? '';
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw new Fallo(422, 'Mes no válido.');
    const ini = `${mes}-01`;
    const [aj, oc, bl] = await Promise.all([
      ajustes(db.q),
      db.q(`SELECT to_char(fecha,'YYYY-MM-DD') AS f, SUM(adultos+ninos)::int AS n FROM reservas WHERE fecha >= $1::date AND fecha < $1::date + interval '1 month' AND ${CUENTA_DIA} GROUP BY fecha`, [ini]),
      db.q(`SELECT to_char(fecha,'YYYY-MM-DD') AS f FROM fechas_bloqueadas WHERE fecha >= $1::date AND fecha < $1::date + interval '1 month'`, [ini]),
    ]);
    return json({ capacidad: aj.capacidad, desde: hoyEc(Date.now() + aj.horas * 3600e3), ocupados: Object.fromEntries(oc.map((x) => [x.f, x.n])), bloqueadas: bl.map((x) => x.f) });
  },
  'GET agenda': async ({ db }) => {
    const { horas } = await ajustes(db.q);
    const l = await db.q(`SELECT ${COL_AG} FROM agenda a WHERE a.abierta AND a.inicio>=$1 ORDER BY a.inicio LIMIT 24`, [hoyEc(Date.now() + horas * 3600e3)]);
    return json({ lista: l.map((a) => ({ experiencia: a.experiencia, inicio: a.inicio, fin: a.fin, precio: a.precio ?? porId.get(a.experiencia)?.precio ?? null, nota: a.nota, libres: Math.max(0, a.cupo - a.ocupados) })) });
  },
  'POST reservas': async ({ db, req }) => {
    const d = await cuerpo(req);
    if (d.sitio_web) return json({ codigo: codigo() }, 201); // trampa para bots
    if (d.acepta !== true) throw new Fallo(422, 'Necesitamos tu autorización para usar tus datos en la reserva.', 'acepta');
    const r = leerReserva(d); const f = fecha(d.fecha);
    const { horas } = await ajustes(db.q);
    if (f < hoyEc(Date.now() + horas * 3600e3)) throw new Fallo(422, `Reserva con al menos ${horas} horas de anticipación, o escríbenos por WhatsApp.`, 'fecha');
    if (f > masDias(hoyEc(), 365)) throw new Fallo(422, 'Solo recibimos reservas hasta un año antes.', 'fecha');
    const n = await db.tx(async (q) => {
      // Una solicitud académica es una propuesta: el cupo se revisa cuando el equipo la confirma.
      if (r.e.id !== 'academica') tarifa(r, await ocupar(q, r.e, f, r.adultos + r.ninos));
      const [{ n: abiertas }] = await q(`SELECT COUNT(*)::int AS n FROM reservas WHERE telefono=$1 AND estado='pendiente'`, [r.telefono]);
      if (abiertas >= 3) throw new Fallo(429, 'Ya tienes tres solicitudes pendientes con este teléfono. Escríbenos por WhatsApp y las revisamos.');
      return insertarReserva(q, f, r, 'pendiente', 'web');
    });
    return json({ codigo: n.codigo, fecha: n.fecha, experiencia: r.e.nombre, adultos: n.adultos, ninos: n.ninos, personas: n.adultos + n.ninos, total: n.total }, 201);
  },
  'GET resenas': async ({ db }) => {
    const [lista, [t], aj] = await Promise.all([
      db.q(`SELECT id, nombre, procedencia, experiencia, puntuacion, texto, respuesta, to_char(creado AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS fecha FROM resenas WHERE estado='publicada' ORDER BY creado DESC LIMIT 60`),
      db.q(`SELECT COUNT(*)::int AS total, ROUND(AVG(puntuacion),1)::float8 AS media FROM resenas WHERE estado='publicada'`),
      ajustes(db.q),
    ]);
    return json({ total: t.total, media: t.media, lista, tripadvisor: aj.tripadvisor, google: aj.google });
  },
  'POST resenas': async ({ db, req }) => {
    const d = await cuerpo(req);
    if (d.sitio_web) return json({ ok: true }, 201);
    if (d.acepta !== true) throw new Fallo(422, 'Necesitamos tu autorización para publicar la reseña.', 'acepta');
    const v = [txt(d.nombre, 'nombre', { min: 2, max: 80, nombre: 'tu nombre' }), txt(d.procedencia, 'procedencia', { max: 80 }), porId.has(d.experiencia) ? d.experiencia : '', ent(d.puntuacion, 'puntuacion', 1, 5, 'la calificación'), txt(d.texto, 'texto', { min: 20, max: 1500, nombre: 'tu reseña' })];
    const [{ n }] = await db.q(`SELECT COUNT(*)::int AS n FROM resenas WHERE estado='pendiente'`);
    if (n >= 300) throw new Fallo(429, 'Hay muchas reseñas en revisión. Inténtalo más tarde.');
    await db.q('INSERT INTO resenas (nombre,procedencia,experiencia,puntuacion,texto) VALUES ($1,$2,$3,$4,$5)', v);
    return json({ ok: true }, 201);
  },
  // Tripadvisor no permite guardar sus datos: se consultan en vivo y se muestran con su propia imagen y enlace.
  'GET tripadvisor': async () => {
    const { TRIPADVISOR_API_KEY: k, TRIPADVISOR_LOCATION_ID: l } = process.env;
    if (!k || !/^\d+$/.test(l ?? '')) return json({ activo: false });
    try {
      const r = await fetch(`https://api.content.tripadvisor.com/api/v1/location/${l}/details?key=${encodeURIComponent(k)}&language=es`, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const t = await r.json();
      return json({ activo: true, puntuacion: Number(t.rating), opiniones: Number(t.num_reviews), imagen: t.rating_image_url, enlace: t.web_url });
    } catch (e) { console.error('Tripadvisor:', e.message); return json({ activo: false }); }
  },
  'POST m': async ({ db, req }) => {
    const d = await cuerpo(req);
    if (/bot|crawl|spider|slurp|preview|headless|lighthouse/i.test(req.headers.get('user-agent') ?? 'bot')) return json({ ok: true });
    const ruta = typeof d.ruta === 'string' && /^\/[a-z0-9/-]{0,120}$/.test(d.ruta) ? d.ruta : null;
    if (!ruta || /^\/(panel|login)/.test(ruta)) return json({ ok: true });
    if (d.evento) {
      if (!['whatsapp', 'tiktok', 'llamada', 'reserva', 'mapa'].includes(d.evento)) return json({ ok: true });
      await db.q('INSERT INTO eventos VALUES ($1,$2,$3,1) ON CONFLICT (dia,nombre,ruta) DO UPDATE SET total=eventos.total+1', [hoyEc(), d.evento, ruta]);
    } else {
      const s = d.nueva === true ? 1 : 0;
      await db.q('INSERT INTO trafico VALUES ($1,$2,$3,$4,1,$5) ON CONFLICT (dia,ruta,fuente,dispositivo) DO UPDATE SET vistas=trafico.vistas+1, sesiones=trafico.sesiones+$5',
        [hoyEc(), ruta, fuente(d.fuente), d.movil === true ? 'movil' : 'escritorio', s]);
    }
    return json({ ok: true });
  },
  'GET sesion': async ({ usuario }) => json({ usuario: usuario ? publico(usuario) : null }),
  'POST login': async ({ db, req, ip }) => {
    const d = await cuerpo(req);
    const c = correo(d.correo, true); const clave = typeof d.clave === 'string' ? d.clave.slice(0, 200) : '';
    // Dos contadores: por cuenta+IP y por IP. Así nadie puede bloquear desde fuera a una persona del equipo.
    const huellas = [firmar(`login:${c}:${ip}`), firmar(`login-ip:${ip}`)];
    await db.q(`DELETE FROM intentos_acceso WHERE momento < now() - interval '1 day'`);
    const cuenta = await db.q(`SELECT huella, COUNT(*)::int AS n FROM intentos_acceso WHERE huella = ANY($1) AND momento > now() - interval '15 minutes' GROUP BY huella`, [huellas]);
    const n = (h) => cuenta.find((x) => x.huella === h)?.n ?? 0;
    if (n(huellas[0]) >= 5 || n(huellas[1]) >= 20) throw new Fallo(429, 'Demasiados intentos. Espera 15 minutos.');
    await db.q('INSERT INTO intentos_acceso (huella) VALUES ($1),($2)', huellas);
    let [u] = await db.q('SELECT * FROM usuarios WHERE correo=$1 AND activo', [c]);
    let ok = await comprobarHash(clave, u?.clave_hash ?? SENUELO);
    ok &&= Boolean(u);
    if (!ok) { u = await arranque(db, c, clave); ok = Boolean(u); }
    if (!ok) throw new Fallo(401, 'Correo o clave incorrectos.');
    await db.q('DELETE FROM intentos_acceso WHERE huella=$1', [huellas[0]]);
    await auditar(db.q, u, 'Inicio de sesión');
    return json({ usuario: publico(u) }, 200, { 'set-cookie': galleta(req, crearSesion(u), HORAS_SESION * 3600) });
  },
  'POST logout': async ({ req }) => json({ ok: true }, 200, { 'set-cookie': galleta(req, '', 0) }),
};
const SENUELO = 's1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
const publico = (u) => ({ id: u.id, nombre: u.nombre, correo: u.correo, rol: u.rol });
const esLocal = (req) => /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.get('host') ?? new URL(req.url).host);
const galleta = (req, v, s) => `${COOKIE}=${v}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${s}${esLocal(req) ? '' : '; Secure'}`;
const fuente = (f) => (['directo', 'google', 'buscadores', 'tiktok', 'instagram', 'facebook', 'whatsapp', 'tripadvisor', 'ia', 'otros'].includes(f) ? f : 'otros');

async function arranque(db, c, clave) {
  const { ADMIN_CORREO = '', ADMIN_CLAVE = '', ADMIN_RESTABLECER = '' } = process.env;
  if (ADMIN_CLAVE.length < 12 || !iguales(c, ADMIN_CORREO.trim().toLowerCase()) || !iguales(clave, ADMIN_CLAVE)) return null;
  const hash = await crearHash(clave);
  return db.tx(async (q) => {
    await q('SELECT pg_advisory_xact_lock(1)');
    const [{ n }] = await q('SELECT COUNT(*)::int AS n FROM usuarios');
    if (n > 0 && ADMIN_RESTABLECER !== 'si') return null;
    const [u] = await q(`INSERT INTO usuarios (correo,nombre,rol,clave_hash) VALUES ($1,'Administración','propietario',$2)
      ON CONFLICT (correo) DO UPDATE SET clave_hash=$2, version=usuarios.version+1, activo=TRUE, rol='propietario' RETURNING *`, [c, hash]);
    return u;
  });
}
const claveNueva = (v, campo = 'clave') => {
  if (typeof v !== 'string' || v.length < 12 || v.length > 200) throw new Fallo(422, 'La clave debe tener al menos 12 caracteres.', campo);
  return v;
};

// ---------- rutas del panel (requieren sesión) ----------
const adm = {
  'GET resumen': async ({ db, url }) => {
    const dias = ent(url.searchParams.get('dias') ?? '30', 'dias', 7, 365);
    const hoy = hoyEc(), ini = masDias(hoy, -(dias - 1)), previo = masDias(ini, -dias);
    const { q } = db;
    const [serie, [ant], paginas, fuentes, eventos, estados, [ing], proximas, [vis], origen, [pend]] = await Promise.all([
      q(`SELECT to_char(dia,'YYYY-MM-DD') AS dia, SUM(vistas)::int AS vistas, SUM(sesiones)::int AS sesiones FROM trafico WHERE dia>=$1 GROUP BY dia ORDER BY dia`, [ini]),
      q('SELECT COALESCE(SUM(sesiones),0)::int AS sesiones FROM trafico WHERE dia>=$1 AND dia<$2', [previo, ini]),
      q('SELECT ruta, SUM(vistas)::int AS vistas, SUM(sesiones)::int AS entradas FROM trafico WHERE dia>=$1 GROUP BY ruta ORDER BY 2 DESC LIMIT 12', [ini]),
      q('SELECT fuente, SUM(sesiones)::int AS n FROM trafico WHERE dia>=$1 GROUP BY fuente HAVING SUM(sesiones)>0 ORDER BY 2 DESC', [ini]),
      q('SELECT nombre, SUM(total)::int AS n FROM eventos WHERE dia>=$1 GROUP BY nombre', [ini]),
      q(`SELECT estado, COUNT(*)::int AS n FROM reservas WHERE (creado AT TIME ZONE 'America/Guayaquil')::date>=$1::date GROUP BY estado`, [ini]),
      q(`SELECT COALESCE(SUM(total) FILTER (WHERE estado='confirmada' AND fecha>=$1::date),0)::float8 AS por_recibir, COALESCE(SUM(total) FILTER (WHERE estado='completada' AND fecha>=$2::date),0)::float8 AS realizado FROM reservas`, [hoy, ini]),
      q(`SELECT ${COL_RES} FROM reservas WHERE fecha>=$1 AND estado IN ('pendiente','confirmada') ORDER BY reservas.fecha, id LIMIT 8`, [hoy]),
      q('SELECT COALESCE(SUM(personas),0)::int AS personas, COALESCE(SUM(ninos),0)::int AS ninos, COUNT(*)::int AS grupos FROM visitas WHERE fecha>=$1', [ini]),
      q(`SELECT procedencia, SUM(personas)::int AS n FROM visitas WHERE fecha>=$1 AND procedencia<>'' GROUP BY procedencia ORDER BY 2 DESC LIMIT 8`, [ini]),
      q(`SELECT (SELECT COUNT(*) FROM reservas WHERE estado='pendiente')::int AS reservas, (SELECT COUNT(*) FROM resenas WHERE estado='pendiente')::int AS resenas`),
    ]);
    return json({ dias, hoy, inicio: ini, serie, sesionesPrevias: ant.sesiones, paginas, fuentes, eventos: Object.fromEntries(eventos.map((e) => [e.nombre, e.n])), estados: Object.fromEntries(estados.map((e) => [e.estado, e.n])), ingresos: ing, proximas, visitas: vis, procedencias: origen, pendientes: pend });
  },
  'GET pendientes': async ({ db }) => json((await db.q(`SELECT (SELECT COUNT(*) FROM reservas WHERE estado='pendiente')::int AS reservas, (SELECT COUNT(*) FROM resenas WHERE estado='pendiente')::int AS resenas`))[0]),
  'GET reservas': async ({ db, url }) => {
    const p = url.searchParams; const c = [], v = [];
    const y = (s, x) => { v.push(x); c.push(s.replaceAll('?', `$${v.length}`)); };
    if (ESTADOS.includes(p.get('estado'))) y('estado=?', p.get('estado'));
    if (p.get('desde')) y('fecha>=?::date', fecha(p.get('desde')));
    if (p.get('hasta')) y('fecha<=?::date', fecha(p.get('hasta')));
    if (p.get('q')) y(`(nombre ILIKE ? OR codigo ILIKE ? OR telefono ILIKE ?)`, `%${p.get('q').slice(0, 80).replace(/[\\%_]/g, '\\$&')}%`);
    return json({ lista: await db.q(`SELECT ${COL_RES}, EXISTS(SELECT 1 FROM visitas v WHERE v.reserva_id=reservas.id) AS registrada FROM reservas ${c.length ? 'WHERE ' + c.join(' AND ') : ''} ORDER BY reservas.fecha DESC, id DESC LIMIT 1000`, v) });
  },
  'POST reservas': async ({ db, req, usuario }) => {
    const d = await cuerpo(req); const r = leerReserva(d); const f = fecha(d.fecha);
    const n = await db.tx(async (q) => {
      tarifa(r, await ocupar(q, r.e, f, r.adultos + r.ninos, { forzar: d.forzar === true }));
      const n = await insertarReserva(q, f, r, 'confirmada', 'panel');
      await auditar(q, usuario, 'Creó reserva', n.codigo); return n;
    });
    return json({ reserva: n }, 201);
  },
  'PATCH reservas/:id': async ({ db, req, usuario, param }) => {
    const d = await cuerpo(req); const rid = id(param);
    const n = await db.tx(async (q) => {
      const [a] = await q(`SELECT ${COL_RES} FROM reservas WHERE id=$1 FOR UPDATE`, [rid]);
      if (!a) throw new Fallo(404, 'Esa reserva ya no existe.');
      const estado = d.estado ?? a.estado;
      if (!ESTADOS.includes(estado)) throw new Fallo(422, 'Estado no válido.', 'estado');
      const f = d.fecha === undefined ? a.fecha : fecha(d.fecha);
      const nota = d.nota_interna === undefined ? a.nota_interna : txt(d.nota_interna, 'nota_interna', { max: 1000, nombre: 'la nota' });
      const libera = ['cancelada', 'no_asistio'];
      const porConfirmar = a.experiencia === 'academica' && a.estado === 'pendiente' && estado !== 'pendiente';
      if (!libera.includes(estado) && (f !== a.fecha || libera.includes(a.estado) || porConfirmar)) await ocupar(q, porId.get(a.experiencia) ?? {}, f, a.adultos + a.ninos, { excluir: rid, forzar: d.forzar === true });
      const [n] = await q(`UPDATE reservas SET estado=$2, fecha=$3, nota_interna=$4, actualizado=now() WHERE id=$1 RETURNING ${COL_RES}`, [rid, estado, f, nota]);
      await auditar(q, usuario, 'Actualizó reserva', `${a.codigo}: ${a.estado} → ${estado}${f !== a.fecha ? `, ${a.fecha} → ${f}` : ''}`);
      return n;
    });
    return json({ reserva: n });
  },
  'GET agenda': async ({ db }) => json({ lista: await db.q(`SELECT ${COL_AG} FROM agenda a WHERE a.fin>=$1 ORDER BY a.inicio LIMIT 200`, [masDias(hoyEc(), -60)]) }),
  'POST agenda': async ({ db, req, usuario }) => {
    const d = await cuerpo(req); const e = porId.get(d.experiencia);
    if (!e?.agenda) throw new Fallo(422, 'Esa experiencia no usa agenda.', 'experiencia');
    const v = datosAgenda(d);
    if (v[0] < hoyEc()) throw new Fallo(422, 'La fecha de inicio ya pasó.', 'inicio');
    const [a] = await db.q('INSERT INTO agenda (inicio,fin,cupo,precio,nota,abierta,experiencia) VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (experiencia,inicio) DO NOTHING RETURNING id', [...v, e.id]);
    if (!a) throw new Fallo(409, 'Ya hay una fecha que empieza ese día.', 'inicio');
    await auditar(db.q, usuario, 'Abrió fecha de agenda', `${e.nombre}: ${v[0]}`); return json(a, 201);
  },
  'PATCH agenda/:id': async ({ db, req, usuario, param }) => {
    const d = await cuerpo(req); const aid = id(param); const v = datosAgenda(d);
    await db.tx(async (q) => {
      const a = await agendaBloqueada(q, aid);
      if (v[0] !== a.inicio && a.ocupados) throw new Fallo(409, 'Esta fecha ya tiene reservas. Mueve o cancela esas reservas antes de cambiar el día.', 'inicio');
      if (v[2] < a.ocupados) throw new Fallo(409, `Ya hay ${a.ocupados} personas reservadas: el cupo no puede ser menor.`, 'cupo');
      const [x] = await q('SELECT 1 AS x FROM agenda WHERE experiencia=$1 AND inicio=$2 AND id<>$3', [a.experiencia, v[0], aid]);
      if (x) throw new Fallo(409, 'Ya hay una fecha que empieza ese día.', 'inicio');
      await q('UPDATE agenda SET inicio=$1, fin=$2, cupo=$3, precio=$4, nota=$5, abierta=$6 WHERE id=$7', [...v, aid]);
      await auditar(q, usuario, 'Cambió fecha de agenda', v[0]);
    });
    return json({ ok: true });
  },
  'DELETE agenda/:id': async ({ db, usuario, param }) => {
    const aid = id(param);
    await db.tx(async (q) => {
      const a = await agendaBloqueada(q, aid);
      if (a.ocupados) throw new Fallo(409, 'Esta fecha tiene reservas. Ciérrala en lugar de eliminarla.');
      await q('DELETE FROM agenda WHERE id=$1', [aid]); await auditar(q, usuario, 'Eliminó fecha de agenda', a.inicio);
    });
    return json({ ok: true });
  },
  'GET visitas': async ({ db, url }) => {
    const hasta = url.searchParams.get('hasta') ? fecha(url.searchParams.get('hasta')) : hoyEc();
    const desde = url.searchParams.get('desde') ? fecha(url.searchParams.get('desde')) : masDias(hasta, -90);
    return json({ lista: await db.q(`SELECT v.id, to_char(v.fecha,'YYYY-MM-DD') AS fecha, v.nombre, v.procedencia, v.personas, v.ninos, v.experiencia, v.como_nos_conocio, v.nota, r.codigo FROM visitas v LEFT JOIN reservas r ON r.id=v.reserva_id WHERE v.fecha BETWEEN $1 AND $2 ORDER BY v.fecha DESC, v.id DESC LIMIT 2000`, [desde, hasta]) });
  },
  'POST visitas': async ({ db, req, usuario }) => {
    const d = await cuerpo(req);
    if (d.reserva_id) {
      const v = await db.tx(async (q) => {
        const [r] = await q(`SELECT ${COL_RES} FROM reservas WHERE id=$1 FOR UPDATE`, [id(d.reserva_id)]);
        if (!r) throw new Fallo(404, 'Esa reserva ya no existe.');
        const [v] = await q(`INSERT INTO visitas (fecha,nombre,procedencia,personas,ninos,experiencia,como_nos_conocio,reserva_id) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (reserva_id) DO NOTHING RETURNING id`,
          [r.fecha, r.nombre, r.procedencia, r.adultos + r.ninos, r.ninos, r.experiencia, r.origen === 'web' ? 'Sitio web' : '', r.id]);
        if (!v) throw new Fallo(409, 'La llegada de esta reserva ya estaba registrada.');
        await q(`UPDATE reservas SET estado='completada', actualizado=now() WHERE id=$1`, [r.id]);
        await auditar(q, usuario, 'Registró llegada', r.codigo); return v;
      });
      return json(v, 201);
    }
    const f = fecha(d.fecha);
    if (f > hoyEc()) throw new Fallo(422, 'La visita no puede tener fecha futura.', 'fecha');
    const adultos = ent(d.adultos || 0, 'adultos', 0, 500, 'el número de adultos'), ninos = ent(d.ninos || 0, 'ninos', 0, 500, 'el número de niños');
    if (adultos + ninos < 1) throw new Fallo(422, 'Indica cuántas personas vinieron.', 'adultos');
    const [v] = await db.q('INSERT INTO visitas (fecha,nombre,procedencia,personas,ninos,experiencia,como_nos_conocio,nota) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',
      [f, txt(d.nombre, 'nombre', { min: 2, max: 120, nombre: 'el nombre' }), txt(d.procedencia, 'procedencia', { max: 120 }), adultos + ninos, ninos, porId.has(d.experiencia) ? d.experiencia : '', txt(d.como_nos_conocio, 'como_nos_conocio', { max: 60 }), txt(d.nota, 'nota', { max: 500 })]);
    await auditar(db.q, usuario, 'Registró visita', `#${v.id}`);
    return json(v, 201);
  },
  'DELETE visitas/:id': async ({ db, usuario, param }) => {
    const [v] = await db.q('DELETE FROM visitas WHERE id=$1 RETURNING nombre', [id(param)]);
    if (!v) throw new Fallo(404, 'Ese registro ya no existe.');
    await auditar(db.q, usuario, 'Eliminó visita', v.nombre); return json({ ok: true });
  },
  'GET resenas': async ({ db }) => json({ lista: await db.q(`SELECT id,nombre,procedencia,experiencia,puntuacion,texto,estado,respuesta,to_char(creado AT TIME ZONE 'America/Guayaquil','YYYY-MM-DD') AS fecha FROM resenas ORDER BY (estado='pendiente') DESC, creado DESC LIMIT 500`) }),
  'PATCH resenas/:id': async ({ db, req, usuario, param }) => {
    const d = await cuerpo(req);
    if (d.estado !== undefined && !['pendiente', 'publicada', 'oculta'].includes(d.estado)) throw new Fallo(422, 'Estado no válido.');
    const resp = d.respuesta === undefined ? null : txt(d.respuesta, 'respuesta', { max: 1000 });
    const [r] = await db.q('UPDATE resenas SET estado=COALESCE($2,estado), respuesta=COALESCE($3,respuesta) WHERE id=$1 RETURNING id, estado', [id(param), d.estado ?? null, resp]);
    if (!r) throw new Fallo(404, 'Esa reseña ya no existe.');
    await auditar(db.q, usuario, 'Moderó reseña', `#${r.id}: ${r.estado}`); return json(r);
  },
  'GET ajustes': async ({ db }) => {
    const [a, b] = await Promise.all([ajustes(db.q), db.q(`SELECT to_char(fecha,'YYYY-MM-DD') AS fecha, motivo FROM fechas_bloqueadas WHERE fecha>=$1 ORDER BY fechas_bloqueadas.fecha`, [hoyEc()])]);
    return json({ ...a, bloqueadas: b });
  },
  'PUT ajustes': async ({ db, req, usuario }) => {
    const d = await cuerpo(req);
    const v = { capacidad_diaria: ent(d.capacidad, 'capacidad', 1, 1000, 'el cupo diario'), horas_anticipacion: ent(d.horas, 'horas', 0, 720, 'las horas de anticipación'), tripadvisor_url: enlace(d.tripadvisor, 'tripadvisor', ['tripadvisor.*']), google_url: enlace(d.google, 'google', ['google.*', 'goo.gl', 'g.page']) };
    await db.tx(async (q) => {
      for (const [k, x] of Object.entries(v)) await q('INSERT INTO ajustes VALUES ($1,$2::jsonb) ON CONFLICT (clave) DO UPDATE SET valor=$2::jsonb', [k, JSON.stringify(x)]);
      await auditar(q, usuario, 'Cambió ajustes');
    });
    return json({ ok: true });
  },
  'POST bloqueos': async ({ db, req, usuario }) => {
    const d = await cuerpo(req); const f = fecha(d.fecha);
    await db.q('INSERT INTO fechas_bloqueadas VALUES ($1,$2) ON CONFLICT (fecha) DO UPDATE SET motivo=$2', [f, txt(d.motivo, 'motivo', { max: 120 })]);
    await auditar(db.q, usuario, 'Bloqueó fecha', f); return json({ ok: true }, 201);
  },
  'DELETE bloqueos/:id': async ({ db, usuario, param }) => {
    await db.q('DELETE FROM fechas_bloqueadas WHERE fecha=$1', [fecha(param)]);
    await auditar(db.q, usuario, 'Liberó fecha', param); return json({ ok: true });
  },
  'POST clave': async ({ db, req, usuario }) => {
    const d = await cuerpo(req); const nueva = claveNueva(d.nueva, 'nueva');
    if (!(await comprobarHash(String(d.actual ?? '').slice(0, 200), usuario.clave_hash))) throw new Fallo(422, 'La clave actual no es correcta.', 'actual');
    const [u] = await db.q('UPDATE usuarios SET clave_hash=$2, version=version+1 WHERE id=$1 RETURNING *', [usuario.id, await crearHash(nueva)]);
    await auditar(db.q, usuario, 'Cambió su clave');
    return json({ ok: true }, 200, { 'set-cookie': galleta(req, crearSesion(u), HORAS_SESION * 3600) });
  },
  'GET usuarios': async ({ db, usuario }) => { propietario(usuario); return json({ lista: await db.q('SELECT id,correo,nombre,rol,activo FROM usuarios ORDER BY id') }); },
  'POST usuarios': async ({ db, req, usuario }) => {
    propietario(usuario);
    const d = await cuerpo(req); const c = correo(d.correo, true); const n = txt(d.nombre, 'nombre', { min: 2, max: 80, nombre: 'el nombre' });
    const [u] = await db.q('INSERT INTO usuarios (correo,nombre,rol,clave_hash) VALUES ($1,$2,$3,$4) ON CONFLICT (correo) DO NOTHING RETURNING id', [c, n, d.rol === 'propietario' ? 'propietario' : 'equipo', await crearHash(claveNueva(d.clave))]);
    if (!u) throw new Fallo(409, 'Ya existe una cuenta con ese correo.', 'correo');
    await auditar(db.q, usuario, 'Creó cuenta', c); return json(u, 201);
  },
  'PATCH usuarios/:id': async ({ db, req, usuario, param }) => {
    propietario(usuario);
    const d = await cuerpo(req); const uid = id(param);
    if (uid === usuario.id) throw new Fallo(422, 'No puedes desactivar tu propia cuenta.');
    if (typeof d.activo !== 'boolean') throw new Fallo(422, 'Dato no válido.');
    const [u] = await db.q('UPDATE usuarios SET activo=$2, version=version+1 WHERE id=$1 RETURNING correo', [uid, d.activo]);
    if (!u) throw new Fallo(404, 'Esa cuenta no existe.');
    await auditar(db.q, usuario, d.activo ? 'Activó cuenta' : 'Desactivó cuenta', u.correo); return json({ ok: true });
  },
  'GET auditoria': async ({ db, usuario }) => { propietario(usuario); return json({ lista: await db.q('SELECT usuario,accion,detalle,momento FROM auditoria ORDER BY id DESC LIMIT 100') }); },
};
const datosAgenda = (d) => {
  const ini = fecha(d.inicio, 'inicio'), fin = fecha(d.fin, 'fin');
  if (fin < ini || fin > masDias(ini, 30)) throw new Fallo(422, 'La fecha final debe ser igual o posterior al inicio, con un máximo de 30 días.', 'fin');
  const p = d.precio === '' || d.precio == null ? null : Number(d.precio);
  if (p != null && !(p >= 0 && p <= 10000)) throw new Fallo(422, 'Revisa el precio.', 'precio');
  return [ini, fin, ent(d.cupo, 'cupo', 1, 1000, 'el cupo'), p, txt(d.nota, 'nota', { max: 200 }), d.abierta !== false];
};
// Toma el mismo bloqueo que las reservas de ese día: nadie reserva mientras se cambia el cupo.
async function agendaBloqueada(q, aid) {
  const leer = async () => (await q(`SELECT ${COL_AG} FROM agenda a WHERE a.id=$1`, [aid]))[0];
  const a = await leer();
  if (!a) throw new Fallo(404, 'Esa fecha ya no existe.');
  await q('SELECT pg_advisory_xact_lock($1)', [Number(a.inicio.replaceAll('-', ''))]);
  return (await leer()) ?? a;
}
const propietario = (u) => { if (u.rol !== 'propietario') throw new Fallo(403, 'Solo la cuenta propietaria puede hacer esto.'); };

export async function manejar(req, { ip = 'local' } = {}) {
  try {
    const url = new URL(req.url);
    const partes = url.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '').split('/');
    const esAdmin = partes[0] === 'admin';
    if (esAdmin) partes.shift();
    const clave = `${req.method} ${partes.length > 1 ? `${partes[0]}/:id` : partes[0]}`;
    const tabla = esAdmin ? adm : pub;
    const fn = partes.length <= 2 && Object.hasOwn(tabla, clave) ? tabla[clave] : null;
    if (req.method !== 'GET') mismoOrigen(req);
    const db = await obtenerBase();
    let usuario = null;
    if (esAdmin || clave === 'GET sesion') {
      const token = (req.headers.get('cookie') ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
      const s = token ? leerSesion(token) : null;
      if (s) [usuario = null] = await db.q('SELECT * FROM usuarios WHERE id=$1 AND version=$2 AND activo', [s.id, s.v]);
      if (esAdmin && !usuario) throw new Fallo(401, 'Tu sesión terminó. Vuelve a entrar.');
    }
    if (!fn) throw new Fallo(404, 'No encontrado.');
    return await fn({ req, url, db, ip, usuario, param: partes[1] && decodeURIComponent(partes[1]) });
  } catch (e) {
    if (e instanceof Fallo) return json({ error: e.message, campo: e.campo }, e.estado);
    console.error(e);
    return json({ error: 'Algo falló de nuestro lado. Inténtalo de nuevo o escríbenos por WhatsApp.' }, 500);
  }
}
