import { medir } from './base.js';
import { edades, grupo, iniciarPersonas, numero } from './personas.js';
import { cupos, pedirAgenda, rango } from './agenda.js';
import { error as traducido, ingles, t, zona } from './idioma.js';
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

const larga = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString(zona, { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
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
  $('r-fecha').textContent = fecha ? cuando() : t('Elige un día', 'Choose a day');
  const s = salida(), fila = (n, p) => (n ? `${n} × $${p}` : '0');
  $('r-adu').textContent = fila(num('adultos'), s?.precio ?? exp().precio);
  $('r-nin').textContent = fila(num('ninos'), s?.precio ?? exp().ninos);
  $('r-total').textContent = `$${total()}`;
}
function pintarAgenda() {
  const l = (agenda ?? []).filter((a) => a.experiencia === exp().value);
  const zona = $('zona-agenda');
  if (!agenda) zona.textContent = t('Buscando fechas…', 'Looking for dates…');
  else if (!l.length) zona.replaceChildren($('sin-fechas').content.cloneNode(true));
  else zona.replaceChildren(...l.map((a) => {
    const b = document.createElement('button'), titulo = document.createElement('b'), n = document.createElement('span');
    b.type = 'button'; b.className = 'opcion fecha-agenda'; b.disabled = a.libres < Math.max(1, personas()); b.setAttribute('aria-pressed', String(a.inicio === fecha));
    titulo.textContent = rango(a); n.textContent = [t(`$${a.precio} por persona`, `$${a.precio} per person`), cupos(a.libres), a.nota].filter(Boolean).join('. '); b.append(titulo, n);
    b.addEventListener('click', () => { fecha = a.inicio; error('fecha'); pintar(); zona.querySelector('[aria-pressed=true]')?.focus(); });
    return b;
  }));
  $('cupos').textContent = salida() && salida().libres < personas() ? t('Esa fecha no tiene cupo para tu grupo.', 'There is not enough space for your group on that date.') : '';
  resumen();
}
function pintar() {
  $('zona-agenda').hidden = !deAgenda(); $('zona-calendario').hidden = deAgenda();
  if (deAgenda()) return pintarAgenda();
  const [a, m] = mes.split('-').map(Number);
  $('mes').textContent = new Date(Date.UTC(a, m - 1, 1)).toLocaleDateString(zona, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  $('mes-antes').disabled = mes <= hoy.slice(0, 7);
  $('mes-despues').disabled = mes >= `${Number(hoy.slice(0, 4)) + 1}${hoy.slice(4, 7)}`;
  const caja = $('dias');
  caja.replaceChildren(...t(['L', 'M', 'X', 'J', 'V', 'S', 'D'], ['M', 'T', 'W', 'T', 'F', 'S', 'S']).map((d) => Object.assign(document.createElement('span'), { textContent: d, ariaHidden: 'true' })));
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
    b.setAttribute('aria-label', `${larga(f)}${lleno ? t(', sin cupo para tu grupo', ', not enough space for your group') : cerrado ? t(', no disponible', ', not available') : ''}`);
    b.addEventListener('click', () => { fecha = f; error('fecha'); pintar(); caja.querySelector('[aria-pressed=true]')?.focus(); });
    caja.append(b);
  }
  const l = fecha ? libres(fecha) : null;
  $('cupos').textContent = fecha && l != null ? (l >= personas() && l > 0 ? t(`${larga(fecha)}: quedan ${l} cupos.`, `${larga(fecha)}: ${l} places left.`) : t('Esa fecha no tiene cupo para tu grupo. Elige otra.', 'There is not enough space for your group on that date. Choose another one.')) : '';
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
if (ingles) form.mensaje.maxLength = 980;

function error(campo, texto = '') {
  const p = form.querySelector(`[data-error="${campo}"]`);
  if (p) { p.textContent = texto; p.hidden = !texto; }
  const c = form[campo];
  if (c?.setAttribute) { if (texto) c.setAttribute('aria-invalid', 'true'); else c.removeAttribute('aria-invalid'); }
  return Boolean(p);
}
function general(texto, enlace) {
  const p = $('error-general'); p.replaceChildren(texto ?? ''); p.hidden = !texto;
  if (enlace) { const a = Object.assign(document.createElement('a'), { href: enlace, textContent: t(' Enviar por WhatsApp', ' Send on WhatsApp') }); a.dataset.evento = 'whatsapp'; p.append(a); }
}
const enlaceWa = (x) => `https://wa.me/${WA}?text=${encodeURIComponent(x)}`;

form.addEventListener('submit', async (e) => {
  e.preventDefault(); general();
  const d = Object.fromEntries(new FormData(form));
  d.acepta = form.acepta.checked; d.fecha = fecha; d.edades = edades(form);
  if (ingles) d.mensaje = `Escribe en inglés. ${d.mensaje}`.trim(); // para que el equipo sepa en qué idioma responder
  const faltas = [];
  if (!fecha) faltas.push(['fecha', deAgenda() ? t('Elige una fecha de la agenda.', 'Choose one of the scheduled dates.') : t('Elige un día en el calendario.', 'Choose a day on the calendar.')]);
  if (num('adultos') < 1) faltas.push(['adultos', t('Debe venir al menos una persona adulta.', 'At least one adult must come.')]);
  if (d.nombre.trim().length < 2) faltas.push(['nombre', t('Escribe tu nombre.', 'Enter your name.')]);
  if (d.telefono.replace(/\D/g, '').length < 7) faltas.push(['telefono', t('Escribe un número de WhatsApp válido.', 'Enter a valid WhatsApp number, with country code.')]);
  if (!d.acepta) faltas.push(['acepta', t('Marca la casilla para poder gestionar tu visita.', 'Tick the box so we can manage your visit.')]);
  faltas.forEach(([c, x]) => error(c, x));
  if (faltas.length) { const c = faltas[0][0]; (c === 'fecha' ? (deAgenda() ? $('zona-agenda').querySelector('button:not(:disabled), a') ?? form.adultos : $('dias').querySelector('button:not(:disabled)') ?? $('mes-despues')) : form[c]).focus(); return; }
  const b = form.querySelector('[type=submit]'); b.disabled = true; b.textContent = t('Enviando…', 'Sending…');
  try {
    const r = await fetch('/api/reservas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return listo(j);
    if (r.status >= 500) throw new Error();
    if (j.campo && error(j.campo, traducido(j.error))) { form.querySelector(`[data-error="${j.campo}"]`).scrollIntoView({ block: 'center' }); if (r.status === 409) { cargar(true); cargarAgenda(); } }
    else general(traducido(j.error) ?? t('No pudimos enviar la solicitud.', 'We could not send the request.'));
  } catch {
    general(t('No pudimos enviar la solicitud. Tus datos siguen aquí.', 'We could not send the request. Your details are still here.'), enlaceWa(t(`Hola BioShuar, quiero reservar ${exp().nombre} para el ${cuando()}. Somos ${grupo(form)}. Mi nombre es ${d.nombre}.`, `Hello BioShuar, I would like to book the ${exp().nombre} for ${cuando()}. We are ${grupo(form)}. My name is ${d.nombre}.`)));
  } finally { b.disabled = false; b.textContent = t('Solicitar reserva', 'Request booking'); }
});
function listo(j) {
  medir({ evento: 'reserva' });
  $('l-codigo').textContent = j.codigo;
  $('l-detalle').textContent = `${exp().nombre}, ${cuando()}, ${grupo(form)}. ${t('Total estimado', 'Estimated total')}: $${j.total ?? total()}.`;
  $('l-wa').href = enlaceWa(`${t('Hola BioShuar, acabo de solicitar la reserva', 'Hello BioShuar, I just requested booking')} ${j.codigo}: ${$('l-detalle').textContent}`);
  $('zona-reserva').hidden = true; $('listo').hidden = false; $('listo').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: 'instant' });
}
async function cargarAgenda() {
  try { agenda = await pedirAgenda(); } catch { agenda ??= []; }
  const f = params.get('fecha');
  if (deAgenda() && !fecha && agenda.some((a) => a.inicio === f && a.libres >= personas())) fecha = f;
  if (deAgenda()) pintar();
}
cargar(); cargarAgenda();
