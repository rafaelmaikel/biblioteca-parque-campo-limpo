# -*- coding: utf-8 -*-
"""Fotos aéreas do mapa de aptidão: as Figuras 23 a 28 do caderno (Lotes Selecionados), recortadas das páginas 26 e 28 do PDF
(300 dpi) e postas nas coordenadas do mapa.

O projeto do QGIS do autor está em SIRGAS 2000 / UTM 23S, sem rotação, como os lotes: para pôr cada figura no mapa bastam a
escala e a posição. As duas saem da forma do lote, que na figura é a mancha azul-marinho: procura-se a escala e o deslocamento
em que o lote do arquivo (SP_lotes_aptos_biblioteca_parque.gpkg) mais coincide com a mancha (interseção sobre união).

Saem para build/img/ (e entram em build/img.json):
  apt_area_2 … apt_area_5   janela de 2:3 em volta de cada lote das Figuras 24 a 27, sem título, escala gráfica nem norte
  apt_terreno               a foto da Figura 28 (Campo Limpo, ZEIS-2), sem a legenda da figura nem o número da página
                            (é a foto do Campo Limpo no mapa: a da Figura 23 mostra o mesmo lote numa faixa mais estreita)
e para build/aptidao_fotos.json: o retângulo de cada foto no mapa, em metros a partir da origem do aptidao.bin."""
import os, sys, json, sqlite3
import numpy as np
from PIL import Image, ImageDraw
import shapely
from shapely import wkb
from scipy.optimize import minimize
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from aptidao import SELECIONADOS, CART, E0, N0, geom_gpkg
O = os.path.join(RAIZ, 'figuras_do_caderno', 'CADERNO_TFG_figuras') + os.sep
SAI = os.path.join(RAIZ, 'build', 'img') + os.sep
MAN = os.path.join(RAIZ, 'build', 'img.json')
P26, P28 = 'caderno_p26_figuras_23-27_300dpi.jpg', 'caderno_p28_figura_28_300dpi.jpg'
MARINHO = np.array([38, 57, 89])                     # azul-marinho dos lotes de altíssima aptidão nas figuras
COLUNAS = [0, 702, 1402, 2105, 2804, 3508]           # as cinco figuras da página 26, lado a lado (px a 300 dpi)
FOTO_Y = (500, 2340)                                 # faixa da foto sem o número da página (em cima) e sem o norte (embaixo)
FOTO_28 = (1303, 270, 3507, 2475)                    # a foto da Figura 28, sem a legenda da figura e o número da página


def lotes(ids):
    c = sqlite3.connect('file:%sSP_lotes_aptos_biblioteca_parque.gpkg?mode=ro' % CART, uri=True)
    q = 'select geom from lotes_todos_categorizados where id_lote in (%s)' % ','.join('?' * len(ids))
    g = [geom_gpkg(r[0]) for r in c.execute(q, ids)]
    c.close(); assert len(g) == len(ids), ids
    return shapely.union_all(np.array(g))


def mancha(im, caixa):
    a = np.asarray(im.crop(caixa)).astype(int)
    return np.abs(a - MARINHO).sum(axis=2) < 45


def desenha(geom, W, H, s, tx, ty):
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
    for p in (geom.geoms if hasattr(geom, 'geoms') else [geom]):
        d.polygon([((x - tx) / s, (ty - y) / s) for x, y in np.asarray(p.exterior.coords)], fill=1)
        for h in p.interiors:
            d.polygon([((x - tx) / s, (ty - y) / s) for x, y in np.asarray(h.coords)], fill=0)
    return np.asarray(im).astype(bool)


def registra(im, caixa, geom):
    """escala (m/px) e coordenadas do canto de cima, à esquerda, da PÁGINA; a busca parte da caixa da mancha"""
    m = mancha(im, caixa); H, W = m.shape
    ys = np.flatnonzero(m.sum(axis=1) > 5); xs = np.flatnonzero(m.sum(axis=0) > 5); b = geom.bounds
    s0 = ((b[2] - b[0]) / (xs[-1] - xs[0]) + (b[3] - b[1]) / (ys[-1] - ys[0])) / 2
    v0 = [s0, b[0] - xs[0] * s0, b[3] + ys[0] * s0]

    def custo(v):
        r = desenha(geom, W, H, v[0], v[1], v[2]); return -(r & m).sum() / max(1, (r | m).sum())
    r = minimize(custo, v0, method='Nelder-Mead', options={'xatol': 1e-4, 'fatol': 1e-6,
                 'initial_simplex': [v0, [s0 * 1.01, v0[1], v0[2]], [s0, v0[1] + 2, v0[2]], [s0, v0[1], v0[2] + 2]]})
    s, tx, ty = r.x
    return float(s), float(tx - caixa[0] * s), float(ty + caixa[1] * s), float(-r.fun)


def grava(man, chave, im, larg, q):
    if im.size[0] > larg:
        im = im.resize((larg, round(im.size[1] * larg / im.size[0])), Image.LANCZOS)
    im.save(SAI + chave + '.webp', 'WEBP', quality=q, method=6)
    man[chave] = {'w': im.size[0], 'h': im.size[1], 'kb': os.path.getsize(SAI + chave + '.webp') // 1024}
    print('  %-12s %s  %d KB' % (chave, im.size, man[chave]['kb']))


def no_mapa(s, e0, n0, caixa):
    """retângulo da foto no mapa: [x0, y0, x1, y1] em metros, x para leste e y para o sul, a partir da origem do aptidao.bin"""
    return [round(e0 + caixa[0] * s - E0, 2), round(N0 - (n0 - caixa[1] * s), 2), round(e0 + caixa[2] * s - E0, 2), round(N0 - (n0 - caixa[3] * s), 2)]


def main():
    man = json.load(open(MAN)); fotos = {'areas': [], 'terreno': None}
    man.pop('apt_area_1', None)
    if os.path.exists(SAI + 'apt_area_1.webp'):
        os.remove(SAI + 'apt_area_1.webp')
    im26 = Image.open(O + P26).convert('RGB'); im28 = Image.open(O + P28).convert('RGB')
    assert im26.size == (3510, 2482) and im28.size == (3510, 2482), (im26.size, im28.size)
    for k, (nome, ids, fig, _) in enumerate(SELECIONADOS):
        g = lotes(ids); x0, x1 = COLUNAS[k], COLUNAS[k + 1]
        # a mancha do lote escolhido: a maior mancha azul-marinho da faixa central da figura
        m = mancha(im26, (x0, 1000, x1, 2050)); ys = np.flatnonzero(m.sum(axis=1) > 40)
        jan = (x0, 1000 + ys[0] - 40, x1, 1000 + ys[-1] + 40)
        s, e0, n0, iou = registra(im26, jan, g)
        assert iou > 0.99, (nome, iou)
        # janela de 2:3 (largura da figura), centrada na altura do lote
        b = g.bounds; cy = (n0 - (b[1] + b[3]) / 2) / s; h = round((x1 - x0) * 1.5)
        y0 = int(min(max(FOTO_Y[0], cy - h / 2), FOTO_Y[1] - h)); caixa = (x0 + 2, y0, x1 - 2, y0 + h)
        print('Figura %d  %-19s %.4f m/px  coincidência %.4f  janela %s' % (fig, nome, s, iou, caixa))
        chave = 'apt_area_%d' % (k + 1) if k else None
        if chave:
            grava(man, chave, im26.crop(caixa), 440, 80)
        fotos['areas'].append({'img': chave, 'nome': nome, 'fig': fig, 'r': no_mapa(s, e0, n0, caixa), 'coincidencia': round(iou, 4)})
    g = lotes(SELECIONADOS[0][1])
    s, e0, n0, iou = registra(im28, (1900, 600, 2950, 1850), g)
    assert iou > 0.99, iou
    print('Figura 28  %-19s %.4f m/px  coincidência %.4f  foto %s' % ('Campo Limpo', s, iou, FOTO_28))
    grava(man, 'apt_terreno', im28.crop(FOTO_28), 1200, 74)
    fotos['terreno'] = {'img': 'apt_terreno', 'nome': 'Campo Limpo', 'fig': 28, 'r': no_mapa(s, e0, n0, FOTO_28), 'coincidencia': round(iou, 4)}
    json.dump(man, open(MAN, 'w'), indent=1)
    json.dump(fotos, open(os.path.join(RAIZ, 'build', 'aptidao_fotos.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('fotos do mapa de aptidão:', sum(v['kb'] for k, v in man.items() if k.startswith('apt_')), 'KB')


if __name__ == '__main__':
    main()
