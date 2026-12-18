# Biblioteca-Parque Campo Limpo 3D

Site do Trabalho Final de Graduação *Bibliotecas parque: território e direito à cultura em São Paulo*, de Rafael Gomes Cardim Maikel, com orientação do Prof. Dr. Jaime Martin Vega Rocabado (Arquitetura e Urbanismo, Fundação Belas Artes de São Paulo, 2026).

O volume do edifício, tirado do modelo do Revit, gira no navegador. Dezessete pontos abrem as plantas dos seis níveis, os cortes AA e BB, os detalhes D1 a D4, quatro pontos da estrutura e a axonometria explodida, que se abre no próprio volume. Ao abrir uma planta, o volume passa a ser visto de cima, cortado no nível e no mesmo enquadramento da prancha; o painel traz a planta, os ambientes do nível e, do +18,00 ao +34,50, a planta de iluminação. Um clique na prancha abre a imagem em tela cheia, com a versão em alta resolução recortada das pranchas A1.

Os textos ficam em duas abas. "O projeto" tem nove folhas: motivação, mapa de aptidão, terreno, partido, estrutura e luz, áreas e programa, números, imagens e conclusão. "Referências" traz os três estudos de caso do caderno: León de Greiff, Fernando Botero e Biblioteca de São Paulo. Os créditos reúnem a ficha técnica, a dedicatória e a bibliografia.

O mapa de aptidão mostra os lotes de São Paulo com 5.000 m² ou mais, cruzados com o zoneamento, em cinco passos, até o terreno do Campo Limpo.

No volume, as camadas ligam a estrutura, o mobiliário, a iluminação e o paisagismo. O corte deslizante passa um plano pelo edifício, e o estudo solar põe o sol no dia e na hora escolhidos. O botão "apresentar" percorre o site na ordem da banca, em tela cheia: as setas do teclado avançam e voltam, e o Esc sai. Na folha do mapa, a apresentação mostra os cinco passos um a um, com o mapa ampliado.

O site está em [https://rafaelmaikel.github.io/biblioteca-parque-campo-limpo/](https://rafaelmaikel.github.io/biblioteca-parque-campo-limpo/). O QR Code abaixo leva ao mesmo endereço; em `qr/` há versões em azul e em preto, em PNG e em SVG, e uma etiqueta com o título.

<img src="qr/QR_site_3D_azul.png" alt="QR Code do site" width="180">

## Como o site foi feito

1. O modelo `TFG_Modelo_ALT07_Rampa_Entrada_v08_banca.rvt` (Revit 2027, gravado em 23/11/2026) foi lido sem alteração por duas rotinas do Dynamo: a sonda F80, com a geometria de cada elemento, e a F78, com o terreno e as suas subdivisões: o asfalto das ruas do entorno e as manchas de plantio.
2. Os scripts de `prep/` classificam os elementos, tiram as linhas de emenda entre componentes, cortam o edifício em faixas por nível para a explodida e montam as camadas opcionais. O resultado são os binários comprimidos de `build/`.
3. As pranchas vêm do caderno e das pranchas A1. `prep/imagens.py`, `prep/imagens_texto.py` e `prep/imagens_extra.py` preparam as figuras; `prep/imagens_hq.py` recorta as pranchas A1 em PDF e as corta em ladrilhos, que o site só pede quando o leitor aproxima a imagem.
4. O mapa de aptidão vem dos arquivos do estudo do autor: os lotes do GeoSampa com 5.000 m² ou mais, já classificados pelo zoneamento, os distritos e os perímetros de zona. `prep/aptidao.py` simplifica o desenho para a tela, sem classificar nada de novo, e `prep/imagens_aptidao.py` recorta as fotos aéreas das Figuras 24 a 28 do caderno e as põe nas coordenadas do mapa. Os números escritos no site são os do caderno.
5. `build.py` junta o código de `src/`, os dados, as pranchas e as fontes e grava o site em `docs/`. Grava também, em `dist/offline/`, uma cópia que abre sem internet, num arquivo só (sem os ladrilhos de alta resolução).

O site usa three.js 0.187, empacotado com esbuild, e não faz pedidos a outros servidores.

## Estrutura

| Pasta ou arquivo | O que tem |
| --- | --- |
| `docs/` | o site publicado |
| `src/` | código do site (`app.js`, `estilo.css`, `index.tpl.html`); pontos, vistas e textos do projeto (`dados.py`); referências, áreas, programa, bibliografia e roteiro da apresentação (`estudos.py`) |
| `prep/` | scripts que preparam a geometria, as camadas, as pranchas, o mapa de aptidão e o QR Code |
| `build/` | volume, camadas, explodida e mapa de aptidão em binário comprimido; pranchas, renders e fotos em WebP; ladrilhos de alta resolução (`hq/`); fontes |
| `dados_de_entrada/` | níveis, textos da estrutura, eixos, luminárias e terreno usados pelos scripts |
| `testes/` | roteiros de teste no navegador (Playwright) |

A geometria bruta das sondas (`sonda/`), as figuras de origem do caderno (`figuras_do_caderno/`) e os arquivos de cartografia do estudo de aptidão (`cartografia/`) não estão no repositório. Os scripts de `prep/` só precisam deles para refazer a geometria, as pranchas e o mapa; para montar o site, bastam os arquivos de `build/`.

## Para montar o site de novo

Com Python 3 e Node instalados:

```
npm install
python3 build.py --saida docs --url https://rafaelmaikel.github.io/biblioteca-parque-campo-limpo/
```

Duas opções: `--sem-esbuild` usa o three.js já empacotado em `build/` (dispensa o `npm install`), e `--sem-fotos` monta o site sem as fotos aéreas do mapa de aptidão.

Os scripts de `prep/` usam também numpy, scipy, pillow, pymupdf, fonttools, brotli, trimesh, shapely (2.1 ou mais nova), pyshp, segno e o poppler (`pdftoppm`).

Para testar, sirva a pasta `docs` e rode os roteiros a partir da pasta do projeto (eles usam o Playwright):

```
python3 -m http.server 8765 --directory docs
node testes/teste_nav.js      # pontos do modelo, régua e endereços
node testes/teste_txt.js      # folhas de texto, referências, galeria e índice
node testes/teste_apt.js      # mapa de aptidão
node testes/teste_apres.js    # apresentação e percurso a pé
```

## Créditos e direitos

Projeto, desenhos, textos e modelo: Rafael Gomes Cardim Maikel. Sem uma licença definida, todos os direitos ficam com o autor.

O site usa a biblioteca three.js (licença MIT) e a fonte Poppins (SIL Open Font License 1.1).

O mapa de aptidão usa dados do GeoSampa, da Prefeitura de São Paulo, distribuídos sob a licença Creative Commons Atribuição-CompartilhaIgual 4.0 (CC BY-SA 4.0). O arquivo `build/aptidao.bin.gz`, que deriva desses dados, fica sob a mesma licença. As fotos aéreas das cinco áreas escolhidas são do Google, como nas figuras do caderno, e levam o crédito no próprio mapa.

Os avisos completos estão em `LICENCAS-DE-TERCEIROS.md`.
