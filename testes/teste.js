// captura de tela do site (uso: node teste.js saida.png [hash] [largura] [altura] [espera_ms] [js_antes])
const { chromium } = require('playwright');
(async () => {
  const [saida, hash = '', L = '1440', A = '900', espera = '2500', js = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1 });
  const erros = [];
  p.on('console', m => { if (['error', 'warning'].includes(m.type())) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 400)));
  const t0 = Date.now();
  await p.goto('http://localhost:8765/index.html#' + (hash || 'modelo'));
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 60000 }).catch(e => erros.push('timeout de carga'));
  const tc = Date.now() - t0;
  if (js) await p.evaluate(js);
  await p.waitForTimeout(+espera);
  await p.screenshot({ path: saida });
  console.log('estado', await p.evaluate(() => document.querySelector('#app').dataset.estado), '| carga', tc, 'ms');
  if (erros.length) console.log(erros.slice(0, 12).join('\n'));
  await b.close();
})();
