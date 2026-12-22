// Capa mínima sobre Postgres. En producción usa DATABASE_URL (Neon);
// en local y en las pruebas se inyecta PGlite con `usarBase()`.
let base;

export function usarBase(b) { base = b; }

export async function crearPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('Falta la variable DATABASE_URL.');
  const { default: pg } = await import('pg');
  const local = ['localhost', '127.0.0.1'].includes(new URL(url).hostname);
  const pool = new pg.Pool({ ssl: !local, connectionString: url, max: 3, connectionTimeoutMillis: 10000 });
  // La base se duerme tras unos minutos sin uso y corta las conexiones inactivas: sin esto, la función se caería.
  pool.on('error', (e) => console.error('Conexión inactiva cerrada:', e.message));
  return pool;
}

export async function obtenerBase() {
  if (base) return base;
  const pool = await crearPool();
  base = {
    q: async (sql, params = []) => (await pool.query(sql, params)).rows,
    tx: async (fn) => {
      const c = await pool.connect();
      try {
        await c.query('BEGIN');
        const r = await fn(async (sql, params = []) => (await c.query(sql, params)).rows);
        await c.query('COMMIT');
        return r;
      } catch (e) {
        await c.query('ROLLBACK').catch(() => {});
        throw e;
      } finally { c.release(); }
    },
  };
  return base;
}
