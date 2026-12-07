// abre a axonometria explodida e captura a animação em instantes (uso: node teste_expl.js [L] [A] [prefixo das capturas])
const { chromium } = require('playwright');
(async () => {
  const [L = '1440', A = '900', pre = '_ver/xp'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1 });
  const erros = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 500)));
  await p.goto('http://localhost:' + (process.env.PORTA || 8765) + '/index.html#modelo');
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2600);
  await p.evaluate(() => { location.hash = 'explodida'; });
  for (const [k, ms] of [[1, 700], [2, 900], [3, 1500], [4, 5000]]) { await p.waitForTimeout(ms); await p.screenshot({ path: pre + '_' + k + '.png' }); }
  console.log(JSON.stringify(await p.evaluate(() => ({ cls: document.querySelector('#app').className, niv: [...document.querySelectorAll('.rot-niv')].filter(e => !e.hidden).map(e => e.textContent).join(' | '), titulo: document.querySelector('#p-titulo').textContent }))));
  await p.keyboard.press('Escape'); await p.waitForTimeout(1400); await p.screenshot({ path: pre + '_5.png' });
  await p.waitForTimeout(4500); await p.screenshot({ path: pre + '_6.png' });
  console.log(JSON.stringify(await p.evaluate(() => ({ cls: document.querySelector('#app').className, hash: location.hash }))));
  console.log(erros.length ? erros.slice(0, 10).join('\n') : 'sem erros');
  await b.close();
})();
