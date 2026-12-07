# -*- coding: utf-8 -*-
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

def soldar(V, T, tol=0.001):
    """solda vértices iguais (arredondados a tol) e descarta triângulos degenerados"""
    q = np.round(V / tol).astype(np.int64)
    _, idx, inv = np.unique(q, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    V2 = V[idx]
    T2 = inv[T]
    ok = (T2[:, 0] != T2[:, 1]) & (T2[:, 1] != T2[:, 2]) & (T2[:, 0] != T2[:, 2])
    T2 = T2[ok]
    # área nula
    a = np.cross(V2[T2[:, 1]] - V2[T2[:, 0]], V2[T2[:, 2]] - V2[T2[:, 0]])
    T2 = T2[np.linalg.norm(a, axis=1) > 1e-9]
    return V2, T2

def componentes(V, T):
    """rótulo de componente conexa por triângulo (vértices já soldados)"""
    n = len(V)
    i = np.concatenate([T[:, 0], T[:, 1]]); j = np.concatenate([T[:, 1], T[:, 2]])
    g = coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n))
    nc, lab = connected_components(g, directed=False)
    return nc, lab[T[:, 0]], lab

def arestas(V, T, ang=28.0):
    """arestas de feição: borda livre ou diedro acima de ang graus. devolve (m, 2) índices"""
    if len(T) == 0:
        return np.zeros((0, 2), dtype=np.int64)
    n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
    ln = np.linalg.norm(n, axis=1, keepdims=True)
    n = n / np.maximum(ln, 1e-12)
    e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]])
    f = np.concatenate([np.arange(len(T))] * 3)
    es = np.sort(e, axis=1)
    key = es[:, 0].astype(np.int64) * (len(V) + 1) + es[:, 1]
    o = np.argsort(key, kind='stable')
    key = key[o]; es = es[o]; f = f[o]
    # grupos de arestas iguais
    ini = np.concatenate([[True], key[1:] != key[:-1]])
    gid = np.cumsum(ini) - 1
    cnt = np.bincount(gid)
    first = np.flatnonzero(ini)
    out = []
    # bordas livres (1 face) e arestas não-variedade (>2 faces): sempre
    m1 = cnt != 2
    out.append(es[first[m1]])
    # arestas com 2 faces: testa o diedro
    m2 = cnt == 2
    a = first[m2]; b = a + 1
    cosang = np.abs(np.sum(n[f[a]] * n[f[b]], axis=1))
    # normais opostas com faces coincidentes (lâmina dupla) contam como dobra
    cosang_s = np.sum(n[f[a]] * n[f[b]], axis=1)
    sel = cosang_s < np.cos(np.radians(ang))
    out.append(es[a[sel]])
    return np.concatenate(out) if out else np.zeros((0, 2), dtype=np.int64)

def caixa(b):
    """malha fechada de uma caixa [x0,y0,z0,x1,y1,z1] com normais para fora"""
    x0, y0, z0, x1, y1, z1 = b
    V = np.array([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
                  [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], dtype=np.float64)
    T = np.array([[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4],
                  [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]], dtype=np.int64)
    return V, T
