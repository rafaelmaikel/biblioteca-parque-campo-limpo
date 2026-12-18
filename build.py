# -*- coding: utf-8 -*-
"""Monta o site em duas formas: dist/web (página + arquivos, para publicar) e dist/offline (um HTML único, sem internet)."""
import os, sys, json, base64, shutil, subprocess
R = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(R, 'src'))
import dados as DD

def le(p, modo='r'):
    with open(os.path.join(R, p), modo, **({} if 'b' in modo else {'encoding': 'utf-8'})) as f:
        return f.read()

def b64(p):
    return base64.b64encode(le(p, 'rb')).decode('ascii')

def main():
    if '--sem-esbuild' not in sys.argv:
      subprocess.run(['npx', 'esbuild', 'src/vendor.entry.js', '--bundle', '--format=iife', '--global-name=THREE', '--minify', '--target=es2019',
                    '--outfile=build/three.bpcl.js', '--log-level=warning'], cwd=R, check=True)
    img_man = json.load(open(os.path.join(R, 'build/img.json')))
    if '--sem-fotos' in sys.argv:      # monta o site sem as fotos aéreas do mapa de aptidão (ver COM_FOTOS em src/dados.py)
        DD.COM_FOTOS = False
        img_man = {k: v for k, v in img_man.items() if not k.startswith('apt_')}
    tpl = le('src/index.tpl.html'); css = le('src/estilo.css'); app = le('src/app.js'); three = le('build/three.bpcl.js')
    modelo_b64 = b64('build/modelo.bin.gz')
    extras_b64 = b64('build/extras.bin.gz')          # mobiliário e plantio: chegam depois do volume, sem atrasar a abertura
    expl_b64 = b64('build/explodida.bin.gz')        # o edifício em faixas por nível, para a axonometria explodida
    apt_b64 = b64('build/aptidao.bin.gz')           # mapa de aptidão: lotes, zoneamento e município (só é aberto na folha "Aptidão")
    pesos = ('300', '400', '500', '600')

    def fontes(url):
        return '\n'.join("@font-face{font-family:'Poppins';font-style:normal;font-weight:%s;font-display:swap;src:url(%s) format('woff2');}" % (p, url(p)) for p in pesos)

    # ---------- web ----------
    # saída: dist/web por padrão; "python3 build.py --saida docs" grava na pasta que o GitHub Pages publica
    saida = sys.argv[sys.argv.index('--saida') + 1] if '--saida' in sys.argv else 'dist/web'
    # endereço público do site (opcional): com ele, a página ganha a prévia para quem compartilha o link (WhatsApp, LinkedIn…)
    url = sys.argv[sys.argv.index('--url') + 1] if '--url' in sys.argv else ''
    if url and not url.endswith('/'): url += '/'
    def og():
        if not url: return ''
        tit = 'Biblioteca-Parque Campo Limpo'
        des = 'O projeto em 3D, no navegador: plantas, cortes, detalhes, estrutura e axonometria explodida, tirados do modelo do Revit. TFG de Rafael Gomes Cardim Maikel, Fundação Belas Artes de São Paulo, 2026.'
        return ('<link rel="canonical" href="%s">\n<meta property="og:type" content="website">\n<meta property="og:locale" content="pt_BR">\n'
                '<meta property="og:title" content="%s">\n<meta property="og:description" content="%s">\n<meta property="og:url" content="%s">\n'
                '<meta property="og:image" content="%sog.jpg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n'
                '<meta property="og:image:alt" content="Abertura do site: o título e o volume do edifício na encosta">\n<meta name="twitter:card" content="summary_large_image">\n') % (url, tit, des, url, url)
    W = os.path.join(R, saida); shutil.rmtree(W, ignore_errors=True)
    os.makedirs(W + '/img')
    for k in img_man: shutil.copy(os.path.join(R, 'build/img', k + '.webp'), W + '/img/' + k + '.webp')
    d = DD.dados(img_man, lambda k: 'img/%s.webp' % k)
    # versões em alta resolução, recortadas das pranchas A1 (prep/imagens_hq.py): pirâmides de ladrilhos só para a versão web
    hq_p = os.path.join(R, 'build/hq.json')
    if os.path.exists(hq_p):
        hq = json.load(open(hq_p))
        for k, v in hq.items():
            if k in d['img']:
                d['img'][k]['hq'] = {x: v[x] for x in ('w', 'h', 't', 'n', 'bw', 'bh')}
                shutil.copytree(os.path.join(R, 'build/hq', k), W + '/img/hq/' + k)
    open(W + '/dados.js', 'w', encoding='utf-8').write('window.BPCL_DADOS = ' + json.dumps(d, ensure_ascii=False, separators=(',', ':')) + ';\n')
    open(W + '/modelo.js', 'w', encoding='utf-8').write('/* volume tirado do modelo do Revit (binário gzip em base64) */\nwindow.BPCL_MODELO = "' + modelo_b64 + '";\n')
    open(W + '/extras.js', 'w', encoding='utf-8').write('/* camadas opcionais: mobiliário e grupos de plantio (binário gzip em base64) */\nwindow.BPCL_EXTRAS = "' + extras_b64 + '";\nwindow.dispatchEvent(new Event("bpcl-extras"));\n')
    open(W + '/three.bpcl.js', 'w', encoding='utf-8').write(three)
    open(W + '/app.js', 'w', encoding='utf-8').write(app)
    open(W + '/explodida.js', 'w', encoding='utf-8').write('/* axonometria explodida: o edifício em faixas por nível (binário gzip em base64) */\nwindow.BPCL_EXPL = "' + expl_b64 + '";\nwindow.dispatchEvent(new Event("bpcl-expl"));\n')
    open(W + '/aptidao.js', 'w', encoding='utf-8').write('/* mapa de aptidão: lotes de São Paulo com 5.000 m² ou mais, zoneamento por grau de aptidão e município (binário gzip em base64) */\nwindow.BPCL_APT = "' + apt_b64 + '";\nwindow.dispatchEvent(new Event("bpcl-apt"));\n')
    scripts = '\n'.join('<script src="%s"></script>' % s for s in ('three.bpcl.js', 'dados.js', 'modelo.js', 'app.js')) + '\n<script src="extras.js" async></script>\n<script src="explodida.js" async></script>\n<script src="aptidao.js" async></script>'
    # as quatro fontes vão embutidas na página (data:), como na cópia offline: numa moldura isolada, arquivo de fonte à parte depende de CORS
    fontes_b64 = fontes(lambda p: 'data:font/woff2;base64,' + b64('build/fontes/poppins-%s.woff2' % p))
    # o itálico leve é só da dedicatória, que repete a do caderno
    fontes_b64 += "\n@font-face{font-family:'Poppins';font-style:italic;font-weight:300;font-display:swap;src:url(data:font/woff2;base64,%s) format('woff2');}" % b64('build/fontes/poppins-300i.woff2')
    html = tpl.replace('<!--@@OG@@-->\n', og()).replace('/*@@FONTES@@*/', fontes_b64).replace('/*@@CSS@@*/', css).replace('<!--@@SCRIPTS@@-->', scripts)
    open(W + '/index.html', 'w', encoding='utf-8').write(html)
    if url: shutil.copy(os.path.join(R, 'build/og.jpg'), W + '/og.jpg')
    if saida != 'dist/web': open(W + '/.nojekyll', 'w').close()      # o GitHub Pages serve os arquivos como estão, sem passar pelo Jekyll

    # ---------- offline ----------
    O = os.path.join(R, 'dist/offline'); os.makedirs(O, exist_ok=True)
    d2 = DD.dados(img_man, lambda k: '')
    imgs = {k: 'data:image/webp;base64,' + b64('build/img/%s.webp' % k) for k in img_man}
    def sc(txt):
        return '<script>\n' + txt.replace('</script', '<\\/script') + '\n</script>'
    scripts = '\n'.join([sc(three), sc('window.BPCL_DADOS = ' + json.dumps(d2, ensure_ascii=False) + ';'),
                         sc('window.BPCL_IMG = ' + json.dumps(imgs) + ';'), sc('window.BPCL_MODELO = "' + modelo_b64 + '";'), sc('window.BPCL_EXTRAS = "' + extras_b64 + '";'), sc('window.BPCL_EXPL = "' + expl_b64 + '";'), sc('window.BPCL_APT = "' + apt_b64 + '";'), sc(app)])
    html = tpl.replace('<!--@@OG@@-->\n', '').replace('/*@@FONTES@@*/', fontes_b64).replace('/*@@CSS@@*/', css).replace('<!--@@SCRIPTS@@-->', scripts)
    nome = O + '/Biblioteca-Parque_Campo_Limpo_3D.html'
    open(nome, 'w', encoding='utf-8').write(html)
    tot = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(W) for f in fs)
    print('web: %.2f MB em %d arquivos | offline: %.2f MB' % (tot / 1e6, sum(len(fs) for _, _, fs in os.walk(W)), os.path.getsize(nome) / 1e6))

if __name__ == '__main__':
    main()
