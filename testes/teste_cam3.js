// abre um ponto (ou nenhum), liga camadas e, se pedido, põe a câmera à mão
// uso: node teste_cam3.js saida.png hash "chips,separados,por,vírgula" [L] [A] [ax ay az az el dist] 
const { chromium } = require('playwright');
(async () => {
  const [saida, hash = '-', chips = '', L = '1440', A = '900', ax, ay, az_, az, el, dist] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1 });
  const erros = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 500)));
  await p.goto('http://localhost:' + (process.env.PORTA || 8765) + '/index.html#' + (hash !== '-' ? hash : 'modelo'));
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2600);
  for (const c of chips.split(',').filter(Boolean)) { await p.click('#ch-' + c); await p.waitForTimeout(500); }
  await p.waitForFunction(() => !document.querySelector('.chip[aria-busy="true"]'), null, { timeout: 60000 }).catch(() => erros.push('camada não carregou'));
  if (ax !== undefined) await p.evaluate(([ax, ay, az_, az, el, dist]) => {
    const D = window.BPCL_DEPURA, T = window.THREE;
    const alvo = new T.Vector3(ax - 100, az_, 150 - ay), a = az * Math.PI / 180, e = el * Math.PI / 180;
    const dir = new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    D.camera.position.copy(alvo).addScaledVector(dir, dist); D.controls.target.copy(alvo); D.controls.update();
  }, [+ax, +ay, +az_, +az, +el, +dist]);
  await p.waitForTimeout(2200);
  await p.screenshot({ path: saida });
  const info = await p.evaluate(() => ({ chips: [...document.querySelectorAll('.chip')].map(c => c.textContent + ':' + c.getAttribute('aria-pressed')).join(' '), legenda: !document.querySelector('#legenda').hidden,
    rot: document.querySelectorAll('.rot:not([hidden])').length, grupos: Object.keys(window.BPCL_DEPURA.grupos).length }));
  console.log(JSON.stringify(info));
  console.log(erros.length ? erros.slice(0, 10).join('\n') : 'sem erros');
  await b.close();
})();
