// abertura (capa), menu de seções e créditos: abre sem endereço, entra no modelo, passa pelas seções e volta
// uso: node teste_capa.js [L] [A] [toque] [prefixo das capturas]
const { chromium } = require('playwright');
(async () => {
  const [L = '1440', A = '900', toque = '0', pre = '_ver/capa'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1, hasTouch: toque === '1', isMobile: toque === '1' });
  const p = await ctx.newPage();
  const erros = [], falhas = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 500)));
  const confere = (cond, msg) => { if (!cond) falhas.push(msg); };
  const toca = async (sel) => { if (toque === '1') await p.tap(sel); else await p.click(sel); };
  const est = async () => p.evaluate(() => ({ capa: document.querySelector('#app').classList.contains('na-capa'), hash: location.hash, aberto: document.querySelector('#app').classList.contains('aberto'),
    sec: [...document.querySelectorAll('.mi')].filter(x => x.getAttribute('aria-current') === 'page').map(x => x.textContent).join(','), titulo: document.querySelector('#p-titulo').textContent,
    doc: document.querySelector('#painel').dataset.doc || '', conta: document.querySelector('#p-conta').textContent, sobra: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    gira: !!(window.BPCL_DEPURA && window.BPCL_DEPURA.controls.autoRotate) }));
  await p.goto('http://localhost:' + (process.env.PORTA || 8765) + '/index.html');
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2800);
  let e = await est(); console.log(JSON.stringify(e));
  confere(e.capa && e.sec === 'Início' && !e.aberto && e.gira && !e.sobra, 'abre pela capa: ' + JSON.stringify(e));
  confere((await p.evaluate(() => document.querySelector('.capa-tit').textContent)) === 'Biblioteca-ParqueCampo Limpo', 'título da capa');
  await p.screenshot({ path: pre + '_1.png' });
  await toca('#capa-ir'); await p.waitForTimeout(1900);
  e = await est(); confere(!e.capa && e.sec === 'Modelo' && !e.gira, 'entra no modelo: ' + JSON.stringify(e));
  await p.screenshot({ path: pre + '_2.png' });
  await toca('#mi-creditos'); await p.waitForTimeout(1500);
  e = await est(); console.log(JSON.stringify(e)); confere(e.aberto && e.doc === 'creditos' && e.sec === 'Créditos' && e.hash === '#creditos' && e.titulo === 'Ficha técnica' && e.conta === '1 / 3', 'créditos: ' + JSON.stringify(e));
  await p.screenshot({ path: pre + '_3.png' });
  await toca('#p-prox'); await p.waitForTimeout(900);
  e = await est(); confere(e.hash === '#creditos-dedicatoria' && e.titulo === 'Dedicatória', 'dedicatória: ' + JSON.stringify(e));
  // o texto que o autor mandou em 07/12/2026, um parágrafo por linha, palavra por palavra
  const DED = ['À minha avó Maria Stella por sempre acreditar em mim.',
    'Ao professor Jaime Vega, pela orientação. Aos meus amigos Pedro Palma, Gustavo Teodoro e Rafael Delorenzo, pela amizade e pelo apoio.',
    'Ao Basquete Belas Artes, por fazer parte da minha história.',
    'A Tatiana Antonelli e Rodger Campos, por tudo o que me ensinaram sobre planejamento urbano.',
    'A Paulo Izuka, Rafael Sampaio e Nara Albiero, por tudo o que aprendi com vocês.',
    'Agradeço também aos Urbanos, meus colegas da Urban Systems.',
    'Por fim, a todos que fizeram parte da minha formação acadêmica, profissional e pessoal.'];
  const ded = await p.evaluate(() => [...document.querySelectorAll('.t-ded')].map(x => x.textContent));
  confere(JSON.stringify(ded) === JSON.stringify(DED), 'texto da dedicatória: ' + JSON.stringify(ded));
  await p.screenshot({ path: pre + '_4.png' });
  await toca('#p-prox'); await p.waitForTimeout(900);
  // a bibliografia completa do caderno: tantas entradas quantas os dados trazem
  const bib = await p.evaluate(() => ({ dom: document.querySelectorAll('.t-refs li').length, dados: window.BPCL_DADOS.creditos.folhas[2].blocos.reduce((t, bl) => t + (bl.t === 'refs' ? bl.itens.length : 0), 0) }));
  e = await est(); confere(e.hash === '#creditos-referencias' && bib.dom === bib.dados && bib.dom >= 20, 'bibliografia: ' + JSON.stringify(bib));
  await p.screenshot({ path: pre + '_5.png' });
  await toca('#bt-projeto'); await p.waitForTimeout(1500);
  e = await est(); confere(e.doc === 'projeto' && e.sec === 'O projeto' && e.hash === '#projeto', 'o projeto pelo menu: ' + JSON.stringify(e));
  await toca('#mi-modelo'); await p.waitForTimeout(1200);
  e = await est(); confere(!e.aberto && e.sec === 'Modelo', 'modelo pelo menu: ' + JSON.stringify(e));
  await toca('#mi-inicio'); await p.waitForTimeout(1700);
  e = await est(); confere(e.capa && e.sec === 'Início', 'volta à capa: ' + JSON.stringify(e));
  await toca('#capa-ler'); await p.waitForTimeout(1700);
  e = await est(); confere(!e.capa && e.doc === 'projeto' && e.aberto, 'ler o projeto pela capa: ' + JSON.stringify(e));
  await toca('#mi-inicio'); await p.waitForTimeout(1700);
  await p.screenshot({ path: pre + '_6.png' });
  await toca('#capa-cred'); await p.waitForTimeout(1700);
  e = await est(); confere(!e.capa && e.doc === 'creditos' && e.aberto && e.hash === '#creditos', 'créditos pela capa: ' + JSON.stringify(e));
  await toca('#mi-inicio'); await p.waitForTimeout(1700);
  await toca('#capa-ref'); await p.waitForTimeout(1700);
  e = await est(); confere(!e.capa && e.doc === 'estudos' && e.aberto && e.hash === '#estudos' && e.sec === 'Referências', 'referências pela capa: ' + JSON.stringify(e));
  await p.evaluate(() => { location.hash = 'creditos-dedicatoria'; }); await p.waitForTimeout(1300);
  e = await est(); confere(e.titulo === 'Dedicatória' && e.sec === 'Créditos', 'endereço da dedicatória');
  await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  console.log(falhas.length ? 'FALHAS:\n' + falhas.join('\n') : 'roteiro sem falhas');
  console.log(erros.length ? erros.slice(0, 10).join('\n') : 'sem erros');
  await b.close();
})();
