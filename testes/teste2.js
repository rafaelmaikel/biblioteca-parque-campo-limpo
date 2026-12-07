// roteiro de interação: clica, passa o cursor, troca de aba, amplia a prancha, usa teclado e camadas
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2] || 'http://localhost:8765/index.html#modelo';
  const pre = process.argv[3] || 'i';
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  const erros = [];
  p.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/ReadPixels/.test(m.text()))) erros.push(m.type() + ': ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => erros.push('pageerror: ' + String(e).slice(0, 400)));
  await p.goto(url);
  await p.waitForFunction(() => document.querySelector('#app').dataset.estado !== 'carregando', null, { timeout: 60000 });
  await p.waitForTimeout(1200);
  const foto = async n => { await p.screenshot({ path: `_ver/${pre}_${n}.png` }); };
  // 1. passa o cursor pela régua (+26,00)
  await p.hover('.regua button[data-id="planta-26"]'); await p.waitForTimeout(500); await foto('1_regua');
  // 2. clica no ponto D3 sobre o volume
  await p.mouse.move(700, 700);
  await p.click('.pino[data-id="d3"]', { force: true }); await p.waitForTimeout(2600); await foto('2_d3');
  // 3. aba Estrutura e zoom na prancha
  await p.click('#p-abas button:nth-child(2)'); await p.waitForTimeout(900);
  const v = await p.locator('#visor').boundingBox();
  await p.mouse.move(v.x + v.width * .5, v.y + v.height * .5);
  for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, -240); await p.waitForTimeout(60); }
  await p.waitForTimeout(500); await foto('3_aba_zoom');
  // 4. teclado: próximo ponto, depois Esc
  await p.keyboard.press('ArrowRight'); await p.waitForTimeout(2400); await foto('4_proximo');
  console.log('hash depois do próximo:', await p.evaluate(() => location.hash), '| título:', await p.textContent('#p-titulo'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(1500);
  console.log('aberto depois do Esc?', await p.evaluate(() => document.querySelector('#app').classList.contains('aberto')), '| hash:', await p.evaluate(() => location.hash));
  // 5. camadas: estrutura ligada, árvores e entorno desligados
  await p.click('#ch-estrutura'); await p.click('#ch-arvores'); await p.click('#ch-entorno'); await p.waitForTimeout(900); await foto('5_camadas');
  await p.click('#ch-estrutura'); await p.click('#ch-arvores'); await p.click('#ch-entorno');
  // 6. índice
  await p.click('#bt-indice'); await p.waitForTimeout(400); await foto('6_indice');
  await p.click('.indice button[data-id="corte-bb"]'); await p.waitForTimeout(2600); await foto('7_bb');
  // 7. ampliar a prancha e voltar
  await p.click('#p-cheio'); await p.waitForTimeout(900); await foto('8_cheio');
  await p.click('#p-cheio'); await p.waitForTimeout(600);
  // 8. início e topo
  await p.click('#bt-topo'); await p.waitForTimeout(2000); await foto('9_topo');
  console.log(erros.length ? erros.slice(0, 15).join('\n') : 'sem erros no console');
  await b.close();
})();
