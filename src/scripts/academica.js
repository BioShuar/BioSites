import { medir } from './base.js';
import { edades, grupo, iniciarPersonas, numero } from './personas.js';
import { error, t } from './idioma.js';
const form = document.getElementById('form-academica'), general = document.getElementById('a-general');
const mostrar = (c, x) => { const p = form.querySelector(`[data-error="${c}"]`); if (!p) { general.textContent = x; general.hidden = false; return; } p.textContent = x; p.hidden = false; form[c].setAttribute('aria-invalid', 'true'); };
const limpiar = (c) => { const p = form.querySelector(`[data-error="${c}"]`); if (p) { p.hidden = true; form[c].removeAttribute('aria-invalid'); } };
iniciarPersonas(form);
form.fecha.min = new Date(Date.now() - 5 * 3600e3 + 2 * 864e5).toISOString().slice(0, 10);
form.addEventListener('input', (e) => limpiar(e.target.name));
form.addEventListener('submit', async (e) => {
  e.preventDefault(); general.hidden = true;
  const v = Object.fromEntries(new FormData(form)), faltas = [];
  if (v.procedencia.trim().length < 3) faltas.push(['procedencia', t('Escribe el nombre de la institución.', 'Enter the name of the institution.')]);
  if (!(Number(v.adultos) >= 1 && Number(v.adultos) <= 200)) faltas.push(['adultos', t('Debe venir al menos una persona adulta.', 'At least one adult must come.')]);
  if (!v.fecha) faltas.push(['fecha', t('Elige una fecha tentativa. Luego la podemos cambiar.', 'Choose a tentative date. We can change it later.')]);
  if (v.nombre.trim().length < 2) faltas.push(['nombre', t('Escribe tu nombre.', 'Enter your name.')]);
  if (v.telefono.replace(/\D/g, '').length < 7) faltas.push(['telefono', t('Escribe un número de WhatsApp válido.', 'Enter a valid WhatsApp number, with country code.')]);
  if (!form.acepta.checked) faltas.push(['acepta', t('Marca la casilla para poder responderte.', 'Tick the box so we can reply to you.')]);
  faltas.forEach(([c, x]) => mostrar(c, x));
  if (faltas.length) return form[faltas[0][0]].focus();
  const b = form.querySelector('[type=submit]'), personas = grupo(form); b.disabled = true; b.textContent = t('Enviando…', 'Sending…');
  const mensaje = [t('', 'Escribe en inglés.'), `Nivel: ${v.nivel}`, v.materia && `Materia: ${v.materia}`, v.objetivo && `Objetivo: ${v.objetivo}`].filter(Boolean).join('\n');
  try {
    const r = await fetch('/api/reservas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ experiencia: 'academica', procedencia: v.procedencia, adultos: numero(form, 'adultos'), ninos: numero(form, 'ninos'), edades: edades(form), fecha: v.fecha, nombre: v.nombre, telefono: v.telefono, mensaje, sitio_web: v.sitio_web, acepta: true }) });
    const j = await r.json();
    if (!r.ok) return mostrar(j.campo, error(j.error));
    medir({ evento: 'reserva' });
    const h = document.createElement('h3'), p = document.createElement('p'), a = document.createElement('a');
    h.textContent = t(`Recibimos tu solicitud ${j.codigo}`, `We received your request ${j.codigo}`); h.tabIndex = -1; p.className = 'entrada'; p.style.margin = '1rem 0 1.5rem'; p.textContent = t('La revisamos y te escribimos por WhatsApp con una propuesta.', 'We will review it and message you on WhatsApp with a proposal.');
    a.className = 'boton'; a.dataset.evento = 'whatsapp'; a.textContent = t('Escribirnos ahora', 'Message us now'); a.href = `https://wa.me/593993881872?text=${encodeURIComponent(t(`Hola BioShuar, envié la solicitud académica ${j.codigo} de ${v.procedencia}, para ${personas}.`, `Hello BioShuar, I sent the academic request ${j.codigo} from ${v.procedencia}, for ${personas}.`))}`;
    form.replaceChildren(h, p, a); h.focus();
  } catch { mostrar('', t('No pudimos enviar la solicitud. Tus datos siguen aquí: inténtalo de nuevo en un momento.', 'We could not send the request. Your details are still here: please try again in a moment.')); } finally { b.disabled = false; b.textContent = t('Pedir propuesta', 'Request proposal'); }
});
