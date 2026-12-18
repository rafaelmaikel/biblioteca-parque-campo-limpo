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
  // mapa de aptidão: os lotes, o zoneamento e as fotos aéreas também vêm embutidos
  await p.evaluate(() => { location.hash = 'projeto-aptidao'; });
  await p.waitForFunction(() => document.querySelector('.apt-mapa.pronto'), null, { timeout: 60000 }); await p.waitForTimeout(1200);
  await p.evaluate(() => document.querySelector('.apt-passos button[data-passo="4"]').click()); await p.waitForTimeout(3200);
  const apt = await p.evaluate(() => { const cv = document.querySelector('.apt-mapa canvas'), d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++;
    return { tinta: Math.round(n / (d.length / 16) * 100), escala: document.querySelector('.apt-esc span').textContent, credito: !document.querySelector('.apt-cred').hidden, titulo: document.querySelector('.apt-rola h3').textContent }; });
  console.log('mapa de aptidão:', JSON.stringify(apt));
  await p.screenshot({ path: '_ver/off_aptidao.png' });
  // referências e caixa de imagem: as figuras vêm embutidas; a cópia offline não leva os ladrilhos de alta resolução, então a caixa abre a imagem normal
  await p.evaluate(() => { location.hash = 'estudos-leon'; }); await p.waitForTimeout(1800);
  const fr = await figs();
  await p.evaluate(() => { location.hash = 'planta-26'; }); await p.waitForTimeout(2800);
  const rv = await p.evaluate(() => { const r = document.querySelector('#visor').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await p.mouse.click(rv[0], rv[1]); await p.waitForTimeout(1600);
  const cx = await p.evaluate(() => ({ aberta: document.querySelector('#caixa').open, imagem: document.querySelector('#cx-img').naturalWidth > 0, ladrilhos: !document.querySelector('#cx-hq').hidden, conta: document.querySelector('#cx-conta').textContent }));
  console.log('referências: figuras', fr, '| caixa de imagem:', JSON.stringify(cx));
  await p.screenshot({ path: '_ver/off_caixa.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  // apresentação: começa, anda três passos (o terceiro é o mapa de aptidão, ampliado) e sai
  await p.evaluate(() => { location.hash = 'modelo'; }); await p.waitForTimeout(1500);
  await p.click('#bt-apres'); await p.waitForTimeout(1800);
  for (let k = 0; k < 2; k++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(k ? 3200 : 1900); }
  console.log('apresentação:', await p.evaluate(() => JSON.stringify({ conta: document.querySelector('#hud-conta').textContent, tit: document.querySelector('#hud-tit').textContent, x: document.querySelector('#hud-x').textContent, cheio: document.querySelector('#app').classList.contains('cheio'), mapa: !!document.querySelector('.apt-mapa.pronto') })));
  await p.screenshot({ path: '_ver/off_apres.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(900); await p.keyboard.press('Escape'); await p.waitForTimeout(600); await p.keyboard.press('Escape'); await p.waitForTimeout(900);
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
