const f = document.getElementById('login'), fallo = document.getElementById('fallo');
fetch('/api/sesion').then((r) => r.json()).then((d) => { if (d.usuario) location.replace('/panel/'); }).catch(() => {});
f.addEventListener('submit', async (e) => {
  e.preventDefault(); fallo.textContent = '';
  if (!f.correo.value || !f.clave.value) { fallo.textContent = 'Escribe tu correo y tu clave.'; return; }
  const b = f.querySelector('button'); b.disabled = true;
  try {
    const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ correo: f.correo.value, clave: f.clave.value }) });
    const d = await r.json();
    if (r.ok) { location.replace('/panel/'); return; }
    fallo.textContent = d.error; f.clave.value = ''; f.clave.focus();
  } catch { fallo.textContent = 'No hay conexión con el servidor. Inténtalo de nuevo.'; }
  b.disabled = false;
});
