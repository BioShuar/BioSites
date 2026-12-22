// Contadores de adultos y niños, con la edad de cada niño cuando el grupo es pequeño.
import { t } from './idioma.js';
const LIMITE = 10;
export const numero = (form, n) => Math.min(200, Math.max(0, Math.trunc(Number(form[n].value) || 0)));
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
export const grupo = (form) => [plural(numero(form, 'adultos'), t('adulto', 'adult'), t('adultos', 'adults')), numero(form, 'ninos') > 0 && plural(numero(form, 'ninos'), t('niño', 'child'), t('niños', 'children'))].filter(Boolean).join(t(' y ', ' and '));
export function edades(form) {
  if (!numero(form, 'ninos')) return '';
  const l = [...form.querySelectorAll('[data-edad]')].map((s) => s.value).filter(Boolean);
  return l.length ? l.join(', ') : form.querySelector('[data-edades-texto]').value.trim();
}
export function iniciarPersonas(form) {
  const caja = form.querySelector('[data-edades]'), lista = form.querySelector('[data-lista-edades]'), texto = form.querySelector('[data-edades-texto]');
  const pintar = () => {
    const n = numero(form, 'ninos'), una = caja.dataset.edades === 'una' && n <= LIMITE;
    caja.hidden = !n; texto.hidden = una; if (una) texto.value = '';
    const quiero = una ? n : 0;
    while (lista.children.length > quiero) lista.lastChild.remove();
    while (lista.children.length < quiero) {
      const s = document.createElement('select'), i = lista.children.length + 1;
      s.dataset.edad = ''; s.setAttribute('aria-label', t(`Edad del niño ${i}`, `Age of child ${i}`));
      s.append(new Option(t(`Niño ${i}`, `Child ${i}`), ''), new Option(t('Menos de 1 año', 'Under 1 year'), 'menos de 1'), ...Array.from({ length: 17 }, (_, k) => new Option(plural(k + 1, t('año', 'year'), t('años', 'years')), String(k + 1))));
      lista.append(s);
    }
    form.querySelectorAll('[data-paso]').forEach((b) => { const c = form[b.dataset.de]; b.disabled = Number(b.dataset.paso) < 0 ? Number(c.value) <= Number(c.min) : Number(c.value) >= Number(c.max); });
    form.querySelector('[data-total-personas]').textContent = `${t('En total', 'Total')}: ${plural(numero(form, 'adultos') + numero(form, 'ninos'), t('persona', 'person'), t('personas', 'people'))}`;
  };
  form.querySelectorAll('[data-paso]').forEach((b) => b.addEventListener('click', () => {
    const c = form[b.dataset.de];
    c.value = Math.min(Number(c.max), Math.max(Number(c.min), numero(form, b.dataset.de) + Number(b.dataset.paso)));
    c.dispatchEvent(new Event('input', { bubbles: true }));
  }));
  form.addEventListener('input', (e) => { if (['adultos', 'ninos'].includes(e.target.name)) pintar(); });
  pintar();
}
