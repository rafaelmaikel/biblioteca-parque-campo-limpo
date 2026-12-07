# -*- coding: utf-8 -*-
"""Emendas entre componentes: tira das arestas o que não é quina na união dos sólidos do modelo.

O Revit exporta cada peça com o seu contorno. Onde duas peças se encontram no mesmo plano (o topo de um pilar
rente à laje), onde uma fica dentro da outra (a viga dentro da espessura da laje) ou onde uma parede passa por
dentro de um pilar, esse contorno aparece no site como uma linha que não existe no edifício. Aqui cada aresta é
amostrada ao longo do comprimento e confrontada com a união dos sólidos:

  C1  em volta da aresta (círculo de 1,5 cm, 16 direções), a união está toda cheia (aresta enterrada) ou cheia
      em meia-volta exata (a superfície segue plana, na mesma cor): não é quina, a linha sai;
  C2  só nas peças de concreto e alvenaria e só para faces verticais: se, numa janela de 28 cm para cada lado,
      a superfície da união fica a menos de 20 cm de um plano paralelo à face, o ressalto é pequeno demais para
      a escala do volume (pilar 18 cm à frente da parede de fechamento, viga 3 cm à frente) e a linha sai.

Nada muda na malha: saem só linhas. As arestas originais ficam guardadas para o modo Estrutura."""
import numpy as np

SH = (0.01371, 0.00713)          # cisalhamento do raio vertical: tira as faces verticais de perfil
RAIO = 0.015                     # raio do círculo de C1
NANG = 16
PASSO = 0.10                     # distância entre amostras ao longo da aresta
RESSALTO = 0.20                  # C2: profundidade máxima do ressalto que deixa de ser desenhado
JANELA = (0.10, 0.28)            # C2: distâncias, para cada lado da aresta, em que a superfície é conferida
AVANCOS = (0.0, 0.06, 0.12, 0.16)  # C2: o plano de referência pode estar até 16 cm à frente da aresta


class Solidos:
    """número de sólidos (malhas fechadas, normais para fora) que contêm cada ponto, por raio vertical"""

    def __init__(self, V, T, h=0.5):
        X = V[:, 0] + SH[0] * V[:, 2]; Y = V[:, 1] + SH[1] * V[:, 2]; Z = V[:, 2]
        ax, ay, az = X[T[:, 0]], Y[T[:, 0]], Z[T[:, 0]]
        d1x, d1y, d1z = X[T[:, 1]] - ax, Y[T[:, 1]] - ay, Z[T[:, 1]] - az
        d2x, d2y, d2z = X[T[:, 2]] - ax, Y[T[:, 2]] - ay, Z[T[:, 2]] - az
        ar = d1x * d2y - d1y * d2x
        ok = np.abs(ar) > 1e-10
        self.ax, self.ay, self.az = ax[ok], ay[ok], az[ok]
        self.d1x, self.d1y, self.d2x, self.d2y = d1x[ok], d1y[ok], d2x[ok], d2y[ok]
        ar = ar[ok]; self.ar = ar
        self.gx = (d1z[ok] * self.d2y - d2z[ok] * self.d1y) / ar
        self.gy = (d2z[ok] * self.d1x - d1z[ok] * self.d2x) / ar
        self.sig = np.sign(ar)
        x0 = np.minimum(self.ax, np.minimum(self.ax + self.d1x, self.ax + self.d2x)); x1 = np.maximum(self.ax, np.maximum(self.ax + self.d1x, self.ax + self.d2x))
        y0 = np.minimum(self.ay, np.minimum(self.ay + self.d1y, self.ay + self.d2y)); y1 = np.maximum(self.ay, np.maximum(self.ay + self.d1y, self.ay + self.d2y))
        self.h = h; self.x0 = x0.min() - h; self.y0 = y0.min() - h
        self.nx = int((x1.max() - self.x0) / h) + 2; self.ny = int((y1.max() - self.y0) / h) + 2
        ix0 = ((x0 - self.x0) / h).astype(np.int64); ix1 = ((x1 - self.x0) / h).astype(np.int64)
        iy0 = ((y0 - self.y0) / h).astype(np.int64); iy1 = ((y1 - self.y0) / h).astype(np.int64)
        wx = ix1 - ix0 + 1; n = wx * (iy1 - iy0 + 1)
        tri = np.repeat(np.arange(len(n)), n)
        j = np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n)
        cel = (iy0[tri] + j // wx[tri]) * self.nx + ix0[tri] + j % wx[tri]
        o = np.argsort(cel, kind='stable')
        self.lista = tri[o]
        self.cn = np.bincount(cel, minlength=self.nx * self.ny)
        self.off = np.concatenate([[0], np.cumsum(self.cn)[:-1]])

    def conta(self, P, lote=3000000):
        Xp = P[:, 0] + SH[0] * P[:, 2]; Yp = P[:, 1] + SH[1] * P[:, 2]; Zp = P[:, 2]
        cx = np.floor((Xp - self.x0) / self.h).astype(np.int64); cy = np.floor((Yp - self.y0) / self.h).astype(np.int64)
        val = (cx >= 0) & (cx < self.nx) & (cy >= 0) & (cy < self.ny)
        cel = np.where(val, cy * self.nx + cx, 0)
        cnt = np.where(val, self.cn[cel], 0)
        w = np.zeros(len(P))
        acum = np.cumsum(cnt); i0 = 0
        while i0 < len(P):
            i1 = int(np.searchsorted(acum, (acum[i0 - 1] if i0 else 0) + lote, side='right'))
            i1 = max(i1, i0 + 1)
            c = cnt[i0:i1]; tot = int(c.sum())
            if tot:
                ip = np.repeat(np.arange(i0, i1), c)
                pos = np.arange(tot) - np.repeat(np.cumsum(c) - c, c) + np.repeat(self.off[cel[i0:i1]], c)
                t = self.lista[pos]
                px = Xp[ip] - self.ax[t]; py = Yp[ip] - self.ay[t]
                u = (px * self.d2y[t] - py * self.d2x[t]) / self.ar[t]
                v = (py * self.d1x[t] - px * self.d1y[t]) / self.ar[t]
                dentro = (u >= 0) & (v >= 0) & (u + v <= 1)
                zt = self.az[t] + self.gx[t] * px + self.gy[t] * py
                w += np.bincount(ip, weights=self.sig[t] * (dentro & (zt > Zp[ip])), minlength=len(P))
            i0 = i1
        return np.rint(w).astype(np.int64)

    def dentro(self, P):
        return self.conta(P) >= 1


def _faces_das_arestas(V, T, E):
    """para cada aresta (par de vértices), até duas faces vizinhas: normal e direção, no plano da face, que entra nela"""
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); f = np.concatenate([np.arange(len(T))] * 3)
    op = np.concatenate([T[:, 2], T[:, 0], T[:, 1]])                     # vértice oposto à aresta
    es = np.sort(e, axis=1); key = es[:, 0].astype(np.int64) * (len(V) + 1) + es[:, 1]
    o = np.argsort(key, kind='stable'); key = key[o]; f = f[o]; op = op[o]
    Es = np.sort(E, axis=1); ke = Es[:, 0].astype(np.int64) * (len(V) + 1) + Es[:, 1]
    i0 = np.searchsorted(key, ke, side='left'); i1 = np.searchsorted(key, ke, side='right')
    P0 = V[E[:, 0]]; d = V[E[:, 1]] - P0; L = np.linalg.norm(d, axis=1); d = d / np.maximum(L, 1e-12)[:, None]
    faces = []
    for k in (0, 1):
        tem = (i1 - i0) > k
        j = np.where(tem, i0 + k, 0)
        nf = np.where(tem[:, None], n[f[j]], 0.0)
        a = np.cross(nf, d)
        lado = np.einsum('ij,ij->i', a, V[op[j]] - P0)
        a = np.where((lado < 0)[:, None], -a, a)
        la = np.linalg.norm(a, axis=1)
        tem = tem & (la > 1e-6)
        faces.append((tem, nf, a / np.maximum(la, 1e-12)[:, None]))
    return P0, d, L, faces, (i1 - i0)


class Poda:
    def __init__(self, grupos, classes, relevo=()):
        """grupos: nome -> (V, T, E) no modelo; classes: nome -> rótulo de cor; relevo: grupos em que vale o C2"""
        self.grupos = grupos; self.classes = classes; self.relevo = set(relevo)
        Vs = []; Ts = []; por = {}; base = 0; self.base = {}
        for nome, (V, T, E) in grupos.items():
            if nome not in classes:
                continue
            self.base[nome] = base
            Vs.append(V); Ts.append(T + base); por.setdefault(classes[nome], []).append((base, len(V), T + base)); base += len(V)
        Vt = np.concatenate(Vs); Tt = np.concatenate(Ts)
        self.todos = Solidos(Vt, Tt)
        self.cls = {c: Solidos(Vt, np.concatenate([t for _, _, t in l])) for c, l in por.items()}

    def escondida(self, nome, P, d, f1, f2):
        """P: pontos sobre as arestas; d: direção da aresta; f1, f2: (tem, normal, direção que entra na face)"""
        n = len(P); cls = self.cls[self.classes[nome]]
        tem1, n1, a1 = f1
        # referência do círculo: a face 1 ou, sem ela, um par qualquer perpendicular à aresta
        alt = np.cross(d, np.where(np.abs(d[:, [2]]) < 0.9, [[0.0, 0.0, 1.0]], [[1.0, 0.0, 0.0]])); alt /= np.linalg.norm(alt, axis=1, keepdims=True)
        a = np.where(tem1[:, None], a1, alt); b = np.where(tem1[:, None], n1, np.cross(d, alt))
        ang = np.radians(11.25 + 22.5 * np.arange(NANG))
        Q = P[:, None, :] + RAIO * (np.cos(ang)[None, :, None] * a[:, None, :] + np.sin(ang)[None, :, None] * b[:, None, :])
        D = self.todos.dentro(Q.reshape(-1, 3)).reshape(n, NANG)
        cont = D.sum(axis=1)
        enterrada = cont == NANG
        # meia-volta exata e contígua: uma só passagem de fora para dentro
        sobe = (~D) & np.roll(D, -1, axis=1)
        plana = (cont == NANG // 2) & (sobe.sum(axis=1) == 1)
        esc = enterrada.copy()
        ip = np.flatnonzero(plana)
        if len(ip):
            k0 = (np.argmax(sobe[ip], axis=1) + 1) % NANG; k1 = (k0 + NANG // 2 - 1) % NANG
            mesma = cls.dentro(Q[ip, k0]) & cls.dentro(Q[ip, k1])
            esc[ip[mesma]] = True
        if nome in self.relevo:
            cand = np.flatnonzero(~esc)
            for tem, nf, af in (f1, f2):
                c = cand[tem[cand] & (np.abs(nf[cand, 2]) < 0.2)]
                c = c[~esc[c]]
                for av in AVANCOS:
                    if not len(c):
                        break
                    ok = np.ones(len(c), dtype=bool)
                    for t in (JANELA[0], -JANELA[0], JANELA[1], -JANELA[1]):
                        base = P[c] + t * af[c]
                        ok &= self.cls['W'].dentro(base + (av - RESSALTO) * nf[c])
                        ok &= ~self.todos.dentro(base + (av + RESSALTO) * nf[c])
                    esc[c[ok]] = True
                    c = c[~ok]
        return esc

    def grupo(self, nome, bis=4, minimo=0.025):
        """devolve (pontos novos, arestas inteiras que ficam, pedaços [índices nos pontos novos], arestas originais que saíram ou foram cortadas)"""
        V, T, E = self.grupos[nome]
        if not len(E):
            return np.zeros((0, 3)), E, np.zeros((0, 2), dtype=np.int64), E, {'arestas': 0}
        P0, d, L, (f1, f2), nfaces = _faces_das_arestas(V, T, E)
        ns = np.clip(np.ceil(L / PASSO).astype(np.int64), 1, 900)
        ia = np.repeat(np.arange(len(E)), ns)                               # aresta de cada amostra
        k = np.arange(ns.sum()) - np.repeat(np.cumsum(ns) - ns, ns)
        t = (k + 0.5) / ns[ia]
        sub = lambda f, i: (f[0][i], f[1][i], f[2][i])
        est = lambda idx, tt: self.escondida(nome, P0[idx] + (tt * L[idx])[:, None] * d[idx], d[idx], sub(f1, idx), sub(f2, idx))
        # nos grupos sem C2, uma quina convexa de 90 graus só pode estar enterrada ou rente a outra superfície se houver
        # material fora dela: quatro pontos do círculo (dois de cada lado da quina) bastam para saber; o resto é conferido inteiro
        Pa = P0[ia] + (t * L[ia])[:, None] * d[ia]
        viz = np.ones(len(ia), dtype=bool)
        if nome not in self.relevo:
            convexa = (nfaces == 2) & f1[0] & f2[0] & (np.abs(np.einsum('ij,ij->i', f1[1], f2[1])) < 0.2) & (np.einsum('ij,ij->i', f2[2], f1[1]) < -0.8)
            il = np.flatnonzero(convexa[ia])
            if len(il):
                e_ = ia[il]
                q = np.concatenate([Pa[il] + RAIO * (np.cos(a_) * f1[2][e_] + np.sin(a_) * f1[1][e_]) for a_ in np.radians([33.75, 56.25, 213.75, 236.25])])
                viz[il] = self.todos.dentro(q).reshape(4, -1).any(axis=0)
        if not getattr(self, 'filtrar', True):
            viz[:] = True
        self.ultimo = {'ia': ia, 't': t, 'P': Pa, 'viz': viz}
        iv = np.flatnonzero(viz)
        esc = np.zeros(len(ia), dtype=bool)
        if len(iv):
            esc[iv] = np.concatenate([est(ia[iv[s:s + 50000]], t[iv[s:s + 50000]]) for s in range(0, len(iv), 50000)])
        # transições entre amostras vizinhas da mesma aresta, afinadas por bisseção
        tr = np.flatnonzero((ia[1:] == ia[:-1]) & (esc[1:] != esc[:-1]))
        lo = t[tr].copy(); hi = t[tr + 1].copy(); e_lo = esc[tr]
        for _ in range(bis):
            if not len(tr):
                break
            m = (lo + hi) / 2
            em = est(ia[tr], m)
            igual = em == e_lo
            lo = np.where(igual, m, lo); hi = np.where(igual, hi, m)
        corte = (lo + hi) / 2
        # intervalos visíveis por aresta
        total_esc = np.bincount(ia, weights=esc, minlength=len(E)).astype(np.int64)
        inteira = total_esc == 0
        some = total_esc == ns
        novos = []; pedacos = []; origem = []           # origem: aresta de que saiu cada pedaço
        if len(tr):
            ini = np.concatenate([[True], ia[1:] != ia[:-1]]); fim = np.concatenate([ia[1:] != ia[:-1], [True]])
            # percorre as arestas mistas
            mistas = np.flatnonzero(~inteira & ~some)
            pri = np.flatnonzero(ini); ult = np.flatnonzero(fim)
            tr_a = ia[tr]; o_tr = np.searchsorted(tr_a, mistas, side='left'); f_tr = np.searchsorted(tr_a, mistas, side='right')
            for e_i, a0, a1 in zip(mistas, o_tr, f_tr):
                vis = not esc[pri[e_i]]                      # estado no começo da aresta
                t0 = 0.0
                for q in range(a0, a1):
                    if vis and (corte[q] - t0) * L[e_i] >= minimo:
                        novos.append(P0[e_i] + t0 * L[e_i] * d[e_i]); novos.append(P0[e_i] + corte[q] * L[e_i] * d[e_i]); origem.append(e_i)
                    t0 = corte[q]; vis = not vis
                if vis and (1.0 - t0) * L[e_i] >= minimo:
                    novos.append(P0[e_i] + t0 * L[e_i] * d[e_i]); novos.append(P0[e_i] + L[e_i] * d[e_i]); origem.append(e_i)
        self.ultimo.update({'esc': esc, 'inteira': inteira, 'some': some, 'L': L, 'nfaces': nfaces, 'origem': np.array(origem, dtype=np.int64)})
        novos = np.array(novos).reshape(-1, 3)
        pedacos = np.arange(len(novos), dtype=np.int64).reshape(-1, 2)
        return novos, E[inteira], pedacos, E[~inteira], {'arestas': int(len(E)), 'inteiras': int(inteira.sum()), 'somem': int(some.sum()),
                                                        'cortadas': int((~inteira & ~some).sum()), 'pedacos': int(len(pedacos)), 'amostras': int(len(ia)), 'conferidas': int(len(iv)),
                                                        'm_antes': float(L.sum()), 'm_some': float((L[some]).sum())}
