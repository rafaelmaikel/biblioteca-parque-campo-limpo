# -*- coding: utf-8 -*-
"""QR Code do site: o código sozinho (azul do projeto e preto, SVG e PNG) e uma etiqueta com o título.
uso: python3 prep/qr.py [endereço] [pasta de saída]
O endereço é o do artefato publicado; se o site for para outro lugar, é só rodar de novo com o endereço novo."""
import os, sys
import segno
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

URL = sys.argv[1] if len(sys.argv) > 1 else 'https://claude.ai/artifact/MHQvYqPqfykAEpQqj6K4eJ'
SAIDA = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'dist', 'qr')
AZUL, PRETO, TINTA, CINZA = '#2F4F7F', '#000000', '#20242B', '#5C6370'
FONTES = '/usr/share/fonts/truetype/google-fonts/'
SEMI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'build', 'fontes_ttf', 'Poppins-SemiBold.ttf')      # o peso dos títulos do site
BORDA = 4                                    # margem em módulos, a que a norma do QR pede


def texto_em_curvas(txt, fonte, corpo, x, y, cor, entreletra=0.0):
    """Texto convertido em curvas, para o SVG não depender de a fonte estar instalada. Devolve (svg, largura)."""
    f = TTFont(fonte if os.path.isabs(fonte) else FONTES + fonte); gs = f.getGlyphSet(); cmap = f.getBestCmap(); upm = f['head'].unitsPerEm
    k = corpo / upm; partes = []; cx = x
    for ch in txt:
        nome = cmap.get(ord(ch))
        if nome is None: raise SystemExit('falta o caractere %r em %s' % (ch, fonte))
        pen = SVGPathPen(gs); gs[nome].draw(TransformPen(pen, (k, 0, 0, -k, cx, y)))
        d = pen.getCommands()
        if d: partes.append(d)
        cx += gs[nome].width * k + entreletra
    return '<path fill="%s" d="%s"/>' % (cor, ' '.join(partes)), cx - x - entreletra


def modulos(qr, cor, x0, y0, m):
    """Os módulos escuros como um caminho só (retângulos por linha), na posição e no tamanho pedidos."""
    d = []
    for j, linha in enumerate(qr.matrix):
        i = 0; n = len(linha)
        while i < n:
            if linha[i]:
                i0 = i
                while i < n and linha[i]: i += 1
                d.append('M%.3f %.3fh%.3fv%.3fh%.3fz' % (x0 + i0 * m, y0 + j * m, (i - i0) * m, m, -(i - i0) * m))
            else: i += 1
    return '<path fill="%s" d="%s"/>' % (cor, ''.join(d))


def main():
    os.makedirs(SAIDA, exist_ok=True)
    qr = segno.make(URL, error='q', micro=False, boost_error=False)
    n = len(qr.matrix)
    print('endereço:', URL, '| versão', qr.version, '| correção', qr.error, '| %d x %d módulos' % (n, n))
    # 1) o código sozinho: SVG vetorial (1 módulo = 1 unidade) e PNG de 60 px por módulo
    for nome, cor in (('azul', AZUL), ('preto', PRETO)):
        lado = n + 2 * BORDA
        svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="60mm" height="60mm" shape-rendering="crispEdges">'
               '<title>QR Code: Biblioteca-Parque Campo Limpo 3D</title><rect width="%d" height="%d" fill="#fff"/>%s</svg>') % (lado, lado, lado, lado, modulos(qr, cor, BORDA, BORDA, 1))
        open(os.path.join(SAIDA, 'QR_site_3D_%s.svg' % nome), 'w', encoding='utf-8').write(svg)
        qr.save(os.path.join(SAIDA, 'QR_site_3D_%s.png' % nome), scale=60, border=BORDA, dark=cor, light='#ffffff')
    # 2) a etiqueta: código à esquerda, título e chamada à direita (unidades em mm; 150 x 56 mm)
    L, A, mq = 150.0, 56.0, 4.0                       # margem de 4 mm em volta
    lado = A - 2 * mq; m = lado / (n + 2 * BORDA)     # o código com a sua margem ocupa a altura útil
    x0 = mq; tx = x0 + lado + 5.0
    olho, w0 = texto_em_curvas('TRABALHO FINAL DE GRADUAÇÃO · 2026', 'Poppins-Medium.ttf', 2.45, tx, 14.2, CINZA, 0.34)
    titulo = os.path.abspath(SEMI) if os.path.exists(SEMI) else 'Poppins-Bold.ttf'
    t1, w1 = texto_em_curvas('Biblioteca-Parque', titulo, 8.6, tx, 25.0, AZUL)
    t2, w2 = texto_em_curvas('Campo Limpo', titulo, 8.6, tx, 34.2, AZUL)
    s1, w3 = texto_em_curvas('O projeto em 3D, no navegador', 'Poppins-Regular.ttf', 3.7, tx, 41.6, TINTA)
    s2, w4 = texto_em_curvas('Aponte a câmera do celular para o código.', 'Poppins-Light.ttf', 2.9, tx, 47.2, CINZA)
    larg = max(w0, w1, w2, w3, w4)
    assert tx + larg <= L - mq, 'o texto passou da etiqueta: %.1f > %.1f' % (tx + larg, L - mq)
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %g %g" width="%gmm" height="%gmm">'
           '<title>Biblioteca-Parque Campo Limpo 3D: QR Code do site</title><rect width="%g" height="%g" fill="#fff"/>'
           '<g shape-rendering="crispEdges">%s</g>%s%s%s%s%s</svg>') % (L, A, L, A, L, A, modulos(qr, AZUL, x0 + BORDA * m, mq + BORDA * m, m), olho, t1, t2, s1, s2)
    open(os.path.join(SAIDA, 'QR_site_3D_etiqueta.svg'), 'w', encoding='utf-8').write(svg)
    print('etiqueta: %g x %g mm, código com %.1f mm (módulo de %.2f mm), texto até %.1f mm' % (L, A, lado, m, tx + larg))


if __name__ == '__main__':
    main()
