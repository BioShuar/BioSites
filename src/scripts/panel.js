const $ = (id) => document.getElementById(id);
const EXP = JSON.parse($('exp').textContent), nomExp = (id) => EXP.find((e) => e.id === id)?.nombre ?? id;
const ESTADOS = { pendiente: 'Pendiente', confirmada: 'Confirmada', completada: 'Completada', cancelada: 'Cancelada', no_asistio: 'No asistió' };
const FUENTES = { directo: 'Directo', google: 'Google', buscadores: 'Otros buscadores', tiktok: 'TikTok', instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp', tripadvisor: 'Tripadvisor', ia: 'Asistentes de IA', otros: 'Otros sitios' };
const vista = $('vista'), dlg = $('dialogo');
let yo, turno = 0;

// Todo el contenido entra como texto, nunca como HTML: los datos los escriben personas desconocidas.
function h(tag, p = {}, ...hijos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(p ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else if (['value', 'checked', 'selected'].includes(k)) e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat().filter((x) => x != null && x !== false)); return e;
}
const s = (tag, p = {}, ...hijos) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(p)) e.setAttribute(k, v); e.append(...hijos); return e; };
const corta = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dinero = (n) => (n == null ? 'A convenir' : `$${Number(n).toLocaleString('es-EC')}`);
const hoy = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
const waCliente = (t) => { const n = t.replace(/\D/g, ''); return !t.startsWith('+') && n.startsWith('0') ? `593${n.slice(1)}` : n; };

async function api(m, ruta, datos) {
  let r;
  try { r = await fetch(`/api/${ruta}`, { method: m, headers: datos ? { 'content-type': 'application/json' } : {}, body: datos && JSON.stringify(datos) }); }
  catch { throw new Error('No hay conexión. Inténtalo de nuevo.'); }
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { location.replace('/login/'); throw new Error('Tu sesión terminó.'); }
  if (!r.ok) throw new Error(d.error ?? 'Algo falló.');
  return d;
}
let reloj;
function aviso(t) { $('aviso').textContent = t; $('aviso').classList.add('ver'); clearTimeout(reloj); reloj = setTimeout(() => $('aviso').classList.remove('ver'), 4500); }
const hacer = (fn, ok) => async (e) => { const b = e?.currentTarget; if (b) b.disabled = true; try { await fn(); if (ok) aviso(ok); } catch (x) { aviso(x.message); } finally { if (b) b.disabled = false; } };
const estado = (e) => h('span', { class: `estado ${e}` }, ESTADOS[e] ?? { publicada: 'Publicada', oculta: 'Oculta' }[e] ?? e);
const tabla = (cab, filas, vacio) => (filas.length ? h('div', { class: 'tabla' }, h('table', {}, h('thead', {}, h('tr', {}, cab.map((c) => h('th', { scope: 'col' }, c)))), h('tbody', {}, filas))) : h('p', { class: 'vacio' }, vacio));
const campo = (nombre, etiqueta, tipo = 'text', extra = {}, ayuda) => { const id = `f-${nombre}`; return h('div', { class: 'campo' }, h('label', { for: id }, etiqueta), tipo === 'textarea' ? h('textarea', { id, name: nombre, ...extra }) : h('input', { id, name: nombre, type: tipo, ...extra }), ayuda && h('small', {}, ayuda)); };
const selector = (nombre, etiqueta, ops, valor = '', extra = {}) => h('div', { class: 'campo' }, h('label', { for: `f-${nombre}` }, etiqueta), h('select', { id: `f-${nombre}`, name: nombre, ...extra }, ops.map(([v, t]) => h('option', { value: v, selected: v === valor }, t))));
const OPS_EXP = EXP.map((e) => [e.id, e.nombre]);

function abrir(titulo, ...c) { dlg.replaceChildren(h('h2', {}, titulo), ...c); if (!dlg.open) dlg.showModal(); }
const cerrar = () => dlg.close();
function formulario(campos, boton, enviar) {
  const fallo = h('p', { class: 'fallo', role: 'alert' });
  return h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); fallo.textContent = ''; const f = e.currentTarget, b = f.querySelector('[type=submit]'); b.disabled = true;
    const d = Object.fromEntries(new FormData(f)); f.querySelectorAll('[type=checkbox]').forEach((c) => { d[c.name] = c.checked; });
    try { await enviar(d); } catch (x) { fallo.textContent = x.message; } finally { b.disabled = false; }
  } }, ...campos, fallo, h('div', { class: 'filas' }, h('button', { class: 'b principal', type: 'submit' }, boton), dlg.dataset.modo !== 'no' && h('button', { class: 'b', type: 'button', onclick: cerrar }, 'Cerrar')));
}
function csv(nombre, cab, filas) {
  // Prefijo contra fórmulas: una celda que empieza con = + - @ podría ejecutarse en Excel.
  const c = (v) => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`; return `"${t.replaceAll('"', '""')}"`; };
  const u = URL.createObjectURL(new Blob(['\ufeff' + [cab, ...filas].map((f) => f.map(c).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  h('a', { href: u, download: `${nombre}-${hoy()}.csv` }).click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
}
const plural = (n, u, v) => `${n} ${n === 1 ? u : v}`;
const grupo = (a, n) => [plural(a, 'adulto', 'adultos'), n && plural(n, 'niño', 'niños')].filter(Boolean).join(', ');
const celda = (a, n) => h('td', { class: 'nowrap' }, String(a + n), h('small', {}, grupo(a, n)));
const pendientes = (p) => { for (const k of ['reservas', 'resenas']) { $(`c-${k}`).textContent = p[k]; $(`c-${k}`).hidden = !p[k]; } };

// ---------- resumen ----------
function grafico(d) {
  const W = 1180, H = 220, B = 24, L = 36, mapa = new Map(d.serie.map((x) => [x.dia, x])), dias = [];
  for (let i = 0; i < d.dias; i++) dias.push(new Date(Date.parse(`${d.inicio}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
  const max = Math.max(4, ...d.serie.map((x) => x.sesiones)), paso = (W - L) / dias.length, y = (v) => (H - B - 8) * (1 - v / max) + 8;
  const g = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'grafico', role: 'img', 'aria-label': `Visitas al sitio por día, últimos ${d.dias} días` });
  for (const v of [0, Math.round(max / 2), max]) { const t = s('text', { x: 0, y: y(v) + 4 }); t.textContent = v; g.append(s('line', { x1: L, x2: W, y1: y(v), y2: y(v) }), t); }
  dias.forEach((f, i) => {
    const x = mapa.get(f) ?? { sesiones: 0, vistas: 0 }, z = s('g');
    z.append(s('rect', { class: 'z', x: L + i * paso, y: 0, width: paso, height: H - B }), s('rect', { class: 'v', x: L + i * paso + paso * .15, y: y(x.sesiones), width: paso * .7, height: y(0) - y(x.sesiones), rx: Math.min(3, paso * .2) }));
    z.addEventListener('pointerenter', () => { $('lectura').textContent = `${corta(f)}: ${x.sesiones} visitas, ${x.vistas} páginas vistas`; }); g.append(z);
    if (i % Math.ceil(dias.length / 6) === 0) { const t = s('text', { x: L + i * paso, y: H - 4 }); t.textContent = corta(f).replace(/ (de )?\d{4}$/, ''); g.append(t); }
  });
  return g;
}
const barras = (l, vacio) => { const m = Math.max(1, ...l.map((x) => x[1])); return l.length ? h('ul', { class: 'barras' }, l.map(([t, n]) => h('li', {}, h('span', { title: t }, t), h('b', {}, n.toLocaleString('es-EC')), h('i', { style: `--p:${(n / m) * 100}%` })))) : h('p', { class: 'vacio' }, vacio); };
async function verResumen(dias = 30) {
  const d = await api('GET', `admin/resumen?dias=${dias}`); pendientes(d.pendientes);
  const ses = d.serie.reduce((a, x) => a + x.sesiones, 0), nuevas = Object.values(d.estados).reduce((a, x) => a + x, 0), dif = d.sesionesPrevias ? Math.round((ses / d.sesionesPrevias - 1) * 100) : null;
  const kpi = (t, v, n) => h('div', {}, h('dt', {}, t), h('dd', {}, v), h('small', {}, n));
  return [
    h('div', { class: 'cab' }, h('h1', {}, 'Resumen'), h('select', { 'aria-label': 'Periodo', style: 'width:auto', onchange: (e) => pintar(() => verResumen(e.target.value)) }, [[7, 'Últimos 7 días'], [30, 'Últimos 30 días'], [90, 'Últimos 90 días'], [365, 'Último año']].map(([v, t]) => h('option', { value: v, selected: Number(dias) === v }, t)))),
    h('dl', { class: 'kpis', style: 'margin-top:0' },
      kpi('Visitas al sitio', ses.toLocaleString('es-EC'), dif == null ? 'Sin periodo anterior' : `${dif >= 0 ? '+' : ''}${dif} % vs. periodo anterior`),
      kpi('Reservas nuevas', nuevas, `${d.pendientes.reservas} por confirmar`),
      kpi('Clics a WhatsApp', d.eventos.whatsapp ?? 0, ses ? `${((d.eventos.whatsapp ?? 0) / ses * 100).toFixed(1)} por cada 100 visitas` : 'Sin visitas aún'),
      kpi('Personas recibidas', d.visitas.personas, `${grupo(d.visitas.personas - d.visitas.ninos, d.visitas.ninos)}`),
      kpi('Por recibir', dinero(d.ingresos.por_recibir), `${dinero(d.ingresos.realizado)} realizado en el periodo`)),
    h('section', { class: 'caja' }, h('h2', {}, 'Visitas al sitio por día'), grafico(d), h('p', { id: 'lectura', style: 'margin:.4rem 0 0' }, 'Pasa el cursor sobre un día para ver el detalle.')),
    h('section', { class: 'caja' }, h('h2', {}, 'Próximas reservas'), tabla(['Fecha', 'Cliente', 'Experiencia', 'Personas', 'Estado'], d.proximas.map((r) => h('tr', {}, h('td', { class: 'nowrap' }, corta(r.fecha)), h('td', {}, h('a', { href: '#', onclick: (e) => { e.preventDefault(); detalle(r); } }, r.nombre)), h('td', {}, nomExp(r.experiencia)), celda(r.adultos, r.ninos), h('td', {}, estado(r.estado)))), 'No hay reservas próximas.')),
    h('div', { class: 'par' },
      h('section', { class: 'caja' }, h('h2', {}, 'De dónde llega el tráfico'), barras(d.fuentes.map((f) => [FUENTES[f.fuente], f.n]), 'Aún no hay visitas registradas.')),
      h('section', { class: 'caja' }, h('h2', {}, 'Páginas más vistas'), barras(d.paginas.map((p) => [p.ruta, p.vistas]), 'Aún no hay visitas registradas.')),
      h('section', { class: 'caja' }, h('h2', {}, 'De dónde vienen los visitantes'), barras(d.procedencias.map((p) => [p.procedencia, p.n]), 'Registra visitas para ver su procedencia.')),
      h('section', { class: 'caja' }, h('h2', {}, 'Acciones en el sitio'), barras([['Clics a WhatsApp', d.eventos.whatsapp ?? 0], ['Reservas enviadas', d.eventos.reserva ?? 0], ['Interacciones con TikTok', d.eventos.tiktok ?? 0]], ''))),
  ];
}

// ---------- reservas ----------
let filtro = { estado: '', desde: '', hasta: '', q: '' };
async function verReservas() {
  const { lista } = await api('GET', `admin/reservas?${new URLSearchParams(Object.entries(filtro).filter(([, v]) => v))}`);
  const cambia = (k) => (e) => { filtro[k] = e.target.value; ir(); };
  return [
    h('div', { class: 'cab' }, h('h1', {}, 'Reservas'), h('div', { class: 'filas' }, h('button', { class: 'b', onclick: () => csv('reservas', ['Código', 'Fecha', 'Estado', 'Experiencia', 'Nombre', 'Teléfono', 'Correo', 'Procedencia', 'Adultos', 'Niños', 'Edades', 'Total', 'Origen', 'Mensaje', 'Nota'], lista.map((r) => [r.codigo, r.fecha, ESTADOS[r.estado], nomExp(r.experiencia), r.nombre, r.telefono, r.correo, r.procedencia, r.adultos, r.ninos, r.edades, r.total, r.origen, r.mensaje, r.nota_interna])) }, 'Descargar CSV'), h('button', { class: 'b principal', onclick: nuevaReserva }, 'Nueva reserva'))),
    h('div', { class: 'filtros' }, h('div', {}, h('label', { for: 'q' }, 'Buscar'), h('input', { id: 'q', type: 'search', placeholder: 'Nombre, código o teléfono', value: filtro.q, onchange: cambia('q') })), h('div', {}, h('label', { for: 'fe' }, 'Estado'), h('select', { id: 'fe', onchange: cambia('estado') }, [['', 'Todos'], ...Object.entries(ESTADOS)].map(([v, t]) => h('option', { value: v, selected: v === filtro.estado }, t)))), h('div', {}, h('label', { for: 'fd' }, 'Desde'), h('input', { id: 'fd', type: 'date', value: filtro.desde, onchange: cambia('desde') })), h('div', {}, h('label', { for: 'fh' }, 'Hasta'), h('input', { id: 'fh', type: 'date', value: filtro.hasta, onchange: cambia('hasta') }))),
    h('section', { class: 'caja' }, tabla(['Fecha', 'Cliente', 'Experiencia', 'Personas', 'Total', 'Estado', ''], lista.map((r) => h('tr', {},
      h('td', { class: 'nowrap' }, corta(r.fecha)), h('td', {}, r.nombre, h('small', {}, `${r.codigo}, ${r.telefono}`)), h('td', {}, nomExp(r.experiencia)), celda(r.adultos, r.ninos), h('td', {}, dinero(r.total)), h('td', {}, estado(r.estado)),
      h('td', { class: 'n' }, h('div', { class: 'filas', style: 'justify-content:flex-end' }, r.estado === 'pendiente' && h('button', { class: 'b principal', onclick: hacer(() => cambiar(r, { estado: 'confirmada' }), 'Reserva confirmada') }, 'Confirmar'), h('button', { class: 'b', onclick: () => detalle(r) }, 'Abrir'))))), 'No hay reservas con estos filtros.')),
  ];
}
async function cambiar(r, d) { await api('PATCH', `admin/reservas/${r.id}`, d); cerrar(); await ir(); }
function detalle(r) {
  const texto = { pendiente: `Hola ${r.nombre}, somos BioShuar. Recibimos tu solicitud ${r.codigo} para ${nomExp(r.experiencia)} el ${corta(r.fecha)}.`, confirmada: `Hola ${r.nombre}, tu visita a BioShuar está confirmada: ${nomExp(r.experiencia)}, ${corta(r.fecha)}, ${grupo(r.adultos, r.ninos)}. Código ${r.codigo}.` }[r.estado] ?? `Hola ${r.nombre}, somos BioShuar.`;
  const par = (t, v) => (v ? [h('dt', {}, t), h('dd', {}, v)] : []);
  abrir(`${r.codigo}`, h('dl', {}, par('Cliente', r.nombre), par('Teléfono', r.telefono), par('Correo', r.correo), par('Procedencia', r.procedencia), par('Experiencia', nomExp(r.experiencia)), par('Personas', grupo(r.adultos, r.ninos)), par('Edades de los niños', r.edades), par('Total', dinero(r.total)), par('Mensaje', r.mensaje)),
    h('div', { class: 'filas', style: 'margin-bottom:1.3rem' }, h('a', { class: 'b', href: `https://wa.me/${waCliente(r.telefono)}?text=${encodeURIComponent(texto)}`, target: '_blank', rel: 'noopener' }, 'Escribir por WhatsApp'), ['pendiente', 'confirmada'].includes(r.estado) && r.fecha <= hoy() && h('button', { class: 'b principal', onclick: hacer(async () => { await api('POST', 'admin/visitas', { reserva_id: r.id }); cerrar(); await ir(); }, 'Llegada registrada') }, 'Registrar llegada')),
    formulario([h('div', { class: 'rejilla' }, selector('estado', 'Estado', Object.entries(ESTADOS), r.estado), campo('fecha', 'Fecha', 'date', { value: r.fecha })), campo('nota_interna', 'Nota interna', 'textarea', { value: r.nota_interna, maxlength: 1000 }), h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'forzar' }), 'Permitir aunque el día esté lleno o bloqueado')], 'Guardar cambios', async (d) => { await cambiar(r, d); aviso('Reserva actualizada'); }));
}
function nuevaReserva() {
  abrir('Nueva reserva', formulario([selector('experiencia', 'Experiencia', OPS_EXP), h('div', { class: 'rejilla' }, campo('fecha', 'Fecha', 'date', { value: hoy() }), campo('telefono', 'Teléfono', 'tel'), campo('nombre', 'Nombre'), campo('procedencia', 'Procedencia'), campo('adultos', 'Adultos', 'number', { min: 1, value: 1 }), campo('ninos', 'Niños', 'number', { min: 0, value: 0 }), campo('edades', 'Edades de los niños', 'text', { placeholder: '4, 7' })), campo('mensaje', 'Detalles', 'textarea', { maxlength: 1000 }), h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'forzar' }), 'Permitir aunque el día esté lleno o bloqueado')], 'Crear reserva', async (d) => { await api('POST', 'admin/reservas', d); cerrar(); await ir(); aviso('Reserva creada'); }));
}

// ---------- agenda ----------
const conAgenda = EXP.filter((e) => e.agenda);
async function verAgenda() {
  const { lista } = await api('GET', 'admin/agenda');
  return [
    h('div', { class: 'cab' }, h('div', {}, h('h1', {}, 'Agenda de campings'), h('p', { style: 'margin:.3rem 0 0;color:var(--suave)' }, 'El camping solo se puede reservar en las fechas que abras aquí. Se publican en el sitio al guardarlas.')), h('button', { class: 'b principal', onclick: () => fechaAgenda() }, 'Abrir una fecha')),
    h('section', { class: 'caja' }, tabla(['Fechas', 'Experiencia', 'Cupos', 'Precio', 'Estado', ''], lista.map((a) => h('tr', {},
      h('td', { class: 'nowrap' }, a.fin === a.inicio ? corta(a.inicio) : `${corta(a.inicio)} a ${corta(a.fin)}`, a.nota && h('small', {}, a.nota)), h('td', {}, nomExp(a.experiencia)),
      h('td', {}, `${a.ocupados} de ${a.cupo}`, h('i', { class: 'medidor', style: `--p:${Math.min(100, a.ocupados / a.cupo * 100)}%` })), h('td', {}, dinero(a.precio ?? EXP.find((e) => e.id === a.experiencia)?.precio)),
      h('td', {}, a.inicio < hoy() ? h('span', { class: 'estado' }, 'Pasada') : h('span', { class: `estado ${a.abierta ? 'publicada' : 'cancelada'}` }, a.abierta ? 'Abierta' : 'Cerrada')),
      h('td', { class: 'n' }, h('div', { class: 'filas', style: 'justify-content:flex-end' }, h('button', { class: 'b', onclick: () => { filtro = { estado: '', desde: a.inicio, hasta: a.inicio, q: '' }; location.hash = 'reservas'; } }, 'Ver reservas'), h('button', { class: 'b', onclick: () => fechaAgenda(a) }, 'Editar'))))), 'Todavía no hay fechas. Abre la primera y aparecerá en la página del camping.')),
  ];
}
function fechaAgenda(a) {
  const f = formulario([!a && conAgenda.length > 1 ? selector('experiencia', 'Experiencia', conAgenda.map((e) => [e.id, e.nombre])) : null,
    h('div', { class: 'rejilla' }, campo('inicio', 'Empieza', 'date', { value: a?.inicio ?? '', min: a ? null : hoy(), onchange: (e) => { const x = e.target.form.fin; if (e.target.value && x.value <= e.target.value) x.value = new Date(Date.parse(`${e.target.value}T00:00:00Z`) + 864e5).toISOString().slice(0, 10); } }), campo('fin', 'Termina', 'date', { value: a?.fin ?? '' }), campo('cupo', 'Cupos', 'number', { min: 1, value: a?.cupo ?? 20 }), campo('precio', 'Precio por persona', 'number', { min: 0, step: '0.01', value: a?.precio ?? '' }, `Vacío usa el precio normal: ${dinero(conAgenda[0]?.precio)}.`)),
    campo('nota', 'Nota pública', 'text', { value: a?.nota ?? '', maxlength: 200, placeholder: 'Por ejemplo: luna llena, feriado' }), h('label', { class: 'casilla' }, h('input', { type: 'checkbox', name: 'abierta', checked: a?.abierta ?? true }), 'Abierta a reservas en el sitio')].filter(Boolean),
  a ? 'Guardar cambios' : 'Abrir fecha', async (d) => { await api(a ? 'PATCH' : 'POST', a ? `admin/agenda/${a.id}` : 'admin/agenda', { experiencia: conAgenda[0]?.id, ...d }); cerrar(); await ir(); aviso(a ? 'Fecha actualizada' : 'Fecha abierta'); });
  abrir(a ? 'Editar fecha' : 'Abrir una fecha', f, ...(a && !a.ocupados ? [h('button', { class: 'b peligro', style: 'margin-top:1rem', onclick: () => confirmar(`Eliminar la fecha del ${corta(a.inicio)}`, 'Dejará de aparecer en el sitio.', async () => { await api('DELETE', `admin/agenda/${a.id}`); await ir(); }) }, 'Eliminar fecha')] : []));
}

// ---------- visitas ----------
async function verVisitas() {
  const { lista } = await api('GET', 'admin/visitas');
  return [
    h('div', { class: 'cab' }, h('h1', {}, 'Registro de visitas'), h('button', { class: 'b', onclick: () => csv('visitas', ['Fecha', 'Nombre', 'Procedencia', 'Adultos', 'Niños', 'Total', 'Experiencia', 'Cómo nos conoció', 'Reserva', 'Nota'], lista.map((v) => [v.fecha, v.nombre, v.procedencia, v.personas - v.ninos, v.ninos, v.personas, nomExp(v.experiencia), v.como_nos_conocio, v.codigo, v.nota])) }, 'Descargar CSV')),
    h('section', { class: 'caja' }, h('h2', {}, 'Registrar visitantes'), sinCerrar(() => formulario([h('div', { class: 'filtros' }, campo('fecha', 'Fecha', 'date', { value: hoy(), max: hoy() }), campo('nombre', 'Nombre o grupo'), campo('procedencia', 'Procedencia', 'text', { placeholder: 'Ciudad o país' }), campo('adultos', 'Adultos', 'number', { min: 0, value: 1 }), campo('ninos', 'Niños', 'number', { min: 0, value: 0 }), selector('experiencia', 'Experiencia', [['', 'Sin especificar'], ...OPS_EXP]), selector('como_nos_conocio', '¿Cómo nos conoció?', ['', 'TikTok', 'Instagram', 'Facebook', 'Google', 'Sitio web', 'Recomendación', 'Agencia', 'Otro'].map((x) => [x, x || 'Sin especificar'])), campo('nota', 'Nota'))], 'Registrar visita', async (d) => { await api('POST', 'admin/visitas', d); await ir(); aviso('Visita registrada'); }))),
    h('section', { class: 'caja' }, h('h2', {}, `Últimos 90 días: ${grupo(lista.reduce((a, v) => a + v.personas - v.ninos, 0), lista.reduce((a, v) => a + v.ninos, 0))}`), tabla(['Fecha', 'Nombre', 'Procedencia', 'Personas', 'Experiencia', 'Nos conoció por', ''], lista.map((v) => h('tr', {}, h('td', { class: 'nowrap' }, corta(v.fecha)), h('td', {}, v.nombre, (v.codigo || v.nota) && h('small', {}, [v.codigo, v.nota].filter(Boolean).join(', '))), h('td', {}, v.procedencia), celda(v.personas - v.ninos, v.ninos), h('td', {}, nomExp(v.experiencia)), h('td', {}, v.como_nos_conocio), h('td', { class: 'n' }, h('button', { class: 'b peligro', onclick: () => confirmar(`Eliminar el registro de ${v.nombre}`, 'Esta acción no se puede deshacer.', async () => { await api('DELETE', `admin/visitas/${v.id}`); await ir(); }) }, 'Eliminar')))), 'Todavía no hay visitas registradas.')),
  ];
}
const sinCerrar = (fn) => { dlg.dataset.modo = 'no'; const r = fn(); delete dlg.dataset.modo; return r; };
const confirmar = (t, d, fn) => abrir(t, h('p', {}, d), h('div', { class: 'filas' }, h('button', { class: 'b peligro', onclick: hacer(async () => { await fn(); cerrar(); }, 'Hecho') }, 'Eliminar'), h('button', { class: 'b', onclick: cerrar }, 'Cancelar')));

// ---------- reseñas ----------
async function verResenas() {
  const { lista } = await api('GET', 'admin/resenas');
  const poner = (r, e, m) => h('button', { class: `b ${e === 'publicada' ? 'principal' : ''}`, onclick: hacer(async () => { await api('PATCH', `admin/resenas/${r.id}`, { estado: e }); await ir(); }, m) }, e === 'publicada' ? 'Publicar' : 'Ocultar');
  return [h('div', { class: 'cab' }, h('h1', {}, 'Reseñas')), h('section', { class: 'caja' }, lista.length ? lista.map((r) => h('article', { class: 'resena' },
    h('div', { class: 'filas' }, h('span', { class: 'estrellas', role: 'img', 'aria-label': `${r.puntuacion} de 5` }, '★'.repeat(r.puntuacion) + '☆'.repeat(5 - r.puntuacion)), estado(r.estado)),
    h('p', {}, r.texto), h('p', { style: 'color:var(--suave)' }, [r.nombre, r.procedencia, r.experiencia && nomExp(r.experiencia), corta(r.fecha)].filter(Boolean).join(', ')), r.respuesta && h('p', {}, h('b', {}, 'Respuesta: '), r.respuesta),
    h('div', { class: 'filas' }, r.estado !== 'publicada' && poner(r, 'publicada', 'Reseña publicada'), r.estado !== 'oculta' && poner(r, 'oculta', 'Reseña oculta'), h('button', { class: 'b', onclick: () => abrir('Responder reseña', formulario([campo('respuesta', 'Respuesta pública', 'textarea', { value: r.respuesta, maxlength: 1000 })], 'Guardar respuesta', async (d) => { await api('PATCH', `admin/resenas/${r.id}`, d); cerrar(); await ir(); aviso('Respuesta guardada'); })) }, 'Responder')))) : h('p', { class: 'vacio' }, 'Cuando alguien deje una reseña en el sitio, aparecerá aquí para que la revises.'))];
}

// ---------- ajustes ----------
async function verAjustes() {
  const dueno = yo.rol === 'propietario';
  const [a, u, log] = await Promise.all([api('GET', 'admin/ajustes'), dueno ? api('GET', 'admin/usuarios') : null, dueno ? api('GET', 'admin/auditoria') : null]);
  return [h('div', { class: 'cab' }, h('h1', {}, 'Ajustes')), h('div', { class: 'par' }, ...sinCerrar(() => [
    h('section', { class: 'caja' }, h('h2', {}, 'Reservas y enlaces'), formulario([campo('capacidad', 'Cupo diario (personas)', 'number', { min: 1, value: a.capacidad }), campo('horas', 'Horas mínimas de anticipación', 'number', { min: 0, value: a.horas }), campo('tripadvisor', 'Enlace de Tripadvisor', 'url', { value: a.tripadvisor }, 'Aparece en la página de reseñas.'), campo('google', 'Enlace de reseñas de Google', 'url', { value: a.google })], 'Guardar ajustes', async (d) => { await api('PUT', 'admin/ajustes', d); aviso('Ajustes guardados'); })),
    h('section', { class: 'caja' }, h('h2', {}, 'Días sin visitas'), formulario([h('div', { class: 'rejilla' }, campo('fecha', 'Fecha', 'date', { min: hoy() }), campo('motivo', 'Motivo'))], 'Bloquear día', async (d) => { await api('POST', 'admin/bloqueos', d); await ir(); aviso('Día bloqueado'); }), h('div', { style: 'margin-top:1rem' }, tabla(['Fecha', 'Motivo', ''], a.bloqueadas.map((b) => h('tr', {}, h('td', { class: 'nowrap' }, corta(b.fecha)), h('td', {}, b.motivo), h('td', { class: 'n' }, h('button', { class: 'b', onclick: hacer(async () => { await api('DELETE', `admin/bloqueos/${b.fecha}`); await ir(); }, 'Día liberado') }, 'Liberar')))), 'No hay días bloqueados.'))),
    h('section', { class: 'caja' }, h('h2', {}, 'Cambiar mi clave'), formulario([campo('actual', 'Clave actual', 'password', { autocomplete: 'current-password' }), campo('nueva', 'Clave nueva', 'password', { autocomplete: 'new-password' }, 'Mínimo 12 caracteres.')], 'Cambiar clave', async (d) => { await api('POST', 'admin/clave', d); await ir(); aviso('Clave cambiada'); })),
    dueno && h('section', { class: 'caja' }, h('h2', {}, 'Cuentas del equipo'), tabla(['Nombre', 'Rol', ''], u.lista.map((x) => h('tr', {}, h('td', {}, x.nombre, h('small', {}, x.correo)), h('td', {}, x.rol === 'propietario' ? 'Propietario' : 'Equipo'), h('td', { class: 'n' }, x.id !== yo.id && h('button', { class: 'b', onclick: hacer(async () => { await api('PATCH', `admin/usuarios/${x.id}`, { activo: !x.activo }); await ir(); }, 'Cuenta actualizada') }, x.activo ? 'Desactivar' : 'Activar')))), ''), h('button', { class: 'b principal', style: 'margin-top:1rem', onclick: () => abrir('Nueva cuenta', formulario([campo('nombre', 'Nombre'), campo('correo', 'Correo', 'email'), campo('clave', 'Clave inicial', 'password', { autocomplete: 'new-password' }, 'Mínimo 12 caracteres. La persona puede cambiarla después.'), selector('rol', 'Rol', [['equipo', 'Equipo: reservas, visitas y reseñas'], ['propietario', 'Propietario: también cuentas']])], 'Crear cuenta', async (d) => { await api('POST', 'admin/usuarios', d); cerrar(); await ir(); aviso('Cuenta creada'); })) }, 'Añadir cuenta')),
  ])), dueno && h('section', { class: 'caja' }, h('h2', {}, 'Actividad reciente'), tabla(['Cuándo', 'Quién', 'Qué'], log.lista.map((l) => h('tr', {}, h('td', { class: 'nowrap' }, new Date(l.momento).toLocaleString('es-EC', { dateStyle: 'medium', timeStyle: 'short' })), h('td', {}, l.usuario), h('td', {}, l.accion, l.detalle && h('small', {}, l.detalle)))), 'Sin actividad.'))];
}

// ---------- navegación ----------
const VISTAS = { resumen: verResumen, reservas: verReservas, agenda: verAgenda, visitas: verVisitas, resenas: verResenas, ajustes: verAjustes };
async function pintar(fn) {
  const t = ++turno;
  try { const n = await fn(); if (t === turno) vista.replaceChildren(...n.filter(Boolean)); }
  catch (x) { if (t === turno) vista.replaceChildren(h('p', { class: 'fallo' }, x.message), h('button', { class: 'b', onclick: ir }, 'Reintentar')); }
}
function ir() {
  const v = VISTAS[location.hash.slice(1)] ? location.hash.slice(1) : 'resumen';
  document.querySelectorAll('#nav a').forEach((a) => (a.getAttribute('href') === `#${v}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (v !== 'resumen') api('GET', 'admin/pendientes').then(pendientes).catch(() => {});
  return pintar(() => VISTAS[v]());
}
addEventListener('hashchange', () => { ir().then(() => { vista.focus(); scrollTo(0, 0); }); });
$('salir').addEventListener('click', async () => { try { await api('POST', 'logout', {}); location.replace('/login/'); } catch (x) { aviso(x.message); } });
api('GET', 'sesion').then(async (d) => {
  if (!d.usuario) return location.replace('/login/');
  yo = d.usuario; $('quien').textContent = yo.nombre; await ir();
}).catch((x) => vista.replaceChildren(h('p', { class: 'fallo' }, x.message)));
