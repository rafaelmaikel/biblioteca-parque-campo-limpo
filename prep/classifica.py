# -*- coding: utf-8 -*-
"""Em que grupo do volume cada elemento do Revit entra (ou None se fica fora).
Critério: classe, tipo e comentário de cada peça, como estão no modelo (sonda F80)."""
import sys, re, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import est_base as EB

MAT = {k: v[0] for k, v in EB.SIS.items()}          # c concreto, a aço, m madeira, l laje, t telha, g terreno
VIDRO_U = {3333109, 3333409, 3381968, 3382769, 3459809}      # peças de vidro U, uma a uma -> viram panos
JAN_MARCOS = {3381970, 3382771}                              # marcos das janelas em fita -> panos de vidro
RETIRADOS = {3327420}      # piso "TFG-PASSEIO|E2|escavação sob a escada" (21,80 a 21,95), sob a escadaria E2: retirado a pedido do autor em 06/12/2026
TAGS_PAIS = ('DNOR', 'DSUL', 'DSUL2', 'DOES', 'DLES', 'CALS', 'CALN', 'PENT', 'ELES', 'EB')


def tag(com):
    m = re.match(r'BANCA v08\w+ \| (\w+) \|', com or '')
    return m.group(1) if m else None


def guarda_no_sitio(r):
    """guarda-corpo de caminho, rampa ou escada do terreno (fica com a paisagem) ou do edifício (é cortado com ele)"""
    com = r[4] or ''
    return (tag(com) in TAGS_PAIS or com.startswith('TFG-PASSEIO|') or 'Arquibancada ao ar livre' in com
            or 'Rampa auditório' in com or 'RAMPA2A' in com)


def grupo(r):
    eid, cl, cat, tp, com, nv, b = r[0], r[1], r[2], (r[3] or ''), (r[4] or ''), r[5], r[6]
    if b is None:
        return None
    if eid in RETIRADOS:
        return None
    if eid in VIDRO_U:
        return 'VIDRO_U'
    if eid in JAN_MARCOS:
        return 'JAN'
    if cl in ('mobiliario', 'janela'):
        return None
    if cl == 'guarda':
        return 'GUARDA'                                   # guarda-corpos e corrimãos: o exportador separa tubos, telas e vidros
    if cl == 'vegetacao':
        # só as árvores (uma a uma, com a espécie no comentário) e as copas e troncos dos terraços
        return 'arvores' if ('| ARV |' in com or com.endswith('_copas') or com.endswith('_troncos')) else None
    if cl == 'terreno':
        return 'terreno' if eid == 3247069 else 'entorno_t'
    if cl == 'porta':
        # as portas estão desenhadas fechadas no modelo (a caixa grossa do índice vem do símbolo de abertura em planta);
        # o portão basculante do palco está aberto, como marquise, e entra com as peças em terracota
        return 'PORTAO' if 'Portão basculante' in com else 'PORTA'
    if 'piso tátil' in com or 'tátil' in tp:
        return None
    s = EB.sistema(r)
    if s:
        m = MAT[s]
        if m in ('c', 'a', 'm'):
            return 'estr_' + m
        if m == 'l':
            return 'lajes'
        if m == 't':
            return 'vidro' if 'vidro' in com.lower() else 'cobertura'
    if cl == 'estrutura':
        # brises, DSUL e rampa 2A em perfis estruturais: peças de fachada e de paisagem
        if 'Brise' in com:
            return 'metal'
        return 'paisagem' if ('DSUL' in com or 'RAMPA2A' in com) else 'metal'
    if cl == 'parede':
        if tp.startswith('TFG PASSEIO vidro U'):
            return None                                   # parede-guia: o pano sai das peças de vidro U
        if 'vidro' in tp.lower() or 'vidro' in com.lower()[:60] or 'MLC/vidro' in tp:
            return 'vidro'
        if tp.startswith('TFG PASSEIO') or tp.startswith('TFG PAISAGISMO'):
            return 'paisagem'
        return 'paredes'
    if cl == 'painel':
        return 'vidro'
    if cl == 'montante':
        return 'metal'
    if cl == 'cobertura':
        if 'vidro' in com.lower():
            return 'vidro'
        return 'cobertura'
    if cl == 'escada':
        if 'corrim' in com.lower():
            return None
        if com.startswith('TFG-CV|escada') or '| NUCS |' in com or '| P3 |' in com:
            return 'escadas'
        return 'paisagem'
    if cl == 'piso':
        t = tag(com)
        if t in TAGS_PAIS:
            return 'paisagem'
        if tp.startswith(('TFG PASSEIO piso praça', 'TFG PASSEIO piso rampas', 'TFG PASSEIO piso jardim', 'TFG DECK', 'TFG Talude',
                          'TFG Praça da arena', 'TFG PERCURSO', 'TFG PAISAGISMO')):
            return 'paisagem'
        if 'Cobertura verde' in tp:
            return 'cobertura'
        if 'Arquibancada ao ar livre' in com or 'ARQT2' in com or 'RAMPA2A' in com or 'Rampa auditório RA' in com or 'palco externo' in com:
            return 'paisagem'
        if 'Rua — patamar 14' in com:
            return 'paisagem'
        return 'lajes'
    if cl == 'generico':
        if not com:
            return 'entorno'
        t = tag(com)
        if t in TAGS_PAIS or com.startswith('TFG-PASSEIO|DS'):
            return 'paisagem'
        if 'Brise' in com and ('lâminas' in com or 'aletas' in com):
            return 'terracota'                            # aletas dos brises (norte e oeste): em terracota, a pedido do autor
        if 'Brise' in com or t == 'RIP' or t == 'P3' or 'Aparelhos de apoio' in com:
            return 'metal'
        if 'Marquise' in com:
            return 'cobertura'
        return None
    return None


if __name__ == '__main__':
    import collections, geo
    C = geo.contagem()
    n = collections.Counter(); tri = collections.Counter()
    fora = collections.Counter()
    for r in geo.IDX:
        g = grupo(r)
        n[g] += 1; tri[g] += C.get(r[0], (0, 0))[1]
        if g is None:
            fora[(r[1], (r[3] or '')[:40])] += 1
    for k, v in sorted(tri.items(), key=lambda kv: -kv[1]):
        print('%-10s %5d el %7d tri' % (k, n[k], v))
    print('--- fora (principais)')
    for k, v in fora.most_common(25):
        print(v, k)
