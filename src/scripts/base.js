// Menú, videos bajo demanda y métricas propias (sin cookies ni identificadores).
const boton = document.querySelector('.menu-boton');
const menu = document.getElementById('menu');
boton?.addEventListener('click', () => {
  const abierto = menu.classList.toggle('abierto');
  boton.setAttribute('aria-expanded', String(abierto));
  document.documentElement.classList.toggle('menu-abierto', abierto);
});
menu?.addEventListener('click', (e) => { if (e.target.closest('a') && menu.classList.contains('abierto')) boton.click(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu?.classList.contains('abierto')) { boton.click(); boton.focus(); }
});

document.querySelectorAll('[data-video]').forEach((b) => b.addEventListener('click', () => {
  const f = document.createElement('iframe');
  f.src = `https://www.tiktok.com/player/v1/${b.dataset.video}?autoplay=1&rel=0`;
  f.title = b.dataset.titulo;
  f.allow = 'autoplay; fullscreen; encrypted-media';
  f.className = 'video-marco';
  b.replaceWith(f);
  medir({ evento: 'tiktok' });
}));

// ---------- movimiento ----------
const calma = matchMedia('(prefers-reduced-motion: reduce)').matches;
document.querySelectorAll('[data-mover]').forEach((b) => b.addEventListener('click', () => {
  const c = document.getElementById(b.getAttribute('aria-controls'));
  c.scrollBy({ left: Number(b.dataset.mover) * c.clientWidth * 0.75, behavior: calma ? 'auto' : 'smooth' });
}));
document.querySelectorAll('video[data-src]').forEach((v) => {
  if (calma || navigator.connection?.saveData) return;
  new IntersectionObserver(([x]) => {
    if (!x.isIntersecting) return v.pause();
    if (!v.src) { v.src = v.dataset.src; v.addEventListener('playing', () => v.classList.add('rodando'), { once: true }); }
    v.play().catch(() => {});
  }, { rootMargin: '200px 0px' }).observe(v);
});

export function medir(extra) {
  const datos = JSON.stringify({ ruta: location.pathname, ...extra });
  fetch('/api/m', { method: 'POST', body: datos, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {});
}
function detectarFuente() {
  const utm = (new URLSearchParams(location.search).get('utm_source') || '').toLowerCase();
  let ref = '';
  try { ref = document.referrer ? new URL(document.referrer).hostname : ''; } catch { /* sin referencia */ }
  if (ref === location.hostname) ref = '';
  const pista = `${utm} ${ref} ${navigator.userAgent}`.toLowerCase();
  // Las apps no siempre envían referencia: también se reconoce su navegador interno.
  if (/tiktok|musical_ly|bytedance/.test(pista)) return 'tiktok';
  if (/instagram/.test(pista)) return 'instagram';
  if (/facebook|fban|fbav|fb\.me/.test(pista)) return 'facebook';
  if (/whatsapp|wa\.me/.test(pista)) return 'whatsapp';
  if (/tripadvisor/.test(pista)) return 'tripadvisor';
  if (/chatgpt|openai|perplexity|claude\.ai|gemini|copilot/.test(`${utm} ${ref}`)) return 'ia';
  if (/(^|\.)google\./.test(ref) || utm === 'google') return 'google';
  if (/bing|duckduckgo|yahoo|ecosia|brave/.test(ref)) return 'buscadores';
  return ref || utm ? 'otros' : 'directo';
}
let fuente = null;
try { fuente = sessionStorage.getItem('bs-fuente'); } catch { /* almacenamiento bloqueado */ }
const nueva = !fuente;
if (nueva) {
  fuente = detectarFuente();
  try { sessionStorage.setItem('bs-fuente', fuente); } catch { /* almacenamiento bloqueado */ }
}
medir({ fuente, nueva, movil: matchMedia('(max-width: 767px)').matches });

document.addEventListener('click', (e) => {
  const a = e.target.closest?.('[data-evento]');
  if (a) medir({ evento: a.dataset.evento });
});
