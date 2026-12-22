import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { crearTraductor, enlaceIngles, traducirPagina } from '../src/i18n/traducir.mjs';
import { aEspanol, aIngles, guias } from '../src/i18n/rutas.mjs';
const S = 'https://b.test';

test('inglés: enlaces, reglas y textos pendientes', () => {
  assert.equal(enlaceIngles('/reservar/?experiencia=tarimiat', S), '/en/book/?experiencia=tarimiat');
  assert.equal(enlaceIngles(`${S}/quienes-somos/`, S), `${S}/en/about-us/`);
  for (const h of ['/og.jpg', '#fechas', 'https://otro.test/reservar/', `${S}/#bioshuar`]) assert.equal(enlaceIngles(h, S), h);
  const { t, faltan } = crearTraductor({ Hola: 'Hello' });
  assert.equal(t('  Hola '), '  Hello '); assert.equal(t('$15 por persona'), '$15 per person'); assert.equal(t('98,9 mil'), '98.9K');
  assert.equal(t('Nuevo texto'), 'Nuevo texto'); assert.deepEqual([...faltan], ['Nuevo texto']);
});
test('inglés: idioma de la página y selector', () => {
  const html = '<!doctype html><html lang="es-EC"><head><title>Hola</title><link rel="canonical" href="https://b.test/reservar/"></head><body><a href="/en/book/" data-idioma="" data-origen="/reservar/" hreflang="en" lang="en" aria-label="x"><span>English</span><span>EN</span></a><p data-listo="">Already</p></body></html>';
  const { t, faltan } = crearTraductor({ Hola: 'Hello' });
  const r = traducirPagina(html, { t, sitio: S });
  assert.match(r, /<html lang="en">/); assert.match(r, /<title>Hello/); assert.match(r, /canonical" href="https:\/\/b\.test\/en\/book\//);
  assert.match(r, /<a href="\/reservar\/"[^>]*lang="es"[^>]*><span>Español/); assert.match(r, /<p>Already/); assert.equal(faltan.size, 0);
});
test('inglés: rutas únicas y todas las guías traducidas', async () => {
  assert.equal(Object.keys(aEspanol).length, Object.keys(aIngles).length);
  const l = async (d) => (await readdir(new URL(`../src/content/${d}/`, import.meta.url))).sort();
  assert.deepEqual(await l('guias'), await l('guias-en'));
  assert.deepEqual((await l('guias')).map((f) => f.slice(0, -3)), Object.keys(guias).sort());
  const d = JSON.parse(await readFile(new URL('../src/i18n/en.json', import.meta.url), 'utf8'));
  for (const [k, v] of Object.entries(d)) assert.ok(v, `Sin traducir: ${k}`);
});
