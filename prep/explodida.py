# -*- coding: utf-8 -*-
"""Axonometria explodida do site: o edifício em faixas por nível, como nas duas páginas da explodida do caderno.

Cada faixa vai do fundo da laje de um nível (cota - 0,36 m) até a altura de corte da planta desse nível no site
(1,20 m acima do piso; no +15,00, o topo da faixa). O que fica acima do corte sai. As coberturas não são cortadas:
cada uma vai inteira com a faixa em que nasce, e a cobertura da barra (+39,00) forma a última faixa.
Os cortes são tampados quando a peça é um sólido fechado; nas peças de concreto, aço e madeira a tampa sai em
grafite, como nas plantas. As arestas passam pela mesma poda de emendas do volume (prep/emendas.py).
Nada é presumido: a geometria é a dos elementos do modelo, só cortada. Saída: build/explodida.bin(.gz)."""
import sys, os, json, gzip, struct, collections, time
import numpy as np
import trimesh
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import geo, util, emendas, exporta as X

NIV = [15.0, 18.0, 22.0, 26.0, 30.0, 34.5, 39.0]
ROT = ['+15,00', '+18,00', '+22,00', '+26,00', '+30,00', '+34,50', '+39,00']
FOLGA = 0.36                                             # a faixa começa no fundo da laje do nível
B = [-1e9] + [z - FOLGA for z in NIV[1:]] + [1e9]        # faixa k: [B[k], B[k+1])
CORTE = [B[1], 19.2, 23.2, 27.2, 31.2, 35.7, 1e9]        # altura de corte de cada faixa (as das plantas do site)
GRUPOS = ('lajes', 'paredes', 'escadas', 'cobertura', 'metal', 'terracota', 'guardas', 'tela', 'vidro', 'estr_c', 'estr_a', 'estr_m')
INTEIROS = ('cobertura',)                                # não são cortados
SOLIDOS = ('lajes', 'paredes', 'escadas', 'estr_c', 'estr_a', 'estr_m')     # a tampa do corte sai em grafite
PODAR = ('lajes', 'paredes', 'escadas', 'cobertura', 'metal', 'estr_c', 'estr_a', 'estr_m')
NF = len(NIV)


def faixa(z):
    k = 0
    for i in range(1, NF):
        if z >= B[i] - 1e-6:
            k = i
    return k


PEGADAS = ((60, 126, 140, 150), (90, 100, 110, 176), (60, 100, 80, 126), (110, 159.5, 150, 205))    # barra, V02, V03 e auditório, em planta
AUD = (108.0, 157.5, 152.0, 207.0)                       # pegada do auditório, com folga: só ele tem piso no +15,00


def faixa_peca(V):
    """faixa em que a peça nasce. Fora do auditório não há nível +15,00: o que desce abaixo do +18,00 (os pilotis na encosta)
    fica com a faixa do +18,00, no comprimento que tem"""
    k = faixa(float(V[:, 2].min()))
    if k == 0:
        c = (V.min(axis=0) + V.max(axis=0)) / 2
        if not (AUD[0] <= c[0] <= AUD[2] and AUD[1] <= c[1] <= AUD[3]):
            k = 1
    return k


def solido_lajes(grupos):
    """lajes, estrutura de concreto e coberturas do volume, para saber o que está pousado no edifício"""
    Vs = []; Ts = []; nv = 0
    for n in ('lajes', 'estr_c', 'cobertura'):
        V, T, E, ntf = grupos[n].fecha(); Vs.append(V); Ts.append(T + nv); nv += len(V)
    return emendas.Solidos(np.concatenate(Vs), np.concatenate(Ts))


def sobre_edificio(V, sol, fundo=2.4):
    """há laje ou cobertura até 2,4 m abaixo do pé da peça? (bancos, canteiros e guarda-corpos das praças ficam no terreno)"""
    z0 = float(V[:, 2].min()); pe = V[V[:, 2] < z0 + 0.25]
    pe = pe[np.unique(np.linspace(0, len(pe) - 1, min(8, len(pe))).astype(int))]
    sonda = np.array([[q[0], q[1], z0 - d] for q in pe for d in np.arange(0.1, fundo + 0.05, 0.1)])
    return bool(sol.dentro(sonda).any())


def solta_no_terreno(V, sol):
    """peça pequena (menos de 6 m), fora das pegadas do edifício e sem laje por baixo: banco, mureta ou baliza de praça,
    que na explodida ficaria flutuando sem o terreno"""
    mn, mx = V.min(axis=0), V.max(axis=0); c = (mn + mx) / 2
    if float((mx - mn).max()) >= 6.0:
        return False
    if any(x0 - 1.0 <= c[0] <= x1 + 1.0 and y0 - 1.0 <= c[1] <= y1 + 1.0 for x0, y0, x1, y1 in PEGADAS):
        return False
    return not sobre_edificio(V, sol)


def corta(V, T, h, acima):
    """fica com o que está acima (ou abaixo) de z = h; o corte é tampado quando a malha é estanque"""
    m = trimesh.Trimesh(V, T, process=False)
    n = (0.0, 0.0, 1.0) if acima else (0.0, 0.0, -1.0)
    try:
        s = trimesh.intersections.slice_mesh_plane(m, n, (0.0, 0.0, h), cap=True); tampou = True
    except Exception:
        s = trimesh.intersections.slice_mesh_plane(m, n, (0.0, 0.0, h), cap=False); tampou = False
    if s is None or len(s.faces) == 0:
        return np.zeros((0, 3)), np.zeros((0, 3), dtype=np.int64), tampou
    V2, T2 = util.soldar(np.asarray(s.vertices, dtype=np.float64), np.asarray(s.faces, dtype=np.int64))
    if not tampou and len(T2):
        n0 = len(T2); V2, T2 = tampa_manual(V2, T2, h, V, T, not acima); tampou = len(T2) > n0
    return V2, T2, tampou


def tampa_manual(Vk, Tk, h, V0, T0, cima):
    """tampa do corte para malhas que não são estanques (junções em T do Revit): polígonos formados pelas arestas do corte,
    só onde há sólido encostado no plano (conferido na malha original, por raio vertical)"""
    import shapely
    from shapely.geometry import LineString
    from shapely.ops import polygonize, unary_union
    on = np.abs(Vk[:, 2] - h) < 1e-5
    e = np.concatenate([Tk[:, [0, 1]], Tk[:, [1, 2]], Tk[:, [2, 0]]])
    e = e[on[e[:, 0]] & on[e[:, 1]]]
    if not len(e):
        return Vk, Tk
    q = np.round(Vk[:, :2] / 1e-4).astype(np.int64)
    seg = set()
    for a_, b_ in e:
        pa, pb = (int(q[a_, 0]), int(q[a_, 1])), (int(q[b_, 0]), int(q[b_, 1]))
        if pa != pb:
            seg.add((pa, pb) if pa < pb else (pb, pa))
    if not seg:
        return Vk, Tk
    pols = list(polygonize(unary_union([LineString([(a_[0] * 1e-4, a_[1] * 1e-4), (b_[0] * 1e-4, b_[1] * 1e-4)]) for a_, b_ in seg])))
    if not pols:
        return Vk, Tk
    sol = emendas.Solidos(V0, T0)
    dz = -0.004 if cima else 0.004                      # tampa de cima: o sólido fica logo abaixo do plano
    nV = []; nT = []; nv = len(Vk)
    for pol in pols:
        if pol.area < 1e-5:
            continue
        rp = pol.representative_point()
        if not sol.dentro(np.array([[rp.x, rp.y, h + dz]]))[0]:
            continue
        for tr in shapely.constrained_delaunay_triangles(pol).geoms:
            c = np.array(tr.exterior.coords)[:3]
            ar = (c[1, 0] - c[0, 0]) * (c[2, 1] - c[0, 1]) - (c[1, 1] - c[0, 1]) * (c[2, 0] - c[0, 0])
            if abs(ar) < 1e-9:
                continue
            if (ar > 0) != cima:
                c = c[::-1]
            nV.append(np.column_stack([c, np.full(3, h)])); nT.append([nv, nv + 1, nv + 2]); nv += 3
    if not nT:
        return Vk, Tk
    return util.soldar(np.concatenate([Vk] + nV), np.concatenate([Tk, np.array(nT, dtype=np.int64)]))


def pecas_do_elemento(nome, V, T):
    """[(faixa, V, T, altura da tampa ou None)]"""
    z0, z1 = float(V[:, 2].min()), float(V[:, 2].max())
    kmin = faixa_peca(V)
    if nome in INTEIROS:
        # coberturas: valem pela face de cima, que é o piso (ou o teto) do nível em que estão; assim o que fica pousado nelas vai junto
        k = max(kmin, faixa(z1 - 0.05)) if z1 - z0 < 1.2 else kmin
        return [(k, V, T, None)], 0
    out = []; abertas = 0
    for k in range(kmin, max(kmin, faixa(z1 - 1e-4)) + 1):
        lim = min(CORTE[k], B[k + 1])
        if (z0 if k == kmin else B[k]) >= lim - 1e-4:
            continue                                        # o elemento todo fica acima do corte desta faixa
        Vp, Tp, tampa = V, T, None
        if z1 > lim + 1e-4:
            Vp, Tp, ok = corta(Vp, Tp, lim, False); tampa = lim
            abertas += 0 if ok else 1
        if len(Tp) and k > kmin and Vp[:, 2].min() < B[k] - 1e-4:
            Vp, Tp, ok = corta(Vp, Tp, B[k], True)
        if len(Tp):
            out.append((k, Vp, Tp, tampa))
    return out, abertas


def main():
    t0 = time.time()
    grupos, G, rel = X.monta_grupos()
    sol = solido_lajes(grupos)
    # ---- corta peça por peça
    P = {n: [] for n in GRUPOS}                              # nome -> [(faixa, V, T, máscara de tampa)]
    cont = collections.Counter()
    for nome in GRUPOS:
        g = grupos[nome]; base = 0
        for V, Tg in zip(g.Vf, g.Tf):
            T = Tg - base; base += len(V)
            if nome in ('guardas', 'tela') and not sobre_edificio(V, sol):
                cont[(nome, 'no terreno, fora')] += 1; continue      # guarda-corpos de praças e caminhos: saem com o terreno
            if solta_no_terreno(V, sol):
                cont[(nome, 'solta no terreno, fora')] += 1; continue
            pcs, ab = pecas_do_elemento(nome, V, T)
            cont[(nome, 'sem tampa')] += ab
            for k, Vp, Tp, tampa in pcs:
                tp = np.zeros(len(Tp), dtype=bool)
                if tampa is not None:
                    Pz = Vp[Tp][:, :, 2]
                    nrm = np.cross(Vp[Tp[:, 1]] - Vp[Tp[:, 0]], Vp[Tp[:, 2]] - Vp[Tp[:, 0]])
                    tp = (np.abs(Pz - tampa).max(axis=1) < 2e-4) & (nrm[:, 2] > 0)
                P[nome].append((k, Vp, Tp, tp))
                cont[(nome, 'peças')] += 1
        for Va in g.Va:                                      # peças abertas (não há, mas ficam registradas)
            cont[(nome, 'abertas fora')] += 1
    print('cortes em %.0f s' % (time.time() - t0)); sys.stdout.flush()

    # ---- junta por grupo, com a faixa de cada vértice, e tira as emendas das arestas
    junta = {}
    for nome in GRUPOS:
        Vs = []; Ts = []; Es = []; vb = []; tb = []; tps = []; nv = 0
        for k, V, T, tp in P[nome]:
            E = util.arestas(V, T, 28.0) if nome not in ('guardas', 'tela') else np.zeros((0, 2), dtype=np.int64)
            Vs.append(V); Ts.append(T + nv); Es.append(E + nv); vb.append(np.full(len(V), k)); tb.append(np.full(len(T), k)); tps.append(tp); nv += len(V)
        if not Vs:
            continue
        junta[nome] = {'V': np.concatenate(Vs), 'T': np.concatenate(Ts), 'E': np.concatenate(Es), 'vb': np.concatenate(vb), 'tb': np.concatenate(tb), 'tp': np.concatenate(tps)}
    cls = {n: c for n, c in X.CLASSES.items() if n in junta}
    poda = emendas.Poda({n: (junta[n]['V'], junta[n]['T'], junta[n]['E']) for n in cls}, cls, relevo=[n for n in X.RELEVO if n in junta])
    for nome in PODAR:
        if nome not in junta or not len(junta[nome]['E']):
            continue
        J = junta[nome]
        novos, E_int, ped, E_orig, st = poda.grupo(nome)
        eb = J['vb'][J['E'][:, 0]]                           # faixa de cada aresta
        b_int = eb[poda.ultimo['inteira']]; b_ped = eb[poda.ultimo['origem']] if len(ped) else np.zeros(0, dtype=np.int64)
        J['E'] = np.concatenate([E_int, ped + len(J['V'])]); J['eb'] = np.concatenate([b_int, b_ped])
        J['V'] = np.concatenate([J['V'], novos]) if len(novos) else J['V']
        print('  emendas %-9s arestas %6d -> %6d' % (nome, st['arestas'], len(J['E']))); sys.stdout.flush()
    for nome, J in junta.items():
        if 'eb' not in J:
            J['eb'] = J['vb'][J['E'][:, 0]] if len(J['E']) else np.zeros(0, dtype=np.int64)

    # ---- tampas dos sólidos num grupo à parte
    Vt = []; Tt = []; bt = []; nv = 0
    for nome in SOLIDOS:
        if nome not in junta:
            continue
        J = junta[nome]; sel = J['tp']
        if not sel.any():
            continue
        T = J['T'][sel]; us = np.unique(T); mapa = np.full(len(J['V']), -1, dtype=np.int64); mapa[us] = np.arange(len(us))
        Vt.append(J['V'][us]); Tt.append(mapa[T] + nv); bt.append(J['tb'][sel]); nv += len(us)
        J['T'] = J['T'][~sel]; J['tb'] = J['tb'][~sel]
    if Vt:
        junta['tampa'] = {'V': np.concatenate(Vt), 'T': np.concatenate(Tt), 'E': np.zeros((0, 2), dtype=np.int64), 'tb': np.concatenate(bt), 'eb': np.zeros(0, dtype=np.int64)}

    # ---- árvores sobre o edifício: a faixa de cada peça do grupo de árvores do volume (-1: fica no terreno)
    arv = []
    for V in grupos['arvores'].Vf:
        z0 = float(V[:, 2].min())
        arv.append(faixa(z0) if (z0 > 17.0 and sobre_edificio(V, sol)) else -1)

    # ---- binário
    partes = []; off = 0
    man = {'origem': [X.CX, X.CY], 'niveis': [{'z': NIV[k], 'rot': ROT[k], 'corte': (round(min(CORTE[k], B[k + 1]), 2) if k < NF - 1 else None)} for k in range(NF)],
           'grupos': [], 'arv': arv}

    def poe(arr):
        nonlocal off
        b = arr.tobytes(); partes.append(b); o = off; off += len(b)
        pad = (-off) % 4
        if pad:
            partes.append(b'\0' * pad); off += pad
        return o
    tot = 0
    for nome, J in junta.items():
        ot = np.argsort(J['tb'], kind='stable'); T = J['T'][ot]; tb = J['tb'][ot]
        oe = np.argsort(J['eb'], kind='stable'); E = J['E'][oe]; eb = J['eb'][oe]
        fx = []
        for k in range(NF):
            fx.append([int(np.searchsorted(tb, k, 'left')), int((tb == k).sum()), int(np.searchsorted(eb, k, 'left')), int((eb == k).sum())])
        Vc = X.cena(J['V']).astype('<f4')
        man['grupos'].append({'id': nome, 'nv': int(len(Vc)), 'nt': int(len(T)), 'ne': int(len(E)), 'v': poe(Vc), 't': poe(T.astype('<u4')), 'e': poe(E.astype('<u4')), 'fx': fx})
        tot += len(T)
        print('%-10s v %7d  t %7d  arestas %6d  por faixa %s' % (nome, len(Vc), len(T), len(E), [f[1] for f in fx]))
    for k, v in sorted(cont.items()):
        print('  ', k, v)
    print('árvores sobre o edifício:', sum(1 for a in arv if a >= 0), 'de', len(arv), collections.Counter(arv))
    mj = json.dumps(man, ensure_ascii=False, separators=(',', ':')).encode('utf-8'); mj += b' ' * ((-len(mj)) % 4)
    blob = b'BPCL3D01' + struct.pack('<I', len(mj)) + mj + b''.join(partes)
    open(os.path.join(RAIZ, 'build', 'explodida.bin'), 'wb').write(blob)
    gz = gzip.compress(blob, 9, mtime=0); open(os.path.join(RAIZ, 'build', 'explodida.bin.gz'), 'wb').write(gz)
    print('total de triângulos', tot, '| bin %.2f MB  gz %.2f MB | %.0f s' % (len(blob) / 1e6, len(gz) / 1e6, time.time() - t0))


if __name__ == '__main__':
    main()
