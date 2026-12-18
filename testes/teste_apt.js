// folha "Aptidão" (mapa de aptidão): abre pelo endereço e pela aba, passa pelos passos (abas, botões e setas do teclado), aproxima as
// cinco áreas, confere o lote sob o cursor, a volta pelo teclado (abre no último passo), o painel ampliado, a saída da folha e os erros
// uso: node teste_apt.js [L] [A] [toque] [prefixo das capturas]
const { chromium } = require('playwright');
(async () => {
  const [L = '1440', A = '900', toque = '0', pre = '_ver/apt'] = process.argv.slice(2);
  require('fs').mkdirSync(require('path').dirname(pre + '_x'), { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1, hasTouch: toque === '1', isMobile: toque === '1' });
  const p = await ctx.newPage();
  const erros = [], falhas = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels|willReadFrequently/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 500)));
  const confere = (cond, msg) => { if (!cond) falhas.push(msg); };
  const toca = async (sel) => { if (toque === '1') await p.tap(sel); else await p.click(sel); };
  await p.goto('http://localhost:' + (process.env.PORTA || 8765) + '/index.html#projeto');
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2200);
  const est = () => p.evaluate(() => {
    const m = document.querySelector('.apt-mapa'), cv = m && m.querySelector('canvas'), sel = document.querySelector('.apt-passos [aria-selected="true"]');
    let tinta = -1;
    if (cv && cv.width) { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++; tinta = Math.round(n / (d.length / 16) * 100); }
    return { hash: location.hash, conta: document.querySelector('#p-conta').textContent, titulo: document.querySelector('#p-titulo').textContent, quadro: document.querySelector('#painel').dataset.quadro || '',
      pronto: !!(m && m.classList.contains('pronto')), passo: sel ? sel.dataset.passo : '', tit: (document.querySelector('.apt-rola h3') || {}).textContent || '', tinta,
      rot: cv ? cv.getAttribute('aria-label') : '', escala: (document.querySelector('.apt-esc span') || {}).textContent || '', areas: document.querySelectorAll('.apt-areas button').length,
      ativa: (document.querySelector('.apt-areas [aria-pressed="true"]') || { dataset: {} }).dataset.area || '', nav: [...document.querySelectorAll('.apt-nav button')].map(x => x.textContent).join('|'),
      sobra: document.documentElement.scrollWidth > document.documentElement.clientWidth };
  });
  // 1) pela aba, a partir da Motivação; o atalho "Mapa de aptidão" do fim da Motivação leva à mesma folha
  const N = await p.evaluate(() => window.BPCL_DADOS.projeto.folhas.length);      // folhas de "O projeto" (a do mapa é a segunda)
  let e = await est(); confere(e.conta === '1 / ' + N && !e.quadro, 'Motivação é a 1 de ' + N + ': ' + JSON.stringify(e));
  await p.evaluate(() => { const bt = document.querySelector('#p-texto [data-ir="projeto-aptidao"]'); bt.scrollIntoView(); bt.click(); });
  await p.waitForFunction(() => document.querySelector('.apt-mapa.pronto'), null, { timeout: 60000 }); await p.waitForTimeout(900);
  e = await est(); console.log(JSON.stringify(e));
  confere(e.hash === '#projeto-aptidao' && e.conta === '2 / ' + N && e.titulo === 'Mapa de aptidão' && e.quadro === '1' && e.passo === '0' && e.tinta > 5, 'abertura da folha pelo atalho: ' + JSON.stringify(e));
  confere(e.escala === '10 km' || e.escala === '20 km' || e.escala === '5 km', 'escala na vista da cidade: ' + e.escala);
  await p.screenshot({ path: pre + '_1.png' });
  // 2) setas do teclado: passam pelos cinco passos e só então trocam de folha
  const tits = [];
  for (let k = 1; k <= 4; k++) { await p.keyboard.press('ArrowRight'); await p.waitForTimeout(k === 4 ? 2600 : 1500); e = await est(); tits.push(e.tit); confere(e.passo === String(k) && e.hash === '#projeto-aptidao', 'seta para a direita, passo ' + (k + 1) + ': ' + JSON.stringify(e)); }
  console.log(tits.join(' | '));
  confere(e.escala === '50 m' || e.escala === '100 m' || e.escala === '200 m' || e.escala === '20 m', 'escala no terreno: ' + e.escala);
  confere(/O terreno/.test(e.nav), 'último passo oferece O terreno: ' + e.nav);
  await p.screenshot({ path: pre + '_5.png' });
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(1500); e = await est();
  confere(e.hash === '#projeto-terreno' && e.conta === '3 / ' + N && !e.quadro && !e.pronto, 'depois do último passo, a seta abre O terreno: ' + JSON.stringify(e));
  await p.keyboard.press('ArrowLeft'); await p.waitForFunction(() => document.querySelector('.apt-mapa.pronto'), null, { timeout: 20000 }); await p.waitForTimeout(1200); e = await est();
  confere(e.hash === '#projeto-aptidao' && e.passo === '4', 'voltando pelo teclado, a folha abre no último passo: ' + JSON.stringify(e));
  for (let k = 3; k >= 0; k--) { await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(900); }
  e = await est(); confere(e.passo === '0' && e.hash === '#projeto-aptidao', 'setas para a esquerda até o primeiro passo: ' + JSON.stringify(e));
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(1300); e = await est(); confere(e.hash === '#projeto' && e.conta === '1 / ' + N, 'antes do primeiro passo, a seta volta à Motivação: ' + JSON.stringify(e));
  // 3) botão "próximo" do rodapé: troca de folha direto; a folha abre no primeiro passo
  await toca('#p-prox'); await p.waitForFunction(() => document.querySelector('.apt-mapa.pronto'), null, { timeout: 20000 }); await p.waitForTimeout(900); e = await est();
  confere(e.hash === '#projeto-aptidao' && e.passo === '0', 'próximo do rodapé abre a folha no primeiro passo: ' + JSON.stringify(e));
  // 4) abas dos passos e botões do texto
  await toca('.apt-passos button[data-passo="2"]'); await p.waitForTimeout(1300); e = await est();
  confere(e.passo === '2' && /cruzamento/.test(e.tit), 'aba do passo 3: ' + JSON.stringify(e));
  const nums = await p.evaluate(() => [...document.querySelectorAll('.apt-num dt')].map(x => x.textContent).join(' '));
  confere(nums === '10.170 836 3.758', 'números do caderno no passo 3: ' + nums);
  // lote sob o cursor (só com mouse)
  if (toque !== '1') {
    const r = await p.evaluate(() => { const q = document.querySelector('.apt-mapa').getBoundingClientRect(); return [q.left, q.top, q.width, q.height]; });
    let dica = '';
    for (let y = r[1] + r[3] * .25; y < r[1] + r[3] * .5 && !dica; y += 8) for (let x = r[0] + r[2] * .25; x < r[0] + r[2] * .8; x += 6) {
      await p.mouse.move(x, y); dica = await p.evaluate(() => { const d = document.querySelector('.apt-dica'); return d.hidden ? '' : d.textContent; }); if (dica) break;
    }
    console.log('lote sob o cursor:', dica);
    confere(/ · (altíssima aptidão|alta aptidão|aptidão condicionada)$/.test(dica), 'dica do lote sob o cursor: ' + dica);
    // roda do mouse aproxima e o botão "cidade" volta
    await p.mouse.move(r[0] + r[2] * .5, r[1] + r[3] * .35); await p.mouse.wheel(0, -900); await p.waitForTimeout(500);
    const e1 = await est(); await toca('.apt-mapa [data-z="0"]'); await p.waitForTimeout(1400); const e2 = await est();
    confere(e1.escala !== e2.escala, 'roda aproxima e "cidade" volta: ' + e1.escala + ' -> ' + e2.escala);
    await p.mouse.move(5, 5);
  }
  await toca('.apt-nav [data-anda="1"]'); await p.waitForTimeout(1900); e = await est();
  confere(e.passo === '3' && e.areas === 5, 'botão do texto leva às cinco áreas: ' + JSON.stringify(e));
  const nomes = await p.evaluate(() => [...document.querySelectorAll('.apt-areas span')].map(x => x.textContent).join(', '));
  confere(nomes === 'Campo Limpo, Jardim São Luiz, Ermelino Matarazzo, Jardim Ângela, Capão Redondo', 'nomes das áreas como no caderno: ' + nomes);
  await p.screenshot({ path: pre + '_4.png' });
  for (const k of [2, 4, 0]) {
    await p.evaluate((k) => { const bt = document.querySelector('.apt-areas button[data-area="' + k + '"]'); bt.scrollIntoView({ block: 'nearest' }); bt.click(); }, k); await p.waitForTimeout(2500); e = await est();
    confere(e.ativa === String(k) && /^(20|50|100|200) m$/.test(e.escala), 'área ' + (k + 1) + ' de perto: ' + JSON.stringify({ ativa: e.ativa, escala: e.escala }));
    if (k === 2) await p.screenshot({ path: pre + '_area3.png' });
  }
  const fotos = await p.evaluate(() => performance.getEntriesByType('resource').filter(x => /apt_(area_\d|terreno)\.webp/.test(x.name)).length);
  console.log('fotos aéreas pedidas:', fotos);
  // 5) painel ampliado e volta
  await p.evaluate(() => document.querySelector('#p-cheio').click()); await p.waitForTimeout(1100);
  const amp = await p.evaluate(() => { const m = document.querySelector('.apt-mapa').getBoundingClientRect(); return { cheio: document.querySelector('#app').classList.contains('cheio'), l: Math.round(m.width), a: Math.round(m.height), x: Math.round(m.left), W: innerWidth, H: innerHeight }; });
  console.log('ampliado:', JSON.stringify(amp));
  confere(amp.cheio && amp.l > 200 && amp.a > 160, 'painel ampliado: ' + JSON.stringify(amp));
  if (+L >= 900 && +L > +A && +A > 520) confere(amp.x <= 1 && amp.a === amp.H, 'ampliado em tela larga: o mapa ocupa a altura toda, à esquerda: ' + JSON.stringify(amp));
  await p.screenshot({ path: pre + '_amp.png' });
  await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  confere(await p.evaluate(() => !document.querySelector('#app').classList.contains('cheio') && document.querySelector('#app').classList.contains('aberto')), 'Esc sai do ampliado e mantém a folha');
  // 6) sai da folha: para um ponto, pelo endereço, e fecha
  await p.evaluate(() => { location.hash = 'planta-22'; }); await p.waitForTimeout(2300);
  e = await est(); confere(e.hash === '#planta-22' && !e.quadro && !e.pronto, 'do mapa para uma planta: ' + JSON.stringify(e));
  await p.evaluate(() => { location.hash = 'projeto-aptidao'; }); await p.waitForFunction(() => document.querySelector('.apt-mapa.pronto'), null, { timeout: 20000 }); await p.waitForTimeout(900);
  e = await est(); confere(e.passo === '0' && e.quadro === '1' && e.tinta > 5, 'de volta pelo endereço: ' + JSON.stringify(e));
  await toca('#p-fechar'); await p.waitForTimeout(1100);
  const fim = await p.evaluate(() => ({ hash: location.hash, aberto: document.querySelector('#app').classList.contains('aberto'), quadro: document.querySelector('#painel').dataset.quadro || '' }));
  confere(!fim.aberto && fim.hash === '#modelo' && !fim.quadro, 'fechamento: ' + JSON.stringify(fim));
  confere(!e.sobra, 'página com sobra lateral');
  console.log(falhas.length ? 'FALHAS:\n - ' + falhas.join('\n - ') : 'tudo certo');
  console.log(erros.length ? 'ERROS NO CONSOLE:\n' + erros.join('\n') : 'sem erros no console');
  await b.close();
  process.exit(falhas.length || erros.length ? 1 : 0);
})();
