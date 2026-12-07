# -*- coding: utf-8 -*-
"""Esqueleto estrutural da Biblioteca-Parque (sonda F80, modelo v08_banca gravado em 23/11/2026 01:49).
Classifica cada elemento exportado num sistema estrutural, sem presumir nada que o modelo não diga:
o critério é o tipo do Revit e o comentário de cada peça."""
import json, struct, os
import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))      # a pasta do projeto (prep/ fica dentro dela)

D = os.path.join(RAIZ, 'sonda', 'f80') + os.sep
IDX = json.load(open(D + 'geo_f80_indice.json', encoding='utf-8'))
R = {r[0]: r for r in IDX}

# material de cada sistema (para as cores): c = concreto, a = aço, m = madeira
SIS = {
    'fund':   ('c', 'blocos de fundação'),
    'pil':    ('c', 'pilares de concreto'),
    'vig':    ('c', 'vigas de concreto'),
    'nuc':    ('c', 'núcleos de concreto'),
    'cort':   ('c', 'paredes de contenção'),
    'apil':   ('c', 'pilares do auditório'),
    'avig':   ('c', 'vigas do auditório'),
    'avpt':   ('c', 'vigas protendidas do auditório'),
    'afund':  ('c', 'blocos do auditório'),
    'arv':    ('c', 'pilares-árvore'),
    'ppar':   ('c', 'pilares-parede de engaste'),
    'tre':    ('a', 'treliças do balanço'),
    'vm':     ('a', 'vigas metálicas do balanço'),
    'cob':    ('a', 'estrutura da cobertura'),
    'ponte':  ('a', 'ponte P1'),
    'anel':   ('a', 'anéis metálicos do pátio'),
    'cafe_a': ('a', 'pilaretes e anel do café'),
    'mq':     ('a', 'marquise e portão do auditório'),
    'pass':   ('a', 'passarela norte'),
    'mlc':    ('m', 'madeira laminada (MLC e CLT)'),
    'laje':   ('l', 'lajes'),
    'alaje':  ('l', 'lajes do auditório'),
    'telha':  ('t', 'telhas e vidros da cobertura'),
    'terreno': ('g', 'terreno'),
}


AUD_TIPOS = ('auditório', 'boca de cena', 'portão do palco', 'plateia', 'Bloco 100 x 100 x 50', 'Bloco 200 x 200 x 90')


def eh_aud(tp):
    return any(k in tp for k in AUD_TIPOS)


def sistema(r):
    """sistema estrutural do elemento, ou None se não entra no esqueleto"""
    eid, cl, cat, tp, com, nv, b = r[0], r[1], r[2], (r[3] or ''), (r[4] or ''), r[5], r[6]
    s = (tp + ' | ' + com)
    if b is None:
        return None
    if cl == 'terreno':
        return 'terreno' if eid == 3247069 else None
    if cl == 'estrutura':
        if cat.startswith('Fundações'):
            return 'afund' if eh_aud(tp) else 'fund'
        if 'Ponte P1' in com:
            return 'ponte'
        if 'pilar-árvore' in tp:
            return 'arv'
        if 'pilar-parede de engaste' in tp:
            return 'ppar'
        if 'treliça' in tp or 'TFG-EST|CH|' in com or 'TFG-EST|conexao|' in com:
            return 'tre'
        if tp.startswith('TFG VM '):
            return 'vm'
        if 'pilarete da cobertura' in tp or 'TFG-COBERTURAS|IMP_' in com or 'TFG-COBERTURAS|LAN_' in com or 'TFG-COBERTURAS|PER_' in com:
            return 'cob'
        if tp.startswith('TFG MLC') or ('CAFE' in com and 'madeira' in com):
            return 'mlc'
        if 'CAFE' in com:
            return 'cafe_a'
        if tp.startswith('viga I 20 x 30'):
            return 'anel'
        if 'Marquise auditório MQ' in com or 'Pórtico e braços do portão' in com:
            return 'mq'
        if 'Brise' in com or 'DSUL' in com or 'RAMPA2A' in com:
            return None
        if 'protendido' in tp:
            return 'avpt'
        if cat.startswith('Pilares') and 'concreto' in tp:
            return 'apil' if eh_aud(tp) else 'pil'
        if cat.startswith('Quadro') and 'concreto' in tp:
            return 'avig' if eh_aud(tp) else 'vig'
        return None
    if cl == 'parede':
        if tp == 'TFG Parede Concreto 20 (núcleo)':
            return 'nuc'
        if tp == 'TFG Parede Concreto 25':
            if com.startswith('V02') or com.startswith('V03') or com.startswith('V04') or 'TFG-AUD' in com:
                return 'cort'
            if not com and b[2] < 23.0:        # paredes do V02 semienterrado (+18 e +22), sem comentário
                return 'cort'
            return None                          # paredes de vedação (v08q) nas fachadas: fora do esqueleto
        return None
    if cl == 'generico':
        if 'estrutura da passarela' in com:
            return 'pass'
        return None
    if cl == 'cobertura':
        if 'CAFE' in com and 'painel CLT' in com:
            return 'mlc'
        if 'TFG-COBERTURAS|' in com or 'CAFE' in com or 'Marquise' in com:
            return 'telha'
        return None
    if cl == 'piso':
        if 'Ponte P1' in com:
            return 'laje'
        if 'TFG-PASSEIO|RC|Caracol' in com:
            return 'laje'
        if ('Laje' in tp or 'laje de concreto' in tp) and 'Rua — patamar 14' not in com and 'PASSEIO' not in tp:
            return 'alaje' if ('TFG-AUD' in com or 'Auditório' in tp or 'auditório' in tp or 'Rampa do auditório' in com) else 'laje'
        return None
    return None


def ler(filtro=None):
    """{id: (V, T)} do geo_f80.bin (TFGGEO01, sem material por face)"""
    f = open(D + 'geo_f80.bin', 'rb'); assert f.read(8) == b'TFGGEO01'
    out = {}
    while True:
        h = f.read(12)
        if len(h) < 12:
            break
        ln, nv, nt = struct.unpack('<III', h)
        nome = int(f.read(ln).decode())
        if filtro is not None and not filtro(nome):
            f.seek(nv * 12 + nt * 12, 1); continue
        V = np.frombuffer(f.read(nv * 12), dtype='<f4').reshape(-1, 3).astype(np.float64)
        T = np.frombuffer(f.read(nt * 12), dtype='<u4').reshape(-1, 3).astype(np.int64)
        out[nome] = (V, T)
    return out


def tabela():
    t = {}
    for r in IDX:
        s = sistema(r)
        if s:
            t[r[0]] = s
    return t


if __name__ == '__main__':
    import collections
    t = tabela()
    c = collections.Counter(t.values())
    for k in SIS:
        print('%-8s %4d  %s' % (k, c.get(k, 0), SIS[k][1]))
    print('total', len(t))


def perfil(y, eid=3247069, eixo=1):
    """perfil do terreno no plano (eixo = 1: y constante -> pontos (x, z); eixo = 0: x constante -> (y, z)), só faces para cima"""
    V, T = ler(lambda e: e == eid)[eid]
    P = V[T]
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    P = P[n[:, 2] > 0.15]
    w = P[:, :, eixo] - y
    w = np.where(np.abs(w) < 1e-7, 1e-7, w)
    sel = (w.min(axis=1) < 0) & (w.max(axis=1) > 0)
    u = 0 if eixo == 1 else 1
    pts = []
    for tri, ww in zip(P[sel], w[sel]):
        seg = []
        for a, b in ((0, 1), (1, 2), (2, 0)):
            if (ww[a] < 0) != (ww[b] < 0):
                t = ww[a] / (ww[a] - ww[b])
                q = tri[a] + (tri[b] - tri[a]) * t
                seg.append((q[u], q[2]))
        if len(seg) == 2:
            pts.append(seg)
    # amostra o perfil: para cada u, a maior cota entre os segmentos que o cobrem
    if not pts:
        return []
    us = np.unique(np.round(np.concatenate([[a[0], b[0]] for a, b in pts]), 3))
    out = []
    for uu in np.linspace(us.min(), us.max(), 1200):
        zs = []
        for (a0, z0), (a1, z1) in pts:
            lo, hi = min(a0, a1), max(a0, a1)
            if lo - 1e-9 <= uu <= hi + 1e-9 and hi - lo > 1e-9:
                zs.append(z0 + (z1 - z0) * (uu - a0) / (a1 - a0))
        if zs:
            out.append((float(uu), float(max(zs))))
    return out
