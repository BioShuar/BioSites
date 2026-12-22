import { medir } from './base.js';
import { edades, grupo, iniciarPersonas, numero } from './personas.js';
import { cupos, pedirAgenda, rango } from './agenda.js';
const $ = (id) => document.getElementById(id);
const form = $('form-reserva');
const WA = '593993881872';
const hoy = new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 10);
const params = new URLSearchParams(location.search);
let mes = hoy.slice(0, 7), fecha = '', info = null, pedido = 0;
const cache = new Map();
let agenda = null; // fechas de camping; null mientras cargan

const pedida = [...form.experiencia].find((r) => r.value === params.get('experiencia'));
if (pedida) pedida.checked = true;

const larga = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-EC', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const exp = () => { const r = [...form.experiencia].find((x) => x.checked); return { ...r.dataset, value: r.value }; };
const num = (n) => numero(form, n);
const personas = () => num('adultos') + num('ninos');
const deAgenda = () => Boolean(exp().agenda);
const salida = () => (deAgenda() ? agenda?.find((a) => a.experiencia === exp().value && a.inicio === fecha) : null);
const cuando = () => (salida() ? rango(salida()) : larga(fecha));
const total = () => (salida() ? personas() * salida().precio : num('adultos') * Number(exp().precio) + num('ninos') * Number(exp().ninos));
const libres = (f) => (info ? info.capacidad - (info.ocupados[f] ?? 0) : null);

function resumen() {
  $('r-exp').textContent = exp().nombre;
  $('r-fecha').textContent = fecha ? cuando() : 'Elige un día';
  const s = salida(), fila = (n, p) => (n ? `${n} × $${p}` : '0');
  $('r-adu').textContent = fila(num('adultos'), s?.precio ?? exp().precio);
  $('r-nin').textContent = fila(num('ninos'), s?.precio ?? exp().ninos);
  $('r-total').textContent = `$${total()}`;
}
function pintarAgenda() {
  const l = (agenda ?? []).filter((a) => a.experiencia === exp().value);
  const zona = $('zona-agenda');
  if (!agenda) zona.textContent = 'Buscando fechas…';
  else if (!l.length) zona.replaceChildren($('sin-fechas').content.cloneNode(true));
  else zona.replaceChildren(...l.map((a) => {
    const b = document.createElement('button'), t = document.createElement('b'), n = document.createElement('span');
    b.type = 'button'; b.className = 'opcion fecha-agenda'; b.disabled = a.libres < Math.max(1, personas()); b.setAttribute('aria-pressed', String(a.inicio === fecha));
    t.textContent = rango(a); n.textContent = [`$${a.precio} por persona`, cupos(a.libres), a.nota].filter(Boolean).join('. '); b.append(t, n);
    b.addEventListener('click', () => { fecha = a.inicio; error('fecha'); pintar(); zona.querySelector('[aria-pressed=true]')?.focus(); });
    return b;
  }));
  $('cupos').textContent = salida() && salida().libres < personas() ? 'Esa fecha no tiene cupo para tu grupo.' : '';
  resumen();
}
function pintar() {
  $('zona-agenda').hidden = !deAgenda(); $('zona-calendario').hidden = deAgenda();
  if (deAgenda()) return pintarAgenda();
  const [a, m] = mes.split('-').map(Number);
  $('mes').textContent = new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString('es-EC', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  $('mes-antes').disabled = mes <= hoy.slice(0, 7);
  $('mes-despues').disabled = mes >= `${Number(hoy.slice(0, 4)) + 1}${hoy.slice(4, 7)}`;
  const caja = $('dias');
  caja.replaceChildren(...['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => Object.assign(document.createElement('span'), { textContent: d, ariaHidden: 'true' })));
  const hueco = (new Date(Date.UTC(a, m - 1, 1)).getUTCDay() + 6) % 7;
  for (let i = 0; i < hueco; i++) caja.append(document.createElement('i'));
  const fin = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const desde = info?.desde ?? hoy;
  for (let d = 1; d <= fin; d++) {
    const f = `${mes}-${String(d).padStart(2, '0')}`;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dia'; b.textContent = d;
    const cerrado = f < desde || info?.bloqueadas.includes(f);
    const lleno = !cerrado && info && libres(f) < Math.max(1, personas());
    b.disabled = cerrado || lleno;
    b.setAttribute('aria-pressed', String(f === fecha));
    b.setAttribute('aria-label', `${larga(f)}${lleno ? ', sin cupo para tu grupo' : cerrado ? ', no disponible' : ''}`);
    b.addEventListener('click', () => { fecha = f; error('fecha'); pintar(); caja.querySelector('[aria-pressed=true]')?.focus(); });
    caja.append(b);
  }
  const l = fecha ? libres(fecha) : null;
  $('cupos').textContent = fecha && l != null ? (l >= personas() && l > 0 ? `${larga(fecha)}: quedan ${l} cupos.` : 'Esa fecha no tiene cupo para tu grupo. Elige otra.') : '';
  resumen();
}
async function cargar(forzar) {
  const n = ++pedido, m = mes;
  if (forzar) cache.delete(m);
  info = cache.get(m) ?? null; pintar();
  if (info) return;
  try {
    const r = await fetch(`/api/disponibilidad?mes=${m}`);
    if (!r.ok) throw new Error();
    const d = await r.json(); cache.set(m, d);
    if (n === pedido) { info = d; pintar(); }
  } catch { /* sin cupos a la vista: el servidor valida al enviar */ }
}
const mover = (n) => { const [a, m] = mes.split('-').map(Number); mes = new Date(Date.UTC(a, m - 1 + n, 1)).toISOString().slice(0, 7); cargar(); };
$('mes-antes').addEventListener('click', () => mover(-1));
$('mes-despues').addEventListener('click', () => mover(1));
form.addEventListener('input', (e) => { if (e.target.name === 'experiencia') { fecha = ''; error('fecha'); } if (['adultos', 'ninos', 'experiencia'].includes(e.target.name)) pintar(); if (e.target.name) error(e.target.name); });
iniciarPersonas(form);

function error(campo, texto = '') {
  const p = form.querySelector(`[data-error="${campo}"]`);
  if (p) { p.textContent = texto; p.hidden = !texto; }
  const c = form[campo];
  if (c?.setAttribute) { if (texto) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid'); }
  return Boolean(p);
}
function general(texto, enlace) {
  const p = $('error-general'); p.replaceChildren(texto ?? ''); p.hidden = !texto;
  if (enlace) { const a = Object.assign(document.createElement('a'), { href: enlace, textContent: ' Enviar por WhatsApp' }); a.dataset.evento = 'whatsapp'; p.append(a); }
}
const enlaceWa = (t) => `https://wa.me/${WA}?text=${encodeURIComponent(t)}`;

form.addEventListener('submit', async (e) => {
  e.preventDefault(); general();
  const d = Object.fromEntries(new FormData(form));
  d.acepta = form.acepta.checked; d.fecha = fecha; d.edades = edades(form);
  const faltas = [];
  if (!fecha) faltas.push(['fecha', deAgenda() ? 'Elige una fecha de la agenda.' : 'Elige un día en el calendario.']);
  if (num('adultos') < 1) faltas.push(['adultos', 'Debe venir al menos una persona adulta.']);
  if (d.nombre.trim().length < 2) faltas.push(['nombre', 'Escribe tu nombre.']);
  if (d.telefono.replace(/\D/g, '').length < 7) faltas.push(['telefono', 'Escribe un número de WhatsApp válido.']);
  if (!d.acepta) faltas.push(['acepta', 'Marca la casilla para poder gestionar tu visita.']);
  faltas.forEach(([c, t]) => error(c, t));
  if (faltas.length) { const c = faltas[0][0]; (c === 'fecha' ? (deAgenda() ? $('zona-agenda').querySelector('button:not(:disabled), a') ?? form.adultos : $('dias').querySelector('button:not(:disabled)') ?? $('mes-despues')) : form[c]).focus(); return; }
  const b = form.querySelector('[type=submit]'); b.disabled = true; b.textContent = 'Enviando…';
  try {
    const r = await fetch('/api/reservas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return listo(j);
    if (r.status >= 500) throw new Error();
    if (j.campo && error(j.campo, j.error)) { form.querySelector(`[data-error="${j.campo}"]`).scrollIntoView({ block: 'center' }); if (r.status === 409) { cargar(true); cargarAgenda(); } }
    else general(j.error ?? 'No pudimos enviar la solicitud.');
  } catch {
    general('No pudimos enviar la solicitud. Tus datos siguen aquí.', enlaceWa(`Hola BioShuar, quiero reservar ${exp().nombre} para el ${cuando()}. Somos ${grupo(form)}. Mi nombre es ${d.nombre}.`));
  } finally { b.disabled = false; b.textContent = 'Solicitar reserva'; }
});
function listo(j) {
  medir({ evento: 'reserva' });
  $('l-codigo').textContent = j.codigo;
  $('l-detalle').textContent = `${exp().nombre}, ${cuando()}, ${grupo(form)}. Total estimado: $${j.total ?? total()}.`;
  $('l-wa').href = enlaceWa(`Hola BioShuar, acabo de solicitar la reserva ${j.codigo}: ${$('l-detalle').textContent}`);
  $('zona-reserva').hidden = true; $('listo').hidden = false; $('listo').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: 'instant' });
}
async function cargarAgenda() {
  try { agenda = await pedirAgenda(); } catch { agenda ??= []; }
  const f = params.get('fecha');
  if (deAgenda() && !fecha && agenda.some((a) => a.inicio === f && a.libres >= personas())) fecha = f;
  if (deAgenda()) pintar();
}
cargar(); cargarAgenda();
