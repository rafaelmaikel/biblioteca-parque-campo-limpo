// cópia offline (um arquivo só, aberto do disco): pontos, camadas, textos, explodida, créditos e nenhum pedido à internet
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const erros = [];
  p.on('console', m => { if (m.type() === 'error') erros.push(m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 300)));
  p.on('requestfailed', r => erros.push('falhou: ' + r.url().slice(0, 120)));
  const reqs = []; p.on('request', r => { if (!r.url().startsWith('file:') && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) reqs.push(r.url().slice(0, 100)); });
  const t0 = Date.now();
  await p.goto('file://' + require('path').resolve('dist/offline/Biblioteca-Parque_Campo_Limpo_3D.html') + '#planta-34');      // rodar da pasta do projeto
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 60000 });
  console.log('estado', await p.evaluate(() => document.querySelector('#app').dataset.estado), 'em', Date.now() - t0, 'ms');
  await p.waitForTimeout(2500);
  console.log('prancha pronta?', await p.evaluate(() => document.querySelector('#visor').classList.contains('pronto')), '| fonte Poppins carregada?', await p.evaluate(() => document.fonts.check('600 14px Poppins')));
  await p.screenshot({ path: '_ver/off_p34.png' });
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(2500);
  await p.screenshot({ path: '_ver/off_aa.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(1200);
  for (const c of ['mobiliario', 'paisagismo', 'luz']) { await p.click('#ch-' + c); await p.waitForTimeout(400); }
  await p.waitForFunction(() => !document.querySelector('.chip[aria-busy="true"]'), null, { timeout: 60000 });
  await p.waitForTimeout(2000);
  console.log('camadas:', await p.evaluate(() => [...document.querySelectorAll('.chip')].map(c => c.textContent + ':' + c.getAttribute('aria-pressed')).join(' ')), '| grupos', await p.evaluate(() => Object.keys(window.BPCL_DEPURA.grupos).length), '| rótulos', await p.evaluate(() => document.querySelectorAll('.rot:not([hidden])').length));
  await p.screenshot({ path: '_ver/off_camadas.png' });
  // aba "O projeto": os mapas e os seis passos vêm embutidos no arquivo
  for (const c of ['mobiliario', 'paisagismo', 'luz']) { await p.click('#ch-' + c); await p.waitForTimeout(300); }
  const figs = async () => p.evaluate(async () => { const t = document.querySelector('#p-texto'); t.scrollTop = t.scrollHeight; await new Promise(r => setTimeout(r, 900));
    const im = [...t.querySelectorAll('img')]; return im.filter(i => i.complete && i.naturalWidth > 0).length + '/' + im.length; });
  await p.click('#bt-projeto'); await p.waitForTimeout(1800);
  const f1 = await figs();
  await p.evaluate(() => { location.hash = 'projeto-partido'; }); await p.waitForTimeout(1800);
  const f3 = await figs();
  console.log('textos: tipo', await p.evaluate(() => document.querySelector('#painel').dataset.tipo), '| título', await p.evaluate(() => document.querySelector('#p-titulo').textContent), '| mapas', f1, '| passos', f3);
  await p.screenshot({ path: '_ver/off_texto.png' });
  // axonometria explodida: as faixas por nível também vêm embutidas
  await p.evaluate(() => { location.hash = 'explodida'; }); await p.waitForTimeout(5200);
  console.log('explodida:', await p.evaluate(() => document.querySelector('#app').classList.contains('explodida')), '| rótulos de nível', await p.evaluate(() => [...document.querySelectorAll('.rot-niv')].filter(e => !e.hidden).length));
  await p.screenshot({ path: '_ver/off_explodida.png' });
  await p.evaluate(() => { location.hash = 'creditos-dedicatoria'; });
  // o volume se remonta em cerca de 2,3 s; em máquina lenta leva mais, então o teste espera a classe sair
  await p.waitForFunction(() => !document.querySelector('#app').classList.contains('explodida'), null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(900);
  console.log('créditos:', await p.evaluate(() => document.querySelector('#p-titulo').textContent), '| explodida ainda?', await p.evaluate(() => document.querySelector('#app').classList.contains('explodida')));
  console.log('pedidos externos:', reqs.length ? reqs : 'nenhum'); console.log(erros.length ? erros.join('\n') : 'sem erros');
  await b.close();
})();
