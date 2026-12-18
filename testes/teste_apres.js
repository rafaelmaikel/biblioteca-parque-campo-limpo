// modo apresentação (botão "apresentar") e percurso a pé: anda pelo roteiro inteiro com as teclas e com os botões da legenda e confere
// endereço, contagem, os cinco passos do mapa de aptidão (que abre ampliado e desvia da legenda), as plantas vistas de cima (quadro inteiro
// à vista, sem ficar atrás da legenda), a volta (o mapa abre no último passo), a saída com Esc e os erros.
// uso: node testes/teste_apres.js [L] [A] [prefixo das capturas]
const { chromium } = require('playwright');
(async () => {
  const [L = '1440', A = '900', pre = '_ver/apres'] = process.argv.slice(2);
  require('fs').mkdirSync(require('path').dirname(pre + '_x'), { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +L, height: +A } });
  const erros = [], falhas = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels|willReadFrequently/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 500)));
  p.on('response', r => { if (r.status() >= 400) erros.push(r.status() + ' ' + r.url().slice(-70)); });
  const confere = (cond, msg) => { if (!cond) falhas.push(msg); };
  await p.goto('http://localhost:' + (process.env.PORTA || 8765) + '/index.html#modelo');
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2400);
  const R = await p.evaluate(() => window.BPCL_DADOS.apresentacao), n = R.length;
  const D = await p.evaluate(() => ({ proj: window.BPCL_DADOS.projeto.folhas[0].id, ref: window.BPCL_DADOS.estudos.folhas[0].id, passos: (window.BPCL_DADOS.projeto.folhas.find(f => f.id === 'aptidao') || { blocos: [{ passos: [] }] }).blocos[0].passos.length }));
  // o endereço da primeira folha de cada aba é só o nome da aba
  const hashDe = id => !id ? '' : '#' + (id === 'projeto-' + D.proj ? 'projeto' : (id === 'estudos-' + D.ref ? 'estudos' : id));
  const est = () => p.evaluate(() => {
    const q = s => document.querySelector(s), r = e => { const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
    const hud = q('#hud'), app = q('#app'), o = { hash: location.hash, cls: app.className.replace(/^app ?/, ''), hud: !hud.hidden, conta: q('#hud-conta').textContent, tit: q('#hud-tit').textContent,
      x: q('#hud-x').hidden ? '' : q('#hud-x').textContent, ant: q('#hud-ant').disabled, prox: q('#hud-prox').disabled, painel: q('#painel').offsetWidth, W: innerWidth, H: innerHeight, rh: hud.hidden ? null : r(hud) };
    const m = q('.apt-mapa'); if (m) { o.mapa = r(m); o.esc = r(q('.apt-esc')); o.zoom = r(m.querySelector('.v-ctl')); o.pronto = m.classList.contains('pronto'); o.passo = (q('.apt-passos [aria-selected="true"]') || { dataset: {} }).dataset.passo; }
    // bolhas dos eixos à vista
    o.bolhas = [...document.querySelectorAll('.eixo')].filter(e => !e.hidden).map(r);
    // o quadro da planta, projetado na tela (os quatro cantos, no nível do corte)
    const dep = window.BPCL_DEPURA, pt = dep && dep.S.ativo;
    if (pt && pt.quadro && dep.camera) {
      const T = window.THREE, c = dep.camera, tela = q('#tela'), cw = tela.clientWidth, ch = tela.clientHeight, z = pt.eixos || pt.cota;
      c.updateMatrixWorld();
      o.quadro = [[pt.quadro[0], pt.quadro[1]], [pt.quadro[2], pt.quadro[3]]].map(k => { const v = new T.Vector3(k[0] - 100, z, 150 - k[1]).project(c); return [Math.round((v.x + 1) / 2 * cw), Math.round((1 - v.y) / 2 * ch)]; });
    }
    return o;
  });
  const cruza = (a, b) => a && b && a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

  await p.click('#bt-apres'); await p.waitForTimeout(2200);
  let e = await est(); console.log(JSON.stringify({ conta: e.conta, tit: e.tit, cls: e.cls }));
  confere(e.hud && e.conta === '1 / ' + n && /apresentando/.test(e.cls) && /com-hud/.test(e.cls) && e.ant && !e.prox, 'início da apresentação: ' + JSON.stringify(e));
  confere(await p.evaluate(() => document.querySelector('#bt-apres').getAttribute('aria-pressed')) === 'true', 'botão "apresentar" marcado');
  let capturas = 0;
  for (let i = 1; i < n; i++) {
    const id = R[i], mapa = id === 'projeto-aptidao';
    // alterna seta, PageDown (passador de slides) e o botão da legenda
    if (i % 3 === 0) await p.click('#hud-prox'); else await p.keyboard.press(i % 3 === 1 ? 'ArrowRight' : 'PageDown');
    await p.waitForTimeout(mapa ? 3600 : (/^planta|^corte|^d\d|explodida/.test(id) ? 2700 : 1900));
    e = await est();
    confere(e.hash === hashDe(id) && e.conta === (i + 1) + ' / ' + n && e.tit.length > 2, 'passo ' + (i + 1) + ' (' + id + '): ' + JSON.stringify({ hash: e.hash, conta: e.conta, tit: e.tit }));
    confere(/apresentando/.test(e.cls) && e.hud, 'continua apresentando em ' + id);
    if (mapa) {
      confere(/cheio/.test(e.cls) && e.painel === e.W && e.pronto, 'o mapa de aptidão abre ampliado: ' + JSON.stringify({ cls: e.cls, painel: e.painel }));
      for (let k = 0; k < D.passos; k++) {
        if (k) { await p.keyboard.press(k % 2 ? 'ArrowRight' : 'PageDown'); await p.waitForTimeout(k === D.passos - 1 ? 3300 : 1900); e = await est(); }
        confere(e.passo === String(k) && e.x.indexOf('Passo ' + (k + 1) + ' de ' + D.passos) === 0 && e.conta === (i + 1) + ' / ' + n && e.hash === '#projeto-aptidao', 'mapa, passo ' + (k + 1) + ': ' + JSON.stringify({ passo: e.passo, x: e.x, conta: e.conta }));
        confere(!cruza(e.esc, e.rh) && !cruza(e.zoom, e.rh), 'escala e zoom do mapa fora da legenda do roteiro, passo ' + (k + 1) + ': ' + JSON.stringify({ esc: e.esc, zoom: e.zoom, hud: e.rh }));
        if (k === 2 || k === D.passos - 1) await p.screenshot({ path: pre + '_mapa' + (k + 1) + '.png' });
      }
    } else {
      confere(!/cheio/.test(e.cls) && e.painel < e.W * .8, 'fora do mapa, o painel volta ao tamanho normal (' + id + '): ' + JSON.stringify({ cls: e.cls, painel: e.painel }));
      confere(!e.x, 'legenda sem a linha do mapa em ' + id + ': ' + e.x);
    }
    if (/^planta/.test(id)) {
      const livre = [0, 0, e.W - e.painel, e.rh[1]];      // à esquerda do painel e acima da legenda
      confere(/em-planta/.test(e.cls) && e.quadro && e.quadro[0][0] >= livre[0] && e.quadro[1][0] <= livre[2] + 1 && e.quadro[1][1] >= -1 && e.quadro[0][1] <= livre[3] + 1,
        'planta ' + id + ': o quadro cabe na área livre: ' + JSON.stringify({ quadro: e.quadro, livre }));
      confere(e.bolhas.length >= 10 && !e.bolhas.some(q => cruza(q, e.rh)), 'bolhas dos eixos à vista e fora da legenda em ' + id + ': ' + e.bolhas.length);
      if (capturas++ < 2) await p.screenshot({ path: pre + '_' + id + '.png' });
    }
    if (id === 'explodida') await p.screenshot({ path: pre + '_explodida.png' });
  }
  e = await est(); confere(e.prox && !e.ant, 'no último passo, o "próximo" fica desligado: ' + JSON.stringify({ ant: e.ant, prox: e.prox }));
  await p.screenshot({ path: pre + '_fim.png' });
  // volta até a folha do terreno e, mais um passo, ao mapa: abre no último passo, ampliado
  const it = R.indexOf('projeto-terreno');
  for (let i = n - 1; i > it; i--) { await p.keyboard.press(i % 2 ? 'ArrowLeft' : 'PageUp'); await p.waitForTimeout(700); }
  await p.waitForTimeout(1500); e = await est(); confere(e.hash === '#projeto-terreno' && e.conta === (it + 1) + ' / ' + n, 'volta até o terreno: ' + e.hash + ' ' + e.conta);
  await p.click('#hud-ant'); await p.waitForTimeout(3400); e = await est();
  confere(e.hash === '#projeto-aptidao' && e.passo === String(D.passos - 1) && /cheio/.test(e.cls) && e.x.indexOf('Passo ' + D.passos + ' de ' + D.passos) === 0, 'voltando, o mapa abre no último passo: ' + JSON.stringify({ hash: e.hash, passo: e.passo, x: e.x, cls: e.cls }));
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(1900); e = await est();
  confere(e.passo === String(D.passos - 2) && e.conta === (it) + ' / ' + n, 'e a seta para a esquerda anda pelos passos do mapa: ' + JSON.stringify({ passo: e.passo, conta: e.conta }));
  // Esc sai da apresentação; o mapa continua aberto, e a escala volta ao canto
  await p.keyboard.press('Escape'); await p.waitForTimeout(1200); e = await est();
  confere(!e.hud && !/apresentando|com-hud/.test(e.cls) && e.hash === '#projeto-aptidao', 'Esc sai da apresentação: ' + JSON.stringify({ hud: e.hud, cls: e.cls, hash: e.hash }));
  confere(e.esc && e.mapa && e.mapa[3] - e.esc[3] < 40, 'sem a legenda, a escala volta para o canto do mapa: ' + JSON.stringify({ esc: e.esc, mapa: e.mapa }));
  confere(await p.evaluate(() => document.querySelector('#bt-apres').getAttribute('aria-pressed')) === 'false', 'botão "apresentar" desmarcado');
  await p.keyboard.press('Escape'); await p.waitForTimeout(700); await p.keyboard.press('Escape'); await p.waitForTimeout(1300);
  e = await est(); confere(e.hash === '#modelo' && !/aberto|cheio/.test(e.cls), 'Esc de novo desfaz a ampliação e fecha a folha: ' + JSON.stringify({ hash: e.hash, cls: e.cls }));

  // percurso a pé (folha Partido): os passos andam com as setas e o Esc volta à vista geral
  await p.evaluate(() => { location.hash = 'projeto-partido'; }); await p.waitForTimeout(1900);
  const np = await p.evaluate(() => { const bt = document.querySelector('#p-texto [data-perc="0"]'); bt.scrollIntoView({ block: 'center' }); bt.click(); return document.querySelectorAll('#p-texto [data-perc]').length; });
  await p.waitForTimeout(2600); e = await est();
  confere(e.hud && /com-hud/.test(e.cls) && !/apresentando|aberto/.test(e.cls) && /^1 \/ \d+$/.test(e.conta) && e.x.length > 10, 'percurso a pé começa: ' + JSON.stringify({ cls: e.cls, conta: e.conta, np }));
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(2200); e = await est(); confere(/^2 \/ \d+$/.test(e.conta), 'percurso, segundo passo: ' + e.conta);
  await p.screenshot({ path: pre + '_percurso.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(1600); e = await est(); confere(!e.hud && !/com-hud/.test(e.cls), 'Esc sai do percurso');

  console.log(falhas.length ? 'FALHAS:\n - ' + falhas.join('\n - ') : 'apresentação sem falhas (' + n + ' passos do roteiro, ' + D.passos + ' do mapa)');
  console.log(erros.length ? 'ERROS:\n' + erros.slice(0, 12).join('\n') : 'sem erros');
  await b.close();
  process.exit(falhas.length || erros.length ? 1 : 0);
})();
