# -*- coding: utf-8 -*-
"""Volume para a web a partir da geometria do Revit (sonda F80, modelo gravado em 23/11/2026 01:49; as ruas do entorno vêm da sonda F78).
Sai um binário com grupos de malha (vértices, triângulos fechados/abertos, arestas de feição),
as curvas de nível do terreno e um manifesto. Nada é presumido: tudo vem dos elementos do modelo;
as peças de vidro U viram panos (união das peças no plano da fachada); das portas ficam marcos, folhas e vidros
(saem as ferragens); as aletas dos brises e o portão basculante do palco vão para o grupo em terracota;
dos guarda-corpos, tubos e montantes vão para um grupo próprio, as telas para outro e os vidros para o vidro."""
import sys, os, json, gzip, struct, collections
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
import geo, util, emendas, classifica as K

CX, CY = 100.0, 150.0          # origem da cena no plano (x, y) do modelo
BASE_TERRENO = 7.0             # cota da base dos sólidos de terreno no site
# ruas do entorno: a subdivisão "Rua - Asfalto" (3343500) do sólido topográfico do entorno (3340728), na sonda F78 do terreno.
# No modelo ela tem 30 cm de espessura e fica 15 cm acima da face de cima do terreno do entorno; não toca o lote.
F78 = os.path.join(RAIZ, 'dados_de_entrada', 'topo_atual_f78.bin')
RUA = 3343500
# emendas entre componentes (prep/emendas.py): sólidos que contam na união e a cor com que aparecem no volume
CLASSES = {'lajes': 'W', 'paredes': 'W', 'escadas': 'W', 'estr_c': 'W', 'estr_a': 'W', 'estr_m': 'W',
           'cobertura': 'C', 'metal': 'M', 'paisagem': 'P', 'terracota': 'T'}
PODAR = ('paisagem', 'lajes', 'paredes', 'escadas', 'cobertura', 'metal', 'estr_c', 'estr_a', 'estr_m')   # grupos cujas arestas são conferidas
RELEVO = ('paredes', 'estr_c', 'estr_a', 'lajes')        # onde ressaltos de menos de 20 cm entre componentes deixam de ser desenhados
COM_ESTRUTURA = ('lajes', 'cobertura', 'estr_c', 'estr_a', 'estr_m')   # grupos que aparecem no modo Estrutura: guardam as arestas originais


_PODA = None


def _podar(nome):
    return _PODA.grupo(nome)


def cena(V):
    """modelo (x leste, y norte, z cota) -> cena (X leste, Y cota, Z sul)"""
    return np.stack([V[:, 0] - CX, V[:, 2], CY - V[:, 1]], axis=1)


def fechada_e_orientada(V, T):
    """devolve (T corrigido, fechado?). Fechada = cada aresta tem tantas idas quanto voltas (vale para sólidos
    encostados) ou, havendo junções em T do Revit, a soma dos vetores de área é nula. Vira as componentes de volume negativo."""
    if len(T) == 0:
        return T, False
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    key_d = e[:, 0].astype(np.int64) * (len(V) + 1) + e[:, 1]          # aresta dirigida
    key_r = e[:, 1].astype(np.int64) * (len(V) + 1) + e[:, 0]
    fech = bool(np.array_equal(np.sort(key_d), np.sort(key_r)))
    if not fech:
        a = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]) / 2.0
        fech = bool(np.linalg.norm(a.sum(axis=0)) < 2e-4 * np.linalg.norm(a, axis=1).sum())
    if not fech:
        return T, False
    nc, labT, labV = util.componentes(V, T)
    c = V.mean(axis=0)
    W = V - c
    v = np.einsum('ij,ij->i', W[T[:, 0]], np.cross(W[T[:, 1]], W[T[:, 2]])) / 6.0
    vol = np.bincount(labT, weights=v, minlength=nc)
    neg = vol[labT] < 0
    if neg.any():
        T = T.copy(); T[neg] = T[neg][:, ::-1]
    return T, True


class Grupo:
    def __init__(self, nome):
        self.nome = nome; self.Vf = []; self.Tf = []; self.Va = []; self.Ta = []; self.E = []   # fechadas / abertas
        self.nvf = 0; self.nva = 0; self.Ef = []; self.Ea = []
        self.n_el = 0; self.pecas = []; self.ntf_run = 0

    def soma(self, V, T, E, fech):
        self.n_el += 1
        if fech:
            c = (V.min(axis=0) + V.max(axis=0)) / 2
            self.pecas.append([self.ntf_run, len(T), c, float(np.linalg.norm(V - c, axis=1).max())]); self.ntf_run += len(T)
            self.Vf.append(V); self.Tf.append(T + self.nvf); self.Ef.append(E + self.nvf); self.nvf += len(V)
        else:
            self.Va.append(V); self.Ta.append(T + self.nva); self.Ea.append(E + self.nva); self.nva += len(V)

    def fecha(self):
        z3 = np.zeros((0, 3)); zi3 = np.zeros((0, 3), dtype=np.int64); zi2 = np.zeros((0, 2), dtype=np.int64)
        Vf = np.concatenate(self.Vf) if self.Vf else z3
        Va = np.concatenate(self.Va) if self.Va else z3
        Tf = np.concatenate(self.Tf) if self.Tf else zi3
        Ta = (np.concatenate(self.Ta) + len(Vf)) if self.Ta else zi3
        Ef = np.concatenate(self.Ef) if self.Ef else zi2
        Ea = (np.concatenate(self.Ea) + len(Vf)) if self.Ea else zi2
        V = np.concatenate([Vf, Va]); T = np.concatenate([Tf, Ta]); E = np.concatenate([Ef, Ea])
        return V, T, E, len(Tf)


def panos(pecas, esp=0.04, folga=0.012):
    """une caixas finas (x0,y0,z0,x1,y1,z1) de peças de vidro em panos por plano de fachada"""
    P = np.array(pecas)
    dx = P[:, 3] - P[:, 0]; dy = P[:, 4] - P[:, 1]
    out = []
    for eixo in (0, 1):                                   # 0: pano em x constante, 1: pano em y constante
        sel = (dx < dy) if eixo == 0 else (dy <= dx)
        Q = P[sel]
        if not len(Q):
            continue
        c = (Q[:, eixo] + Q[:, eixo + 3]) / 2
        o = np.argsort(c); Q = Q[o]; c = c[o]
        cortes = np.flatnonzero(np.diff(c) > 0.12) + 1
        for blk in np.split(np.arange(len(Q)), cortes):
            R = Q[blk]; pc = float(np.median((R[:, eixo] + R[:, eixo + 3]) / 2))
            u = 1 - eixo                                   # eixo horizontal do pano
            u0 = R[:, u] - folga; u1 = R[:, u + 3] + folga; z0 = R[:, 2] - folga; z1 = R[:, 5] + folga
            us = np.unique(np.round(np.concatenate([u0, u1]), 3)); zs = np.unique(np.round(np.concatenate([z0, z1]), 3))
            iu0 = np.searchsorted(us, np.round(u0, 3)); iu1 = np.searchsorted(us, np.round(u1, 3))
            iz0 = np.searchsorted(zs, np.round(z0, 3)); iz1 = np.searchsorted(zs, np.round(z1, 3))
            M = np.zeros((len(zs) - 1, len(us) - 1), dtype=bool)
            for a, b, c0, c1 in zip(iz0, iz1, iu0, iu1):
                M[a:b, c0:c1] = True
            # decomposição em retângulos: faixas horizontais iguais se juntam na vertical
            ativos = {}                                    # (c0, c1) -> linha inicial
            for i in range(M.shape[0] + 1):
                linha = M[i] if i < M.shape[0] else np.zeros(M.shape[1], dtype=bool)
                d = np.diff(np.concatenate([[0], linha.astype(np.int8), [0]]))
                runs = set(zip(np.flatnonzero(d == 1).tolist(), np.flatnonzero(d == -1).tolist()))
                for k in list(ativos):
                    if k not in runs:
                        i0 = ativos.pop(k)
                        b = [0.0] * 6
                        b[eixo] = pc - esp / 2; b[eixo + 3] = pc + esp / 2
                        b[u] = us[k[0]] + folga; b[u + 3] = us[k[1]] - folga
                        b[2] = zs[i0] + folga; b[5] = zs[i] - folga
                        out.append(b)
                for k in runs:
                    if k not in ativos:
                        ativos[k] = i
    return out


def curvas_de_nivel(V, T, passo=1.0):
    """segmentos das curvas de nível nas faces do terreno voltadas para cima"""
    P = V[T]
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    P = P[n[:, 2] > 0.15]
    zmin, zmax = P[:, :, 2].min(), P[:, :, 2].max()
    segs = []; cotas = []
    for z in np.arange(np.ceil(zmin / passo) * passo, zmax, passo):
        w = P[:, :, 2] - z
        w = np.where(np.abs(w) < 1e-6, 1e-6, w)
        sel = (w.min(axis=1) < 0) & (w.max(axis=1) > 0)
        for tri, ww in zip(P[sel], w[sel]):
            pts = []
            for a, b in ((0, 1), (1, 2), (2, 0)):
                if (ww[a] < 0) != (ww[b] < 0):
                    t = ww[a] / (ww[a] - ww[b])
                    pts.append(tri[a] + (tri[b] - tri[a]) * t)
            if len(pts) == 2:
                segs.append(pts); cotas.append(z)
    return np.array(segs), np.array(cotas)


def monta_grupos():
    """lê o índice e a geometria da sonda e devolve os grupos de malha, peça por peça (usado também pela explodida)"""
    tabela = {r[0]: K.grupo(r) for r in geo.IDX}
    quer = {e for e, g in tabela.items() if g}
    G = geo.ler(lambda e: e in quer)
    grupos = collections.OrderedDict((n, Grupo(n)) for n in
        ('terreno', 'entorno_t', 'entorno', 'paisagem', 'lajes', 'paredes', 'escadas', 'cobertura', 'metal', 'terracota', 'guardas', 'guardas_s', 'tela', 'vidro', 'estr_c', 'estr_a', 'estr_m', 'arvores'))
    rel = collections.Counter()
    pecas_vidro = []
    for r in geo.IDX:
        e = r[0]; g = tabela[e]
        if not g:
            continue
        V, T = G[e]
        if g == 'PORTAO':
            g = 'terracota'
        if g == 'GUARDA':
            # tubos, montantes e corrimãos -> guardas (do edifício) ou guardas_s (do terreno); painéis finos e altos -> tela ou vidro
            V, T = util.soldar(V, T)
            nc, labT, labV = util.componentes(V, T)
            mn = np.full((nc, 3), 1e9); mx = np.full((nc, 3), -1e9)
            np.minimum.at(mn, labV, V); np.maximum.at(mx, labV, V)
            d = mx - mn; nt = np.bincount(labT, minlength=nc)
            com = (r[4] or '').lower()
            painel = (nt == 12) & (np.minimum(d[:, 0], d[:, 1]) <= 0.03) & (np.maximum(d[:, 0], d[:, 1]) >= 0.3) & (d[:, 2] >= 0.6)
            dest_painel = 'vidro' if 'vidro' in com else 'tela'
            dest_tubo = 'guardas_s' if K.guarda_no_sitio(r) else 'guardas'
            for destino, sel in ((dest_tubo, ~painel), (dest_painel, painel)):
                tt = T[sel[labT]]
                if not len(tt):
                    continue
                usados = np.unique(tt); mapa = np.full(len(V), -1, dtype=np.int64); mapa[usados] = np.arange(len(usados))
                V2 = V[usados]; T2 = mapa[tt]
                T2, fech = fechada_e_orientada(V2, T2)
                grupos[destino].soma(V2, T2, np.zeros((0, 2), dtype=np.int64), fech)
                rel[('guarda>' + destino, 'fechada' if fech else 'aberta')] += 1
            continue
        if g == 'PORTA':
            # marcos, folhas e guarnições -> paredes (branco); chapas de vidro das folhas -> vidro; ferragens (< 25 cm) ficam de fora
            V, T = util.soldar(V, T)
            nc, labT, labV = util.componentes(V, T)
            mn = np.full((nc, 3), 1e9); mx = np.full((nc, 3), -1e9)
            np.minimum.at(mn, labV, V); np.maximum.at(mx, labV, V)
            d = mx - mn; nt = np.bincount(labT, minlength=nc)
            fica = d.max(axis=1) >= 0.25
            vid = fica & (nt == 12) & (np.minimum(d[:, 0], d[:, 1]) <= 0.015)
            for destino, sel in (('paredes', fica & ~vid), ('vidro', vid)):
                tt = T[sel[labT]]
                if not len(tt):
                    continue
                usados = np.unique(tt); mapa = np.full(len(V), -1, dtype=np.int64); mapa[usados] = np.arange(len(usados))
                V2 = V[usados]; T2 = mapa[tt]
                T2, fech = fechada_e_orientada(V2, T2)
                grupos[destino].soma(V2, T2, util.arestas(V2, T2, 28.0), fech)
                rel[('porta>' + destino, 'fechada' if fech else 'aberta')] += 1
            continue
        if g in ('terreno', 'entorno_t'):
            V = V.copy(); V[V[:, 2] < BASE_TERRENO - 0.5, 2] = BASE_TERRENO
        V, T = util.soldar(V, T)
        if g in ('VIDRO_U', 'JAN'):
            nc, labT, labV = util.componentes(V, T)
            mn = np.full((nc, 3), 1e9); mx = np.full((nc, 3), -1e9)
            np.minimum.at(mn, labV, V); np.maximum.at(mx, labV, V)
            d = mx - mn
            for a, b_, dd in zip(mn, mx, d):
                if g == 'JAN' and max(dd[0], dd[1]) < 1.0:     # montantes soltos: só os quadros contam
                    continue
                pecas_vidro.append(list(a) + list(b_))
            continue
        T, fech = fechada_e_orientada(V, T)
        E = util.arestas(V, T, 28.0) if g != 'arvores' else np.zeros((0, 2), dtype=np.int64)
        grupos[g].soma(V, T, E, fech)
        rel[(g, 'fechada' if fech else 'aberta')] += 1
    # panos de vidro
    caixas = panos(pecas_vidro)
    for b in caixas:
        V, T = util.caixa(b); E = util.arestas(V, T)
        grupos['vidro'].soma(V, T, E, True)
    print('peças de vidro U e marcos:', len(pecas_vidro), '-> panos:', len(caixas))
    return grupos, G, rel


def ler_f78(eid):
    """(V, T) de um elemento da sonda F78 (mesmo formato TFGGEO01 da F80)"""
    import struct as st
    f = open(F78, 'rb'); assert f.read(8) == b'TFGGEO01'
    while True:
        h = f.read(12)
        if len(h) < 12:
            raise KeyError(eid)
        ln, nv, nt = st.unpack('<III', h)
        nome = int(f.read(ln).decode())
        if nome != eid:
            f.seek(nv * 12 + nt * 12, 1); continue
        V = np.frombuffer(f.read(nv * 12), dtype='<f4').reshape(-1, 3).astype(np.float64)
        T = np.frombuffer(f.read(nt * 12), dtype='<u4').reshape(-1, 3).astype(np.int64)
        return V, T


def com_rua(grupos, rel):
    """põe o grupo 'rua' logo depois do terreno do entorno"""
    V, T = util.soldar(*ler_f78(RUA))
    T, fech = fechada_e_orientada(V, T)
    g = Grupo('rua'); g.soma(V, T, np.zeros((0, 2), dtype=np.int64), fech)
    rel[('rua', 'fechada' if fech else 'aberta')] += 1
    novo = collections.OrderedDict()
    for nome, gr in grupos.items():
        novo[nome] = gr
        if nome == 'entorno_t':
            novo['rua'] = g
    return novo


def main():
    grupos, G, rel = monta_grupos()
    grupos = com_rua(grupos, rel)
    # curvas de nível do terreno do lote
    Vt, Tt = G[3247069]
    S, cz = curvas_de_nivel(Vt, Tt, 1.0)
    curv = cena(S.reshape(-1, 3)).astype('<f4')
    mestra = (np.round(cz) % 5 == 0)
    # binário
    partes = []; man = {'origem': [CX, CY], 'grupos': []}
    off = 0
    def poe(arr):
        nonlocal off
        b = arr.tobytes(); partes.append(b); o = off; off += len(b)
        pad = (-off) % 4
        if pad:
            partes.append(b'\0' * pad); off += pad
        return o
    tot_t = 0
    fechados = {nome: g.fecha() for nome, g in grupos.items()}
    global _PODA
    _PODA = emendas.Poda({n: fechados[n][:3] for n in CLASSES}, CLASSES, relevo=RELEVO)
    import multiprocessing as mp
    ordem = sorted(PODAR, key=lambda n: -len(fechados[n][2]))
    with mp.get_context('fork').Pool(2) as pool:
        podas = dict(zip(ordem, pool.map(_podar, ordem, chunksize=1)))
    for nome, g in grupos.items():
        V, T, E, ntf = fechados[nome]
        extra = {}
        if nome in PODAR:
            # arestas: [inteiras que ficam | pedaços das cortadas | originais que saíram ou foram cortadas (só para o modo Estrutura)]
            novos, E_int, ped, E_orig, st = podas[nome]
            print('  emendas %-9s %s' % (nome, st))
            partes_e = [E_int, ped + len(V)] + ([E_orig] if nome in COM_ESTRUTURA else [])
            extra = {'na': int(len(E_int))}
            if nome in COM_ESTRUTURA:
                extra['nc'] = int(len(E_orig))
            ne = len(E_int) + len(ped)
            V = np.concatenate([V, novos]); E = np.concatenate(partes_e)
        else:
            ne = len(E)
        Vc = cena(V).astype('<f4')
        man['grupos'].append({'id': nome, 'nv': int(len(Vc)), 'nt': int(len(T)), 'ntf': int(ntf), 'ne': int(ne),
                              'v': poe(Vc), 't': poe(T.astype('<u4')), 'e': poe(E.astype('<u4')),
                              'bb': [float(x) for x in np.concatenate([Vc.min(axis=0), Vc.max(axis=0)])] if len(Vc) else None})
        man['grupos'][-1].update(extra)
        if nome == 'arvores':                      # uma peça por árvore: [1º triângulo, nº de triângulos, centro (cena), raio]
            man['grupos'][-1]['pecas'] = [[int(a), int(b)] + [round(float(x), 2) for x in cena(c.reshape(1, 3))[0]] + [round(r, 2)] for a, b, c, r in g.pecas]
        tot_t += len(T)
        print('%-10s el %4d  v %7d  t %7d (fechados %7d)  arestas %7d' % (nome, g.n_el, len(Vc), len(T), ntf, ne))
    man['curvas'] = {'n': int(len(curv) // 2), 'v': poe(curv), 'mestra': poe(np.repeat(mestra, 1).astype('u1'))}
    print('total de triângulos', tot_t, '| curvas', len(curv) // 2)
    for k, v in sorted(rel.items(), key=str):
        print('  ', k, v)
    mj = json.dumps(man, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    mj += b' ' * ((-len(mj)) % 4)
    blob = b'BPCL3D01' + struct.pack('<I', len(mj)) + mj + b''.join(partes)
    open(os.path.join(RAIZ, 'build', 'modelo.bin'), 'wb').write(blob)
    gz = gzip.compress(blob, 9, mtime=0)
    open(os.path.join(RAIZ, 'build', 'modelo.bin.gz'), 'wb').write(gz)
    print('bin %.2f MB  gz %.2f MB' % (len(blob) / 1e6, len(gz) / 1e6))


if __name__ == '__main__':
    main()
