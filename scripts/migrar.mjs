// Crea o actualiza las tablas en DATABASE_URL. Netlify lo ejecuta en cada despliegue de producción.
import { readFile, readdir } from 'node:fs/promises';
import { crearPool } from '../servidor/db.mjs';

if (process.env.CONTEXT && process.env.CONTEXT !== 'production') {
  console.log('Vista previa: no se tocan las tablas.');
} else if (!process.env.DATABASE_URL) {
  console.warn('AVISO: falta DATABASE_URL. El sitio se publica, pero las reservas, las reseñas y el panel no funcionarán hasta definirla.');
} else {
  const dir = new URL('../servidor/migraciones/', import.meta.url);
  const pool = await crearPool();
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    await c.query('SELECT pg_advisory_xact_lock(726483)'); // evita que dos despliegues migren a la vez
    await c.query('CREATE TABLE IF NOT EXISTS _migraciones (nombre TEXT PRIMARY KEY)');
    const hechas = new Set((await c.query('SELECT nombre FROM _migraciones')).rows.map((r) => r.nombre));
    for (const n of (await readdir(dir)).filter((x) => x.endsWith('.sql')).sort()) {
      if (hechas.has(n)) continue;
      await c.query(await readFile(new URL(n, dir), 'utf8'));
      await c.query('INSERT INTO _migraciones VALUES ($1)', [n]);
      console.log(`Migración aplicada: ${n}`);
    }
    await c.query('COMMIT');
    console.log('Base de datos al día.');
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally { c.release(); await pool.end(); }
}
