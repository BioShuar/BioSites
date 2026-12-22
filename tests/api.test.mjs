import test, { before } from 'node:test';
import assert from 'node:assert/strict';
process.env.SESSION_SECRET = 'x'.repeat(48);
process.env.ADMIN_CORREO = 'admin@prueba.test';
process.env.ADMIN_CLAVE = 'clave-de-prueba-123';
const { usarBase } = await import('../servidor/db.mjs');
const { crearBaseLocal } = await import('../servidor/base-local.mjs');
const { manejar, hoyEc } = await import('../servidor/api.mjs');
let db, cookie;
const en = (n) => hoyEc(Date.now() + n * 864e5);
async function api(metodo, ruta, datos, { c, ip = '1.1.1.1', h = {} } = {}) {
  const r = await manejar(new Request(`https://bioshuar.test/api/${ruta}`, { method: metodo, headers: { host: 'bioshuar.test', 'user-agent': 'Mozilla/5.0', ...(datos ? { 'content-type': 'application/json' } : {}), ...(c ? { cookie: c } : {}), ...h }, body: datos && JSON.stringify(datos) }), { ip });
  return { s: r.status, d: await r.json(), cab: r.headers };
}
const reserva = (x = {}) => ({ experiencia: 'tarimiat', fecha: en(10), adultos: 2, ninos: 1, edades: '7', nombre: 'Ana Prueba', telefono: '+593 99 000 0001', acepta: true, ...x });
before(async () => { db = await crearBaseLocal(); usarBase(db); });

test('acceso: rechaza clave errónea, crea propietario, cookie segura', async () => {
  assert.equal((await api('POST', 'login', { correo: 'admin@prueba.test', clave: 'mala' })).s, 401);
  const r = await api('POST', 'login', { correo: 'Admin@Prueba.test', clave: 'clave-de-prueba-123' });
  assert.equal(r.s, 200); assert.equal(r.d.usuario.rol, 'propietario');
  const g = r.cab.get('set-cookie'); assert.match(g, /HttpOnly/); assert.match(g, /Secure/); assert.match(g, /SameSite=Strict/);
  cookie = g.split(';')[0];
});
test('todo el panel exige sesión válida', async () => {
  for (const [m, p] of [['GET', 'resumen'], ['GET', 'pendientes'], ['GET', 'reservas'], ['POST', 'reservas'], ['PATCH', 'reservas/1'], ['GET', 'visitas'], ['POST', 'visitas'], ['DELETE', 'visitas/1'], ['GET', 'resenas'], ['PATCH', 'resenas/1'], ['GET', 'ajustes'], ['PUT', 'ajustes'], ['POST', 'bloqueos'], ['GET', 'agenda'], ['POST', 'agenda'], ['PATCH', 'agenda/1'], ['DELETE', 'agenda/1'], ['GET', 'usuarios'], ['POST', 'usuarios'], ['GET', 'auditoria'], ['POST', 'clave']]) {
    assert.equal((await api(m, `admin/${p}`, m === 'GET' ? undefined : {})).s, 401, `${m} ${p}`);
    assert.equal((await api(m, `admin/${p}`, m === 'GET' ? undefined : {}, { c: cookie.slice(0, -3) + 'abc' })).s, 401, `firma alterada ${p}`);
  }
});
test('bloqueo tras 5 intentos solo para esa IP', async () => {
  for (let i = 0; i < 5; i++) await api('POST', 'login', { correo: 'admin@prueba.test', clave: 'mala' }, { ip: '9.9.9.9' });
  assert.equal((await api('POST', 'login', { correo: 'admin@prueba.test', clave: 'clave-de-prueba-123' }, { ip: '9.9.9.9' })).s, 429);
  assert.equal((await api('POST', 'login', { correo: 'admin@prueba.test', clave: 'clave-de-prueba-123' }, { ip: '8.8.8.8' })).s, 200);
});
test('reserva: calcula el total en el servidor e ignora el del cliente', async () => {
  const r = await api('POST', 'reservas', reserva({ total: 1, telefono: '0990000100' }));
  assert.equal(r.s, 201); assert.equal(r.d.total, 45); assert.match(r.d.codigo, /^BS-/);
});
test('reserva: validaciones', async () => {
  for (const [x, campo] of [[{ fecha: en(-1) }, 'fecha'], [{ fecha: '2027-02-31' }, 'fecha'], [{ experiencia: 'nada' }, 'experiencia'], [{ adultos: 0 }, 'adultos'], [{ adultos: 1.5 }, 'adultos'], [{ telefono: 'abc' }, 'telefono'], [{ correo: 'x' }, 'correo'], [{ acepta: false }, 'acepta'], [{ nombre: '' }, 'nombre']]) {
    const r = await api('POST', 'reservas', reserva(x)); assert.equal(r.s, 422, JSON.stringify(x)); assert.equal(r.d.campo, campo);
  }
  assert.equal((await api('POST', 'reservas', reserva(), { h: { origin: 'https://malo.test' } })).s, 403);
});
test('cupo: 10 solicitudes simultáneas de 9 personas no pasan de 40', async () => {
  const f = en(20);
  const r = await Promise.all(Array.from({ length: 10 }, (_, i) => api('POST', 'reservas', reserva({ fecha: f, adultos: 9, ninos: 0, telefono: `09911100${10 + i}` }))));
  assert.equal(r.filter((x) => x.s === 201).length, 4); assert.equal(r.filter((x) => x.s === 409).length, 6);
  const d = await api('GET', `disponibilidad?mes=${f.slice(0, 7)}`); assert.equal(d.d.ocupados[f], 36);
});
test('máximo tres pendientes por teléfono y trampa para bots', async () => {
  const t = '0997777777'; for (let i = 0; i < 3; i++) assert.equal((await api('POST', 'reservas', reserva({ telefono: t }))).s, 201);
  assert.equal((await api('POST', 'reservas', reserva({ telefono: t }))).s, 429);
  const [a] = await db.q('SELECT COUNT(*)::int n FROM reservas'); await api('POST', 'reservas', reserva({ sitio_web: 'http://spam' }));
  const [b] = await db.q('SELECT COUNT(*)::int n FROM reservas'); assert.equal(a.n, b.n);
});
test('fecha bloqueada, liberación y reactivación respetan el cupo', async () => {
  const f = en(30);
  await api('POST', 'admin/bloqueos', { fecha: f, motivo: 'Fiesta' }, { c: cookie });
  assert.equal((await api('POST', 'reservas', reserva({ fecha: f, telefono: '0990000200' }))).s, 409);
  await api('DELETE', `admin/bloqueos/${f}`, undefined, { c: cookie });
  const a = await api('POST', 'admin/reservas', reserva({ fecha: f, adultos: 40, ninos: 0 }), { c: cookie }); assert.equal(a.s, 201);
  assert.equal((await api('PATCH', `admin/reservas/${a.d.reserva.id}`, { estado: 'cancelada' }, { c: cookie })).s, 200);
  assert.equal((await api('POST', 'admin/reservas', reserva({ fecha: f, adultos: 1, ninos: 0 }), { c: cookie })).s, 201);
  assert.equal((await api('PATCH', `admin/reservas/${a.d.reserva.id}`, { estado: 'confirmada' }, { c: cookie })).s, 409);
});
test('camping: solo en fechas de la agenda, con cupo y precio propios', async () => {
  const f = en(40), c = { c: cookie }, k = (x) => reserva({ experiencia: 'kintia', fecha: f, ninos: 0, ...x });
  const sin = await api('POST', 'reservas', k({ telefono: '0980000001' })); assert.equal(sin.s, 409); assert.equal(sin.d.campo, 'fecha');
  const g = { experiencia: 'kintia', inicio: f, fin: en(41), cupo: 10, precio: '35', nota: 'Luna llena' };
  const a = await api('POST', 'admin/agenda', g, c); assert.equal(a.s, 201);
  assert.equal((await api('POST', 'admin/agenda', g, c)).s, 409);
  for (const x of [{ fin: en(39) }, { cupo: 0 }, { precio: 'x' }, { inicio: en(-2), fin: en(-1) }, { experiencia: 'tarimiat' }]) assert.equal((await api('POST', 'admin/agenda', { ...g, ...x }, c)).s, 422, JSON.stringify(x));
  const r = await Promise.all(Array.from({ length: 5 }, (_, i) => api('POST', 'reservas', k({ adultos: 3, telefono: `098000001${i}` }))));
  assert.equal(r.filter((x) => x.s === 201).length, 3); assert.equal(r.find((x) => x.s === 201).d.total, 105);
  assert.deepEqual((await api('GET', 'agenda')).d.lista, [{ experiencia: 'kintia', inicio: f, fin: en(41), precio: 35, nota: 'Luna llena', libres: 1 }]);
  assert.equal((await api('GET', `disponibilidad?mes=${f.slice(0, 7)}`)).d.ocupados[f], undefined, 'no ocupa el cupo del Tarimiat');
  const p = (x) => api('PATCH', `admin/agenda/${a.d.id}`, { ...g, ...x }, c);
  assert.equal((await p({ cupo: 5 })).s, 409); assert.equal((await p({ inicio: en(41) })).s, 409); assert.equal((await api('DELETE', `admin/agenda/${a.d.id}`, undefined, c)).s, 409);
  assert.equal((await p({ abierta: false })).s, 200); assert.deepEqual((await api('GET', 'agenda')).d.lista, []);
  assert.equal((await api('POST', 'reservas', k({ adultos: 1, telefono: '0980000020' }))).s, 409);
});
test('ruta académica: la solicitud no aparta el día hasta confirmarse', async () => {
  const f = en(50), c = { c: cookie };
  const r = await api('POST', 'reservas', reserva({ experiencia: 'academica', fecha: f, adultos: 60, ninos: 0, telefono: '0970000001' })); assert.equal(r.s, 201); assert.equal(r.d.total, null);
  assert.equal((await api('GET', `disponibilidad?mes=${f.slice(0, 7)}`)).d.ocupados[f], undefined);
  const [x] = (await api('GET', `admin/reservas?q=${r.d.codigo}`, undefined, c)).d.lista;
  assert.equal((await api('PATCH', `admin/reservas/${x.id}`, { estado: 'confirmada' }, c)).s, 409);
  assert.equal((await api('PATCH', `admin/reservas/${x.id}`, { estado: 'confirmada', forzar: true }, c)).s, 200);
  assert.equal((await api('POST', 'reservas', reserva({ fecha: f, telefono: '0970000002' }))).s, 409);
});
test('adultos y niños se guardan por separado, con sus edades', async () => {
  const r = await api('POST', 'reservas', reserva({ fecha: en(70), adultos: 2, ninos: 3, edades: '4, 7, 11', telefono: '0960000001' }));
  assert.equal(r.s, 201); assert.deepEqual([r.d.adultos, r.d.ninos, r.d.personas], [2, 3, 5]);
  const [x] = (await api('GET', `admin/reservas?q=${r.d.codigo}`, undefined, { c: cookie })).d.lista;
  assert.deepEqual([x.adultos, x.ninos, x.edades], [2, 3, '4, 7, 11']);
  assert.equal((await api('POST', 'reservas', reserva({ fecha: en(70), ninos: -1, telefono: '0960000002' }))).s, 422);
  assert.equal((await api('POST', 'reservas', reserva({ fecha: en(70), adultos: 0, ninos: 2, telefono: '0960000003' }))).s, 422);
});
test('llegada: registra la visita una sola vez y completa la reserva', async () => {
  const [r] = (await api('GET', 'admin/reservas?q=Ana', undefined, { c: cookie })).d.lista;
  assert.equal((await api('POST', 'admin/visitas', { reserva_id: r.id }, { c: cookie })).s, 201);
  assert.equal((await api('POST', 'admin/visitas', { reserva_id: r.id }, { c: cookie })).s, 409);
  assert.equal((await api('POST', 'admin/visitas', { fecha: en(0), nombre: 'Grupo Loja', adultos: 8, ninos: 4, procedencia: 'Loja' }, { c: cookie })).s, 201);
  const l = (await api('GET', `admin/visitas?hasta=${en(80)}&desde=${en(-1)}`, undefined, { c: cookie })).d.lista; assert.equal(l.length, 2);
  assert.deepEqual([l.find((v) => v.nombre === 'Grupo Loja')].map((v) => [v.personas, v.ninos])[0], [12, 4]);
  assert.equal((await api('POST', 'admin/visitas', { fecha: en(0), nombre: 'Nadie', adultos: 0, ninos: 0 }, { c: cookie })).s, 422);
});
test('reseñas: invisibles hasta que se aprueban', async () => {
  const x = { nombre: 'Luis', puntuacion: 4, texto: 'Una visita tranquila y muy bien explicada.', acepta: true };
  assert.equal((await api('POST', 'resenas', x)).s, 201); assert.equal((await api('POST', 'resenas', { ...x, puntuacion: 6 })).s, 422);
  assert.deepEqual((await api('GET', 'resenas')).d.lista, []);
  const [r] = (await api('GET', 'admin/resenas', undefined, { c: cookie })).d.lista;
  await api('PATCH', `admin/resenas/${r.id}`, { estado: 'publicada', respuesta: 'Gracias' }, { c: cookie });
  const p = (await api('GET', 'resenas')).d; assert.equal(p.media, 4); assert.equal(p.lista[0].respuesta, 'Gracias');
});
test('tráfico: suma vistas, ignora bots y el panel; resumen coherente', async () => {
  await api('POST', 'm', { ruta: '/guayusa/', nueva: true, fuente: 'tiktok', movil: true }); await api('POST', 'm', { ruta: '/guayusa/', fuente: 'tiktok', movil: true });
  await api('POST', 'm', { ruta: '/panel/', nueva: true }); await api('POST', 'm', { ruta: '/', nueva: true }, { h: { 'user-agent': 'Googlebot' } });
  await api('POST', 'm', { ruta: '/guayusa/', evento: 'whatsapp' });
  const r = (await api('GET', 'admin/resumen?dias=30', undefined, { c: cookie })).d;
  assert.deepEqual(r.serie.map((x) => [x.vistas, x.sesiones]), [[2, 1]]); assert.equal(r.eventos.whatsapp, 1); assert.deepEqual(r.fuentes, [{ fuente: 'tiktok', n: 1 }]);
});
test('ajustes: valida y rechaza enlaces ajenos', async () => {
  const a = { capacidad: 50, horas: 12, tripadvisor: 'https://www.tripadvisor.com/x', google: 'https://maps.app.goo.gl/abc' };
  assert.equal((await api('PUT', 'admin/ajustes', a, { c: cookie })).s, 200); assert.equal((await api('GET', 'admin/ajustes', undefined, { c: cookie })).d.capacidad, 50);
  for (const t of ['javascript:alert(1)', 'https://tripadvisor.com.malo.io/x', 'https://notripadvisor.com/']) assert.equal((await api('PUT', 'admin/ajustes', { ...a, tripadvisor: t }, { c: cookie })).s, 422, t);
});
test('cuentas: el equipo no administra cuentas; desactivar corta la sesión', async () => {
  const n = { correo: 'guia@prueba.test', nombre: 'Guía', clave: 'otra-clave-larga-1' };
  const u = await api('POST', 'admin/usuarios', n, { c: cookie }); assert.equal(u.s, 201);
  const g = (await api('POST', 'login', n, { ip: '2.2.2.2' })).cab.get('set-cookie').split(';')[0];
  assert.equal((await api('GET', 'admin/reservas', undefined, { c: g })).s, 200); assert.equal((await api('GET', 'admin/usuarios', undefined, { c: g })).s, 403);
  await api('PATCH', `admin/usuarios/${u.d.id}`, { activo: false }, { c: cookie }); assert.equal((await api('GET', 'admin/reservas', undefined, { c: g })).s, 401);
});
test('cambio de clave invalida sesiones anteriores', async () => {
  const r = await api('POST', 'admin/clave', { actual: 'clave-de-prueba-123', nueva: 'clave-nueva-456789' }, { c: cookie }); assert.equal(r.s, 200);
  assert.equal((await api('GET', 'admin/resumen', undefined, { c: cookie })).s, 401);
  assert.equal((await api('POST', 'login', { correo: 'admin@prueba.test', clave: 'clave-de-prueba-123' }, { ip: '3.3.3.3' })).s, 401);
});
test('tripadvisor: apagado sin credenciales, muestra datos con ellas', async () => {
  assert.deepEqual((await api('GET', 'tripadvisor')).d, { activo: false });
  process.env.TRIPADVISOR_API_KEY = 'k'; process.env.TRIPADVISOR_LOCATION_ID = '123';
  const real = globalThis.fetch; globalThis.fetch = async () => Response.json({ rating: '4.5', num_reviews: '12', rating_image_url: 'https://www.tripadvisor.com/i.svg', web_url: 'https://www.tripadvisor.com/x' });
  try { assert.equal((await api('GET', 'tripadvisor')).d.opiniones, 12); } finally { globalThis.fetch = real; delete process.env.TRIPADVISOR_API_KEY; }
});
