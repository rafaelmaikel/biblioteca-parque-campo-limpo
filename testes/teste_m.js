// celular: retrato e deitado, com toque (uso: node teste_m.js prefixo [largura] [altura] [hash])
const { chromium } = require('playwright');
(async () => {
  const [pre = 'm', L = '390', A = '760', hash = ''] = process.argv.slice(2);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: +L, height: +A }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const erros = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 400)));
  await p.goto('http://localhost:8765/index.html#' + (hash || 'modelo'));
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 90000 });
  await p.waitForTimeout(3200);
  const foto = async n => { await p.screenshot({ path: `_ver/${pre}_${n}.png` }); };
  await foto('1_inicio');
  const info = await p.evaluate(() => {
    const vis = [...document.querySelectorAll('.pino')].filter(e => getComputedStyle(e).display !== 'none' && !e.classList.contains('sob'));
    const r = vis.map(e => { const m = e.querySelector('.marca').getBoundingClientRect(); return { id: e.dataset.id, x: Math.round(m.left + m.width / 2), y: Math.round(m.top + m.height / 2), w: Math.round(m.width), atras: e.classList.contains('atras') }; });
    let col = [];
    for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) { const d = Math.hypot(r[i].x - r[j].x, r[i].y - r[j].y); if (d < 30) col.push(r[i].id + '~' + r[j].id + ':' + Math.round(d)); }
    const g = s => { const e = document.querySelector(s); const q = e.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.right), Math.round(q.bottom)]; };
    return { n: r.length, sob: document.querySelectorAll('.pino.sob').length, col, carimbo: g('.carimbo'), regua: g('#regua'), pe: g('#pe'), estreito: matchMedia('(max-width: 820px) and (max-aspect-ratio: 1/1)').matches, baixo: matchMedia('(max-height: 520px) and (min-aspect-ratio: 1001/1000)').matches };
  });
  console.log(JSON.stringify(info));
  if (!hash) {
    // toca no ponto D3, depois troca de aba, vai ao próximo e fecha
    await p.tap('.pino[data-id="d3"]', { force: true }); await p.waitForTimeout(2800); await foto('2_d3');
    console.log('aberto?', await p.evaluate(() => document.querySelector('#app').classList.contains('aberto')), '| título:', await p.textContent('#p-titulo'));
    await p.tap('#p-prox'); await p.waitForTimeout(2600); await foto('3_prox');
    await p.tap('#p-fechar'); await p.waitForTimeout(1800);
    // régua: abre a planta +22,00
    await p.tap('.regua button[data-id="planta-22"]'); await p.waitForTimeout(2800); await foto('4_p22');
    await p.tap('#p-fechar'); await p.waitForTimeout(1800);
    await p.tap('#ch-estrutura'); await p.waitForTimeout(900); await foto('5_estr');
    await p.tap('#ch-estrutura'); await p.tap('#bt-indice'); await p.waitForTimeout(500); await foto('6_indice');
  }
  console.log(erros.length ? erros.slice(0, 12).join('\n') : 'sem erros no console');
  await b.close();
})();
