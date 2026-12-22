import { error, t, zona } from './idioma.js';
const $ = (id) => document.getElementById(id);
const nombres = JSON.parse($('nombres').textContent);
const el = (n, p = {}, ...h) => { const e = Object.assign(document.createElement(n), p); e.append(...h); return e; };
const estrellas = (n) => { const s = el('span', { className: 'estrellas', textContent: '★'.repeat(n) + '☆'.repeat(5 - n) }); s.setAttribute('role', 'img'); s.setAttribute('aria-label', t(`${n} de 5`, `${n} out of 5`)); return s; };
const larga = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString(zona, { month: 'long', year: 'numeric' });

fetch('/api/resenas').then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
  if (d.total) { $('m-num').textContent = d.media.toLocaleString(zona, { minimumFractionDigits: 1 }); $('m-txt').textContent = t(`de 5, según ${d.total} ${d.total === 1 ? 'reseña enviada' : 'reseñas enviadas'} en este sitio.`, `out of 5, based on ${d.total} ${d.total === 1 ? 'review' : 'reviews'} sent on this site.`); $('media').hidden = false; }
  const ext = [['Tripadvisor', d.tripadvisor], ['Google', d.google]].filter(([, u]) => u);
  if (ext.length) { $('externos').append(t('También puedes opinar en ', 'You can also leave a review on '), ...ext.flatMap(([n, u], i) => [i ? t(' o en ', ' or ') : '', el('a', { href: u, textContent: n, rel: 'noopener' })]), '.'); $('externos').hidden = false; }
  $('lista').replaceChildren(...(d.lista.length ? d.lista.map((r) => {
    const a = el('article', { className: 'resena' }, estrellas(r.puntuacion), el('p', { textContent: r.texto }), el('footer', { textContent: [r.nombre, r.procedencia, nombres[r.experiencia], larga(r.fecha)].filter(Boolean).join(', ') }));
    if (r.respuesta) a.append(el('blockquote', {}, el('strong', { textContent: t('BioShuar responde: ', 'BioShuar replies: ') }), r.respuesta));
    return a;
  }) : [$('sin-resenas').content.cloneNode(true)]));
}).catch(() => $('lista').replaceChildren(el('p', { className: 'entrada', textContent: t('No pudimos cargar las reseñas. Recarga la página en un momento.', 'We could not load the reviews. Reload the page in a moment.') })));

fetch('/api/tripadvisor').then((r) => r.json()).then((v) => {
  if (!v.activo) return;
  $('tripadvisor').append(el('img', { src: v.imagen, alt: t(`Tripadvisor: ${v.puntuacion} de 5`, `Tripadvisor: ${v.puntuacion} out of 5`), width: 160 }), el('a', { href: v.enlace, rel: 'noopener', textContent: t(`${v.opiniones} opiniones en Tripadvisor`, `${v.opiniones} reviews on Tripadvisor`) }));
  $('tripadvisor').hidden = false;
}).catch(() => {});

const form = $('form-resena');
form.addEventListener('input', (e) => { const p = form.querySelector(`[data-error="${e.target.name}"]`); if (p) p.hidden = true; });
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  form.querySelectorAll('.error').forEach((p) => { p.hidden = true; });
  const falla = (c, x) => { const p = form.querySelector(`[data-error="${c}"]`); if (p) { p.textContent = x; p.hidden = false; p.scrollIntoView({ block: 'center' }); } else $('r-estado').textContent = x; };
  const d = Object.fromEntries(new FormData(form));
  d.acepta = form.acepta.checked;
  if (!d.puntuacion) return falla('puntuacion', t('Elige de una a cinco estrellas.', 'Choose from one to five stars.'));
  const b = form.querySelector('button'); b.disabled = true;
  try {
    const r = await fetch('/api/resenas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) });
    const j = await r.json();
    if (!r.ok) return falla(j.campo, error(j.error));
    form.replaceChildren(el('p', { className: 'entrada', textContent: t('Gracias por contarlo. Revisamos cada reseña antes de publicarla.', 'Thank you for telling us. We check every review before publishing it.') }));
  } catch { $('r-estado').textContent = t('No pudimos enviar tu reseña. Inténtalo de nuevo.', 'We could not send your review. Please try again.'); } finally { b.disabled = false; }
});
