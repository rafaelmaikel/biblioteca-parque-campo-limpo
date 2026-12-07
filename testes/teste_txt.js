// aba "O projeto": abre pelo botão, passa pelos textos (abas, setas, índice, atalhos) e confere endereço, painel e erros
// uso: node teste_txt.js [L] [A] [toque] [prefixo das capturas]
const { chromium } = require('playwright');
(async () => {
  const [L = '1440', A = '900', toque = '0', pre = '_ver/txt'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1, hasTouch: toque === '1', isMobile: toque === '1' });
  const p = await ctx.newPage();
  const erros = [], falhas = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 500)));
  const confere = (cond, msg) => { if (!cond) falhas.push(msg); };
  await p.goto('http://localhost:' + (process.env.PORTA || 8765) + '/index.html#modelo');
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2600);
  const toca = async (sel) => { if (toque === '1') await p.tap(sel); else await p.click(sel); };
  await toca('#bt-projeto'); await p.waitForTimeout(1900);
  const est = async () => p.evaluate(() => ({
    hash: location.hash, aberto: document.querySelector('#app').classList.contains('aberto'), tipo: document.querySelector('#painel').dataset.tipo,
    titulo: document.querySelector('#p-titulo').textContent, conta: document.querySelector('#p-conta').textContent,
    abas: [...document.querySelectorAll('#p-abas button')].map(x => x.textContent + (x.getAttribute('aria-selected') === 'true' ? '*' : '')).join('|'),
    visor: getComputedStyle(document.querySelector('#visor')).display, imgs: document.querySelectorAll('#p-texto img').length,
    carregadas: [...document.querySelectorAll('#p-texto img')].filter(i => i.complete && i.naturalWidth > 0).length,
    rola: document.querySelector('#p-texto').scrollHeight > document.querySelector('#p-texto').clientHeight, alt: document.querySelector('#p-texto').clientHeight,
    estr: document.querySelector('#ch-estrutura').getAttribute('aria-pressed'), bt: document.querySelector('#bt-projeto').getAttribute('aria-expanded'),
    largTexto: (() => { const c = document.querySelector('.t-corpo'); return c ? Math.round(c.getBoundingClientRect().width) : 0; })(),
    sobra: document.documentElement.scrollWidth > document.documentElement.clientWidth }));
  let e = await est(); console.log(JSON.stringify(e));
  confere(e.aberto && e.tipo === 'texto' && e.hash === '#projeto' && e.visor === 'none' && e.conta === '1 / 5' && e.bt === 'true', 'abertura pelo botão');
  // rola até o fim para as figuras entrarem e confere se carregaram
  await p.evaluate(() => { const t = document.querySelector('#p-texto'); t.scrollTop = t.scrollHeight; }); await p.waitForTimeout(900);
  await p.evaluate(() => { document.querySelector('#p-texto').scrollTop = 0; }); await p.waitForTimeout(300);
  e = await est(); confere(e.imgs === 2 && e.carregadas === 2, 'mapas da motivação: ' + e.carregadas + '/' + e.imgs);
  await p.screenshot({ path: pre + '_1.png' });
  const ids = ['terreno', 'partido', 'estrutura', 'numeros'];
  for (let k = 0; k < ids.length; k++) {
    await toca('#p-prox'); await p.waitForTimeout(1700);
    if (ids[k] === 'partido') { await p.evaluate(() => { const t = document.querySelector('#p-texto'); t.scrollTop = t.scrollHeight; }); await p.waitForTimeout(1200); await p.evaluate(() => { document.querySelector('#p-texto').scrollTop = 0; }); await p.waitForTimeout(200); }
    e = await est(); console.log(JSON.stringify(e));
    confere(e.hash === '#projeto-' + ids[k] && e.conta === (k + 2) + ' / 5', 'endereço e contagem em ' + ids[k]);
    confere(e.estr === (ids[k] === 'estrutura' ? 'true' : 'false'), 'modo estrutura em ' + ids[k] + ': ' + e.estr);
    if (ids[k] === 'partido') confere(e.imgs === 6 && e.carregadas === 6, 'seis passos: ' + e.carregadas + '/' + e.imgs);
    confere(!e.sobra, 'página com sobra lateral em ' + ids[k]);
    await p.screenshot({ path: pre + '_' + (k + 2) + '.png' });
  }
  // volta ao começo pelo "próximo" (dá a volta), abre a terceira aba, usa um atalho para um ponto e volta pelo endereço
  await toca('#p-prox'); await p.waitForTimeout(900); e = await est(); confere(e.hash === '#projeto' && e.conta === '1 / 5', 'dá a volta ao primeiro texto');
  await p.evaluate(() => document.querySelectorAll('#p-abas button')[2].click()); await p.waitForTimeout(1300);
  e = await est(); confere(e.hash === '#projeto-partido', 'aba Partido');
  await p.evaluate(() => { const bt = document.querySelector('#p-texto [data-ir="corte-aa"]'); bt.scrollIntoView(); bt.click(); }); await p.waitForTimeout(2200);
  e = await est(); console.log(JSON.stringify(e)); confere(e.hash === '#corte-aa' && e.tipo === 'corte' && e.visor !== 'none' && e.bt === 'false', 'atalho para o corte AA');
  await p.evaluate(() => { location.hash = 'projeto-numeros'; }); await p.waitForTimeout(1800);
  e = await est(); confere(e.tipo === 'texto' && e.conta === '5 / 5' && e.titulo === 'O projeto em números', 'endereço #projeto-numeros');
  // fecha: volta tudo ao normal
  await toca('#p-fechar'); await p.waitForTimeout(1200);
  e = await p.evaluate(() => ({ hash: location.hash, aberto: document.querySelector('#app').classList.contains('aberto'), estr: document.querySelector('#ch-estrutura').getAttribute('aria-pressed'), bt: document.querySelector('#bt-projeto').getAttribute('aria-expanded') }));
  confere(!e.aberto && e.hash === '#modelo' && e.estr === 'false' && e.bt === 'false', 'fechamento: ' + JSON.stringify(e));
  // índice: os cinco textos aparecem antes das plantas
  await toca('#bt-indice'); await p.waitForTimeout(400);
  const ind = await p.evaluate(() => [...document.querySelectorAll('#indice button')].slice(0, 6).map(x => x.dataset.id));
  confere(ind.join(',') === 'projeto,projeto-terreno,projeto-partido,projeto-estrutura,projeto-numeros,planta-15', 'índice: ' + ind.join(','));
  await p.screenshot({ path: pre + '_indice.png' });
  await p.evaluate(() => document.querySelector('#indice button[data-id="projeto-estrutura"]').click()); await p.waitForTimeout(1900);
  e = await est(); confere(e.hash === '#projeto-estrutura' && e.estr === 'true', 'índice abre Estrutura e luz');
  await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  console.log(falhas.length ? 'FALHAS:\n' + falhas.join('\n') : 'roteiro sem falhas');
  console.log(erros.length ? erros.slice(0, 10).join('\n') : 'sem erros');
  await b.close();
})();
