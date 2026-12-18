# Licenças de terceiros

O site usa dois componentes, um conjunto de dados e cinco fotos aéreas de terceiros, com as licenças e os créditos abaixo.

## three.js 0.187

Biblioteca de 3D, empacotada em `docs/three.bpcl.js` a partir de `src/vendor.entry.js`. Licença MIT:

```
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Poppins

Fonte do site, embutida em `docs/index.html` a partir de `build/fontes/`, e do título da etiqueta do QR Code (`build/fontes_ttf/`). SIL Open Font License 1.1; o texto completo está em `build/fontes/OFL.txt`.

## Dados do GeoSampa

O mapa de aptidão (`build/aptidao.bin.gz`, feito por `prep/aptidao.py`) deriva de três camadas do GeoSampa, o mapa digital da Prefeitura de São Paulo: lotes, distritos e perímetros de zona.

- Fonte: Prefeitura do Município de São Paulo, GeoSampa, https://geosampa.prefeitura.sp.gov.br
- Licença dos dados: Creative Commons Atribuição-CompartilhaIgual 4.0 Internacional (CC BY-SA 4.0), https://creativecommons.org/licenses/by-sa/4.0/deed.pt-br. A licença pede o reconhecimento da fonte e a mesma licença no que derivar dos dados.
- O que mudou em relação aos dados de origem: ficaram os lotes com 5.000 m² ou mais; cada lote recebeu a aptidão da sua zona, pela classificação do autor; os contornos foram simplificados para a tela e as zonas, reunidas por grau de aptidão.

Por derivar desses dados, o arquivo `build/aptidao.bin.gz` e o desenho do mapa de aptidão ficam também sob CC BY-SA 4.0.

## Fotos aéreas

As fotos aéreas das cinco áreas escolhidas (`build/img/apt_area_2.webp` a `apt_area_5.webp` e `apt_terreno.webp`) são recortes das Figuras 24 a 28 do caderno, que o autor montou no QGIS sobre a camada Google Satellite. As imagens são do Google e dos seus fornecedores. O crédito "Foto aérea: © Google" aparece no próprio mapa enquanto a foto está à vista, como pedem as diretrizes do Google para o uso de imagens do Maps e do Earth.

Para montar o site sem essas fotos: `python3 build.py --sem-fotos`.
