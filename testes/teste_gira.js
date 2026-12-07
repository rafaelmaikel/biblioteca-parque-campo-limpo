// gira o celular com um ponto aberto e depois fechado; confere erros e o estado das consultas de mídia
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 390, height: 760 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', m => { if (m.type() === 'error') erros.push(m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 300)));
  await p.goto('http://localhost:8765/index.html#d2');
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2500); await p.screenshot({ path: '_ver/g_1.png' });
  await p.setViewportSize({ width: 760, height: 390 }); await p.waitForTimeout(1500); await p.screenshot({ path: '_ver/g_2.png' });
  await p.tap('#p-fechar'); await p.waitForTimeout(1500); await p.tap('#bt-inicio'); await p.waitForTimeout(2200); await p.screenshot({ path: '_ver/g_3.png' });
  await p.setViewportSize({ width: 390, height: 760 }); await p.waitForTimeout(1500); await p.tap('#bt-inicio'); await p.waitForTimeout(2200); await p.screenshot({ path: '_ver/g_4.png' });
  await p.tap('#bt-topo'); await p.waitForTimeout(2200); await p.screenshot({ path: '_ver/g_5.png' });
  console.log('toque grosso?', await p.evaluate(() => matchMedia('(pointer: coarse)').matches), '| dica:', await p.evaluate(() => document.querySelector('#dica-uso').textContent));
  console.log(erros.length ? erros.join('\n') : 'sem erros');
  await b.close();
})();
