// endereços e botão "voltar": sem nada = abertura; #modelo = volume; #id = ponto ou texto aberto
// uso: node teste_nav.js [L] [A]
const { chromium } = require('playwright');
(async () => {
  const [L = '1280', A = '800'] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1 });
  const erros = [], falhas = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 500)));
  const base = 'http://localhost:' + (process.env.PORTA || 8765) + '/index.html';
  const est = async () => p.evaluate(() => ({ capa: document.querySelector('#app').classList.contains('na-capa'), hash: location.hash.replace(/^#$/, ''), aberto: document.querySelector('#app').classList.contains('aberto'),
    sec: [...document.querySelectorAll('.mi')].filter(x => x.getAttribute('aria-current') === 'page').map(x => x.textContent).join(','), titulo: document.querySelector('#p-titulo').textContent }));
  const confere = (cond, msg, e) => { if (!cond) falhas.push(msg + ': ' + JSON.stringify(e)); };
  const pronto = async () => { await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 }); await p.waitForTimeout(2400); };

  await p.goto(base); await pronto();
  let e = await est(); confere(e.capa && e.hash === '' && e.sec === 'Início', '1 abre pela capa, sem endereço', e);
  await p.click('#capa-ir'); await p.waitForTimeout(1700);
  e = await est(); confere(!e.capa && e.hash === '#modelo' && e.sec === 'Modelo' && !e.aberto, '2 explorar leva a #modelo', e);
  await p.click('.regua button[data-id="planta-22"]'); await p.waitForTimeout(1900);
  e = await est(); confere(e.hash === '#planta-22' && e.aberto && e.sec === 'Modelo', '3 planta +22,00', e);
  await p.goBack(); await p.waitForTimeout(1500);
  e = await est(); confere(e.hash === '#modelo' && !e.aberto && !e.capa, '4 voltar fecha a planta', e);
  await p.goBack(); await p.waitForTimeout(1700);
  e = await est(); confere(e.hash === '' && e.capa && e.sec === 'Início', '5 voltar chega à capa', e);
  await p.goForward(); await p.waitForTimeout(1700);
  e = await est(); confere(e.hash === '#modelo' && !e.capa && e.sec === 'Modelo', '6 avançar volta ao modelo', e);
  await p.click('#mi-creditos'); await p.waitForTimeout(1500);
  e = await est(); confere(e.hash === '#creditos' && e.aberto && e.sec === 'Créditos', '7 créditos', e);
  await p.click('#mi-inicio'); await p.waitForTimeout(1700);
  e = await est(); confere(e.hash === '' && e.capa && !e.aberto && e.sec === 'Início', '8 Início fecha os créditos e mostra a capa', e);
  await p.goBack(); await p.waitForTimeout(1700);
  e = await est(); confere(e.hash === '#creditos' && e.aberto && !e.capa && e.sec === 'Créditos', '9 voltar reabre os créditos', e);
  await p.keyboard.press('Escape'); await p.waitForTimeout(1200);
  e = await est(); confere(e.hash === '#modelo' && !e.aberto && e.sec === 'Modelo', '10 Esc fecha e fica no modelo', e);
  await p.evaluate(() => { location.hash = 'nao-existe'; }); await p.waitForTimeout(900);
  e = await est(); confere(e.hash === '#modelo' && !e.capa, '11 endereço desconhecido vira #modelo', e);
  // da capa, "Ler o projeto" abre o texto; voltar retorna à capa
  await p.click('#mi-inicio'); await p.waitForTimeout(1500);
  await p.click('#capa-ler'); await p.waitForTimeout(1700);
  e = await est(); confere(e.hash === '#projeto' && e.aberto && !e.capa && e.sec === 'O projeto', '12 ler o projeto pela capa', e);
  await p.goBack(); await p.waitForTimeout(1700);
  e = await est(); confere(e.hash === '' && e.capa && !e.aberto, '13 voltar do texto chega à capa', e);
  // endereços diretos
  await p.goto('about:blank'); await p.goto(base + '#modelo'); await pronto();
  e = await est(); confere(!e.capa && e.hash === '#modelo' && e.sec === 'Modelo', '14 #modelo direto marca a seção', e);
  await p.goto('about:blank'); await p.goto(base + '#explodida'); await pronto(); await p.waitForTimeout(3500);
  e = await est(); confere(!e.capa && e.aberto && e.titulo === 'Axonometria explodida' && e.sec === 'Modelo', '15 #explodida direto', e);
  confere(await p.evaluate(() => document.querySelector('#app').classList.contains('explodida')), '15b explodida ligada', e);
  await p.click('#mi-inicio'); await p.waitForTimeout(3600);
  e = await est(); confere(e.capa && e.hash === '' && !e.aberto, '16 Início a partir da explodida', e);
  confere(!(await p.evaluate(() => document.querySelector('#app').classList.contains('explodida'))), '16b explodida desligada na capa', e);
  await p.screenshot({ path: '_ver/t15/nav_capa_depois_explodida.png' });
  await p.goto('about:blank'); await p.goto(base + '#creditos-dedicatoria'); await pronto();
  e = await est(); confere(!e.capa && e.aberto && e.titulo === 'Dedicatória' && e.sec === 'Créditos', '17 dedicatória direto', e);
  console.log(falhas.length ? 'FALHAS:\n' + falhas.join('\n') : 'roteiro sem falhas');
  console.log(erros.length ? erros.slice(0, 10).join('\n') : 'sem erros');
  await b.close();
})();
