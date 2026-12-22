// Textos que aparecen al usar la página. `t('español', 'inglés')` elige según el idioma de la página.
export const ingles = document.documentElement.lang === 'en';
export const t = (es, en) => (ingles ? en : es);
export const zona = ingles ? 'en-US' : 'es-EC';

// Mensajes del servidor, que siempre responde en español.
const ERRORES = [
  [/^Elige una fecha válida/, 'Choose a valid date.'],
  [/^El correo no parece válido/, 'That email does not look valid.'],
  [/^El teléfono no parece válido/, 'That phone number does not look valid. Include your country code.'],
  [/^Para esa fecha quedan (\d+) cupos/, (n) => `There are ${n} places left on that date. Change the date or the number of people.`],
  [/^Esa fecha ya está completa/, 'That date is full. Choose another one.'],
  [/solo se realiza en las fechas de la agenda/, 'This experience only runs on scheduled dates. Choose one of them.'],
  [/^Ese día no recibimos visitas/, 'We are closed that day. Choose another date.'],
  [/^Elige una experiencia/, 'Choose an experience.'],
  [/^Necesitamos tu autorización/, 'Please tick the box to authorize us to use your details.'],
  [/^Reserva con al menos (\d+) horas/, (n) => `Book at least ${n} hours ahead, or message us on WhatsApp.`],
  [/^Solo recibimos reservas hasta un año/, 'We only take bookings up to one year ahead.'],
  [/^Ya tienes tres solicitudes pendientes/, 'You already have three pending requests with this phone number. Message us on WhatsApp and we will review them.'],
  [/^Hay muchas reseñas en revisión/, 'There are many reviews waiting to be checked. Please try again later.'],
  [/es demasiado corto\.$/, 'This is too short.'],
  [/máximo (\d+) caracteres/, (n) => `Use ${n} characters at most.`],
  [/debe estar entre (\d+) y (\d+)/, (a, b) => `Must be between ${a} and ${b}.`],
  [/^Completa /, 'Please fill this in.'],
];
export function error(texto) {
  if (!ingles || !texto) return texto;
  for (const [re, en] of ERRORES) { const m = re.exec(texto); if (m) return typeof en === 'function' ? en(...m.slice(1)) : en; }
  return 'Something is not right. Check the form or message us on WhatsApp.';
}
