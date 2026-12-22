// Capa mínima sobre Postgres. En producción usa Netlify Database (o DATABASE_URL);
// en local y en las pruebas se inyecta PGlite con `usarBase()`.
let base;

export function usarBase(b) { base = b; }

export async function obtenerBase() {
  if (base) return base;
  const { getDatabase } = await import('@netlify/database');
  const url = process.env.DATABASE_URL;
  const { pool } = getDatabase(url ? { connectionString: url } : undefined);
  // La base se duerme tras unos minutos sin uso y corta las conexiones inactivas: sin esto, la función se caería.
  pool.on('error', (e) => console.error('Conexión inactiva cerrada:', e.message));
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
