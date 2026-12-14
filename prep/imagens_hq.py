# -*- coding: utf-8 -*-
"""Versões em alta resolução das pranchas, recortadas direto das pranchas A1 em PDF e cortadas em ladrilhos.

O site abre cada figura com a imagem normal (build/img, até 4200 px) e, quando o leitor aproxima além dela,
troca o trecho na tela pelos ladrilhos desta pirâmide: build/hq/<chave>/<nível>/<x>_<y>.webp, com o último
nível no tamanho cheio. O manifesto fica em build/hq.json.

Uso:
  python3 prep/imagens_hq.py                       # todas as figuras da tabela REC (precisa do PDF das pranchas)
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
LADRILHO, QUALIDADE = 512, 82
PDF = O + 'PRANCHAS_A1_FINAIS_v4/TFG_Biblioteca-Parque_Pranchas_A1_01-02_v4.pdf'

# chave do site -> (página do PDF, caixa em pontos [x0, y0, x1, y1] a partir do canto superior esquerdo, dpi)
REC = {}


def recorta(pdf, pag, caixa, dpi):
    """Renderiza só o trecho da página (imagens e textos vetoriais juntos), no dpi pedido."""
    x0, y0, x1, y1 = caixa; k = dpi / 72.0
    with tempfile.TemporaryDirectory() as t:
        subprocess.run(['pdftoppm', '-f', str(pag), '-l', str(pag), '-r', str(dpi), '-x', str(int(x0 * k)), '-y', str(int(y0 * k)),
                        '-W', str(int((x1 - x0) * k)), '-H', str(int((y1 - y0) * k)), '-png', '-singlefile', '-aa', 'yes', '-aaVector', 'yes',
                        pdf, os.path.join(t, 'r')], check=True)
        return Image.open(os.path.join(t, 'r.png')).convert('RGB')


def piramide(k, im, base_w):
    """Grava a pirâmide de ladrilhos; desce de nível pela metade até o menor que ainda passa da imagem normal."""
    d = os.path.join(SAI, k); shutil.rmtree(d, ignore_errors=True)
    W, H = im.size; n = 1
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
    return {'w': W, 'h': H, 't': LADRILHO, 'n': n}


def main():
    img = json.load(open(os.path.join(RAIZ, 'build', 'img.json')))
    man = json.load(open(MAN)) if os.path.exists(MAN) else {}
    if len(sys.argv) == 3:
        k, arq = sys.argv[1:]
        man[k] = piramide(k, Image.open(arq).convert('RGB'), img[k]['w'])
    else:
        for k, (pag, caixa, dpi) in REC.items():
            man[k] = piramide(k, recorta(PDF, pag, caixa, dpi), img[k]['w'])
    json.dump(man, open(MAN, 'w'), indent=1, sort_keys=True)


if __name__ == '__main__':
    main()
