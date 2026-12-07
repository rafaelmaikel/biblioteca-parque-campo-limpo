// liga e desliga as três camadas e confere se a vista volta ao que era (diferença de pixels)
const { chromium } = require('playwright');
const { PNG } = (() => { try { return require('pngjs'); } catch (e) { return {}; } })();
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 760 }, deviceScaleFactor: 1 });
  const erros = []; p.on('pageerror', e => erros.push(String(e).slice(0, 300))); p.on('console', m => { if (m.type() === 'error') erros.push(m.text().slice(0, 300)); });
  await p.goto('http://localhost:8765/index.html#modelo');
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(3200);
  await p.mouse.move(600, 20); await p.click('#bt-inicio'); await p.waitForTimeout(1800);
  await p.screenshot({ path: '_ver/vt_a.png' });
  for (const c of ['mobiliario', 'luz', 'paisagismo']) { await p.click('#ch-' + c); await p.waitForTimeout(500); }
  await p.waitForFunction(() => !document.querySelector('.chip[aria-busy="true"]'), null, { timeout: 60000 }); await p.waitForTimeout(1800);
  await p.screenshot({ path: '_ver/vt_b.png' });
  for (const c of ['mobiliario', 'luz', 'paisagismo']) { await p.click('#ch-' + c); await p.waitForTimeout(300); }
  await p.waitForTimeout(2200); await p.mouse.move(600, 20); await p.waitForTimeout(300);
  await p.screenshot({ path: '_ver/vt_c.png' });
  console.log(erros.length ? erros.join('\n') : 'sem erros');
  await b.close();
})();
