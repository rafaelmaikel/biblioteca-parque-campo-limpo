# -*- coding: utf-8 -*-
"""Figuras da aba "O projeto": os dois mapas do quadro 06 da prancha A1 (valor da terra e cultura), sem a legenda desenhada
(a legenda é refeita em texto na página), e os seis passos de implantação e circulação do caderno (Figuras 89 e 90), um a um.
Acrescenta as figuras ao build/img.json sem refazer as pranchas que já existem."""
import os, json
from PIL import Image
import numpy as np
Image.MAX_IMAGE_PIXELS = None
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
O = os.path.join(RAIZ, 'figuras_do_caderno') + os.sep      # as figuras e PDFs de origem do caderno e das pranchas (fora do repositório)
SAI = os.path.join(RAIZ, 'build', 'img') + os.sep
MAN = os.path.join(RAIZ, 'build', 'img.json')
man = json.load(open(MAN))


def grava(chave, im, larg, q=86):
    if im.size[0] > larg:
        im = im.resize((larg, round(im.size[1] * larg / im.size[0])), Image.LANCZOS)
    im.save(SAI + chave + '.webp', 'WEBP', quality=q, method=6)
    man[chave] = {'w': im.size[0], 'h': im.size[1], 'kb': os.path.getsize(SAI + chave + '.webp') // 1024}
    print(chave, im.size, man[chave]['kb'], 'KB')


# mapas: a legenda fica no canto de baixo, à direita do desenho; sai da imagem e o desenho é recortado com a mesma folga
for chave, arq, x_leg in (('mapa_valor', 'P01_mapa_valores_ITBI.png', 0.52), ('mapa_cultura', 'P01_mapa_equipamentos.png', 0.46)):
    im = Image.open(O + '_transfer/pranchas/Links/' + arq).convert('RGB')
    a = np.asarray(im).copy(); H, W = a.shape[:2]
    a[int(H * .78):, int(W * x_leg):] = 255
    m = np.abs(a.astype(int) - 255).sum(axis=2) > 18
    ys = np.flatnonzero(m.any(axis=1)); xs = np.flatnonzero(m.any(axis=0))
    f = 26
    cx0, cy0, cx1, cy1 = max(0, xs[0] - f), max(0, ys[0] - f), min(W, xs[-1] + f), min(H, ys[-1] + f)
    print(chave, 'desenho', xs[0], ys[0], xs[-1], ys[-1])
    grava(chave, Image.fromarray(a).crop((cx0, cy0, cx1, cy1)), 880)

# seis passos: três quadros por página, na mesma posição nas duas páginas
QX = [(156, 1550), (1643, 3034), (3128, 4518)]; QY = (564, 1877)
n = 0
for arq in ('BPCL_07_diagramas_1-3.png', 'BPCL_08_diagramas_4-6.png'):
    im = Image.open(O + 'CADERNO_TFG_figuras/' + arq).convert('RGB')
    for x0, x1 in QX:
        n += 1
        grava('passo_%d' % n, im.crop((x0 + 6, QY[0] + 6, x1 - 6, QY[1] - 6)), 820, q=84)
json.dump(man, open(MAN, 'w'), indent=1)
print('figuras da aba:', sum(v['kb'] for k, v in man.items() if k.startswith(('mapa_', 'passo_'))), 'KB')
