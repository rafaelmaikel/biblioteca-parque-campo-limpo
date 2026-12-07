// captura com a câmera posta à mão (uso: node teste_cam.js saida.png alvoX alvoY alvoZ az el dist [largura] [altura] [js_antes])
const { chromium } = require('playwright');
(async () => {
  const [saida, ax, ay, az_, az, el, dist, L = '1078', A = '1000', js = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1 });
  const erros = [];
  p.on('console', m => { if (m.type() === 'error') erros.push(m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 400)));
  await p.goto('http://localhost:8765/index.html#modelo');
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2600);
  await p.evaluate(([ax, ay, az_, az, el, dist]) => {
    const D = window.BPCL_DEPURA, T = window.THREE;
    const alvo = new T.Vector3(ax - 100, az_, 150 - ay), a = az * Math.PI / 180, e = el * Math.PI / 180;
    const dir = new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    D.camera.position.copy(alvo).addScaledVector(dir, dist); D.controls.target.copy(alvo); D.controls.update();
  }, [+ax, +ay, +az_, +az, +el, +dist]);
  if (js) await p.evaluate(js);
  await p.waitForTimeout(1800);
  await p.screenshot({ path: saida });
  console.log(erros.length ? erros.join('\n') : 'sem erros');
  await b.close();
})();
