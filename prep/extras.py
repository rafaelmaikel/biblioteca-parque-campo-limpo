# -*- coding: utf-8 -*-
"""Camadas opcionais do site, a partir do mesmo modelo (sondas F80 e F78, gravadas em 23/11/2026, só leitura):
  mob / mob_s   mobiliário do edifício e do terreno, com a cor do uso (as mesmas cores da axonometria explodida do caderno)
  veg / veg_s   grupos de plantio P1 a P7 da prancha A1: forrações e arbustos dos terraços e canteiros, coberturas verdes,
                taludes gramados, jardins de chuva e as subdivisões do terreno (bosques, prados e canteiros)
e, em JSON, o código da espécie (A01 a A14) de cada árvore, um rótulo por mancha de plantio e as luminárias por nível.
Nada é presumido: a posição, a espécie e o tipo vêm dos elementos e dos comentários do modelo."""
import sys, os, json, gzip, struct, collections, re
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import geo, util, classifica as K
import exporta as X

F78 = os.path.join(RAIZ, 'dados_de_entrada') + os.sep      # topo_atual_f78.bin e o índice: o terreno da sonda F78
LUZ = os.path.join(RAIZ, 'dados_de_entrada', 'luz_modelo.json')      # as luminárias do levantamento do caderno
SAI = os.path.join(RAIZ, 'build') + os.sep

# ---------------- mobiliário: uso (regra da axonometria explodida) ----------------
USO_COR = {'A': 0x2F4F7F, 'B': 0xD9962B, 'C': 0x5F9160, 'D': 0xBE503A, 'can': 0xD8DDD2, 'N': 0xA3A19B}


def uso(t):
    t = t.lower()
    if 'estante' in t:
        return 'A'
    if 'canteiro de sombra' in t or '_canteiros' in t or 'canteiros de sombra' in t or 'jardineira' in t or 'canteiro-banco' in t and 'borda-banco' in t:
        return 'can'
    if any(k in t for k in ('mesas e bancadas', 'cadeiras', 'baias', 'lousas', 'telas de vídeo', 'bancada de maquiagem')):
        return 'B'
    if any(k in t for k in ('balcões', 'balcao', 'balcão', 'armários', 'armário', 'totens', 'painéis expositivos', 'balizadores de fila', 'arara', 'bancada de preparo')):
        return 'D'
    if any(k in t for k in ('banco', 'sofás', 'poltronas', 'tapetes', 'pufes', 'almofadas', 'tablado', 'fita contínua', 'ilha de estar',
                            'espinha', '_bancos', '_mesas', '_assentos', 'assento')):
        return 'C'
    return 'N'                      # paraciclos, balizadores de aço e totem da praça: mobiliário urbano, em cinza


def mob_no_sitio(r):
    com = r[4] or ''
    if K.tag(com) in K.TAGS_PAIS + ('DNE',) or com.startswith('TFG-PASSEIO|'):
        return True
    return 'ARQT' in com or 'Arquibancada ao ar livre' in com


# ---------------- grupos de plantio (regra do kit dos renders e da prancha A1) ----------------
SET_COR = {'P1': 0x4F7F5A, 'P2': 0xCDBF63, 'P3': 0x7FA9B8, 'P4': 0xE2A63F, 'P5': 0x6FB58A, 'P6': 0xB5CF6A, 'P7': 0xB08CB8}
CODIGO = {'açoita-cavalo': 'A01', 'aroeira-pimenteira': 'A02', 'canafístula': 'A03', 'grumixama': 'A04', 'ingá': 'A05', 'ipê-amarelo': 'A06',
          'ipê-roxo': 'A07', 'jabuticabeira': 'A08', 'jerivá': 'A09', 'manacá-da-serra': 'A10', 'palmito-juçara': 'A11', 'pitangueira': 'A12',
          'quaresmeira': 'A13', 'sibipiruna': 'A14'}


def setor(r):
    c = r[1]; sl = ((r[3] or '') + ' | ' + (r[4] or '')).lower()
    if any(w in sl for w in ('mureta', 'muro', 'guia de', 'concreto', 'maciço', 'borda de', 'assento', 'base de')):
        return None
    if 'jardim de chuva (30)' in sl:
        return 'P3'
    if 'talude gramado' in sl:
        return 'P6'
    if 'cobertura verde extensiva' in sl:
        return 'P5'
    if 'tfg-coberturas|' in sl and ('_forracao' in sl or '_arbustos' in sl):
        return 'P5'
    if 'pat_forracao' in sl or 'jardim do pátio' in sl:
        return 'P5'
    if c == 'vegetacao' and 'canteiro-banco' in sl and '(ipê' in sl:
        return 'P4'
    if 'prado nativo' in sl:
        return 'P2'
    if c in ('generico', 'vegetacao') and any(w in sl for w in ('| dnor', '| pent', '| does')) and \
            any(w in sl for w in ('forração', 'arbustos', 'canteiro em talude', 'jardim em cunha')):
        return 'P7'
    return None


def setor_sub(nome):
    nl = nome.lower()
    return 'P2' if 'prado nativo' in nl else 'P1' if 'forração de sombra' in nl else 'P7' if 'canteiro' in nl else None


def veg_no_sitio(r):
    """no terreno (não é cortado nas plantas) ou sobre laje (é cortado com o edifício)"""
    sl = ((r[3] or '') + ' | ' + (r[4] or '')).lower()
    if 'tfg-coberturas|rampa' in sl:
        return True
    return not ('tfg-coberturas|' in sl or 'cobertura verde extensiva' in sl or 'pat_forracao' in sl or 'jardim do pátio' in sl)


# ---------------- plantio coberto por outra peça logo acima ----------------
# A camada de plantio é desenhada com deslocamento de profundidade negativo (polygonOffset), para ganhar das faces do terreno e
# das lajes que ficam rente a ela. Onde uma passarela, um piso, um degrau ou um muro passa poucos centímetros acima da mancha,
# esse deslocamento faz a cor do plantio vazar por cima da peça (no jardim de chuva da esquina sul, a passarela do caminho fica
# de 4 a 39 cm acima do jardim). Nesses trechos a cor sai e fica a peça de cima, como no modelo. Só contam peças do volume,
# que estão sempre na cena (o mobiliário e as árvores são camadas que se ligam e desligam).
BANDA = (-0.01, 0.80)      # a peça de cima está de 1 cm abaixo a 80 cm acima da face de cima da mancha
NAO_COBRE = (None, 'arvores', 'entorno', 'entorno_t', 'terreno')


def faces_cima(V, T, nz=0.3):
    P = V[T]
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); a = np.linalg.norm(n, axis=1)
    return P[(a > 1e-9) & (n[:, 2] / np.maximum(a, 1e-12) > nz)]


def z_plano(t, x, y):
    """cota do plano do triângulo t (3 x 3) no ponto (x, y) da planta"""
    a, b, c = t; v0 = b - a; v1 = c - a; d = v0[0] * v1[1] - v1[0] * v0[1]
    u = ((x - a[0]) * v1[1] - v1[0] * (y - a[1])) / d; w = (v0[0] * (y - a[1]) - (x - a[0]) * v0[1]) / d
    return a[2] + u * v0[2] + w * v1[2]


def caixa(P):
    Q = P.reshape(-1, 3); return np.concatenate([Q.min(axis=0), Q.max(axis=0)])


def cruza(b, B):
    """caixas em planta que se cruzam e cotas compatíveis com a BANDA (b: peça de cima, B: mancha)"""
    return b[3] > B[0] and b[0] < B[3] and b[4] > B[1] and b[1] < B[4] and b[5] >= B[2] + BANDA[0] and b[2] <= B[5] + BANDA[1]


def pegada_coberta(V, T, cobs):
    """planta das faces de cima das peças (cobs: [(id, faces de cima)]) que passam logo acima das faces de cima da mancha"""
    from shapely.geometry import Polygon
    from shapely.ops import unary_union
    from shapely import STRtree
    Pv = faces_cima(V, T)
    pv = [Polygon(t[:, :2]) for t in Pv]; ok = [i for i, p in enumerate(pv) if p.area > 1e-6]
    if not ok:
        return None, {}
    Pv = Pv[ok]; pv = [pv[i] for i in ok]; arv = STRtree(pv); B = caixa(Pv)
    cob = []; quem = collections.Counter()
    for eid, Pc in cobs:
        for t in Pc:
            if not cruza(caixa(t), B):
                continue
            pt = Polygon(t[:, :2])
            if pt.area < 1e-6:
                continue
            for i in arv.query(pt):
                it = pt.intersection(pv[i])
                if it.area < 1e-4:
                    continue
                q = it.representative_point(); dz = z_plano(t, q.x, q.y) - z_plano(Pv[i], q.x, q.y)
                if BANDA[0] <= dz <= BANDA[1]:
                    cob.append(pt); quem[eid] += 1; break
    if not cob:
        return None, {}
    return unary_union(cob).buffer(0.01, join_style=2), quem


def recorta(V, T, F):
    """tira da mancha o que fica sob F (planta). Os pedaços que sobram de cada triângulo cortado são triangulados de novo
    e ficam no plano do triângulo original, com a mesma orientação"""
    from shapely.geometry import Polygon, Point
    from shapely.prepared import prep
    from shapely import constrained_delaunay_triangles
    Fp = prep(F); out = []
    for t in V[T]:
        pl = t[:, :2]
        a2 = (pl[1, 0] - pl[0, 0]) * (pl[2, 1] - pl[0, 1]) - (pl[2, 0] - pl[0, 0]) * (pl[1, 1] - pl[0, 1])
        if abs(a2) < 2e-6:                                   # face em pé: sai se o meio dela estiver sob a peça de cima
            if not Fp.contains(Point(pl.mean(axis=0))):
                out.append(t)
            continue
        pt = Polygon(pl)
        if not Fp.intersects(pt):
            out.append(t); continue
        if Fp.contains(pt):
            continue
        d = pt.difference(F)
        for pg in ([d] if d.geom_type == 'Polygon' else [g for g in getattr(d, 'geoms', []) if g.geom_type == 'Polygon']):
            if pg.area < 1e-7:
                continue
            for tri in constrained_delaunay_triangles(pg).geoms:
                q = np.array(tri.exterior.coords)[:3]
                s = (q[1, 0] - q[0, 0]) * (q[2, 1] - q[0, 1]) - (q[2, 0] - q[0, 0]) * (q[1, 1] - q[0, 1])
                if abs(s) < 1e-10:
                    continue
                if (s > 0) != (a2 > 0):
                    q = q[::-1]
                out.append(np.column_stack([q, [z_plano(t, x, y) for x, y in q]]))
    if not out:
        return None, None
    P = np.array(out).reshape(-1, 3)
    return util.soldar(P, np.arange(len(P)).reshape(-1, 3))


def rotulo_visivel(V, T):
    """ponto do rótulo numa mancha recortada: o centro do triângulo de cima mais perto do centro da parte que se vê"""
    a, c, zt = topo(V, T)
    P = faces_cima(V, T); cen = P.mean(axis=1); k = int(np.argmin(np.linalg.norm(cen[:, :2] - c[:2], axis=1)))
    return [round(float(cen[k][0]), 2), round(float(cen[k][1]), 2), round(float(P[k][:, 2].max()), 2)]


def ler_bin(caminho):
    f = open(caminho, 'rb'); assert f.read(8) == b'TFGGEO01'
    out = {}
    while True:
        h = f.read(12)
        if len(h) < 12:
            break
        ln, nv, nt = struct.unpack('<III', h)
        nome = int(f.read(ln).decode())
        V = np.frombuffer(f.read(nv * 12), dtype='<f4').reshape(-1, 3).astype(np.float64)
        T = np.frombuffer(f.read(nt * 12), dtype='<u4').reshape(-1, 3).astype(np.int64)
        out[nome] = (V, T)
    return out


def topo(V, T, nz=0.3):
    """faces voltadas para cima: área em planta, centro (ponderado pela área) e cota máxima"""
    P = V[T]
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    a = np.linalg.norm(n, axis=1)
    ok = (a > 1e-9) & (n[:, 2] / np.maximum(a, 1e-12) > nz)
    if not ok.any():
        return 0.0, V.mean(axis=0), float(V[:, 2].max())
    ap = n[ok, 2] / 2.0
    c = (P[ok].mean(axis=1) * ap[:, None]).sum(axis=0) / ap.sum()
    return float(ap.sum()), c, float(P[ok][:, :, 2].max())


class GrupoCor(X.Grupo):
    def __init__(self, nome):
        X.Grupo.__init__(self, nome); self.Cf = []; self.Ca = []

    def soma_cor(self, V, T, fech, cor):
        c = np.tile(np.array([(cor >> 16) & 255, (cor >> 8) & 255, cor & 255], dtype=np.uint8), (len(V), 1))
        (self.Cf if fech else self.Ca).append(c)
        self.soma(V, T, np.zeros((0, 2), dtype=np.int64), fech)

    def cores(self):
        z = np.zeros((0, 3), dtype=np.uint8)
        return np.concatenate([np.concatenate(self.Cf) if self.Cf else z, np.concatenate(self.Ca) if self.Ca else z])


def main():
    tab = {r[0]: K.grupo(r) for r in geo.IDX}
    mob = [r for r in geo.IDX if r[1] == 'mobiliario' and r[6]]
    vegs = [(r, setor(r)) for r in geo.IDX if r[6] and r[1] != 'mobiliario' and setor(r)]
    quer = {r[0] for r in mob} | {r[0] for r, _ in vegs} | {r[0] for r in geo.IDX if tab[r[0]] == 'arvores'}
    G = geo.ler(lambda e: e in quer)
    grupos = collections.OrderedDict((n, GrupoCor(n)) for n in ('mob', 'mob_s', 'veg', 'veg_s'))
    rel = collections.Counter()

    # ---- mobiliário
    for r in mob:
        V, T = util.soldar(*G[r[0]])
        T, fech = X.fechada_e_orientada(V, T)
        u = uso((r[3] or '') + ' | ' + (r[4] or ''))
        g = 'mob_s' if mob_no_sitio(r) else 'mob'
        grupos[g].soma_cor(V, T, fech, USO_COR[u])
        rel[(g, u)] += 1

    # ---- plantio: as peças do volume que passam logo acima das manchas (passarelas, pisos, degraus, muros)
    idx78 = json.load(open(F78 + 'topo_atual_f78_indice.json', encoding='utf-8'))
    T78 = ler_bin(F78 + 'topo_atual_f78.bin')
    sub78 = [(r, setor_sub(r[3] or '')) for r in idx78 if r[1] == 'terreno_sub' and setor_sub(r[3] or '')]
    caixas = [caixa(G[r[0]][0]) for r, _ in vegs] + [caixa(T78[r[0]][0]) for r, _ in sub78]
    vid = {r[0] for r, _ in vegs}
    ccob = [r for r in geo.IDX if r[6] and r[0] not in vid and tab[r[0]] not in NAO_COBRE and any(cruza(r[6], B) for B in caixas)]
    Gc = geo.ler(lambda e: e in {r[0] for r in ccob})
    cobs = []
    for r in ccob:
        Pc = faces_cima(*util.soldar(*Gc[r[0]]))
        if len(Pc):
            cobs.append((r[0], Pc))
    nome_cob = {r[0]: (r[4] or r[3] or '') for r in ccob}
    cobertos = []

    def descobre(V, T, fech, rotulo):
        """a mancha sem os trechos cobertos (e se foi recortada)"""
        B = caixa(V)
        perto = [c for c in cobs if cruza(caixa(c[1]), B)]
        if not perto:
            return V, T, fech, None
        F, quem = pegada_coberta(V, T, perto)
        if F is None:
            return V, T, fech, None
        a0 = topo(V, T)[0]
        V2, T2 = recorta(V, T, F)
        a1 = topo(V2, T2)[0] if V2 is not None else 0.0
        cobertos.append((rotulo, round(a0 - a1, 1), [nome_cob[k].split('|')[-1].strip()[:60] for k, _ in quem.most_common(3)]))
        return V2, T2, False, F

    def sob(F, p):
        """o rótulo caiu num trecho coberto"""
        from shapely.geometry import Point
        return F is not None and F.contains(Point(p[0], p[1]))

    # ---- plantio: elementos do modelo
    areas = collections.Counter(); rot_set = []
    for r, s in vegs:
        V, T = util.soldar(*G[r[0]])
        T, fech = X.fechada_e_orientada(V, T)
        g = 'veg_s' if veg_no_sitio(r) else 'veg'
        a, c, zt = topo(V, T)                 # a área do grupo é a do modelo, com o trecho coberto
        areas[s] += a
        V, T, fech, F = descobre(V, T, fech, '%s %d %s' % (s, r[0], (r[4] or r[3] or '').split('|')[-1].strip()[:50]))
        if V is None:
            continue
        grupos[g].soma_cor(V, T, fech, SET_COR[s])
        if a > 1.5:
            p = [round(float(c[0]), 2), round(float(c[1]), 2), round(zt, 2)]
            rot_set.append({'s': s, 'p': rotulo_visivel(V, T) if sob(F, p) else p, 'a': round(a, 1), 'sitio': g == 'veg_s'})
        rel[(g, s)] += 1
    # ---- plantio: subdivisões do terreno (bosques, prados e canteiros no solo)
    for r, s in sub78:
        V, T = util.soldar(*T78[r[0]])
        T, fech = X.fechada_e_orientada(V, T)
        a, c, zt = topo(V, T)
        areas[s] += a
        # manchas grandes e alongadas: um rótulo perto do centro, na cota do terreno nesse ponto
        P = V[T]; cen = P.mean(axis=1); k = int(np.argmin(np.linalg.norm(cen[:, :2] - c[:2], axis=1)))
        p = [round(float(cen[k][0]), 2), round(float(cen[k][1]), 2), round(float(P[k][:, 2].max()), 2)]
        V, T, fech, F = descobre(V, T, fech, '%s %d %s (subdivisão)' % (s, r[0], (r[3] or '')[-40:]))
        if V is None:
            continue
        grupos['veg_s'].soma_cor(V, T, fech, SET_COR[s])
        rot_set.append({'s': s, 'p': rotulo_visivel(V, T) if sob(F, p) else p, 'a': round(a, 1), 'sitio': True})
        rel[('veg_s', s + ' (subdivisão)')] += 1

    # ---- árvores: código da espécie em cada uma; as dos canteiros elevados (pitangueiras, A12) saem das copas, uma a uma
    arv = []; pc = -1
    for r in geo.IDX:
        if tab[r[0]] != 'arvores':
            continue
        pc += 1
        com = r[4] or ''
        if '| ARV |' in com:
            p = [x.strip() for x in com.split('|')]
            esp = p[2].split('(')[0].strip(); cient = p[2].split('(')[1].rstrip(')').strip() if '(' in p[2] else ''
            b = r[6]
            arv.append({'c': CODIGO[esp], 'p': [round((b[0] + b[3]) / 2, 2), round((b[1] + b[4]) / 2, 2), round(b[5], 2)], 'pc': pc})
        elif com.endswith('_copas'):
            V, T = util.soldar(*G[r[0]])
            nc, labT, labV = util.componentes(V, T)
            cen = np.array([V[labV == i].mean(axis=0) for i in range(nc)]); top = np.array([V[labV == i][:, 2].max() for i in range(nc)])
            livre = list(range(nc)); grupos_c = []
            while livre:                                  # lóbulos da mesma copa: centros a menos de 1,3 m em planta
                i = livre.pop(0); g = [i]
                mud = True
                while mud:
                    mud = False
                    for j in livre[:]:
                        if min(np.linalg.norm(cen[j, :2] - cen[k, :2]) for k in g) < 1.3:
                            g.append(j); livre.remove(j); mud = True
                grupos_c.append(g)
            for g in grupos_c:
                c = cen[g].mean(axis=0)
                arv.append({'c': 'A12', 'p': [round(float(c[0]), 2), round(float(c[1]), 2), round(float(top[g].max()), 2)], 'pc': pc})
            rel[('copas ' + com.split('|')[1], len(grupos_c))] += 1
    cont = collections.Counter(a['c'] for a in arv)

    # ---- luminárias (levantamento do caderno: sonda F79 e pacotes v08w e v08x)
    L = json.load(open(LUZ, encoding='utf-8'))
    NIV = {'+18,00': 18.0, '+22,00': 22.0, '+26,00': 26.0, '+30,00': 30.0, '+34,50': 34.5}
    ALT = {'L24': 2.70, 'L12': 2.70, 'P30': 2.70, 'A40': 6.00, 'PONTE': 3.70}      # face de baixo acima do piso, como no texto do caderno
    luz = {'int': [], 'ext': []}
    for p in L['internas']:
        z = NIV[p['nivel']] + ALT[p['tipo']]
        luz['int'].append([p['tipo'], p['nivel'], round(p['x'], 3), round(p['y'], 3), round(z, 2), round(p['comp'], 2), p['sent'] or ''])
    for p in L['externas']:
        luz['ext'].append([p['tipo'], p['trecho'], round(p['x'], 3), round(p['y'], 3), round(p['z0'], 2), round(p['z1'], 2)])
    luz['cont'] = dict(collections.Counter(p[0] for p in luz['int']) + collections.Counter(p[0] for p in luz['ext']))

    # ---- binário (mesmo formato do volume, com a cor por vértice)
    partes = []; man = {'origem': [X.CX, X.CY], 'grupos': []}; off = 0

    def poe(arr):
        nonlocal off
        b = arr.tobytes(); partes.append(b); o = off; off += len(b)
        pad = (-off) % 4
        if pad:
            partes.append(b'\0' * pad); off += pad
        return o
    tot = 0
    for nome, g in grupos.items():
        V, T, E, ntf = g.fecha(); C = g.cores()
        assert len(C) == len(V), (nome, len(C), len(V))
        fx = None
        if nome in ('mob', 'veg') and len(T):
            # para a axonometria explodida: os triângulos ficam em ordem de faixa (o nível em que a peça está pousada)
            # (-1: peça pousada no terreno, como os bancos e canteiros das praças, que não entra na explodida)
            import explodida as XP
            if not hasattr(XP, '_sol'):
                XP._sol = XP.solido_lajes(X.monta_grupos()[0])
            def faixa_xp(Ve):
                # o móvel pousa direto no piso (laje até 0,5 m abaixo) e o piso precisa ficar abaixo do corte da faixa:
                # os terraços da encosta, entre dois níveis, saem no corte, e os canteiros deles saem junto
                k = XP.faixa_peca(Ve)
                return k if (XP.sobre_edificio(Ve, XP._sol, 0.5) and float(Ve[:, 2].min()) <= min(XP.CORTE[k], XP.B[k + 1]) - 0.05) else -1
            vb = np.concatenate([np.full(len(Ve), faixa_xp(Ve)) for Ve in (g.Vf + g.Va)])
            NF = XP.NF
            tb = vb[T[:, 0]]; o = np.argsort(tb, kind='stable'); T = T[o]; tb = tb[o]
            fx = [[int(np.searchsorted(tb, k, 'left')), int((tb == k).sum())] for k in range(NF)]
        Vc = X.cena(V).astype('<f4')
        man['grupos'].append({'id': nome, 'nv': int(len(Vc)), 'nt': int(len(T)), 'ntf': int(ntf), 'ne': 0, 'v': poe(Vc), 't': poe(T.astype('<u4')), 'e': 0,
                              'c': poe(C), 'bb': [float(x) for x in np.concatenate([Vc.min(axis=0), Vc.max(axis=0)])] if len(Vc) else None})
        if fx:
            man['grupos'][-1]['fx'] = fx
        tot += len(T)
        print('%-6s el %4d  v %7d  t %7d (fechados %7d)' % (nome, g.n_el, len(Vc), len(T), ntf))
    mj = json.dumps(man, ensure_ascii=False, separators=(',', ':')).encode('utf-8'); mj += b' ' * ((-len(mj)) % 4)
    blob = b'BPCL3D01' + struct.pack('<I', len(mj)) + mj + b''.join(partes)
    open(SAI + 'extras.bin', 'wb').write(blob)
    gz = gzip.compress(blob, 9, mtime=0); open(SAI + 'extras.bin.gz', 'wb').write(gz)
    json.dump({'arvores': arv, 'setores': rot_set, 'luz': luz, 'areas': {k: round(v, 1) for k, v in sorted(areas.items())},
               'arv_cont': dict(sorted(cont.items()))},
              open(SAI + 'camadas.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('total de triângulos', tot, '| bin %.2f MB  gz %.2f MB' % (len(blob) / 1e6, len(gz) / 1e6))
    print('árvores por código:', dict(sorted(cont.items())), '| total', len(arv))
    print('áreas em planta por grupo (m²):', {k: round(v) for k, v in sorted(areas.items())}, '| rótulos de plantio:', len(rot_set))
    print('luminárias:', luz['cont'])
    print('plantio sob peças do volume (a cor sai nesses trechos): %.1f m²' % sum(c[1] for c in cobertos))
    for c in cobertos:
        print('   %-70s %6.1f m²  sob %s' % c)
    for k, v in sorted(rel.items(), key=str):
        print('  ', k, v)


if __name__ == '__main__':
    main()
