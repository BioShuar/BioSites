// Hilo de mullos: el caracol avanza con el scroll y va ensartando las cuentas.
const sec = document.getElementById('recorrido');
const quieto = matchMedia('(prefers-reduced-motion: reduce)');
if (sec) {
  const NS = 'http://www.w3.org/2000/svg';
  const hilo = sec.querySelector('.rec-hilo'), svg = hilo.querySelector('svg'), caracol = hilo.querySelector('.rec-caracol');
  const pasos = [...sec.querySelectorAll('.rec-pasos li')], fotos = [...sec.querySelectorAll('.rec-fotos figure')];
  // Secuencia de las pulseras de las fotos: blanco, azul, rojo, turquesa y amarillo.
  const COLORES = ['#fff', '#fff', '#2f49d1', '#2f49d1', '#2f49d1', '#fff', '#e0432a', '#e0432a', '#fff', '#36b3c9', '#36b3c9', '#f3b92c'];
  let cuentas = [], alto = 0, medio = 0, amplitud = 0, actual = null, pintadas = 0, activo = -1, marco = 0, visible = false;
  const x = (y) => medio + amplitud * Math.sin(y / 150);

  function trazar() {
    alto = hilo.clientHeight; medio = hilo.clientWidth / 2; amplitud = Math.max(6, medio - 34);
    svg.setAttribute('viewBox', `0 0 ${hilo.clientWidth} ${alto}`);
    let d = `M${x(0)} 0`; for (let y = 12; y <= alto; y += 12) d += `L${x(y).toFixed(1)} ${y}`;
    const linea = document.createElementNS(NS, 'path'); linea.setAttribute('d', d);
    cuentas = [];
    for (let y = 8, i = 0; y < alto - 8; i++) {
      const c = document.createElementNS(NS, 'ellipse');
      const giro = Math.atan2(amplitud / 150 * Math.cos(y / 150), 1) * -180 / Math.PI;
      const g = document.createElementNS(NS, 'g');
      c.setAttribute('rx', 6.5); c.setAttribute('ry', 4.8); c.setAttribute('fill', COLORES[i % COLORES.length]);
      g.setAttribute('transform', `translate(${x(y).toFixed(1)} ${y.toFixed(1)}) rotate(${giro.toFixed(1)})`); g.append(c);
      cuentas.push({ c, g, y }); y += 10.2 * Math.cos(giro * Math.PI / 180);
    }
    svg.replaceChildren(linea, ...cuentas.map((k) => k.g)); pintadas = 0; actual = null; paso();
  }
  function paso() {
    marco = 0;
    const meta = quieto.matches ? alto : Math.min(alto, Math.max(0, innerHeight * 0.56 - hilo.getBoundingClientRect().top));
    actual = actual == null || quieto.matches ? meta : actual + (meta - actual) * 0.16;
    while (pintadas < cuentas.length && cuentas[pintadas].y <= actual) cuentas[pintadas++].c.classList.add('puesta');
    while (pintadas > 0 && cuentas[pintadas - 1].y > actual) cuentas[--pintadas].c.classList.remove('puesta');
    const giro = Math.cos(actual / 150) * -26;
    caracol.style.transform = `translate(${x(actual) - 32}px, ${actual - 22}px) rotate(${giro + 100}deg)`;
    const centro = innerHeight * 0.6;
    let n = 0; pasos.forEach((li, i) => { if (li.getBoundingClientRect().top < centro) n = i; });
    if (n !== activo) { activo = n; pasos.forEach((li, i) => li.classList.toggle('activo', i === n)); fotos.forEach((f, i) => f.classList.toggle('activo', i <= n)); }
    if (Math.abs(meta - actual) > 0.4 && visible) pedir();
  }
  const pedir = () => { marco ||= requestAnimationFrame(paso); };
  sec.classList.add('viva');
  new ResizeObserver(() => { if (hilo.clientHeight !== alto || hilo.clientWidth / 2 !== medio) trazar(); }).observe(hilo);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) pedir(); }).observe(sec);
  addEventListener('scroll', () => visible && pedir(), { passive: true });
}
