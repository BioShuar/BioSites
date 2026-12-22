// Al terminar el build crea /en/ a partir de las páginas en español y del diccionario src/i18n/en.json.
// Las guías se escriben completas en src/content/guias-en. Un texto sin traducir queda en español y el build lo avisa.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse, serialize } from 'parse5';
import { aEspanol, aIngles, guias, paginas } from './rutas.mjs';

const ATRIBUTOS = ['alt', 'title', 'aria-label', 'placeholder', 'data-nombre', 'data-titulo'];
const OMITIR = new Set(['style', 'svg', 'iframe']);
const REGLAS = [
  [/^([\d.,]+) mil$/, (m) => `${m[1].replace(',', '.')}K`],
  [/^([\d.,]+) M$/, (m) => `${m[1].replace(',', '.')}M`],
  [/^([\d.,]+) mil personas nos siguen en TikTok$/, (m) => `${m[1].replace(',', '.')}K people follow us on TikTok`],
  [/^\$([\d.]+) por persona$/, (m) => `$${m[1]} per person`],
  [/^Reservar por \$([\d.]+)$/, (m) => `Book for $${m[1]}`],
  [/^(\d) de 5$/, (m) => `${m[1]} out of 5`],
  [/^Leer en (.+)$/, (m, t) => `Read in ${t(m[1])}`],
  [/^Ver el video: (.+)$/, (m, t) => `Watch the video: ${t(m[1])}`],
  [/^© \d{4} BioShuar$/, (m) => m[0]],
  [/^[\d\s©$.,:;/()★+-]*$/, (m) => m[0]],
];

export function crearTraductor(diccionario, listos = new Set()) {
  const faltan = new Set();
  const t = (s) => {
    const k = s.replace(/\s+/g, ' ').trim();
    if (!k || listos.has(k)) return s;
    if (Object.hasOwn(diccionario, k)) return s.replace(s.trim(), () => diccionario[k]);
    for (const [re, f] of REGLAS) { const m = re.exec(k); if (m) return s.replace(s.trim(), () => f(m, t)); }
    faltan.add(k); return s;
  };
  return { t, faltan };
}
export function enlaceIngles(href, sitio) {
  if (href.startsWith('https://wa.me/')) return href;
  const base = href.startsWith(sitio) ? sitio : '';
  if (!base && !href.startsWith('/')) return href;
  const [, ruta, resto] = /^([^?#]*)(.*)$/.exec(href.slice(base.length) || '/');
  return Object.hasOwn(aIngles, ruta) && resto !== '#bioshuar' ? base + aIngles[ruta] + resto : href;
}
function traducirJson(v, t, sitio, clave = '') {
  if (Array.isArray(v)) return v.map((x) => traducirJson(x, t, sitio, clave));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, traducirJson(x, t, sitio, k)]));
  if (typeof v !== 'string') return v;
  if (clave === 'inLanguage') return 'en';
  if (/^https?:/.test(v)) return enlaceIngles(v, sitio);
  return ['name', 'alternateName', 'description', 'headline', 'streetAddress'].includes(clave) || clave.startsWith('#') ? t(v) : v;
}
const attr = (n, k) => n.attrs?.find((a) => a.name === k);

export function traducirPagina(html, { t, sitio, nativa = false }) {
  const doc = parse(html);
  const ver = (n) => {
    if (n.nodeName === '#text') { n.value = t(n.value); return; }
    if (OMITIR.has(n.tagName)) return;
    if (attr(n, 'data-listo')) { n.attrs = n.attrs.filter((a) => a.name !== 'data-listo'); return; }
    if (n.tagName === 'html') attr(n, 'lang').value = 'en';
    if (n.tagName === 'script') {
      const tipo = attr(n, 'type')?.value ?? '';
      if (tipo.includes('json')) {
        const d = JSON.parse(n.childNodes[0].value);
        const r = tipo === 'application/json' ? Object.fromEntries(Object.entries(d).map(([k, x]) => [k, t(x)])) : traducirJson(d, t, sitio);
        n.childNodes[0].value = JSON.stringify(r).replaceAll('<', '\\u003c');
      }
      return;
    }
    if (n.tagName === 'meta') {
      const c = attr(n, 'content'), p = attr(n, 'name')?.value ?? attr(n, 'property')?.value;
      if (['description', 'og:title', 'og:description'].includes(p)) c.value = t(c.value);
      if (p === 'og:locale') c.value = 'en_US';
      if (p === 'og:url') c.value = enlaceIngles(c.value, sitio);
    }
    const h = attr(n, 'href');
    if (h && attr(n, 'data-idioma')) {
      // El selector ofrece siempre el otro idioma.
      if (!nativa) h.value = attr(n, 'data-origen').value;
      attr(n, 'hreflang').value = attr(n, 'lang').value = 'es';
      attr(n, 'aria-label').value = 'Ver esta página en español';
      const [largo, corto] = n.childNodes.filter((x) => x.tagName === 'span');
      largo.childNodes[0].value = 'Español'; corto.childNodes[0].value = 'ES';
      return;
    }
    if (h) {
      const wa = /^(https:\/\/wa\.me\/\d+\?text=)(.*)$/.exec(h.value);
      if (wa) h.value = wa[1] + encodeURIComponent(t(decodeURIComponent(wa[2])));
      else if (!attr(n, 'hreflang')) h.value = enlaceIngles(h.value, sitio);
    }
    for (const a of n.attrs ?? []) if (ATRIBUTOS.includes(a.name)) a.value = t(a.value);
    for (const x of n.content?.childNodes ?? n.childNodes ?? []) ver(x);
  };
  ver(doc);
  return serialize(doc);
}

export default function ingles() {
  let sitio;
  return {
    name: 'bioshuar-ingles',
    hooks: {
      'astro:config:done': ({ config }) => { sitio = config.site.replace(/\/$/, ''); },
      'astro:build:done': async ({ dir, logger }) => {
        const dist = fileURLToPath(dir), aqui = new URL('./', import.meta.url);
        const leer = async (carpeta) => { const l = {}; const u = new URL(`../content/${carpeta}/`, aqui); for (const f of await readdir(u)) l[f.slice(0, -3)] = Object.fromEntries([...(await readFile(new URL(f, u), 'utf8')).split('---')[1].matchAll(/^(\w+): "(.*)"\s*$/gm)].map((m) => [m[1], m[2]])); return l; };
        const [es, en] = [await leer('guias'), await leer('guias-en')];
        const dic = JSON.parse(await readFile(new URL('en.json', aqui), 'utf8')), listos = new Set();
        for (const id of Object.keys(es)) {
          if (!guias[id] || !en[id]) { logger.warn(`La guía "${id}" no tiene versión en inglés.`); continue; }
          for (const k of ['titulo', 'tituloSeo', 'descripcion', 'resumen', 'alt']) { dic[es[id][k]] = en[id][k]; listos.add(en[id][k]); }
        }
        const { t, faltan } = crearTraductor(dic, listos);
        const pasar = async (origen, destino, nativa) => {
          const html = await readFile(`${dist}${origen}`, 'utf8');
          await mkdir(`${dist}${destino}`.replace(/[^/\\]*$/, ''), { recursive: true });
          await writeFile(`${dist}${destino}`, traducirPagina(html, { t, sitio, nativa }));
        };
        for (const [a, b] of Object.entries(paginas)) await pasar(`${a.slice(1)}index.html`, `${b.slice(1)}index.html`);
        await pasar('404.html', 'en/404.html');
        for (const s of Object.values(guias)) if (existsSync(`${dist}en/${s}/index.html`)) await pasar(`en/${s}/index.html`, `en/${s}/index.html`, true);
        if (faltan.size) logger.warn(`Faltan ${faltan.size} textos en src/i18n/en.json:\n${[...faltan].map((x) => `  ${JSON.stringify(x)}: "",`).join('\n')}`);
        else logger.info(`${Object.keys(aEspanol).length} páginas en inglés, sin textos pendientes.`);
      },
    },
  };
}
