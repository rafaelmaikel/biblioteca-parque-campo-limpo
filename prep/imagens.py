# -*- coding: utf-8 -*-
"""Pranchas do site: as mesmas figuras do caderno e da prancha A1, recortadas na margem e gravadas em WebP."""
import os, io, json, sys
from PIL import Image, ImageChops
import pymupdf
Image.MAX_IMAGE_PIXELS = None
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
O = os.path.join(RAIZ, 'figuras_do_caderno') + os.sep      # as figuras e PDFs de origem do caderno e das pranchas (fora do repositório)
SAI = os.path.join(RAIZ, 'build', 'img') + os.sep
os.makedirs(SAI, exist_ok=True)

F = [  # chave, origem, largura máxima
    ('planta_15', O + 'CADERNO_TFG_figuras/BPCL_09_planta_15-00_1-500.png', 4200),
    ('planta_18', O + 'CADERNO_TFG_figuras/BPCL_10_planta_18-00_1-500.png', 4200),
    ('planta_22', O + 'CADERNO_TFG_figuras/BPCL_11_planta_22-00_1-500.png', 4200),
    ('planta_26', O + 'CADERNO_TFG_figuras/BPCL_12_planta_26-00_1-500.png', 4200),
    ('planta_30', O + 'CADERNO_TFG_figuras/BPCL_13_planta_30-00_1-500.png', 4200),
    ('planta_34', O + 'CADERNO_TFG_figuras/BPCL_14_planta_34-50_1-500.png', 4200),
    ('corte_aa', O + 'figuras_v3/BPCL_15_corte_AA_1-500.png', 4200),
    ('corte_bb', O + 'figuras_v3/BPCL_16_corte_BB_1-500.png', 4200),
    ('d1', O + '_etapa26_detalhes_indesign/Q08_D1_brises.pdf', 3400),
    ('d2', O + '_etapa26_detalhes_indesign/Q08_D2_ponte.pdf', 3400),
    ('d3', O + 'CADERNO_TFG_figuras/BPCL_18_detalhe_D3_1-10.png', 4200),
    ('d4', O + 'CADERNO_TFG_figuras/BPCL_19_detalhe_D4_1-10.png', 4200),
    ('estr1', O + 'estrutura_slides/estr01.png', 3000),
    ('estr2', O + 'estrutura_slides/estr02.png', 2600),
    ('estr3', O + 'estrutura_slides/estr03.png', 2600),
    ('estr4', O + 'estrutura_slides/estr04.png', 2600),
    ('estr5', O + 'estrutura_slides/estr05.png', 2600),
    ('estr6', O + 'estrutura_slides/estr06.png', 2600),
    ('estr7', O + 'estrutura_slides/estr07.png', 2600),
    ('estr8', O + 'estrutura_slides/estr08.png', 2600),
    ('explodida_1', O + 'explodida/BPCL_33_explodida_15-22.png', 3508),
    ('explodida_2', O + 'explodida/BPCL_34_explodida_26-cobertura.png', 3508),
]


def abre(p, larg):
    if p.endswith('.pdf'):
        d = pymupdf.open(p); pg = d[0]
        z = larg / pg.rect.width
        px = pg.get_pixmap(matrix=pymupdf.Matrix(z, z), alpha=False)
        return Image.frombytes('RGB', (px.width, px.height), px.samples)
    return Image.open(p).convert('RGB')


man = {}
for chave, p, larg in F:
    im = abre(p, larg)
    bb = ImageChops.difference(im, Image.new('RGB', im.size, (255, 255, 255))).point(lambda v: 255 if v > 6 else 0).getbbox()
    m = round(0.012 * im.size[0])
    bb = (max(0, bb[0] - m), max(0, bb[1] - m), min(im.size[0], bb[2] + m), min(im.size[1], bb[3] + m))
    im = im.crop(bb)
    if im.size[0] > larg:
        im = im.resize((larg, round(im.size[1] * larg / im.size[0])), Image.LANCZOS)
    im.save(SAI + chave + '.webp', 'WEBP', quality=88, method=6)
    man[chave] = {'w': im.size[0], 'h': im.size[1], 'kb': os.path.getsize(SAI + chave + '.webp') // 1024}
    print(chave, im.size, man[chave]['kb'], 'KB')
json.dump(man, open(os.path.join(RAIZ, 'build', 'img.json'), 'w'), indent=1)
print('total', sum(v['kb'] for v in man.values()), 'KB')
