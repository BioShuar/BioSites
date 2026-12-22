# BioShuar

Sitio público, reservas y panel del Centro de Conocimiento Cultural y Turístico BioShuar.

- **Público**: Astro, páginas estáticas en `src/pages` y guías en `src/content/guias`.
- **API**: una función de Netlify (`netlify/functions/api.mjs`), con la lógica en `servidor/`.
- **Datos**: Postgres. Neon en producción (`DATABASE_URL`) y PGlite en local.

## Trabajar en local

```powershell
npm install
```
```powershell
npm run dev
```

Abre http://localhost:4321. Las credenciales locales del panel están en `.env` (no se sube a Git). `npm test` ejecuta las pruebas de la API.

## Publicar en Netlify

1. Crea un proyecto en [Neon](https://neon.com) y copia su cadena de conexión (*Connect*, con *Connection pooling* activado).
2. En Netlify, *Project configuration > Environment variables*, crea `DATABASE_URL` con esa cadena, `SESSION_SECRET`, `ADMIN_CORREO` y `ADMIN_CLAVE` (mínimo 12 caracteres). Mira `.env.example`.
3. Despliega. `scripts/migrar.mjs` crea las tablas de `servidor/migraciones` antes de construir el sitio.
4. Entra a `/login` con esas credenciales y crea las cuentas del equipo en *Ajustes*.
5. Cambia tu clave en *Ajustes* y borra `ADMIN_CLAVE` de Netlify.

Sin `DATABASE_URL` el sitio se publica igual, pero las reservas, las reseñas y el panel no funcionan.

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

## Versión en inglés

El build crea `/en/` a partir de las páginas en español. Si cambias un texto en español, el build avisa con `Faltan N textos`: copia esas líneas en `src/i18n/en.json` con su traducción. Mientras tanto ese texto sale en español.

- **Guías**: el texto en inglés está en `src/content/guias-en`, con el mismo nombre de archivo.
- **Páginas nuevas**: añade su dirección en `src/i18n/rutas.mjs`.
- **Mensajes de los formularios**: `t('español', 'inglés')` en `src/scripts`.

## Tripadvisor

Con el enlace en *Ajustes* se muestra un acceso para opinar. Para mostrar la calificación en vivo, pide una clave de la Content API y define `TRIPADVISOR_API_KEY` y `TRIPADVISOR_LOCATION_ID`.
