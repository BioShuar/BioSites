// Postgres real (WASM) para desarrollo y pruebas. Nunca se usa en producción.
import { readFile, readdir } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

export async function crearBaseLocal(carpeta) {
  const pg = new PGlite(carpeta);
  const dir = new URL('../netlify/database/migrations/', import.meta.url);
  await pg.exec('CREATE TABLE IF NOT EXISTS _migraciones (nombre TEXT PRIMARY KEY)');
  for (const n of (await readdir(dir)).filter((x) => x.endsWith('.sql')).sort()) {
    const { rows } = await pg.query('SELECT 1 FROM _migraciones WHERE nombre=$1', [n]);
    if (rows.length) continue;
    const sql = await readFile(new URL(n, dir), 'utf8');
    await pg.transaction(async (t) => { await t.exec(sql); await t.query('INSERT INTO _migraciones VALUES ($1)', [n]); });
  }
  return {
    q: async (s, p = []) => (await pg.query(s, p)).rows,
    tx: (fn) => pg.transaction((t) => fn(async (s, p = []) => (await t.query(s, p)).rows)),
    cerrar: () => pg.close(),
  };
}
