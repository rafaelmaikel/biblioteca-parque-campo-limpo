// abre um ponto (hash) e põe a câmera à mão (uso: node teste_cam2.js saida.png hash alvoX alvoY alvoZ az el dist [largura] [altura] [porta] [js])
const { chromium } = require('playwright');
(async () => {
  const [saida, hash, ax, ay, az_, az, el, dist, L = '1200', A = '800', porta = '8765', js = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1 });
  const erros = [];
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 400)));
  await p.goto('http://localhost:' + porta + '/index.html#' + (hash && hash !== '-' ? hash : 'modelo'));
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2800);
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
