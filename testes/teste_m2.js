// celular com as camadas novas (uso: node teste_m2.js prefixo [L] [A])
const { chromium } = require('playwright');
(async () => {
  const [pre = 'm2', L = '390', A = '760'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +L, height: +A }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage(); const erros = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 400)));
  await p.goto('http://localhost:8765/index.html#modelo');
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(3000);
  const foto = async n => { await p.screenshot({ path: `_ver/${pre}_${n}.png` }); };
  const espera = async () => { await p.waitForFunction(() => !document.querySelector('.chip[aria-busy="true"]'), null, { timeout: 60000 }); await p.waitForTimeout(1500); };
  await p.tap('#ch-paisagismo'); await espera(); await foto('1_pais');
  await p.tap('#leg-cab'); await p.waitForTimeout(500); await foto('2_pais_leg');
  await p.tap('#leg-cab'); await p.tap('#ch-paisagismo'); await p.tap('#ch-luz'); await p.waitForTimeout(1800); await foto('3_luz');
  await p.tap('#ch-mobiliario'); await espera();
  await p.tap('.regua button[data-id="planta-30"]'); await p.waitForTimeout(3000); await foto('4_p30_luz_mob');
  await p.tap('#p-fechar'); await p.waitForTimeout(1500); await p.tap('#ch-luz'); await p.waitForTimeout(1600); await foto('5_dia_mob');
  console.log(JSON.stringify(await p.evaluate(() => ({ pe: document.querySelector('#pe').getBoundingClientRect().height, regua: document.querySelector('#regua').getBoundingClientRect().bottom, peTopo: document.querySelector('#pe').getBoundingClientRect().top }))));
  console.log(erros.length ? erros.slice(0, 10).join('\n') : 'sem erros no console');
  await b.close();
})();
