# -*- coding: utf-8 -*-
"""Imagens novas: os renders do modelo finalizado (caderno p.115-117 e prancha 01), a perspectiva aérea nordeste,
a perspectiva cortada "Estrutura e conforto" (BPCL_17), os dois mapas de localização do quadro 06 da prancha 01
e as plantas de iluminação dos níveis +18,00 a +34,50 (BPCL_27 a BPCL_31).
Uso: python3 prep/imagens_extra.py [pasta]   (pasta com renders/, ilum/ e prancha01.jpg; por padrão figuras_do_caderno/extra, fora do repositório)
Acrescenta as figuras ao build/img.json sem refazer as que já existem."""
import os, sys, json
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
O = (sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'figuras_do_caderno', 'extra')).rstrip(os.sep) + os.sep
SAI = os.path.join(RAIZ, 'build', 'img') + os.sep
MAN = os.path.join(RAIZ, 'build', 'img.json')
man = json.load(open(MAN))


def grava(chave, im, larg, q=82):
    if im.size[0] > larg:
        im = im.resize((larg, round(im.size[1] * larg / im.size[0])), Image.LANCZOS)
    im.save(SAI + chave + '.webp', 'WEBP', quality=q, method=6)
    man[chave] = {'w': im.size[0], 'h': im.size[1], 'kb': os.path.getsize(SAI + chave + '.webp') // 1024}
    print(chave, im.size, man[chave]['kb'], 'KB')


for chave, arq, larg in (('render_sudeste', 'vista_sudeste.jpg', 1800),     # BPCL_02, render 01 "A biblioteca-ponte"
                         ('render_aerea_ne', 'aerea_ne.jpg', 1500),         # BPCL_03, perspectiva aérea nordeste
                         ('render_aerea_se', 'aerea_sudeste.png', 1491),    # BPCL_24, V3
                         ('render_via_alta', 'chegada_via_alta.png', 1491), # BPCL_25, V4
                         ('render_leitura', 'sala_leitura.png', 1491),      # BPCL_26, V5
                         ('render_noite', 'noite_vale.png', 1491),          # V6, hora azul
                         ('conforto', 'conforto.png', 2400)):               # BPCL_17, estrutura e conforto
    grava(chave, Image.open(O + 'renders/' + arq).convert('RGB'), larg)
# localização (quadro 06 da prancha 01): o município com o Campo Limpo e a ortofoto do terreno, sem as legendas de baixo
p1 = Image.open(O + 'prancha01.jpg').convert('RGB')
grava('loc_sp', p1.crop((2700, 1650, 2995, 1912)), 600, q=88)
grava('loc_orto', p1.crop((2995, 1650, 3565, 1910)), 1140, q=86)
# plantas de iluminação, inteiras (desenho, quadro de luminárias e notas)
for n in ('18', '22', '26', '30', '34'):
    grava('ilum_' + n, Image.open(O + 'ilum/il_%s.png' % n).convert('RGB'), 3400, q=84)
json.dump(man, open(MAN, 'w'), indent=1)
