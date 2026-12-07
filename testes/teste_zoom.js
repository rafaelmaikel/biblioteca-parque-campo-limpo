// abre um ponto e aproxima a câmera do alvo (uso: node teste_zoom.js saida.png hash fator [dx dy])
const { chromium } = require('playwright');
(async () => {
  const [saida, hash, fator = '0.45', porta = '8765'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await p.goto('http://localhost:' + porta + '/index.html#' + hash);
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2600);
  await p.evaluate((f) => { const D = window.BPCL_DEPURA; const t = D.controls.target; D.camera.position.sub(t).multiplyScalar(f).add(t); D.controls.update(); document.querySelector('#ch-pontos').click(); }, +fator);
  await p.waitForTimeout(1500);
  await p.screenshot({ path: saida });
  await b.close();
})();
