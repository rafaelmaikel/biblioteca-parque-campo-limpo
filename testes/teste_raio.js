// põe a câmera à mão e lança raios em pontos da tela: devolve grupo e ponto do modelo (uso: node teste_raio.js hash ax ay az az el dist L A "x1,y1;x2,y2;...")
const { chromium } = require('playwright');
(async () => {
  const [hash, ax, ay, az_, az, el, dist, L, A, pts] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1 });
  await p.goto('http://localhost:' + (process.env.PORTA || 8765) + '/index.html#' + (hash !== '-' ? hash : 'modelo'));
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2800);
  const r = await p.evaluate(([ax, ay, az_, az, el, dist, pts]) => {
    const D = window.BPCL_DEPURA, T = window.THREE;
    const alvo = new T.Vector3(ax - 100, az_, 150 - ay), a = az * Math.PI / 180, e = el * Math.PI / 180;
    const dir = new T.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
    D.camera.position.copy(alvo).addScaledVector(dir, dist); D.controls.target.copy(alvo); D.controls.update(); D.camera.updateMatrixWorld(true);
    const W = document.querySelector('#palco').clientWidth, H = document.querySelector('#palco').clientHeight;
    const rc = new T.Raycaster(); rc.near = D.camera.near; const out = [];
    const malhas = []; for (const id in D.grupos) { const m = D.grupos[id].mesh; if (m && m.visible) { m.userData.gid = id; malhas.push(m); } }
    for (const [x, y] of pts) {
      rc.setFromCamera(new T.Vector2(x / W * 2 - 1, -(y / H) * 2 + 1), D.camera);
      const hs = rc.intersectObjects(malhas, false).filter(h => !(D.S.planoAtivo && D.plano.distanceToPoint(h.point) < 0 && !['terreno','entorno_t','entorno','paisagem','guardas_s'].includes(h.object.userData.gid)));
      const h = hs[0];
      out.push(h ? [x, y, h.object.userData.gid, +(h.point.x + 100).toFixed(2), +(150 - h.point.z).toFixed(2), +h.point.y.toFixed(2)] : [x, y, null]);
    }
    return out;
  }, [+ax, +ay, +az_, +az, +el, +dist, pts.split(';').map(s => s.split(',').map(Number))]);
  r.forEach(l => console.log(JSON.stringify(l)));
  await b.close();
})();
