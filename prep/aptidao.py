# -*- coding: utf-8 -*-
"""Mapa de aptidão dos lotes, da aba "O projeto" (caderno: Aptidão fundiário-zonística; Critério de aptidão dos terrenos a partir
do zoneamento urbano; Figuras 22 a 28).

Entram os arquivos do autor, da pasta cartografia/ (fora do repositório, como sonda/):
  SP_lotes_aptos_biblioteca_parque.gpkg   lotes do GeoSampa com 5.000 m² ou mais, já cruzados com o zoneamento e classificados
                                          por ele com GeoPandas (camada lotes_todos_categorizados: zl_zona, aptidao, porte, area_m2)
  Distritos/distrito_municipal_v2.shp     os 96 distritos do município (GeoSampa)
  Zoneamento/perimetro_zona_lei_18177_24.shp   perímetros de zona (GeoSampa)

Nada é classificado de novo aqui: a classe de cada lote é a do arquivo, e a de cada zona é a que os lotes dessa zona têm no arquivo
(confere, zona por zona, com o texto do caderno). O script só simplifica o desenho para a tela e grava build/aptidao.bin(.gz):
  lotes        contorno simplificado a 2,5 m (0,4 m nos das cinco áreas), em meios metros; classe e zona de cada um
  município    o contorno, sem furos, simplificado a 12 m
  distritos    as divisas internas, cada uma uma vez só (o contorno já vem do município)
  zoneamento   as zonas reunidas por classe de aptidão, fechadas sobre as ruas (10 m) e simplificadas a 15 m: uma mancha
               para a escala da cidade, não um mapa de zoneamento quadra a quadra
  selecionados as cinco áreas das Figuras 23 a 27 do caderno, achadas nos dados pela forma (ver SELECIONADOS)
O site só escreve os números que estão no caderno. As contagens dos arquivos, as áreas e o distrito de cada lote ficam em
build/aptidao.json, para conferência, e não vão para o site.
Coordenadas: SIRGAS 2000 / UTM 23S (EPSG:31983), como nos arquivos; na tela, x = (E - E0) e y = (N0 - N), em metros."""
import sys, os, json, gzip, struct, sqlite3, collections, time, unicodedata
import numpy as np
import shapely
import shapely.ops
from shapely import wkb
from shapely.geometry import shape, Polygon, MultiPolygon
from shapely.geometry.polygon import orient
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CART = os.path.join(RAIZ, 'cartografia') + os.sep
SAI = os.path.join(RAIZ, 'build') + os.sep
E0, N0, UN = 313000.0, 7417000.0, 0.5            # origem (canto noroeste) e unidade do arquivo, em metros

CLASSE = {'altissima': 0, 'alta': 1, 'condicionada': 2, 'inviavel': 3, 'praca_canteiro': 4, 'sem_zona': 5}
# As cinco áreas escolhidas (caderno, Figuras 23 a 27). O caderno não traz o número dos lotes: cada um foi achado comparando a
# mancha azul-marinho da figura com os 830 lotes de altíssima aptidão (e pares vizinhos), pela forma; a coincidência (interseção
# sobre união, com a figura e o lote na mesma moldura) está ao lado. O nome é o da legenda da figura, com a grafia do caderno
# ("Jardim São Luiz"; o distrito, no GeoSampa, é Jardim São Luís). A quarta área, que o caderno chama de Jardim Ângela, fica no
# distrito do Capão Redondo, a 0,8 km da divisa do Jardim Ângela (camada de distritos do GeoSampa).
SELECIONADOS = [
    ('Campo Limpo', ['168-0109-0001-00'], 23, 0.94),
    ('Jardim São Luiz', ['165-0342-0000-01', '165-0342-0000-03'], 24, 0.95),
    ('Ermelino Matarazzo', ['131-0129-0054-00'], 25, 0.98),
    ('Jardim Ângela', ['167-0152-0205-00'], 26, 0.98),
    ('Capão Redondo', ['181-0106-0033-00'], 27, 0.96),
]
TERRENO = '168-0109-0001-00'

ACENTOS = {'AGUA': 'Água', 'BELEM': 'Belém', 'BRAS': 'Brás', 'BRASILANDIA': 'Brasilândia', 'BUTANTA': 'Butantã', 'CANGAIBA': 'Cangaíba',
           'CAPAO': 'Capão', 'CARRAO': 'Carrão', 'LIDER': 'Líder', 'CONSOLACAO': 'Consolação', 'O': 'Ó', 'GRAJAU': 'Grajaú', 'JACANA': 'Jaçanã',
           'JAGUARE': 'Jaguaré', 'JARAGUA': 'Jaraguá', 'ANGELA': 'Ângela', 'SAO': 'São', 'LUIS': 'Luís', 'JOSE': 'José', 'BONIFACIO': 'Bonifácio',
           'LIMAO': 'Limão', 'REPUBLICA': 'República', 'SACOMA': 'Sacomã', 'CECILIA': 'Cecília', 'SAUDE': 'Saúde', 'SE': 'Sé', 'TATUAPE': 'Tatuapé',
           'TREMEMBE': 'Tremembé', 'CURUCA': 'Curuçá', 'JACUI': 'Jacuí', 'SONIA': 'Sônia'}
MINUSC = ('DE', 'DO', 'DA', 'DOS', 'DAS')


def nome_distrito(s):
    out = []
    for k, w in enumerate(s.split()):
        if w in MINUSC and k:
            out.append(w.lower())
        elif w in ACENTOS and not (w == 'O' and k == 0):
            out.append(ACENTOS[w])
        else:
            out.append(w.capitalize())
    return ' '.join(out)


def geom_gpkg(b):
    assert b[:2] == b'GP'
    tam = {0: 0, 1: 32, 2: 48, 3: 48, 4: 64}[(b[3] >> 1) & 7]
    return wkb.loads(bytes(b[8 + tam:]))


def partes(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type == 'Polygon':
        return [g]
    return [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon' and not p.is_empty]


class Aneis:
    """conjunto de anéis em meios metros: 1º ponto absoluto (int32) e os demais em diferenças (int16); f = a que peça o anel pertence"""
    def __init__(self):
        self.f = []; self.n = []; self.p0 = []; self.d = []

    def anel(self, f, xy):
        q = np.column_stack([np.round((xy[:, 0] - E0) / UN), np.round((N0 - xy[:, 1]) / UN)]).astype(np.int64)
        if len(q) > 1 and (q[0] == q[-1]).all():
            q = q[:-1]
        fica = np.ones(len(q), bool); fica[1:] = (np.diff(q, axis=0) != 0).any(axis=1)
        q = q[fica]
        if len(q) < 3:
            return False
        dd = np.diff(q, axis=0)
        assert np.abs(dd).max() < 32767, 'aresta longa demais para int16'
        self.f.append(f); self.n.append(len(q)); self.p0.append(q[0]); self.d.append(dd)
        return True

    def poligono(self, f, p):
        p = orient(p, 1.0)                                    # contorno anti-horário e furos horários: preenchimento "nonzero"
        ok = self.anel(f, np.asarray(p.exterior.coords))
        if ok:
            for i in p.interiors:
                self.anel(f, np.asarray(i.coords))
        return ok

    def linha(self, f, xy):
        q = np.column_stack([np.round((xy[:, 0] - E0) / UN), np.round((N0 - xy[:, 1]) / UN)]).astype(np.int64)
        fica = np.ones(len(q), bool); fica[1:] = (np.diff(q, axis=0) != 0).any(axis=1)
        q = q[fica]
        if len(q) < 2:
            return False
        self.f.append(f); self.n.append(len(q)); self.p0.append(q[0]); self.d.append(np.diff(q, axis=0))
        return True

    def arrays(self):
        z = np.zeros((0, 2), np.int64)
        return (np.array(self.f, '<u4'), np.array(self.n, '<u4'), (np.array(self.p0) if self.p0 else z).astype('<i4'),
                (np.concatenate(self.d) if self.d else z).astype('<i2'))

    def vertices(self):
        return int(sum(self.n))


def main():
    t0 = time.time()
    import shapefile
    # ---------------- lotes ----------------
    c = sqlite3.connect('file:%sSP_lotes_aptos_biblioteca_parque.gpkg?mode=ro' % CART, uri=True)
    L = [(geom_gpkg(r[0]),) + tuple(r[1:]) for r in c.execute(
        'select geom, id_lote, area_m2, zl_zona, aptidao, porte from lotes_todos_categorizados order by fid')]
    c.close()
    cont = collections.Counter(r[4] for r in L)
    print('lotes com 5.000 m² ou mais:', len(L), dict(cont))
    assert min(r[2] for r in L) >= 5000.0
    # a classe de cada zona é a dos lotes dela: uma zona, uma classe
    zc = {}
    for g, i, a, z, ap, po in L:
        zc.setdefault(z, set()).add(ap)
    assert all(len(v) == 1 for v in zc.values()), zc
    zc = {z: next(iter(v)) for z, v in zc.items()}
    por_classe = collections.defaultdict(list)
    for z, ap in zc.items():
        if z:
            por_classe[ap].append(z)
    for ap in ('altissima', 'alta', 'condicionada', 'inviavel'):
        print('  zonas de %-12s' % ap, ', '.join(sorted(por_classe[ap])))

    # ---------------- distritos ----------------
    sf = shapefile.Reader(CART + 'Distritos/distrito_municipal_v2.shp', encoding='latin-1')
    D = []
    for sr in sf.iterShapeRecords():
        g = shape(sr.shape.__geo_interface__)
        if not g.is_valid:
            g = shapely.make_valid(g); g = MultiPolygon(partes(g)) if len(partes(g)) > 1 else partes(g)[0]
        D.append((g, nome_distrito(sr.record.as_dict()['nm_distrit'])))
    D.sort(key=lambda d: unicodedata.normalize('NFD', d[1]))
    nomes_d = [n for _, n in D]
    assert len(D) == 96
    municipio = shapely.union_all(np.array([g for g, _ in D]))
    print('distritos:', len(D), '| município %.1f km²' % (municipio.area / 1e6), '| limites', [round(v) for v in municipio.bounds])
    # O contorno do município é o de fora da união dos distritos, sem as frestas de centímetros que sobram entre eles.
    cheio = [Polygon(p.exterior) for p in partes(municipio) if p.area > 20000.0]
    mun_cheio = shapely.union_all(np.array(cheio))
    arv_d = shapely.STRtree([g for g, _ in D])

    def distrito_de(g):
        p = g.representative_point()
        for j in arv_d.query(p, predicate='intersects'):
            return int(j)
        return int(arv_d.nearest(p))

    # ---------------- lotes: desenho ----------------
    zonas = sorted({z for g, i, a, z, ap, po in L if z}, key=lambda s: (CLASSE[zc[s]], s))
    iz = {z: k for k, z in enumerate(zonas)}
    escolhidos = {i for _, lst, _, _ in SELECIONADOS for i in lst}
    AL = Aneis(); lc = []; lz = []; ld = []; la = []; ids = []; nv0 = 0
    for g, i, a, z, ap, po in L:
        nv0 += len(g.exterior.coords) + sum(len(r.coords) for r in g.interiors)
        s = g.simplify(0.4 if i in escolhidos else 2.5, preserve_topology=True)      # os lotes das cinco áreas ficam com o contorno fino
        f = len(lc)
        if not AL.poligono(f, s):
            AL.poligono(f, g)
        assert AL.f and AL.f[-1] == f or any(x == f for x in AL.f[-8:]), i
        lc.append(CLASSE[ap]); lz.append(iz[z] if z else 255); ld.append(distrito_de(g)); la.append(a); ids.append(i)
    print('lotes: %d vértices -> %d, em %d anéis | %.1fs' % (nv0, AL.vertices(), len(AL.n), time.time() - t0))
    pos = collections.defaultdict(list)
    for k, i in enumerate(ids):
        pos[i].append(k)

    sel = []
    for nome, lst, fig, iou in SELECIONADOS:
        ks = [k for i in lst for k in pos[i]]
        assert len(ks) == len(lst), (nome, ks)
        u = shapely.union_all(np.array([L[k][0] for k in ks])); cc = u.centroid; b = u.bounds
        assert all(lc[k] == 0 for k in ks)
        # ponto mais próximo do contorno do município: é para esse lado, fora da mancha da cidade, que o nome da área é escrito no mapa
        pb = shapely.ops.nearest_points(cc, mun_cheio.boundary)[1]
        sel.append({'nome': nome, 'lotes': ks, 'fig': fig, 'area': round(sum(la[k] for k in ks)), 'zona': zonas[lz[ks[0]]],
                    'distrito': nomes_d[ld[ks[0]]], 'c': [round(cc.x - E0, 1), round(N0 - cc.y, 1)],
                    'bb': [round(b[0] - E0, 1), round(N0 - b[3], 1), round(b[2] - E0, 1), round(N0 - b[1], 1)],
                    'borda': [round(pb.x - cc.x), round(cc.y - pb.y)]})
        print('  %-20s lote(s) %s | %d m² | %s | distrito %s' % (nome, ', '.join(lst), sel[-1]['area'], sel[-1]['zona'], sel[-1]['distrito']))
    terreno = pos[TERRENO][0]

    # ---------------- município (contorno) e distritos (divisas internas, cada uma uma vez) ----------------
    AM = Aneis()
    for p in cheio:
        for q in partes(p.simplify(12.0, preserve_topology=True)):
            AM.poligono(0, q)
    # No arquivo, a divisa de um distrito não coincide vértice a vértice com a do vizinho (sobram frestas e sobreposições de
    # centímetros). Para desenhar cada divisa uma vez só, os distritos viram uma partição: cada um, engordado em 2 m, perde o
    # que os anteriores já ocuparam, e as divisas comuns passam a ser exatamente a mesma linha.
    ADL = Aneis()
    ocupado = None; limpos = []
    for g, n in D:
        q = g.buffer(2.0, quad_segs=2).intersection(mun_cheio)
        if ocupado is not None:
            q = q.difference(ocupado)
        q = shapely.union_all(np.array([p for p in partes(q) if p.area > 500.0]))
        limpos.append(q)
        ocupado = q if ocupado is None else shapely.union_all(np.array([ocupado, q]))
    linhas = shapely.line_merge(shapely.union_all(np.array([q.boundary for q in limpos])))
    # ficam só as divisas entre dois distritos: o que acompanha o contorno de fora do município sai (ele é desenhado à parte)
    borda = shapely.union_all(np.array([p.exterior for p in cheio])).buffer(6.0)
    n_int = n_ext = 0
    for ln in (linhas.geoms if hasattr(linhas, 'geoms') else [linhas]):
        if ln.length < 30.0:
            continue
        fora = all(ln.interpolate(t, normalized=True).within(borda) for t in (.2, .5, .8))
        if fora:
            n_ext += 1; continue
        n_int += ADL.linha(0, np.asarray(ln.simplify(10.0, preserve_topology=False).coords))
    print('município: %d anéis, %d vértices | divisas de distrito: %d internas (%d vértices); %d trechos de contorno ficaram de fora' % (len(AM.n), AM.vertices(), n_int, ADL.vertices(), n_ext))

    # ---------------- zoneamento por classe de aptidão ----------------
    zs = shapefile.Reader(CART + 'Zoneamento/perimetro_zona_lei_18177_24.shp', encoding='latin-1')
    cod = []; nome_z = {}
    for r in zs.iterRecords():
        d = r.as_dict(); cod.append(d['cd_zoneame']); nome_z.setdefault(d['cd_zoneame'], d['tx_zoneame'].strip())
    geo_z = [shape(s.__geo_interface__) for s in zs.iterShapes()]
    lei = sorted({(r['cd_numero_'], r['an_legisla']) for r in (x.as_dict() for x in zs.iterRecords(fields=['cd_numero_', 'an_legisla']))})
    print('zoneamento:', len(geo_z), 'perímetros,', len(set(cod)), 'zonas | lei', lei, '| %.1fs' % (time.time() - t0))
    assert set(z for z in zonas) <= set(cod), set(zonas) - set(cod)
    AZ = Aneis(); area_z = {}
    FECHA, TOL = 10.0, 15.0
    for ap in ('condicionada', 'alta', 'altissima', 'inviavel'):
        selz = np.array([g if g.is_valid else shapely.make_valid(g) for z, g in zip(cod, geo_z) if zc.get(z) == ap])
        area_z[ap] = float(sum(g.area for g in selz))
        u = shapely.union_all(shapely.buffer(selz, FECHA, quad_segs=2, join_style='mitre', mitre_limit=2.0))
        u = shapely.buffer(u, -FECHA, quad_segs=2, join_style='mitre', mitre_limit=2.0)
        u = shapely.simplify(u, TOL, preserve_topology=True)
        n0 = AZ.vertices(); k = 0
        for p in partes(u):
            if p.area < 2500:
                continue
            p = Polygon(p.exterior, [h for h in p.interiors if Polygon(h).area >= 5000])       # furos pequenos (praças, miolos de quadra) saem
            k += AZ.poligono(CLASSE[ap], p)
        print('  %-12s %5d perímetros, %6.1f km² -> %4d manchas, %6d vértices | %.1fs' % (ap, len(selz), area_z[ap] / 1e6, k, AZ.vertices() - n0, time.time() - t0))

    # ---------------- contagens e arquivo ----------------
    apt = cont['altissima'] + cont['alta'] + cont['condicionada']
    # o que vai para o site: desenho, classe e zona; o nome das cinco áreas é o do caderno
    man = {
        'origem': [E0, N0], 'un': UN, 'epsg': 31983,
        'caixa': [round(municipio.bounds[0] - E0), round(N0 - municipio.bounds[3]), round(municipio.bounds[2] - E0), round(N0 - municipio.bounds[1])],
        'zonas': zonas, 'zonas_classe': [CLASSE[zc[z]] for z in zonas],
        'selecionados': [{k: q[k] for k in ('nome', 'lotes', 'fig', 'zona', 'c', 'bb', 'borda')} for q in sel], 'terreno': terreno,
    }
    # o que fica só para conferência (não vai para o site): contagens dos arquivos, áreas e distritos
    confere = {
        'n': {'todos': len(L), 'aptos': apt, 'altissima': cont['altissima'], 'alta': cont['alta'], 'condicionada': cont['condicionada'],
              'residencial': cont['inviavel'], 'praca': cont['praca_canteiro'], 'sem_zona': cont['sem_zona']},
        'caderno': {'aptos': 10170, 'altissima': 836, 'alta': 3758},
        'zonas': zonas, 'zonas_nome': [nome_z.get(z, '') for z in zonas], 'zonas_classe': [CLASSE[zc[z]] for z in zonas],
        'selecionados': sel, 'area_zonas_km2': {k: round(v / 1e6, 1) for k, v in area_z.items()},
    }
    partes_b = []; off = 0

    def poe(arr):
        nonlocal off
        b = arr.tobytes(); partes_b.append(b); o = off; off += len(b)
        pad = (-off) % 4
        if pad:
            partes_b.append(b'\0' * pad); off += pad
        return o

    def conj(A):
        f, n, p0, d = A.arrays()
        return {'na': int(len(n)), 'nd': int(len(d)), 'f': poe(f), 'n': poe(n), 'p0': poe(p0), 'd': poe(d)}
    man['lotes'] = dict(conj(AL), nl=len(lc), c=poe(np.array(lc, 'u1')), z=poe(np.array(lz, 'u1')))
    man['mun'] = conj(AM); man['dist_lin'] = conj(ADL); man['zon'] = conj(AZ)
    mj = json.dumps(man, ensure_ascii=False, separators=(',', ':')).encode('utf-8'); mj += b' ' * ((-(12 + len(mj))) % 4)      # os vetores começam num múltiplo de 4
    blob = b'BPCLAPT2' + struct.pack('<I', len(mj)) + mj + b''.join(partes_b)
    open(SAI + 'aptidao.bin', 'wb').write(blob)
    gz = gzip.compress(blob, 9, mtime=0); open(SAI + 'aptidao.bin.gz', 'wb').write(gz)
    json.dump(confere, open(SAI + 'aptidao.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('aptidao.bin %.2f MB, gz %.2f MB | %.1fs' % (len(blob) / 1e6, len(gz) / 1e6, time.time() - t0))
    print('contagens dos arquivos (só conferência):', confere['n'], '| caderno:', confere['caderno'])


if __name__ == '__main__':
    main()
