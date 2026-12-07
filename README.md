# Biblioteca-Parque Campo Limpo 3D

Site do Trabalho Final de Graduação *Bibliotecas parque: território e direito à cultura em São Paulo*, de Rafael Gomes Cardim Maikel, com orientação do Prof. Dr. Jaime Martin Vega Rocabado (Arquitetura e Urbanismo, Fundação Belas Artes de São Paulo, 2026).

O volume do edifício, tirado do modelo do Revit, gira no navegador. Dezessete pontos abrem as plantas dos seis níveis, os cortes AA e BB, os detalhes D1 a D4, quatro pontos da estrutura e a axonometria explodida, que se abre no próprio volume. O site traz ainda cinco textos sobre o projeto, camadas de mobiliário, iluminação e paisagismo, e os créditos.

O site está em [https://rafaelmaikel.github.io/biblioteca-parque-campo-limpo/](https://rafaelmaikel.github.io/biblioteca-parque-campo-limpo/). O QR Code abaixo leva ao mesmo endereço; em `qr/` há versões em azul e em preto, em PNG e em SVG, e uma etiqueta com o título.

<img src="qr/QR_site_3D_azul.png" alt="QR Code do site" width="180">

## Como o site foi feito

1. O modelo `TFG_Modelo_ALT07_Rampa_Entrada_v08_banca.rvt` (Revit 2027, gravado em 23/11/2026) foi lido sem alteração por duas rotinas do Dynamo: a sonda F80, com a geometria de cada elemento, e a F78, com o terreno e as suas subdivisões: o asfalto das ruas do entorno e as manchas de plantio.
2. Os scripts de `prep/` classificam os elementos, tiram as linhas de emenda entre componentes, cortam o edifício em faixas por nível para a explodida e montam as camadas opcionais. O resultado são os binários comprimidos de `build/`.
3. `build.py` junta o código de `src/`, os dados, as pranchas e as fontes e grava o site em `docs/`. Grava também, em `dist/offline/`, uma cópia que abre sem internet, num arquivo só.

O site usa three.js 0.187, empacotado com esbuild, e não faz pedidos a outros servidores.

## Estrutura

| Pasta ou arquivo | O que tem |
| --- | --- |
| `docs/` | o site publicado |
| `src/` | código do site (`app.js`, `estilo.css`, `index.tpl.html`) e os pontos, vistas e textos (`dados.py`) |
| `prep/` | scripts que preparam a geometria, as camadas, as pranchas e o QR Code |
| `build/` | volume, camadas e explodida em binário comprimido, pranchas em WebP e fontes |
| `dados_de_entrada/` | níveis, textos da estrutura, eixos, luminárias e terreno usados pelos scripts |
| `testes/` | roteiros de teste no navegador (Playwright) |

A geometria bruta das sondas (`sonda/`) e as figuras de origem do caderno (`figuras_do_caderno/`) não estão no repositório. Os scripts de `prep/` só precisam delas para refazer a geometria e as pranchas; para montar o site, bastam os arquivos de `build/`.

## Para montar o site de novo

Com Python 3 e Node instalados:

```
npm install
python3 build.py --saida docs --url https://rafaelmaikel.github.io/biblioteca-parque-campo-limpo/
```

Os scripts de `prep/` usam também numpy, scipy, pillow, pymupdf, fonttools, brotli, trimesh, shapely (2.1 ou mais nova) e segno.

Para testar, sirva a pasta `docs` e rode um dos roteiros a partir da pasta do projeto (eles usam o Playwright):

```
python3 -m http.server 8765 --directory docs
node testes/teste_nav.js
```

## Créditos e direitos

Projeto, desenhos, textos e modelo: Rafael Gomes Cardim Maikel. Sem uma licença definida, todos os direitos ficam com o autor.

O site usa a biblioteca three.js (licença MIT) e a fonte Poppins (SIL Open Font License 1.1). Os avisos estão em `LICENCAS-DE-TERCEIROS.md`.
