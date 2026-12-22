const $ = (id) => document.getElementById(id);
const nombres = JSON.parse($('nombres').textContent);
const el = (t, p = {}, ...h) => { const e = Object.assign(document.createElement(t), p); e.append(...h); return e; };
const estrellas = (n) => { const s = el('span', { className: 'estrellas', textContent: '★'.repeat(n) + '☆'.repeat(5 - n) }); s.setAttribute('role', 'img'); s.setAttribute('aria-label', `${n} de 5`); return s; };
const larga = (f) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-EC', { month: 'long', year: 'numeric' });

fetch('/api/resenas').then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => {
  if (d.total) { $('m-num').textContent = d.media.toLocaleString('es-EC', { minimumFractionDigits: 1 }); $('m-txt').textContent = `de 5, según ${d.total} ${d.total === 1 ? 'reseña enviada' : 'reseñas enviadas'} en este sitio.`; $('media').hidden = false; }
  const ext = [['Tripadvisor', d.tripadvisor], ['Google', d.google]].filter(([, u]) => u);
  if (ext.length) { $('externos').append('También puedes opinar en ', ...ext.flatMap(([n, u], i) => [i ? ' o en ' : '', el('a', { href: u, textContent: n, rel: 'noopener' })]), '.'); $('externos').hidden = false; }
  $('lista').replaceChildren(...(d.lista.length ? d.lista.map((r) => {
    const a = el('article', { className: 'resena' }, estrellas(r.puntuacion), el('p', { textContent: r.texto }), el('footer', { textContent: [r.nombre, r.procedencia, nombres[r.experiencia], larga(r.fecha)].filter(Boolean).join(', ') }));
    if (r.respuesta) a.append(el('blockquote', {}, el('strong', { textContent: 'BioShuar responde: ' }), r.respuesta));
    return a;
  }) : [$('sin-resenas').content.cloneNode(true)]));
}).catch(() => $('lista').replaceChildren(el('p', { className: 'entrada', textContent: 'No pudimos cargar las reseñas. Recarga la página en un momento.' })));

fetch('/api/tripadvisor').then((r) => r.json()).then((t) => {
  if (!t.activo) return;
  $('tripadvisor').append(el('img', { src: t.imagen, alt: `Tripadvisor: ${t.puntuacion} de 5`, width: 160 }), el('a', { href: t.enlace, rel: 'noopener', textContent: `${t.opiniones} opiniones en Tripadvisor` }));
  $('tripadvisor').hidden = false;
}).catch(() => {});

const form = $('form-resena');
form.addEventListener('input', (e) => { const p = form.querySelector(`[data-error="${e.target.name}"]`); if (p) p.hidden = true; });
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  form.querySelectorAll('.error').forEach((p) => { p.hidden = true; });
  const falla = (c, t) => { const p = form.querySelector(`[data-error="${c}"]`); if (p) { p.textContent = t; p.hidden = false; p.scrollIntoView({ block: 'center' }); } else $('r-estado').textContent = t; };
  const d = Object.fromEntries(new FormData(form));
  d.acepta = form.acepta.checked;
  if (!d.puntuacion) return falla('puntuacion', 'Elige de una a cinco estrellas.');
  const b = form.querySelector('button'); b.disabled = true;
  try {
    const r = await fetch('/api/resenas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) });
    const j = await r.json();
    if (!r.ok) return falla(j.campo, j.error);
    form.replaceChildren(el('p', { className: 'entrada', textContent: 'Gracias por contarlo. Revisamos cada reseña antes de publicarla.' }));
  } catch { $('r-estado').textContent = 'No pudimos enviar tu reseña. Inténtalo de nuevo.'; } finally { b.disabled = false; }
});
