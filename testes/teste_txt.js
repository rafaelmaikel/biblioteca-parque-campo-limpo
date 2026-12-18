// abas de texto ("O projeto" e "Referências"): abre pelo menu, passa por todas as folhas (rodapé, abas, índice, atalhos) e confere
// endereço, contagem, figuras, blocos (áreas, programa, galeria, mapas sobrepostos, percurso), a caixa de imagem e os erros.
// As contagens saem dos dados da página, para o teste não ficar velho quando entra uma folha.
// uso: node testes/teste_txt.js [L] [A] [toque] [prefixo das capturas]
const { chromium } = require('playwright');
(async () => {
  const [L = '1440', A = '900', toque = '0', pre = '_ver/txt'] = process.argv.slice(2);
  require('fs').mkdirSync(require('path').dirname(pre + '_x'), { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +L, height: +A }, deviceScaleFactor: 1, hasTouch: toque === '1', isMobile: toque === '1' });
  const p = await ctx.newPage();
  const erros = [], falhas = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels|willReadFrequently/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 500)));
  p.on('response', r => { if (r.status() >= 400) erros.push(r.status() + ' ' + r.url().slice(-70)); });
  const confere = (cond, msg) => { if (!cond) falhas.push(msg); };
  await p.goto('http://localhost:' + (process.env.PORTA || 8765) + '/index.html#modelo');
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(2600);
  const toca = async (sel) => { if (toque === '1') await p.tap(sel); else await p.click(sel); };
  const D = await p.evaluate(() => ({ proj: window.BPCL_DADOS.projeto.folhas.map(f => f.id), ref: window.BPCL_DADOS.estudos.folhas.map(f => f.id), pts: window.BPCL_DADOS.pontos.map(q => q.id) }));
  const N = D.proj.length;
  const est = async () => p.evaluate(() => ({
    hash: location.hash, aberto: document.querySelector('#app').classList.contains('aberto'), tipo: document.querySelector('#painel').dataset.tipo,
    titulo: document.querySelector('#p-titulo').textContent, conta: document.querySelector('#p-conta').textContent,
    visor: getComputedStyle(document.querySelector('#visor')).display, imgs: document.querySelectorAll('#p-texto img').length,
    carregadas: [...document.querySelectorAll('#p-texto img')].filter(i => i.complete && i.naturalWidth > 0).length,
    estr: document.querySelector('#ch-estrutura').getAttribute('aria-pressed'), bt: document.querySelector('#bt-projeto').getAttribute('aria-expanded'),
    ref: document.querySelector('#mi-referencias').getAttribute('aria-expanded'),
    sobra: document.documentElement.scrollWidth > document.documentElement.clientWidth }));
  // rola a folha até o fim, devagar, para as figuras (que só descem quando chegam perto) entrarem
  const rola = async () => {
    for (let k = 0; k < 14; k++) {
      const fim = await p.evaluate(() => { const t = document.querySelector('#p-texto'); t.scrollTop += Math.max(200, t.clientHeight * .8); return t.scrollTop + t.clientHeight >= t.scrollHeight - 4; });
      await p.waitForTimeout(260); if (fim) break;
    }
    await p.waitForTimeout(700); const e = await est();
    await p.evaluate(() => { document.querySelector('#p-texto').scrollTop = 0; }); await p.waitForTimeout(200);
    return e;
  };

  // ---------- O projeto ----------
  await toca('#bt-projeto'); await p.waitForTimeout(1900);
  let e = await est(); console.log(JSON.stringify(e));
  confere(e.aberto && e.tipo === 'texto' && e.hash === '#projeto' && e.visor === 'none' && e.conta === '1 / ' + N && e.bt === 'true', 'abertura pelo botão: ' + JSON.stringify(e));
  e = await rola(); confere(e.imgs >= 2 && e.carregadas === e.imgs, 'figuras da motivação: ' + e.carregadas + '/' + e.imgs);
  confere(await p.evaluate(() => !!document.querySelector('#p-texto .t-sobre input[type=range]') && !!document.querySelector('#p-texto [data-ir="projeto-aptidao"]')), 'motivação: mapas sobrepostos e atalho para o mapa de aptidão');
  await p.screenshot({ path: pre + '_1.png' });
  for (let k = 1; k < N; k++) {
    const id = D.proj[k];
    // na folha do mapa de aptidão, o "próximo" passa primeiro pelos cinco passos do mapa
    if (D.proj[k - 1] === 'aptidao') for (let j = 0; j < 4; j++) { await toca('#p-prox'); await p.waitForTimeout(j === 3 ? 2400 : 1300); }
    await toca('#p-prox'); await p.waitForTimeout(1700);
    e = await rola(); console.log(JSON.stringify(e));
    confere(e.hash === '#projeto-' + id && e.conta === (k + 1) + ' / ' + N, 'endereço e contagem em ' + id + ': ' + e.hash + ' ' + e.conta);
    confere(e.carregadas === e.imgs, 'figuras em ' + id + ': ' + e.carregadas + '/' + e.imgs);
    confere(e.estr === (id === 'estrutura' ? 'true' : 'false'), 'modo estrutura em ' + id + ': ' + e.estr);
    confere(!e.sobra, 'página com sobra lateral em ' + id);
    if (id === 'aptidao') confere(await p.evaluate(() => !!document.querySelector('.apt-mapa.pronto')), 'mapa de aptidão pronto');
    if (id === 'terreno') confere(await p.evaluate(() => document.querySelectorAll('#p-texto .t-fotos figure').length >= 2 && !!document.querySelector('#p-texto .t-tab table')), 'terreno: fotos de localização e tabela de parâmetros');
    if (id === 'partido') confere(e.imgs >= 6 && await p.evaluate(() => !!document.querySelector('#p-texto [data-perc]')), 'partido: seis passos e o percurso a pé');
    if (id === 'areas') {
      const q = await p.evaluate(() => ({ niveis: document.querySelectorAll('#p-texto .t-areas .a-l').length, setores: document.querySelectorAll('#p-texto .t-prog details').length }));
      confere(q.niveis === 7 && q.setores >= 6, 'áreas por nível e programa por setor: ' + JSON.stringify(q));
    }
    if (id === 'imagens') {
      // a galeria abre a caixa de imagem; as setas passam pelas imagens e o Esc fecha
      const n = await p.evaluate(() => document.querySelectorAll('#p-texto [data-gal]').length); confere(n >= 4, 'galeria com ' + n + ' imagens');
      await p.evaluate(() => { const bt = document.querySelector('#p-texto [data-gal="1"]'); bt.scrollIntoView({ block: 'center' }); bt.click(); }); await p.waitForTimeout(1200);
      let c = await p.evaluate(() => ({ aberta: document.querySelector('#caixa').open, conta: document.querySelector('#cx-conta').textContent, ok: document.querySelector('#cx-img').naturalWidth > 0 }));
      confere(c.aberta && c.conta === '2 / ' + n && c.ok, 'caixa de imagem aberta na segunda: ' + JSON.stringify(c));
      await p.keyboard.press('ArrowRight'); await p.waitForTimeout(700);
      c = await p.evaluate(() => document.querySelector('#cx-conta').textContent); confere(c === '3 / ' + n, 'seta passa para a terceira imagem: ' + c);
      await p.screenshot({ path: pre + '_caixa.png' });
      await p.keyboard.press('Escape'); await p.waitForTimeout(500);
      confere(await p.evaluate(() => !document.querySelector('#caixa').open && location.hash === '#projeto-imagens'), 'Esc fecha a caixa e a folha continua aberta');
    }
    await p.screenshot({ path: pre + '_' + (k + 1) + '.png' });
  }
  // depois da última folha, o "próximo" dá a volta
  await toca('#p-prox'); await p.waitForTimeout(1300); e = await est(); confere(e.hash === '#projeto' && e.conta === '1 / ' + N, 'dá a volta ao primeiro texto: ' + e.hash + ' ' + e.conta);
  // aba Partido, atalho para um ponto e volta pelo endereço
  const kp = D.proj.indexOf('partido');
  await p.evaluate((k) => document.querySelectorAll('#p-abas button')[k].click(), kp); await p.waitForTimeout(1300);
  e = await est(); confere(e.hash === '#projeto-partido', 'aba Partido: ' + e.hash);
  await p.evaluate(() => { const bt = document.querySelector('#p-texto [data-ir="corte-aa"]'); bt.scrollIntoView(); bt.click(); }); await p.waitForTimeout(2200);
  e = await est(); console.log(JSON.stringify(e)); confere(e.hash === '#corte-aa' && e.tipo === 'corte' && e.visor !== 'none' && e.bt === 'false', 'atalho para o corte AA');
  await p.evaluate(() => { location.hash = 'projeto-numeros'; }); await p.waitForTimeout(1800);
  e = await est(); confere(e.tipo === 'texto' && e.conta === (D.proj.indexOf('numeros') + 1) + ' / ' + N && e.titulo === 'O projeto em números', 'endereço #projeto-numeros: ' + JSON.stringify(e));

  // ---------- Referências ----------
  await toca('#mi-referencias'); await p.waitForTimeout(1900);
  e = await rola(); console.log(JSON.stringify(e));
  confere(e.hash === '#estudos' && e.conta === '1 / ' + D.ref.length && e.ref === 'true' && e.bt === 'false', 'Referências pelo menu: ' + JSON.stringify(e));
  for (let k = 1; k < D.ref.length; k++) {
    await toca('#p-prox'); await p.waitForTimeout(1600); e = await rola();
    confere(e.hash === '#estudos-' + D.ref[k] && e.conta === (k + 1) + ' / ' + D.ref.length && e.carregadas === e.imgs && !e.sobra, 'referência ' + D.ref[k] + ': ' + JSON.stringify(e));
  }
  await p.screenshot({ path: pre + '_ref.png' });
  // fecha: volta tudo ao normal
  await toca('#p-fechar'); await p.waitForTimeout(1200);
  e = await p.evaluate(() => ({ hash: location.hash, aberto: document.querySelector('#app').classList.contains('aberto'), estr: document.querySelector('#ch-estrutura').getAttribute('aria-pressed'), bt: document.querySelector('#bt-projeto').getAttribute('aria-expanded'), ref: document.querySelector('#mi-referencias').getAttribute('aria-expanded') }));
  confere(!e.aberto && e.hash === '#modelo' && e.estr === 'false' && e.bt === 'false' && e.ref === 'false', 'fechamento: ' + JSON.stringify(e));
  // índice: os textos do projeto, as referências e depois os pontos
  await toca('#bt-indice'); await p.waitForTimeout(400);
  const ind = await p.evaluate(() => [...document.querySelectorAll('#indice button')].map(x => x.dataset.id));
  const esperado = D.proj.map((id, k) => k ? 'projeto-' + id : 'projeto').concat(D.ref.map((id, k) => k ? 'estudos-' + id : 'estudos'), D.pts);
  confere(ind.join(',') === esperado.join(','), 'índice: ' + ind.join(','));
  await p.screenshot({ path: pre + '_indice.png' });
  await p.evaluate(() => document.querySelector('#indice button[data-id="projeto-estrutura"]').click()); await p.waitForTimeout(1900);
  e = await est(); confere(e.hash === '#projeto-estrutura' && e.estr === 'true', 'índice abre Estrutura e luz');
  await p.keyboard.press('Escape'); await p.waitForTimeout(900);
  console.log(falhas.length ? 'FALHAS:\n - ' + falhas.join('\n - ') : 'roteiro sem falhas');
  console.log(erros.length ? 'ERROS:\n' + erros.slice(0, 10).join('\n') : 'sem erros');
  await b.close();
  process.exit(falhas.length || erros.length ? 1 : 0);
})();
