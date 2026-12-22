# BioShuar

Sitio público, reservas y panel del Centro de Conocimiento Cultural y Turístico BioShuar.

- **Público**: Astro, páginas estáticas en `src/pages` y guías en `src/content/guias`.
- **API**: una función de Netlify (`netlify/functions/api.mjs`), con la lógica en `servidor/`.
- **Datos**: Postgres. Netlify Database en producción y PGlite en local.

## Trabajar en local

```powershell
npm install
```
```powershell
npm run dev
```

Abre http://localhost:4321. Las credenciales locales del panel están en `.env` (no se sube a Git). `npm test` ejecuta las pruebas de la API.

## Publicar en Netlify

1. En *Project configuration > Environment variables* crea `SESSION_SECRET`, `ADMIN_CORREO` y `ADMIN_CLAVE` (mínimo 12 caracteres). Mira `.env.example`.
2. Sube la rama. Al desplegar, Netlify crea la base y aplica `netlify/database/migrations`.
3. Entra a `/login` con esas credenciales y crea las cuentas del equipo en *Ajustes*.
4. Cambia tu clave en *Ajustes* y borra `ADMIN_CLAVE` de Netlify.

Netlify Database solo existe en los planes por créditos y consume créditos mientras está activa. Si tu cuenta tiene un plan antiguo o el consumo sube, crea un Postgres en Neon o Supabase, aplica el SQL de `netlify/database/migrations` y pon su URL en `DATABASE_URL`. El código es el mismo.

## Cambios frecuentes

| Quiero cambiar | Dónde |
|---|---|
| Precios, programa o qué incluye un tour | `src/data/experiencias.json` |
| Teléfono y redes | `src/data/sitio.ts` y `WA` en `src/scripts/reservar.js` |
| Una guía o crear otra | `src/content/guias/*.md` |
| Fechas, cupos y precio de cada camping | Panel > Agenda |
| Fotos: usa originales de al menos 1600 px de ancho | `src/assets/fotos` |
| Precio de los niños (`precioNinos`) | `src/data/experiencias.json` |
| Videos de TikTok de la portada y sus vistas | `src/data/videos.ts` y `src/assets/tiktok` |
| Iconos | `src/iconos` (se usan con `Icono.astro`) |
| Cupo diario, fechas bloqueadas, enlaces de Tripadvisor y Google | Panel > Ajustes |

## Tripadvisor

Con el enlace en *Ajustes* se muestra un acceso para opinar. Para mostrar la calificación en vivo, pide una clave de la Content API y define `TRIPADVISOR_API_KEY` y `TRIPADVISOR_LOCATION_ID`.
