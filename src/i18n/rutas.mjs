// Dirección en español → dirección en inglés. Al crear una página o guía nueva, añádela aquí.
export const guias = {
  'que-hacer-en-gualaquiza': 'things-to-do-in-gualaquiza',
  'atractivos-turisticos-de-gualaquiza': 'gualaquiza-attractions',
  'cascadas-en-gualaquiza': 'gualaquiza-waterfalls',
  'como-llegar-a-gualaquiza': 'how-to-get-to-gualaquiza',
  'quienes-son-los-shuar': 'who-are-the-shuar',
  'comida-tipica-shuar': 'shuar-food',
  chontacuro: 'chontacuro',
  guayusa: 'guayusa',
};
export const paginas = {
  '/': '/en/',
  '/experiencias/': '/en/experiences/',
  '/experiencias/tour-tarimiat/': '/en/experiences/tarimiat-tour/',
  '/experiencias/camping-cultural-kintia/': '/en/experiences/kintia-cultural-camping/',
  '/experiencias/rutas-academicas/': '/en/experiences/academic-programs/',
  '/reservar/': '/en/book/',
  '/resenas/': '/en/reviews/',
  '/quienes-somos/': '/en/about-us/',
  '/guias/': '/en/guides/',
  '/privacidad/': '/en/privacy/',
};
export const aIngles = { ...paginas, ...Object.fromEntries(Object.entries(guias).map(([es, en]) => [`/${es}/`, `/en/${en}/`])) };
export const aEspanol = Object.fromEntries(Object.entries(aIngles).map(([es, en]) => [en, es]));
