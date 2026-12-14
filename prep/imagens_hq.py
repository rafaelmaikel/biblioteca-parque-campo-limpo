# -*- coding: utf-8 -*-
"""Versões em alta resolução das pranchas, recortadas direto das pranchas A1 em PDF e cortadas em ladrilhos.

O site abre cada figura com a imagem normal (build/img, até 4200 px) e, quando o leitor aproxima além dela,
troca o trecho na tela pelos ladrilhos desta pirâmide: build/hq/<chave>/<nível>/<x>_<y>.webp, com o último
nível no tamanho cheio. O manifesto fica em build/hq.json.

Uso:
  python3 prep/imagens_hq.py [Pagina2.pdf [chaves…]]   # figuras da tabela REC, recortadas da prancha 02
  python3 prep/imagens_hq.py chave arquivo.png     # uma figura a partir de uma imagem pronta
Só usa o poppler (pdftoppm) e o Pillow.
"""
import os, sys, json, shutil, subprocess, tempfile
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
O = os.path.join(RAIZ, 'figuras_do_caderno') + os.sep
SAI = os.path.join(RAIZ, 'build', 'hq')
MAN = os.path.join(RAIZ, 'build', 'hq.json')
LADRILHO, QUALIDADE = 2048, 82
PDF = O + 'PRANCHAS_A1_FINAIS_v4/Pagina2.pdf'      # a prancha 02 (plantas, cortes, detalhes), exportada sozinha do PDF A1 v4
BASE = 2400                                           # maior lado da imagem que abre primeiro na tela cheia

# chave do site -> (caixa na prancha 02 em pixels de uma renderização a 100 dpi [x0, y0, x1, y1], dpi do recorte[, áreas a branquear])
# medidas pelos vãos brancos entre os quadros (prep: pdftoppm -r 100 e perfis de tinta por linha e coluna)
_COL = [(76, 548), (552, 1026), (1029, 1502), (1505, 1979), (1982, 2455), (2458, 2930)]
REC = {k: ((x0, 126, x1, 958), 900) for k, (x0, x1) in zip(('planta_15', 'planta_18', 'planta_22', 'planta_26', 'planta_30', 'planta_34'), _COL)}
REC['corte_aa'] = ((74, 1030, 1410, 1364), 900, [(420, 1355, 1410, 1364)])      # tira o topo das bolinhas D' e E' do corte BB
REC['corte_bb'] = ((74, 1346, 1410, 1710), 900, [(0, 0, 410, 1363)])      # tira a legenda do corte AA que entra no topo
REC.update({k: ((x0, 1813, x1, 2120), 1400) for k, (x0, x1) in zip(('d1', 'd2', 'd3', 'd4'), [(74, 397), (397, 721), (722, 1084), (1084, 1405)])})


def recorta(pdf, pag, caixa, dpi):
    """Renderiza só o trecho da página (imagens e textos vetoriais juntos), no dpi pedido."""
    x0, y0, x1, y1 = caixa; k = dpi / 72.0
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['pdftoppm', '-f', str(pag), '-l', str(pag), '-r', str(dpi), '-x', str(int(x0 * k)), '-y', str(int(y0 * k)),
                        '-W', str(int((x1 - x0) * k)), '-H', str(int((y1 - y0) * k)), '-png', '-singlefile', '-aa', 'yes', '-aaVector', 'yes',
                        pdf, os.path.join(t, 'r')], check=True)
        return Image.open(os.path.join(t, 'r.png')).convert('RGB')


def piramide(k, im):
    """Grava a imagem de abertura (base.webp) e a pirâmide de ladrilhos; desce de nível pela metade até o menor que ainda passa da abertura."""
    d = os.path.join(SAI, k); shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
    W, H = im.size; f0 = min(1.0, BASE / max(W, H)); bw, bh = round(W * f0), round(H * f0)
    im.resize((bw, bh), Image.LANCZOS).save(os.path.join(d, 'base.webp'), 'WEBP', quality=86, method=6)
    base_w = bw; n = 1
    while (W >> n) >= base_w * 1.05: n += 1
    tot = 0
    for L in range(n):
        f = 2 ** (n - 1 - L); w, h = -(-W // f), -(-H // f)
        nv = im if f == 1 else im.resize((w, h), Image.LANCZOS)
        os.makedirs(os.path.join(d, str(L)))
        for ty in range(-(-h // LADRILHO)):
            for tx in range(-(-w // LADRILHO)):
                c = nv.crop((tx * LADRILHO, ty * LADRILHO, min(w, (tx + 1) * LADRILHO), min(h, (ty + 1) * LADRILHO)))
                p = os.path.join(d, str(L), '%d_%d.webp' % (tx, ty)); c.save(p, 'WEBP', quality=QUALIDADE, method=6); tot += os.path.getsize(p)
    print('%-12s %5d x %-5d  %d níveis  %.1f MB' % (k, W, H, n, tot / 1e6))
    return {'w': W, 'h': H, 't': LADRILHO, 'n': n, 'bw': bw, 'bh': bh}


def main():
    man = json.load(open(MAN)) if os.path.exists(MAN) else {}
    pdf = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].endswith('.pdf') else PDF
    if len(sys.argv) == 3 and not sys.argv[1].endswith('.pdf'):
        k, arq = sys.argv[1:]
        man[k] = piramide(k, Image.open(arq).convert('RGB'))
    else:
        for k, r in REC.items():
            if len(sys.argv) > 2 and k not in sys.argv[2:]: continue
            (x0, y0, x1, y1), dpi = r[0], r[1]
            im = recorta(pdf, 1, [v * .72 for v in (x0, y0, x1, y1)], dpi)
            for (a, b, c, e) in (r[2] if len(r) > 2 else []):      # áreas a branquear, nas mesmas coordenadas de 100 dpi
                q = dpi / 100.0
                im.paste((255, 255, 255), (int((max(a, x0) - x0) * q), int((max(b, y0) - y0) * q), int((min(c, x1) - x0) * q), int((min(e, y1) - y0) * q)))
            man[k] = piramide(k, im)
    json.dump(man, open(MAN, 'w'), indent=1, sort_keys=True)


if __name__ == '__main__':
    main()
