import { ingles, t, zona } from './idioma.js';
export const rango = (a) => {
  const d = (f, o) => new Date(`${f}T12:00:00Z`).toLocaleDateString(zona, { timeZone: 'UTC', ...o });
  const [i, f] = [a.inicio, a.fin];
  if (ingles) return i === f ? d(i, { day: 'numeric', month: 'long' }) : new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long', timeZone: 'UTC' }).formatRange(new Date(`${i}T12:00:00Z`), new Date(`${f}T12:00:00Z`));
  if (i === f) return d(i, { day: 'numeric', month: 'long' });
  return i.slice(0, 7) === f.slice(0, 7) ? `${d(i, { day: 'numeric' })} y ${d(f, { day: 'numeric', month: 'long' })}`.replace(' y ', Date.parse(f) - Date.parse(i) > 864e5 ? ' al ' : ' y ') : `${d(i, { day: 'numeric', month: 'long' })} al ${d(f, { day: 'numeric', month: 'long' })}`;
};
export const cupos = (n) => (n === 0 ? t('Completo', 'Full') : n === 1 ? t('Queda 1 cupo', '1 place left') : t(`Quedan ${n} cupos`, `${n} places left`));
export const pedirAgenda = () => fetch('/api/agenda').then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => d.lista);
const el = (n, p = {}, ...h) => { const e = Object.assign(document.createElement(n), p); e.append(...h); return e; };

document.querySelectorAll('[data-fechas]').forEach(async (caja) => {
  const lugar = caja.querySelector('[data-agenda-lista]');
  const vacia = () => lugar.replaceChildren(caja.querySelector('template').content.cloneNode(true));
  try {
    const l = (await pedirAgenda()).filter((a) => a.experiencia === caja.dataset.fechas).slice(0, 6);
    if (!l.length) return vacia();
    lugar.replaceChildren(el('ul', { className: 'fechas' }, ...l.map((a) => el('li', {},
      el('div', { className: 'hoja-dia', ariaHidden: 'true' }, el('b', { textContent: Number(a.inicio.slice(8)) }), el('span', { textContent: new Date(`${a.inicio}T12:00:00Z`).toLocaleDateString(zona, { month: 'long', timeZone: 'UTC' }) })),
      el('p', {}, el('strong', { textContent: rango(a) }), t(`$${a.precio} por persona. `, `$${a.precio} per person. `), el('span', { className: a.libres ? 'cupo' : 'cupo lleno', textContent: cupos(a.libres) }), a.nota ? el('span', { textContent: `. ${a.nota}` }) : ''),
      a.libres ? el('a', { className: 'boton boton-chico', href: `${t('/reservar/', '/en/book/')}?experiencia=${a.experiencia}&fecha=${a.inicio}`, textContent: t('Reservar', 'Book'), ariaLabel: `${t('Reservar', 'Book')} ${rango(a)}` }) : ''))));
  } catch { vacia(); }
});
