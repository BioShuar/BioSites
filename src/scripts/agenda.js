export const rango = (a) => {
  const d = (f, o) => new Date(`${f}T12:00:00Z`).toLocaleDateString('es-EC', { timeZone: 'UTC', ...o });
  const [i, f] = [a.inicio, a.fin];
  if (i === f) return d(i, { day: 'numeric', month: 'long' });
  return i.slice(0, 7) === f.slice(0, 7) ? `${d(i, { day: 'numeric' })} y ${d(f, { day: 'numeric', month: 'long' })}`.replace(' y ', Date.parse(f) - Date.parse(i) > 864e5 ? ' al ' : ' y ') : `${d(i, { day: 'numeric', month: 'long' })} al ${d(f, { day: 'numeric', month: 'long' })}`;
};
export const cupos = (n) => (n === 0 ? 'Completo' : n === 1 ? 'Queda 1 cupo' : `Quedan ${n} cupos`);
export const pedirAgenda = () => fetch('/api/agenda').then((r) => (r.ok ? r.json() : Promise.reject())).then((d) => d.lista);
const el = (t, p = {}, ...h) => { const e = Object.assign(document.createElement(t), p); e.append(...h); return e; };

document.querySelectorAll('[data-fechas]').forEach(async (caja) => {
  const lugar = caja.querySelector('[data-agenda-lista]');
  const vacia = () => lugar.replaceChildren(caja.querySelector('template').content.cloneNode(true));
  try {
    const l = (await pedirAgenda()).filter((a) => a.experiencia === caja.dataset.fechas).slice(0, 6);
    if (!l.length) return vacia();
    lugar.replaceChildren(el('ul', { className: 'fechas' }, ...l.map((a) => el('li', {},
      el('div', { className: 'hoja-dia', ariaHidden: 'true' }, el('b', { textContent: Number(a.inicio.slice(8)) }), el('span', { textContent: new Date(`${a.inicio}T12:00:00Z`).toLocaleDateString('es-EC', { month: 'long', timeZone: 'UTC' }) })),
      el('p', {}, el('strong', { textContent: rango(a) }), `$${a.precio} por persona. `, el('span', { className: a.libres ? 'cupo' : 'cupo lleno', textContent: cupos(a.libres) }), a.nota ? el('span', { textContent: `. ${a.nota}` }) : ''),
      a.libres ? el('a', { className: 'boton boton-chico', href: `/reservar/?experiencia=${a.experiencia}&fecha=${a.inicio}`, textContent: 'Reservar', ariaLabel: `Reservar ${rango(a)}` }) : ''))));
  } catch { vacia(); }
});
