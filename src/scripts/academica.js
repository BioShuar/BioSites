import { medir } from './base.js';
import { edades, grupo, iniciarPersonas, numero } from './personas.js';
const form = document.getElementById('form-academica'), general = document.getElementById('a-general');
const mostrar = (c, t) => { const p = form.querySelector(`[data-error="${c}"]`); if (!p) { general.textContent = t; general.hidden = false; return; } p.textContent = t; p.hidden = false; form[c].setAttribute('aria-invalid', 'true'); };
const limpiar = (c) => { const p = form.querySelector(`[data-error="${c}"]`); if (p) { p.hidden = true; form[c].removeAttribute('aria-invalid'); } };
iniciarPersonas(form);
form.fecha.min = new Date(Date.now() - 5 * 3600e3 + 2 * 864e5).toISOString().slice(0, 10);
form.addEventListener('input', (e) => limpiar(e.target.name));
form.addEventListener('submit', async (e) => {
  e.preventDefault(); general.hidden = true;
  const v = Object.fromEntries(new FormData(form)), faltas = [];
  if (v.procedencia.trim().length < 3) faltas.push(['procedencia', 'Escribe el nombre de la institución.']);
  if (!(Number(v.adultos) >= 1 && Number(v.adultos) <= 200)) faltas.push(['adultos', 'Debe venir al menos una persona adulta.']);
  if (!v.fecha) faltas.push(['fecha', 'Elige una fecha tentativa. Luego la podemos cambiar.']);
  if (v.nombre.trim().length < 2) faltas.push(['nombre', 'Escribe tu nombre.']);
  if (v.telefono.replace(/\D/g, '').length < 7) faltas.push(['telefono', 'Escribe un número de WhatsApp válido.']);
  if (!form.acepta.checked) faltas.push(['acepta', 'Marca la casilla para poder responderte.']);
  faltas.forEach(([c, t]) => mostrar(c, t));
  if (faltas.length) return form[faltas[0][0]].focus();
  const b = form.querySelector('[type=submit]'), personas = grupo(form); b.disabled = true; b.textContent = 'Enviando…';
  const mensaje = [`Nivel: ${v.nivel}`, v.materia && `Materia: ${v.materia}`, v.objetivo && `Objetivo: ${v.objetivo}`].filter(Boolean).join('\n');
  try {
    const r = await fetch('/api/reservas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ experiencia: 'academica', procedencia: v.procedencia, adultos: numero(form, 'adultos'), ninos: numero(form, 'ninos'), edades: edades(form), fecha: v.fecha, nombre: v.nombre, telefono: v.telefono, mensaje, sitio_web: v.sitio_web, acepta: true }) });
    const j = await r.json();
    if (!r.ok) return mostrar(j.campo, j.error);
    medir({ evento: 'reserva' });
    const t = document.createElement('h3'), p = document.createElement('p'), a = document.createElement('a');
    t.textContent = `Recibimos tu solicitud ${j.codigo}`; t.tabIndex = -1; p.className = 'entrada'; p.style.margin = '1rem 0 1.5rem'; p.textContent = 'La revisamos y te escribimos por WhatsApp con una propuesta.';
    a.className = 'boton'; a.dataset.evento = 'whatsapp'; a.textContent = 'Escribirnos ahora'; a.href = `https://wa.me/593993881872?text=${encodeURIComponent(`Hola BioShuar, envié la solicitud académica ${j.codigo} de ${v.procedencia}, para ${personas}.`)}`;
    form.replaceChildren(t, p, a); t.focus();
  } catch { mostrar('', 'No pudimos enviar la solicitud. Tus datos siguen aquí: inténtalo de nuevo en un momento.'); } finally { b.disabled = false; b.textContent = 'Pedir propuesta'; }
});
