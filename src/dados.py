# -*- coding: utf-8 -*-
"""Pontos do site. Coordenadas no sistema do modelo do Revit (x leste, y norte, z cota, em metros).
Nomes, subtítulos e textos vêm do caderno (níveis das plantas, legendas dos cortes e detalhes, slides da estrutura)."""
import json, os
ENTRADA = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dados_de_entrada')      # níveis, textos da estrutura e eixos da sonda F80

NIV = {n['nivel']: n for n in json.load(open(os.path.join(ENTRADA, 'niveis.json'), encoding='utf-8'))}
EST = json.load(open(os.path.join(ENTRADA, 'textos.json'), encoding='utf-8'))
EIXOS = [[e[0], e[1], e[2], e[3], e[4]] for e in json.load(open(os.path.join(ENTRADA, 'banca_f80.json'), encoding='utf-8'))['eixos']]


def par(n):
    return [p.strip() for p in EST[str(n)]['corpo'].split('\n\n') if p.strip()]


def vista(alvo, az, el, raio):
    return {'alvo': alvo, 'az': az, 'el': el, 'raio': raio}


V_PLANTA = lambda cota: vista([106, 150, cota], 180, 58, 67)
CORTE_AA = {'eixo': 'y', 'valor': 138.0}        # tira o que fica ao sul; olha para o norte
CORTE_BB = {'eixo': 'x', 'valor': 120.0}        # tira o que fica a leste; olha para o oeste


def planta(pid, nivel, cota, corte_z, ancora, img):
    n = NIV[nivel]
    return {'id': pid, 'tipo': 'planta', 'rot': nivel, 'nome': n['rot'], 'titulo': nivel, 'sub': n['sub'], 'cota': cota,
            'ancoras': [ancora], 'corte': {'eixo': 'z', 'valor': corte_z}, 'vista': V_PLANTA(cota), 'eixos': corte_z,
            'folhas': [{'img': img, 'rot': 'Planta', 'nota': 'Planta do nível, com os ambientes numerados e as áreas medidas no modelo.'}]}


PONTOS = [
    planta('planta-15', '+15,00', 15.0, 18.1, [126.5, 205.6, 17.0], 'planta_15'),
    planta('planta-18', '+18,00', 18.0, 19.2, [122.6, 138.0, 19.4], 'planta_18'),
    planta('planta-22', '+22,00', 22.0, 23.2, [108.0, 114.0, 23.5], 'planta_22'),
    planta('planta-26', '+26,00', 26.0, 27.2, [100.0, 93.6, 27.4], 'planta_26'),
    planta('planta-30', '+30,00', 30.0, 31.2, [58.8, 139.0, 31.6], 'planta_30'),
    planta('planta-34', '+34,50', 34.5, 35.7, [141.0, 138.0, 36.0], 'planta_34'),

    {'id': 'corte-aa', 'tipo': 'corte', 'rot': 'A', 'nome': 'Corte AA', 'titulo': 'Corte AA',
     'sub': 'pelo pátio-jardim (y = 138), olhando para o norte',
     'ancoras': [[47.0, 138.0, 44.0], [153.0, 138.0, 44.0]], 'linha': [[47.0, 138.0, 44.0], [153.0, 138.0, 44.0]],
     'corte': CORTE_AA, 'vista': vista([100, 140, 24], 160, 19, 54),
     'folhas': [{'img': 'corte_aa', 'rot': 'Corte', 'nota': 'Da via alta, a oeste, ao vale, a leste. As chamadas D1, D2 e D3 marcam onde ficam os detalhes.'}]},
    {'id': 'corte-bb', 'tipo': 'corte', 'rot': 'B', 'nome': 'Corte BB', 'titulo': 'Corte BB',
     'sub': 'pelo auditório (x = 120), olhando para o oeste',
     'ancoras': [[120.0, 86.0, 44.0], [120.0, 222.0, 44.0]], 'linha': [[120.0, 86.0, 44.0], [120.0, 222.0, 44.0]],
     'corte': CORTE_BB, 'vista': vista([118, 152, 21], 110, 19, 60),
     'folhas': [{'img': 'corte_bb', 'rot': 'Corte', 'nota': 'Da praça do +18,00, ao sul, ao auditório e à arena, ao norte.'}]},

    {'id': 'd1', 'tipo': 'detalhe', 'rot': 'D1', 'nome': 'Brises da fachada oeste', 'titulo': 'Brises da fachada oeste',
     'sub': 'corte pelo console (y = 137,50)',
     'ancoras': [[59.3, 138.8, 34.0]], 'vista': vista([59.5, 138.8, 33.6], 250, 12, 17),
     'folhas': [{'img': 'd1', 'rot': 'Detalhe D1', 'nota': 'Corte em escala e axonometria, tirados do modelo.'}]},
    {'id': 'd2', 'tipo': 'detalhe', 'rot': 'D2', 'nome': 'Ponte P1', 'titulo': 'Ponte paramétrica (+26,00)',
     'sub': 'corte AA (y = 138), junto ao banzo',
     'ancoras': [[93.6, 138.6, 26.8]], 'corte': CORTE_AA, 'vista': vista([94.7, 139.5, 27.4], 166, 13, 13),
     'folhas': [{'img': 'd2', 'rot': 'Detalhe D2', 'nota': 'Corte em escala e axonometria, tirados do modelo.'},
                {'img': 'estr6', 'rot': 'Estrutura', 'titulo': EST['6']['titulo'], 'texto': par(6)}]},
    {'id': 'd3', 'tipo': 'detalhe', 'rot': 'D3', 'nome': 'Implúvio e lanternim', 'titulo': 'Implúvio e lanternim',
     'sub': 'corte AA (y = 138), na gárgula leste',
     'ancoras': [[87.2, 138.6, 39.5]], 'corte': CORTE_AA, 'vista': vista([85.5, 139.5, 38.6], 152, 24, 13),
     'folhas': [{'img': 'd3', 'rot': 'Detalhe D3', 'nota': 'Corte em escala e axonometria, tirados do modelo.'},
                {'img': 'estr5', 'rot': 'Estrutura', 'titulo': EST['5']['titulo'], 'texto': par(5)}]},
    {'id': 'd4', 'tipo': 'detalhe', 'rot': 'D4', 'nome': 'Vidro U e janela maxim-ar', 'titulo': 'Vidro U e janela maxim-ar',
     'sub': 'fachada oeste, +30,00 (y = 110,85)',
     'ancoras': [[59.6, 111.3, 33.0]], 'vista': vista([59.8, 111.3, 33.0], 244, 10, 15),
     'folhas': [{'img': 'd4', 'rot': 'Detalhe D4', 'nota': 'Corte em escala e axonometria, tirados do modelo.'}]},

    {'id': 'estrutura', 'tipo': 'estrutura', 'rot': 'E1', 'nome': 'Esqueleto estrutural', 'titulo': 'Esqueleto estrutural',
     'sub': 'concreto, aço e madeira laminada, com as lajes em transparência',
     'ancoras': [[104.5, 148.0, 42.6]], 'modo': 'estrutura', 'entorno': True, 'vista': vista([100, 146, 25], 140, 27, 82),
     'folhas': [{'img': 'estr2', 'rot': 'Conjunto', 'titulo': EST['2']['titulo'], 'texto': par(2)},
                {'img': 'estr1', 'rot': 'Elevação', 'titulo': 'A barra vista do sul', 'texto': par(1)},
                {'img': 'estr8', 'rot': 'Síntese', 'titulo': EST['8']['titulo'], 'texto': par(8)}]},
    {'id': 'malha', 'tipo': 'estrutura', 'rot': 'E2', 'nome': EST['3']['titulo'], 'titulo': EST['3']['titulo'],
     'sub': 'eixos 1 a 9 a cada 10 m; linhas A a J',
     'ancoras': [[90.0, 130.0, 28.0]], 'modo': 'estrutura', 'eixos': 39.6, 'vista': vista([92, 136, 26], 200, 38, 58),
     'folhas': [{'img': 'estr3', 'rot': 'Malha', 'texto': par(3)}]},
    {'id': 'balanco', 'tipo': 'estrutura', 'rot': 'E3', 'nome': EST['4']['titulo'], 'titulo': EST['4']['titulo'],
     'sub': 'treliças de aço entre os eixos 6 e 9',
     'ancoras': [[125.0, 129.6, 30.0]], 'modo': 'estrutura', 'vista': vista([124, 138, 27], 152, 13, 34),
     'folhas': [{'img': 'estr4', 'rot': 'Balanço', 'texto': par(4)}]},
    {'id': 'auditorio', 'tipo': 'estrutura', 'rot': 'E4', 'nome': EST['7']['titulo'], 'titulo': EST['7']['titulo'],
     'sub': 'anexo de concreto ao norte, com vigas protendidas sobre a plateia',
     'ancoras': [[128.0, 182.0, 25.2]], 'modo': 'estrutura', 'vista': vista([128, 182, 19], 42, 30, 36),
     'folhas': [{'img': 'estr7', 'rot': 'Auditório', 'texto': par(7)}]},

    {'id': 'explodida', 'tipo': 'explodida', 'rot': 'AX', 'nome': 'Axonometria explodida', 'titulo': 'Axonometria explodida',
     'sub': 'os seis níveis e a cobertura, afastados um do outro',
     # no volume, o edifício se abre em faixas afastadas 14 m (como no caderno): a vista enquadra a pilha inteira
     'ancoras': [[100.0, 138.0, 49.0]], 'entorno': True, 'prumo': [[100.0, 138.0, 41.5], [100.0, 138.0, 49.0]], 'vista': vista([100, 146, 70], 128, 22, 80),
     'folhas': [{'img': 'explodida_1', 'rot': '+15,00 a +22,00',
                 'nota': 'Níveis +15,00 a +22,00, vistos do leste, com o mobiliário erguido a meio nível. No volume ao lado, os níveis se afastam 14 m e as paredes aparecem cortadas a 1,20 m do piso, como nas plantas (o +15,00 vai inteiro até a laje do +18,00); o rótulo de cada nível abre a sua planta.'},
                {'img': 'explodida_2', 'rot': '+26,00 à cobertura',
                 'nota': 'Níveis +26,00 a +34,50 e cobertura, vistos do sul, com o mobiliário erguido a meio nível. No volume ao lado, a cobertura sobe inteira e o terreno sai do quadro.'}]},
]

# régua de cotas: as mesmas marcas dos cortes do caderno
REGUA = [
    {'cota': 39.0, 'rot': '+39,00', 'nome': 'cobertura'},
    {'cota': 34.5, 'rot': '+34,50', 'nome': 'leitura', 'id': 'planta-34'},
    {'cota': 30.0, 'rot': '+30,00', 'nome': 'via alta', 'id': 'planta-30'},
    {'cota': 26.0, 'rot': '+26,00', 'nome': 'educação', 'id': 'planta-26'},
    {'cota': 22.0, 'rot': '+22,00', 'nome': 'hall', 'id': 'planta-22'},
    {'cota': 18.0, 'rot': '+18,00', 'nome': 'patamar', 'id': 'planta-18'},
    {'cota': 15.0, 'rot': '+15,00', 'nome': 'palco', 'id': 'planta-15'},
]

INICIO = vista([100, 145, 24], 140, 25, 72)
TOPO = vista([100, 146, 25], 180, 89, 80)


# ---------------- aba "O projeto": os textos do caderno, resumidos para a tela ----------------
# Tudo aqui vem do caderno (Conceito, Justificativa, A geografia do valor da terra, Recorte urbano, Por que um CA mais baixo,
# Partido e acessos, Implantação e circulação em seis passos, Esqueleto estrutural, Iluminação, Áreas do projeto e Conclusões)
# e do quadro 06 da prancha A1 (Localização: os espaços luminosos e opacos). Nenhum número é novo.
RAMPA_VALOR = ['#18384C', '#226475', '#3F94A0', '#73C8CC', '#AED6A2', '#EDDD69', '#F2AC3C', '#E97024', '#D62A1E']
RAMPA_CULTURA = ['#FFFFFF', '#DAE8F5', '#C3DAEE', '#A0C8E5', '#71B1D8', '#539ACB', '#3683BF', '#1B62A4', '#124988', '#08306B']

PROJETO = {
    'id': 'projeto', 'tipo': 'texto', 'rot': 'O projeto', 'nome': 'O projeto', 'titulo': 'O projeto', 'sub': '', 'entorno': True,
    'folhas': [
        {'id': 'motivacao', 'rot': 'Motivação', 'titulo': 'Por que no Campo Limpo',
         'sub': 'o valor da terra, a cultura e os espaços luminosos e opacos',
         'vista': vista([100, 150, 18], 150, 38, 210),
         'blocos': [
             {'t': 'p', 'x': 'A biblioteca-parque é um equipamento público que reúne leitura, formação, cultura, lazer e desenvolvimento comunitário num mesmo lugar, integrado a um parque. O tipo se consolidou em Bogotá nos anos 1990, amadureceu em Medellín entre 2004 e 2010 e ainda é incipiente em São Paulo.'},
             {'t': 'p', 'x': 'São Paulo tem cerca de cem bibliotecas públicas municipais, concentradas no centro expandido, e vinte e quatro distritos sem nenhum equipamento cultural municipal. O Campo Limpo tem 0,002 livro infantojuvenil por habitante; a Consolação, no centro, tem 5,27. A UNESCO recomenda dois.'},
             {'t': 'mapas', 'itens': [
                 {'img': 'mapa_valor', 'tit': 'Valor da terra', 'leg': 'R$/m² · ITBI 2025', 'rampa': RAMPA_VALOR, 'esc': ['2.000', '7.000'],
                  'alt': 'Mapa do município de São Paulo com o valor da terra por metro quadrado em 2025. Os valores mais altos, em laranja e vermelho, ficam no centro expandido. O terreno, marcado na borda sudoeste, fica numa área de valores baixos.'},
                 {'img': 'mapa_cultura', 'tit': 'Cultura', 'leg': 'densidade de equipamentos culturais', 'rampa': RAMPA_CULTURA, 'esc': ['baixa', 'alta'],
                  'alt': 'Mapa do município de São Paulo com a densidade de equipamentos culturais. A mancha mais densa, em azul-escuro, fica no centro expandido. O terreno, marcado na borda sudoeste, fica onde a densidade é baixa.'}],
              'nota': 'O ponto em terracota marca o terreno; o contorno, o distrito do Campo Limpo.'},
             {'t': 'h', 'x': 'Espaços luminosos e opacos'},
             {'t': 'p', 'x': 'Um dos norteadores do projeto vem de Milton Santos: luminosos são os espaços onde se concentram fluxos, infraestrutura e investimento; opacos, os que ficam à margem deles.'},
             {'t': 'p', 'x': 'Lidos lado a lado, os dois mapas desenham essa geografia em São Paulo: valores altos e muitos equipamentos culturais no centro expandido; valores baixos e oferta cultural rarefeita na franja, onde está o Campo Limpo.'},
             {'t': 'p', 'x': 'É nesses espaços opacos, e não no centro, que a biblioteca-parque se propõe.', 'forte': 1},
             {'t': 'p', 'x': 'A escolha do lugar cruzou quatro camadas: a distribuição histórica das bibliotecas, a população e a renda do Censo de 2022, o valor da terra pelo ITBI e os lotes com mais de 5.000 m², classificados pelo zoneamento.'},
             {'t': 'fonte', 'x': 'Do caderno: Conceito, Justificativa e A geografia do valor da terra. Mapas elaborados pelo autor, como no quadro 06 da prancha A1. SANTOS, Milton. A natureza do espaço: técnica e tempo, razão e emoção. 4. ed. São Paulo: Edusp, 2002.'},
         ]},
        {'id': 'terreno', 'rot': 'Terreno', 'titulo': 'O terreno',
         'sub': 'uma encosta de 16 m em ZEIS-2, entre a via alta e o vale',
         'vista': vista([100, 150, 20], 180, 64, 150),
         'blocos': [
             {'t': 'p', 'x': 'O terreno fica no distrito do Campo Limpo, na zona sul de São Paulo. O projeto ocupa 19.568 m² de um lote de 24.865 m², que divide com o CEI Indir Campo Limpo IV.'},
             {'t': 'p', 'x': 'A área é uma Zona Especial de Interesse Social 2 (ZEIS-2): lotes vazios ou subutilizados, em região com infraestrutura urbana, destinados sobretudo à habitação de interesse social e aos usos que a complementam. A biblioteca-parque entra como equipamento público desse entorno; em ZEIS, a implantação de equipamentos sociais está sujeita à manifestação de órgão municipal intersecretarial.'},
             {'t': 'p', 'x': 'A encosta cai 16 m entre a via alta (+30,00), a oeste, e o vale (+14,00), a leste. Foi essa diferença de cota que definiu o partido.'},
             {'t': 'p', 'x': 'Com 11.636 m² de área construída, o coeficiente de aproveitamento é de 0,59, abaixo do básico de 1,0, o que dispensa a outorga onerosa. A projeção do edifício ocupa 24% do terreno, e 9.893 m², ou 51%, ficam em solo permeável e vegetado.'},
             {'t': 'fonte', 'x': 'Do caderno: Recorte urbano: Campo Limpo; Por que um CA mais baixo; Partido e acessos.'},
         ]},
        {'id': 'partido', 'rot': 'Partido', 'titulo': 'Partido arquitetônico',
         'sub': 'a biblioteca em nível com a rua de cima; o parque desce a encosta em patamares',
         'vista': vista([100, 145, 24], 140, 25, 72),
         'blocos': [
             {'t': 'p', 'x': 'No alto, a barra de acervo e leitura (+30,00 e +34,50) sai da via alta e avança sobre a encosta, apoiada em pilares-árvore e treliças metálicas. Sob ela, as salas de educação (+26,00) ficam suspensas sobre a praça coberta do +18,00, que recebe quem chega pelo vale. Os terraços-jardim do +26,00 se abrem ao lado dessas salas.'},
             {'t': 'p', 'x': 'O projeto põe a biblioteca em nível com a rua de cima e distribui cultura, acolhimento e educação em patamares a cada 4 m, cada um com acesso próprio. O edifício liga as duas cotas do bairro e funciona como um parque de passagem.'},
             {'t': 'h', 'x': 'Em seis passos'},
             {'t': 'passos', 'itens': [
                 {'img': 'passo_1', 'tit': 'Terreno original', 'x': 'A encosta cai 16 m entre a via alta (+30,00), a oeste, e o vale (+14,00), a leste. O desenho mostra o lote antes de qualquer construção.'},
                 {'img': 'passo_2', 'tit': 'Implantação dos volumes', 'x': 'Entram os quatro corpos do edifício. A barra de acervo e leitura sai da via alta e cruza a encosta; os outros três ocupam os patamares abaixo dela.'},
                 {'img': 'passo_3', 'tit': 'Estrutura', 'x': 'Aparece a malha de pilares a cada 10 m. Onde a barra fica em balanço, treliças metálicas levam a carga aos pilares.'},
                 {'img': 'passo_4', 'tit': 'Circulação vertical', 'x': 'Quatro núcleos de escada e elevador ligam os pisos, do +18,00 ao +34,50. A faixa colorida indica os pavimentos que cada núcleo atende.'},
                 {'img': 'passo_5', 'tit': 'Rampa, pátio e lanternim', 'x': 'No centro da barra abre-se o pátio-jardim (+22,00). A rampa contorna o pátio e liga o +22,00, o +26,00 e o +30,00, sob a luz do lanternim.'},
                 {'img': 'passo_6', 'tit': 'Percursos que conectam', 'x': 'Os caminhos externos partem de sete acessos nas ruas e chegam à barra e aos outros corpos. Cada linha vai da origem, na rua, até a chegada.'}]},
             {'t': 'h', 'x': 'Acessos e programa'},
             {'t': 'p', 'x': 'A via alta entra em nível na barra. A rua norte chega pela passarela ao terraço do +26,00. Pelo sul, a alameda e o caminho do jardim de chuva levam ao pátio e à praça da entrada (+22,00). A leste, a rua do vale leva à praça do +18,00, ao foyer do auditório (+16,90) e à bacia (+14,00).'},
             {'t': 'p', 'x': 'Embaixo ficam o auditório, as exposições, as oficinas e o espaço infantil; no +26,00, as salas de capacitação; no alto, a barra de acervo e leitura.'},
             {'t': 'ir', 'itens': [['planta-22', 'Planta +22,00'], ['corte-aa', 'Corte AA'], ['explodida', 'Axonometria explodida']]},
             {'t': 'fonte', 'x': 'Do caderno: abertura do capítulo Biblioteca-Parque Campo Limpo; Partido e acessos; Implantação e circulação em seis passos. Diagramas elaborados pelo autor, a partir do modelo do Revit.'},
         ]},
        {'id': 'estrutura', 'rot': 'Estrutura e luz', 'titulo': 'Estrutura e luz',
         'sub': 'concreto, aço e madeira laminada; lanternim, pátio-jardim e vidro U',
         'modo': 'estrutura', 'vista': vista([100, 146, 25], 140, 27, 82),
         'blocos': [
             {'t': 'p', 'x': 'A estrutura segue o partido da biblioteca-ponte: a barra de acervo e leitura sai da via alta (+30,00), atravessa a encosta e termina em balanço sobre o vale (+14,00).'},
             {'t': 'p', 'x': 'Pilares e vigas de concreto, numa malha de 10 m, sustentam os corpos que pousam no terreno e os primeiros 50 m da barra. Nos 30 m finais, onde a encosta cai para o vale, treliças de aço com a altura de dois pavimentos levam a carga a pilares-parede de concreto e a um par de pilares-árvore. A madeira laminada fica nas coberturas leves do café e da pérgola.'},
             {'t': 'p', 'x': 'De dia, a luz principal vem do lanternim e das faixas de vidro U. No centro da barra, o pátio-jardim (+22,00) e o lanternim levam luz e ar ao meio do edifício.'},
             {'t': 'p', 'x': 'Como os pavimentos não têm forro, as luminárias são pendentes, presas à estrutura, com a face de baixo a 2,70 m do piso. As quantidades vêm de um pré-dimensionamento pelo método dos lúmens; o cálculo luminotécnico fica para a etapa seguinte.'},
             {'t': 'nota', 'x': 'Com este texto aberto, o volume mostra só o esqueleto: concreto em azul, aço em terracota e madeira laminada em ocre, com as lajes em transparência.'},
             {'t': 'ir', 'itens': [['estrutura', 'Esqueleto estrutural'], ['balanco', 'Balanço leste'], ['d3', 'Implúvio e lanternim'], ['d4', 'Vidro U e janela maxim-ar']]},
             {'t': 'fonte', 'x': 'Do caderno: Esqueleto estrutural; Iluminação; Conclusões.'},
         ]},
        {'id': 'numeros', 'rot': 'Números', 'titulo': 'O projeto em números',
         'sub': 'medidas tiradas do modelo do Revit',
         'vista': vista([100, 145, 24], 40, 30, 92),
         'blocos': [
             {'t': 'num', 'itens': [
                 ['19.568 m²', 'terreno do projeto, num lote de 24.865 m² em ZEIS-2'],
                 ['11.636 m²', 'área construída, pelo contorno das áreas cobertas (NBR 12721)'],
                 ['9.561 m²', 'área útil: 121 ambientes e a copa do café'],
                 ['4.698 m²', 'projeção do edifício: 24% do terreno'],
                 ['0,59', 'coeficiente de aproveitamento; o básico é 1,0'],
                 ['9.893 m²', 'solo permeável e vegetado: 51% do terreno'],
                 ['1.420 m²', 'terraços-jardim e mirante: lajes descobertas de uso coletivo'],
                 ['6 níveis', 'do palco, no +15,00, à sala de leitura, no +34,50'],
                 ['116 árvores', '14 espécies nativas, cada uma com o seu código'],
             ]},
             {'t': 'p', 'x': 'A área útil soma os setores do programa (6.628 m²), a circulação e os núcleos (2.142 m²) e os sanitários, depósitos e apoio (791 m²). Para o coeficiente de aproveitamento, toda a área construída foi tratada como computável.'},
             {'t': 'p', 'x': 'Com o coeficiente baixo, o terreno é aproveitado pelo espaço público: praças, arena com arquibancada ao ar livre, terraços de leitura, caminhos e jardins.'},
             {'t': 'p', 'x': 'No Campo Limpo, a proposta é transformar um vazio urbano em lugar de encontro, conhecimento, permanência e pertencimento.', 'forte': 1},
             {'t': 'fonte', 'x': 'Do caderno: Áreas do projeto; Por que um CA mais baixo; Conclusões. Árvores contadas no modelo, como no quadro de árvores da prancha A1.'},
         ]},
    ],
}


# ---------------- camadas opcionais: mobiliário, iluminação e paisagismo ----------------
# quadro de árvores da prancha A1 (código, nome popular, nome científico); a quantidade é contada no modelo
ESPECIES = [
    ('A01', 'açoita-cavalo', 'Luehea divaricata'), ('A02', 'aroeira-pimenteira', 'Schinus terebinthifolia'),
    ('A03', 'canafístula', 'Peltophorum dubium'), ('A04', 'grumixama', 'Eugenia brasiliensis'), ('A05', 'ingá', 'Inga vera'),
    ('A06', 'ipê-amarelo', 'Handroanthus chrysotrichus'), ('A07', 'ipê-roxo', 'Handroanthus heptaphyllus'),
    ('A08', 'jabuticabeira', 'Plinia cauliflora'), ('A09', 'jerivá', 'Syagrus romanzoffiana'), ('A10', 'manacá-da-serra', 'Pleroma mutabile'),
    ('A11', 'palmito-juçara', 'Euterpe edulis'), ('A12', 'pitangueira', 'Eugenia uniflora'), ('A13', 'quaresmeira', 'Pleroma granulosum'),
    ('A14', 'sibipiruna', 'Cenostigma pluviosum'),
]
# grupos de plantio da prancha A1 e a cor de cada um no site
GRUPOS = [
    ('P1', 'bosques de sombra', '#4F7F5A'), ('P2', 'prado nativo dos taludes', '#CDBF63'), ('P3', 'jardins de chuva', '#7FA9B8'),
    ('P4', 'ipês de alameda e de marco', '#E2A63F'), ('P5', 'terraços-jardim e coberturas verdes', '#6FB58A'),
    ('P6', 'taludes gramados da arena', '#B5CF6A'), ('P7', 'canteiros dos caminhos', '#B08CB8'),
]
# usos do mobiliário, com as cores da axonometria explodida do caderno
USOS = [
    ('A', 'acervo: estantes', '#2F4F7F'), ('B', 'estudo e trabalho: mesas, cadeiras e baias', '#D9962B'),
    ('C', 'estar e plateia: sofás, tapetes, bancos e poltronas', '#5F9160'), ('D', 'atendimento e apoio: balcões, armários e totens', '#BE503A'),
    ('can', 'canteiros', '#D8DDD2'),
]
# luminárias, como no texto do caderno; a quantidade é contada no levantamento do modelo
LUZES = [
    ('L24', 'linear pendente de 2,40 m', 'linha'), ('L12', 'linear pendente de 1,20 m', 'linha'), ('P30', 'pendente pontual de Ø 30 cm', 'ponto'),
    ('A40', 'pendente de alto fluxo, a 6,00 m do piso', 'ponto'), ('PONTE', 'linha sob a ponte P1, a 3,70 m', 'linha'),
    ('POSTE', 'poste de 4,40 m (arena e entrada oeste)', 'haste'), ('COLUNA', 'coluna de 1,20 m (caminhos)', 'haste'),
]


# ---------------- abertura (capa) e créditos ----------------
# Capa: título e autoria como na folha de rosto do caderno; a frase de abertura é a da prancha A1 e o parágrafo, o das Conclusões.
CAPA = {
    'olho': 'Trabalho Final de Graduação · 2026',
    'titulo': ['Biblioteca-Parque', 'Campo Limpo'],
    'sub': 'Bibliotecas parque: território e direito à cultura em São Paulo',
    'chamada': 'Uma biblioteca-ponte atravessa a encosta, liga a via alta ao vale e faz do edifício um parque de passagem.',
    'texto': 'A barra de acervo e leitura fica em nível com a via alta, nos níveis +30,00 e +34,50, e avança sobre a encosta, que cai 16 m até o vale. Cultura, acolhimento e educação ocupam patamares a cada 4 m, cada um com acesso próprio, e a praça coberta do +18,00 recebe quem chega pela rua do vale.',
    'numeros': [['19.568 m²', 'de terreno em ZEIS-2'], ['11.636 m²', 'de área construída'], ['6 níveis', 'de +15,00 a +34,50'], ['116 árvores', 'de 14 espécies nativas']],
    'autoria': ['Rafael Gomes Cardim Maikel', 'Orientador: Prof. Dr. Jaime Martin Vega Rocabado', 'Fundação Belas Artes de São Paulo · Arquitetura e Urbanismo', 'São Paulo, 2026'],
}

# Créditos: ficha técnica (folha de rosto do caderno e carimbo da prancha A1), dedicatória e referências do caderno que os textos
# do site citam. A dedicatória é o texto que o autor mandou em 07/12/2026, palavra por palavra, um parágrafo por linha do que
# ele escreveu (substitui a versão anterior, montada a partir da do caderno e dos pedidos dele).
CREDITOS = {
    'id': 'creditos', 'tipo': 'texto', 'rot': 'Créditos', 'nome': 'Créditos', 'titulo': 'Créditos', 'sub': '', 'entorno': True,
    'folhas': [
        {'id': 'ficha', 'rot': 'Ficha técnica', 'titulo': 'Ficha técnica', 'sub': 'Trabalho Final de Graduação · banca final · dezembro de 2026',
         'vista': INICIO,
         'blocos': [
             {'t': 'ficha', 'itens': [
                 ['Projeto', 'Biblioteca-Parque Campo Limpo'],
                 ['Trabalho', 'Bibliotecas parque: território e direito à cultura em São Paulo'],
                 ['Autor', 'Rafael Gomes Cardim Maikel'],
                 ['Orientador', 'Prof. Dr. Jaime Martin Vega Rocabado'],
                 ['Instituição', 'Fundação Belas Artes de São Paulo, curso de Arquitetura e Urbanismo'],
                 ['Lugar', 'Distrito do Campo Limpo, zona sul de São Paulo, em terreno de ZEIS-2'],
                 ['Data', 'São Paulo, 2026'],
             ]},
             {'t': 'fonte', 'x': 'Do caderno: folha de rosto e Recorte urbano: Campo Limpo. Da prancha A1: carimbo.'},
         ]},
        {'id': 'dedicatoria', 'rot': 'Dedicatória', 'titulo': 'Dedicatória', 'sub': '',
         'vista': INICIO,
         'blocos': [
             # a avó vem primeiro, um pouco mais afastada das outras linhas (estilo .t-ded:first-child + .t-ded)
             {'t': 'ded', 'x': 'À minha avó Maria Stella por sempre acreditar em mim.'},
             {'t': 'ded', 'x': 'Ao professor Jaime Vega, pela orientação. Aos meus amigos Pedro Palma, Gustavo Teodoro e Rafael Delorenzo, pela amizade e pelo apoio.'},
             {'t': 'ded', 'x': 'Ao Basquete Belas Artes, por fazer parte da minha história.'},
             {'t': 'ded', 'x': 'A Tatiana Antonelli e Rodger Campos, por tudo o que me ensinaram sobre planejamento urbano.'},
             {'t': 'ded', 'x': 'A Paulo Izuka, Rafael Sampaio e Nara Albiero, por tudo o que aprendi com vocês.'},
             {'t': 'ded', 'x': 'Agradeço também aos Urbanos, meus colegas da Urban Systems.'},
             {'t': 'ded', 'x': 'Por fim, a todos que fizeram parte da minha formação acadêmica, profissional e pessoal.'},
         ]},
        {'id': 'referencias', 'rot': 'Referências', 'titulo': 'Referências', 'sub': 'as que os textos deste site citam, como estão no caderno',
         'vista': INICIO,
         'blocos': [
             {'t': 'refs', 'itens': [
                 'INSTITUTO BRASILEIRO DE GEOGRAFIA E ESTATÍSTICA. Censo demográfico 2022. Rio de Janeiro: IBGE, 2023. Disponível em: https://www.ibge.gov.br/estatisticas/sociais/populacao/22827-censo-2022.html. Acesso em: 10 jun. 2026.',
                 'INTERNATIONAL FEDERATION OF LIBRARY ASSOCIATIONS AND INSTITUTIONS; UNITED NATIONS EDUCATIONAL, SCIENTIFIC AND CULTURAL ORGANIZATION. The IFLA-UNESCO Public Library Manifesto 2022. The Hague: IFLA, 2022. Disponível em: https://www.ifla.org/public-library-manifesto/. Acesso em: 18 jun. 2026.',
                 'SANTOS, Milton. A natureza do espaço: técnica e tempo, razão e emoção. 4. ed. São Paulo: Edusp, 2002.',
                 'SÃO PAULO (Município). GeoSampa: Mapa Digital da Cidade de São Paulo. São Paulo: Prefeitura do Município de São Paulo, [s.d.]. Disponível em: https://geosampa.prefeitura.sp.gov.br. Acesso em: 10 jun. 2026.',
                 'SÃO PAULO (Município). Lei nº 16.050, de 31 de julho de 2014. Aprova a Política de Desenvolvimento Urbano e o Plano Diretor Estratégico do Município de São Paulo. São Paulo: Prefeitura do Município de São Paulo, 2014. Disponível em: https://legislacao.prefeitura.sp.gov.br/leis/lei-16050-de-31-de-julho-de-2014/consolidado. Acesso em: 10 jun. 2026.',
                 'SÃO PAULO (Município). Lei nº 16.402, de 22 de março de 2016. Disciplina o parcelamento, o uso e a ocupação do solo no Município de São Paulo, de acordo com a Lei nº 16.050/2014. São Paulo: Prefeitura do Município de São Paulo, 2016. Disponível em: https://legislacao.prefeitura.sp.gov.br/leis/lei-16402-de-22-de-marco-de-2016. Acesso em: 10 jun. 2026.',
             ]},
             {'t': 'fonte', 'x': 'A lista completa, com as normas e os estudos de caso, está nas Referências do caderno.'},
         ]},
    ],
}


def camadas():
    cam = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'build', 'camadas.json'), encoding='utf-8'))
    assert sum(cam['arv_cont'].values()) == len(cam['arvores'])
    return {
        'arvores': [[a['c'], a['p'], a['pc']] for a in cam['arvores']],
        'setores': [[x['s'], x['p'], 1 if x['sitio'] else 0] for x in cam['setores']],
        'luz': {'int': cam['luz']['int'], 'ext': cam['luz']['ext']},
        'especies': [[c, n, ci, cam['arv_cont'].get(c, 0)] for c, n, ci in ESPECIES],
        'grupos': [list(g) for g in GRUPOS],
        'usos': [list(u) for u in USOS],
        'luzes': [[t, n, cam['luz']['cont'].get(t, 0), f] for t, n, f in LUZES],
    }


def dados(img_man, img_src):
    imgs = {k: {'w': v['w'], 'h': v['h'], 'src': img_src(k)} for k, v in img_man.items()}
    ids = {p['id'] for p in PONTOS}
    for f in PROJETO['folhas'] + CREDITOS['folhas']:  # os atalhos dos textos só podem apontar para pontos que existem
        for bl in f['blocos']:
            if bl['t'] == 'ir':
                assert all(i in ids for i, _ in bl['itens']), bl
            for it in (bl.get('itens') or []):
                if isinstance(it, dict) and 'img' in it:
                    assert it['img'] in img_man, it['img']
    return {'pontos': PONTOS, 'regua': REGUA, 'eixos': EIXOS, 'inicio': INICIO, 'topo': TOPO, 'img': imgs, 'camadas': camadas(), 'projeto': PROJETO, 'capa': CAPA, 'creditos': CREDITOS,
            'modelo': 'TFG_Modelo_ALT07_Rampa_Entrada_v08_banca.rvt, gravado em 23/11/2026'}
