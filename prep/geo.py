# -*- coding: utf-8 -*-
"""Leitura do geo_f80.bin (TFGGEO01) e do índice — só leitura do que a sonda F80 exportou do Revit."""
import json, struct, os
import numpy as np

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))      # a pasta do projeto (prep/ fica dentro dela)
D = os.path.join(RAIZ, 'sonda', 'f80') + os.sep      # geo_f80.bin e geo_f80_indice.json, exportados do Revit pela sonda F80 (fora do repositório)
IDX = json.load(open(D + 'geo_f80_indice.json', encoding='utf-8'))
R = {r[0]: r for r in IDX}

def ler(filtro=None):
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

def contagem():
    f = open(D + 'geo_f80.bin', 'rb'); assert f.read(8) == b'TFGGEO01'
    out = {}
    while True:
        h = f.read(12)
        if len(h) < 12:
            break
        ln, nv, nt = struct.unpack('<III', h)
        nome = int(f.read(ln).decode())
        f.seek(nv * 12 + nt * 12, 1)
        out[nome] = (nv, nt)
    return out
