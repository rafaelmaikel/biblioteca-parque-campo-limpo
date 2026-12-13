# -*- coding: utf-8 -*-
"""Conteúdo novo do site, tirado do caderno e das pranchas da banca final:
- aba "Referências": os três estudos de caso do caderno (León de Greiff, Fernando Botero e Biblioteca São Paulo);
- folhas novas de "O projeto": conforto, áreas e programa, imagens e conclusão;
- quadro de ambientes por nível (plano de necessidades, caderno p. 85) e plantas de iluminação (caderno p. 107-113);
- bibliografia completa (caderno p. 121-124);
- percurso a pé e sequência do modo apresentação.
Nenhum número é novo: áreas medidas no modelo do Revit (v08_banca), como nas tabelas do caderno."""


def vista(alvo, az, el, raio):
    return {'alvo': alvo, 'az': az, 'el': el, 'raio': raio}


CORTE_AA = {'eixo': 'y', 'valor': 138.0}

# ---------------- setores do programa (cores do quadro de áreas da prancha 02) ----------------
# código, nome, cor
SETORES = [
    ('A', 'Biblioteca: acervo e leitura', '#A9C0DE'),
    ('B', 'Cultural', '#E7B8A8'),
    ('C', 'Educação e desenvolvimento', '#E8D193'),
    ('D', 'Acolhimento e convivência', '#B5D5BE'),
    ('E', 'Administração e serviços', '#AED4D4'),
    ('F', 'Café', '#E9D7A9'),
    ('G', 'Sanitários, depósitos e apoio', '#CFCFC6'),
    ('H', 'Circulação e núcleos', '#E4E4DD'),
]

# ambientes do plano de necessidades (caderno p. 85): nome, setor, nível, área em m²
AMBIENTES = [
    ('Hall de entrada e atendimento', 'D', '+30,00', 172.4), ('Convivência coberta', 'D', '+18,00', 250.7),
    ('Informações e guarda-volumes', 'D', '+22,00', 69.9), ('Café: copa (mesas no terraço 2A)', 'F', '+26,00', 21.2),
    ('Acervo geral 1', 'A', '+30,00', 446.4), ('Acervo geral 2', 'A', '+34,50', 414.8), ('Mediateca', 'A', '+34,50', 354.9),
    ('Leitura silenciosa', 'A', '+34,50', 333.3), ('Leitura silenciosa em baias', 'A', '+34,50', 80.5), ('Leitura adulta', 'A', '+30,00', 220.4),
    ('Espaço juvenil', 'A', '+34,50', 187.6), ('Espaço infantil: acervo e contação de histórias', 'A', '+22,00', 137.7),
    ('Espaço infantil: atividades e leitura em família', 'A', '+22,00', 100.7), ('Salas de estudo', 'A', '+34,50', 120.6),
    ('Salas de estudo em grupo', 'A', '+34,50', 90.0), ('Empréstimo, devolução e estar de novidades', 'A', '+30,00', 95.2),
    ('Reserva técnica do acervo', 'A', '+22,00', 165.2),
    ('Plateia do auditório', 'B', '+15,00', 375.0), ('Palco e coxias', 'B', '+15,00', 144.6), ('Foyer do auditório', 'B', '+15,00', 243.4),
    ('Controle de áudio e som', 'B', '+15,00', 19.8), ('Bilheteria e foyer de espera do auditório', 'B', '+18,00', 160.2),
    ('Bilheteria e informações', 'B', '+18,00', 7.3), ('Galerias de exposições (2)', 'B', '+18,00', 297.2), ('Espaço de exposições', 'B', '+22,00', 260.5),
    ('Oficinas e ateliês', 'C', '+18,00', 206.6), ('Makerspace', 'C', '+18,00', 158.2), ('Espaço multiuso comunitário', 'C', '+22,00', 178.2),
    ('Salas de capacitação (4)', 'C', '+26,00', 281.2),
    ('Administração e coordenação', 'E', '+30,00', 165.5), ('Sala de reunião', 'E', '+30,00', 95.4), ('Hall de funcionários e recepção', 'E', '+30,00', 62.7),
    ('Copa e estar de funcionários', 'E', '+30,00', 70.8), ('Vestiários e sanitários de funcionários', 'E', '+30,00', 81.3),
    ('Processamento técnico', 'E', '+26,00', 165.3), ('Almoxarifado', 'E', '+22,00', 193.9), ('Antecâmara e monta-cargas', 'E', '+22,00', 117.6),
    ('Doca coberta', 'E', '+26,00', 81.6),
    ('Sanitários públicos', 'G', 'todos os níveis', 260.0), ('Depósitos e apoio', 'G', 'vários níveis', 201.4), ('Área técnica', 'G', '+26,00', 119.1),
    ('Sanitários de serviço e DML', 'G', '+26,00', 63.8), ('Camarins coletivos (2)', 'G', '+15,00', 54.8), ('Segurança e manutenção', 'G', '+26,00', 47.0),
    ('Casas de máquinas e chegada das escadas', 'G', '+39,00', 44.9),
    ('Circulação e núcleos', 'H', 'todos os níveis', 2142.0),
]
# área útil por nível (quadro de áreas da prancha 02)
TOTAL_NIVEL = [('+39,00', 45), ('+34,50', 1926), ('+30,00', 1856), ('+26,00', 1159), ('+22,00', 1884), ('+18,00', 1712), ('+15,00', 979)]


def areas_por_nivel():
    """Por nível: área de cada setor do programa (A a F) e o restante (circulação, sanitários e apoio), que fecha o total do nível."""
    out = []
    for niv, tot in TOTAL_NIVEL:
        por = {}
        for nome, s, n, a in AMBIENTES:
            if n == niv and s in 'ABCDEF':
                por[s] = por.get(s, 0) + a
        resto = tot - sum(por.values())
        assert resto >= 0, niv
        out.append({'niv': niv, 'tot': tot, 'set': [[s, round(a, 1)] for s, a in sorted(por.items())] + [['GH', round(resto, 1)]]})
    return out


def ambientes_do_nivel(niv):
    return [[n, s, a] for n, s, nv, a in AMBIENTES if nv == niv]


# plantas de iluminação (caderno p. 107-113): quantidade de luminárias por tipo
ILUM = {
    '+18,00': [['Linear LED 2,40 m', 45], ['Linear LED 1,20 m', 74], ['Pendente Ø 30 cm', 55], ['Alto fluxo Ø 40 cm', 6]],
    '+22,00': [['Linear LED 2,40 m', 53], ['Linear LED 1,20 m', 70], ['Pendente Ø 30 cm', 64], ['Alto fluxo Ø 40 cm', 6], ['Linear 2,40 m sob a ponte P1', 6]],
    '+26,00': [['Linear LED 2,40 m', 72], ['Linear LED 1,20 m', 26], ['Pendente Ø 30 cm', 50]],
    '+30,00': [['Linear LED 2,40 m', 103], ['Linear LED 1,20 m', 108], ['Pendente Ø 30 cm', 47]],
    '+34,50': [['Linear LED 2,40 m', 189], ['Linear LED 1,20 m', 60], ['Pendente Ø 30 cm', 28]],
}


def folha_ilum(niv, img):
    q = ILUM[niv]
    return {'img': img, 'rot': 'Iluminação', 'titulo': 'Iluminação do ' + niv,
            'texto': ['%d luminárias: ' % sum(n for _, n in q) + '; '.join('%s, %d' % (t, n) for t, n in q) + '.',
                      'Lineares em fileiras a cada 2,50 m, pendentes presas à estrutura, sem forro, com a face de baixo a 2,70 m do piso. Quantidades do modelo, por pré-dimensionamento pelo método dos lúmens, sem cálculo luminotécnico.']}


# ---------------- aba "Referências": estudos de caso ----------------
REFERENCIAS = {
    'id': 'estudos', 'tipo': 'texto', 'rot': 'Referências', 'nome': 'Referências', 'titulo': 'Referências', 'sub': '', 'entorno': True,
    'folhas': [
        {'id': 'visao', 'rot': 'Visão geral', 'titulo': 'Estudos de caso',
         'sub': 'dois parques biblioteca de Medellín e uma biblioteca de São Paulo',
         'vista': vista([100, 145, 24], 140, 25, 72),
         'blocos': [
             {'t': 'p', 'x': 'O caderno estuda três casos: dois colombianos e um brasileiro. O Parque Biblioteca León de Greiff é a tipologia plenamente articulada, com o CEDEZO (centro de desenvolvimento empresarial zonal) como dispositivo de convergência; o Parque Biblioteca Fernando Botero amplia o programa para artes, música e dança em escala periférica; a Biblioteca São Paulo traz a lição sobre ressignificação e presença.'},
             {'t': 'p', 'x': 'As referências não entram no projeto como modelos formais a reproduzir, mas como repertórios de operação urbana: a biblioteca como marco público, o parque como extensão do edifício, o térreo como espaço democrático e a arquitetura como mediadora entre cultura, paisagem e comunidade.'},
             {'t': 'tabela', 'cab': ['', 'Onde e quando', 'Área', 'O que traz ao Campo Limpo'],
              'linhas': [
                  ['León de Greiff', 'Medellín, PUIs de 2004 a 2007', '6.800 m²', 'edifício na encosta, coberturas como praças, efeito chaminé'],
                  ['Fernando Botero', 'Medellín, 2011', 'não consta no caderno', 'barra longa e estreita, ventilação cruzada'],
                  ['Biblioteca São Paulo', 'São Paulo, 2010', '4.527 m²', 'malha de 10 m, luz zenital, biblioteca viva'],
                  ['Campo Limpo', 'São Paulo, 2026', '11.636 m² construídos', 'biblioteca-ponte e parque de passagem']]},
             {'t': 'h', 'x': 'Na mesma escala'},
             {'t': 'escala', 'grupos': [
                 {'tit': 'Área construída', 'un': 'm²', 'itens': [['Campo Limpo', 11636], ['León de Greiff', 6800], ['Biblioteca São Paulo', 4527]]},
                 {'tit': 'Comprimento da barra', 'un': 'm', 'itens': [['Campo Limpo', 80], ['Fernando Botero', 100]]},
                 {'tit': 'Vão da malha estrutural', 'un': 'm', 'itens': [['Campo Limpo', 10], ['Biblioteca São Paulo', 10]]}],
              'nota': 'Barras proporcionais aos números de cada quadro. A área do Fernando Botero não consta no caderno; o comprimento das barras é aproximado (cerca de 100 m no Botero; 50 m em concreto e 30 m em balanço no Campo Limpo).'},
             {'t': 'ir', 'itens': [['estudos-leon', 'León de Greiff'], ['estudos-botero', 'Fernando Botero'], ['estudos-bsp', 'Biblioteca São Paulo']]},
             {'t': 'fonte', 'x': 'Do caderno: Estudos de caso (abertura) e Conclusões. Fichas técnicas: Quadros 2, 3 e 4.'},
         ]},
        {'id': 'leon', 'rot': 'León de Greiff', 'titulo': 'Parque Biblioteca León de Greiff',
         'sub': 'Medellín, Colômbia · Giancarlo Mazzanti',
         'corte': CORTE_AA, 'vista': vista([100, 140, 24], 160, 19, 54),
         'blocos': [
             {'t': 'ficha', 'itens': [['Arquitetos', 'Giancarlo Mazzanti'], ['Área', '6.800 m²'], ['Construtor', 'AIA Constructores'], ['Cidade', 'Medellín'], ['País', 'Colômbia']]},
             {'t': 'h', 'x': 'Contexto'},
             {'t': 'p', 'x': 'Faz parte do urbanismo social de Medellín: os Projetos Urbanos Integrais (PUIs) de 2004 a 2007, conduzidos pela Empresa de Desenvolvimento Urbano (EDU), a rede de cinco parques biblioteca e os CEDEZOs, centros de desenvolvimento empresarial zonal que funcionam junto às bibliotecas.'},
             {'t': 'h', 'x': 'Lugar'},
             {'t': 'p', 'x': 'Ocupa o terreno da antiga prisão de La Ladera; o terraço de entrada passa por um arco da antiga cadeia.'},
             {'t': 'h', 'x': 'Arquitetura'},
             {'t': 'p', 'x': 'Três volumes, com administração e serviços, biblioteca e auditório, ligados por um conector central. As coberturas são usadas como mirantes e pequenos teatros ao ar livre; o conforto vem da ventilação cruzada e do efeito chaminé.'},
             {'t': 'cit', 'x': 'O edifício acomodado à encosta, com coberturas e patamares usados como praças e terraços, e a saída do ar quente por efeito chaminé, que no Campo Limpo acontece pelo pátio-jardim e pelo lanternim.', 'fonte': 'O que traz ao projeto (caderno, p. 64)'},
             {'t': 'nota', 'x': 'Com esta folha aberta, o volume aparece cortado no eixo AA: dá para ver os patamares a cada 4 m descendo a encosta.'},
             {'t': 'h', 'x': 'Ver no projeto'},
             {'t': 'ir', 'itens': [['corte-aa', 'Patamares de 4 m no corte AA'], ['planta-26', 'Terraços-jardim no +26,00'], ['d3', 'Pátio-jardim e lanternim (D3)'], ['projeto-conforto', 'Efeito chaminé']]},
             {'t': 'fonte', 'x': 'Do caderno: Estudos de caso, Parque Biblioteca León de Greiff. Ficha técnica: Quadro 2 (fonte: ArchDaily CL). Sem fotos no site: as imagens do caso estão no caderno, com os créditos.'},
         ]},
        {'id': 'botero', 'rot': 'Fernando Botero', 'titulo': 'Parque Biblioteca Fernando Botero',
         'sub': 'San Cristóbal, Medellín, Colômbia · G Ateliers Architecture',
         'vista': vista([100, 140, 30], 200, 22, 96),
         'blocos': [
             {'t': 'ficha', 'itens': [['Arquitetos', 'G Ateliers Architecture'], ['Arquiteto principal', 'Orlando Garcia'], ['Estrutura', 'Concreto'], ['Cidade', 'Medellín (San Cristóbal)'], ['País', 'Colômbia'], ['Inauguração', '2011']]},
             {'t': 'h', 'x': 'Contexto'},
             {'t': 'p', 'x': 'Fica no limite entre o rural e o urbano, na periferia de Medellín, e amplia o programa da biblioteca para artes, música e dança.'},
             {'t': 'h', 'x': 'Arquitetura'},
             {'t': 'p', 'x': 'Um único volume de cerca de 100 m, com o auditório numa das pontas e a fachada perfurada. A ventilação é cruzada, com efeito chaminé, e o pé-direito chega a cerca de 13 m nos cortes.'},
             {'t': 'cit', 'x': 'A barra longa e estreita, que reduz a área ocupada num terreno íngreme, e a ventilação cruzada entre fachadas opostas, retomadas na barra de acervo e leitura.', 'fonte': 'O que traz ao projeto (caderno, p. 70)'},
             {'t': 'h', 'x': 'Ver no projeto'},
             {'t': 'ir', 'itens': [['planta-30', 'Barra no +30,00'], ['planta-34', 'Barra no +34,50'], ['d4', 'Vidro U e janela maxim-ar (D4)'], ['corte-aa', 'Corte AA']]},
             {'t': 'fonte', 'x': 'Do caderno: Estudos de caso, Parque Biblioteca Fernando Botero. Ficha técnica: Quadro 3 (fonte: ArchDaily BR).'},
         ]},
        {'id': 'bsp', 'rot': 'Biblioteca São Paulo', 'titulo': 'Biblioteca São Paulo',
         'sub': 'Parque da Juventude, São Paulo · Aflalo/Gasperini Arquitetos',
         'modo': 'estrutura', 'vista': vista([100, 146, 25], 140, 27, 82),
         'blocos': [
             {'t': 'ficha', 'itens': [['Arquitetos', 'Aflalo/Gasperini Arquitetos'], ['Área', '4.527 m²'], ['Estrutura', 'ETCPL / R4 Tecnologia Aplicada / ITA'], ['Cidade', 'São Paulo'], ['País', 'Brasil'], ['Inauguração', '2010']]},
             {'t': 'h', 'x': 'Contexto e lugar'},
             {'t': 'p', 'x': 'Fica no Parque da Juventude, no terreno do antigo Carandiru: de presídio a espaço de liberdade. O programa segue a ideia de biblioteca viva, em que a leitura convive com outras atividades.'},
             {'t': 'h', 'x': 'Arquitetura'},
             {'t': 'p', 'x': 'Vinte pilares e dez vigas, com vãos de 10 m, liberam a planta em torno de um vazio central. A luz entra por aberturas zenitais curvas, e a base é de vidro.'},
             {'t': 'cit', 'x': 'A malha estrutural regular de 10 m, que libera a planta, a luz zenital e a ideia de biblioteca viva, em que a leitura convive com outras atividades.', 'fonte': 'O que traz ao projeto (caderno, p. 76)'},
             {'t': 'nota', 'x': 'Com esta folha aberta, o volume mostra só o esqueleto estrutural, com a malha de 10 x 10 m.'},
             {'t': 'h', 'x': 'Ver no projeto'},
             {'t': 'ir', 'itens': [['malha', 'Malha de 10 x 10 m (E2)'], ['estrutura', 'Esqueleto estrutural (E1)'], ['d3', 'Lanternim (D3)']]},
             {'t': 'fonte', 'x': 'Do caderno: Estudos de caso, Biblioteca São Paulo. Ficha técnica: Quadro 4 (fonte: ArchDaily BR).'},
         ]},
    ],
}

# ---------------- folhas novas de "O projeto" ----------------
# perspectiva cortada "Estrutura e conforto" (BPCL_17, prancha 02): as oito notas, como no desenho
CONFORTO = {
    'id': 'conforto', 'rot': 'Conforto', 'titulo': 'Estrutura e conforto',
    'sub': 'ar, luz e água pelo pátio-jardim e pelo lanternim',
    'modo': 'conforto', 'corte': CORTE_AA, 'vista': vista([92, 140, 28], 165, 16, 62),
    'blocos': [
        {'t': 'p', 'x': 'A perspectiva cortada no eixo AA mostra como a estrutura e o conforto trabalham juntos. O pátio-jardim, no centro da barra, é ao mesmo tempo chaminé, poço de luz e implúvio.'},
        {'t': 'nota', 'x': 'Com esta folha aberta, o volume ganha a camada Conforto: em vermelho, o ar quente subindo pelo pátio e saindo pelo lanternim; em amarelo, a luz que desce do lanternim; em azul, a água das coberturas indo para o pátio e o jardim; em verde, o ar que cruza a barra de uma fachada à outra. As setas são esquemáticas.'},
        {'t': 'figura', 'img': 'conforto', 'alt': 'Perspectiva cortada da barra, vista do sul, com setas vermelhas de ar quente subindo pelo pátio até o lanternim, setas amarelas de luz descendo pela caixa de vidro U e setas azuis da água das coberturas caindo para o jardim central. Notas numeradas de 1 a 8.',
         'leg': 'Estrutura e conforto: perspectiva cortada no eixo AA, vista do sul. Elaborado pelo autor, a partir do modelo do Revit.'},
        {'t': 'lista', 'itens': [
            ['Malha estrutural', '10 x 10 m, com pilares e vigas de concreto.'],
            ['Treliças metálicas', 'nas linhas D e E, levam o balanço da barra e da educação aos pilares-árvore.'],
            ['Ponte paramétrica', 'passarela de trama metálica sobre a rua, no nível +26,00.'],
            ['Lanternim', 'luz zenital pelo vidro serigrafado; o ar quente sai pelas venezianas.'],
            ['Brises na fachada oeste', 'sombra no fim da tarde.'],
            ['Jardim central', 'o ar quente sobe pelo vazio (efeito chaminé) e a luz desce aos pisos pela caixa de vidro U.'],
            ['C.Glass com janela aberta', 'ventilação cruzada em cada piso.'],
            ['Implúvio', 'as coberturas caem para o pátio (16,7% na ala oeste e 3,2% na barra) e a água da chuva vai para o jardim.']]},
        {'t': 'ir', 'itens': [['d3', 'Implúvio e lanternim (D3)'], ['d4', 'Vidro U e janela maxim-ar (D4)'], ['d1', 'Brises da fachada oeste (D1)'], ['d2', 'Ponte P1 (D2)']]},
        {'t': 'fonte', 'x': 'Da prancha 02: Estrutura e conforto. Do caderno: Esqueleto estrutural e Iluminação.'},
    ],
}

AREAS = {
    'id': 'areas', 'rot': 'Áreas', 'titulo': 'Áreas e programa',
    'sub': '9.561 m² de área útil em 121 ambientes e a copa do café',
    'vista': vista([100, 145, 24], 40, 30, 92),
    'blocos': [
        {'t': 'p', 'x': 'A área útil soma os setores do programa, a circulação e os núcleos, os sanitários, depósitos e apoio. O gráfico mostra cada nível pela área de cada setor; clique num nível para abrir a planta.'},
        {'t': 'areas'},
        {'t': 'h', 'x': 'Plano de necessidades'},
        {'t': 'programa'},
        {'t': 'num', 'itens': [['6.628 m²', 'setores do programa'], ['9.561 m²', 'área útil total'], ['2.075 m²', 'paredes, estrutura e demais áreas cobertas'], ['11.636 m²', 'área construída (NBR 12721), toda computável'], ['1.420 m²', 'espaços abertos sobre o edifício: terraços-jardim 2A e 2B (935 m²) e mirante da cobertura (486 m²)']]},
        {'t': 'fonte', 'x': 'Do caderno: Plano de necessidades (p. 85) e Áreas do projeto (p. 114). Da prancha 02: quadro de áreas por nível e por setor. Áreas medidas no modelo do Revit (v08_banca). Por nível, a parte cinza junta circulação, sanitários e apoio, que o quadro não separa por nível.'},
    ],
}

IMAGENS = {
    'id': 'imagens', 'rot': 'Imagens', 'titulo': 'Imagens do projeto',
    'sub': 'renders do modelo finalizado e a perspectiva aérea nordeste',
    'vista': vista([100, 145, 24], 140, 25, 72),
    'blocos': [
        {'t': 'galeria', 'itens': [
            {'img': 'render_sudeste', 'tit': 'A biblioteca-ponte', 'leg': 'Vista do sudeste: a barra de acervo e leitura passa sobre a praça coberta e os terraços-jardim.',
             'alt': 'Render do edifício visto do sudeste: a barra de vidro e concreto em balanço sobre pilares-árvore, com ipês-roxos, gramado e arquibancada no primeiro plano.'},
            {'img': 'render_aerea_se', 'tit': 'Vista aérea do sudeste', 'leg': 'O conjunto na encosta, com o pátio-jardim e o lanternim no centro da barra.',
             'alt': 'Render aéreo do conjunto visto do sudeste, com a barra, o lanternim, os terraços-jardim e os caminhos do parque descendo a encosta.'},
            {'img': 'render_via_alta', 'tit': 'Chegada pela via alta', 'leg': 'A entrada em nível no +30,00, ao longo da rua de cima.',
             'alt': 'Render ao nível da rua: a fachada com aletas verticais e a entrada envidraçada, com árvores floridas e pessoas na calçada.'},
            {'img': 'render_leitura', 'tit': 'Sala de leitura', 'leg': 'O interior da barra: estrutura aparente, sem forro, e luz natural pelas fachadas.',
             'alt': 'Render do interior: vigas metálicas aparentes, poltronas e mesas de leitura, estantes ao fundo e grandes janelas.'},
            {'img': 'render_noite', 'tit': 'Ao anoitecer', 'leg': 'A barra iluminada, vista do vale.',
             'alt': 'Render ao anoitecer: a barra iluminada por dentro, apoiada em pilares-árvore, com um ipê-amarelo e o gramado no primeiro plano.'},
            {'img': 'render_aerea_ne', 'tit': 'Perspectiva aérea nordeste', 'leg': 'Aletas verticais na fachada oeste, aletas horizontais na fachada norte e o portão basculante do palco aberto para a arena.',
             'alt': 'Perspectiva aérea esquemática vista do nordeste, com os volumes em branco e azul, as aletas em terracota e o portão do palco aberto para a arena.'}]},
        {'t': 'fonte', 'x': 'Renders do modelo finalizado com IA. Fonte: elaborado pelo autor (caderno, p. 115-117; prancha 01). Perspectiva aérea nordeste: prancha 01, quadro 02.'},
    ],
}

CONCLUSAO = {
    'id': 'conclusao', 'rot': 'Conclusão', 'titulo': 'Conclusão',
    'sub': 'a biblioteca-parque como estratégia de reparação urbana',
    'vista': vista([100, 150, 18], 150, 38, 210),
    'blocos': [
        {'t': 'p', 'x': 'O trabalho partiu da ideia de que a desigualdade urbana em São Paulo não aparece só na distância entre centro e periferia, mas na distribuição desigual de equipamentos públicos, infraestrutura cultural e espaços qualificados. A biblioteca-parque é entendida como equipamento público estruturador do território, capaz de articular cultura, educação, lazer, convivência, formação cidadã e qualificação urbana numa mesma operação espacial.'},
        {'t': 'p', 'x': 'A leitura do território mostrou que o déficit cultural não é aleatório: ele acompanha a lógica de desigualdade socioespacial da cidade. O Campo Limpo, em ZEIS-2, é um recorte estratégico para esse tipo de equipamento.'},
        {'t': 'p', 'x': 'O projeto fica abaixo do potencial construtivo básico e dispensa a outorga onerosa: em vez de maximizar a área construída, valoriza o espaço livre como parte essencial do programa. No modelo, a área útil soma 9.561 m² e a área construída, 11.636 m², o que dá um coeficiente de aproveitamento de 0,59 sobre os 19.568 m² do terreno.'},
        {'t': 'p', 'x': 'A Biblioteca São Paulo e os parques biblioteca de Medellín, sobretudo o Fernando Botero e o León de Greiff, contribuíram para uma linguagem voltada à presença cívica, à integração com o território e à valorização do espaço coletivo.'},
        {'t': 'p', 'x': 'A biblioteca-parque responde a três escalas ao mesmo tempo: a metropolitana, ao propor uma rede de equipamentos distribuídos segundo critérios de equidade; a territorial, ao qualificar áreas periféricas com infraestrutura social e cultural; e a arquitetônica, ao criar espaços abertos, acessíveis, permeáveis e apropriáveis pela população.'},
        {'t': 'p', 'x': 'No Campo Limpo, a proposta se apresenta como possibilidade concreta de transformar um vazio urbano em lugar de encontro, conhecimento, permanência e pertencimento, reafirmando a arquitetura pública como instrumento de direito à cidade, cidadania cultural e emancipação urbana.', 'forte': 1},
        {'t': 'fonte', 'x': 'Do caderno: Conclusões (p. 118-120), resumidas para a tela. Base teórica: Villaça, Maricato, Borja, Klinenberg, Oldenburg, Jacobs, Chaui, Milton Santos e Paulo Freire (ver Créditos, Bibliografia).'},
    ],
}

# localização (quadro 06 da prancha 01) e parâmetros, na folha "Terreno"
LOCALIZACAO = {'t': 'fotos', 'itens': [
    {'img': 'loc_sp', 'leg': 'São Paulo: o Campo Limpo, na zona sul.', 'alt': 'Mapa do município de São Paulo com as linhas de metrô e um quadro destacando o distrito do Campo Limpo, na borda sudoeste.'},
    {'img': 'loc_orto', 'leg': 'O terreno (24.865 m²) no bairro, sobre ortofoto. Escala 1:5000.', 'alt': 'Ortofoto do bairro, densamente ocupado por casas, com o terreno em terracota no centro, alongado no sentido norte-sul.'}]}
PARAMETROS = {'t': 'tabela', 'cab': ['Parâmetro', 'No projeto'], 'linhas': [
    ['Zona', 'ZEIS-2'], ['Terreno do projeto', '19.568 m², num lote de 24.865 m²'], ['Área construída', '11.636 m² (NBR 12721), toda computável'],
    ['Coeficiente de aproveitamento', '0,59 (básico 1,0: dispensa a outorga onerosa)'], ['Taxa de ocupação', '0,24 (projeção de 4.698 m²)'], ['Solo permeável e vegetado', '9.893 m², 51% do terreno']]}

# sobreposição dos dois mapas da motivação
SOBREPOR = {'t': 'sobrepor', 'a': 'mapa_valor', 'b': 'mapa_cultura', 'ta': 'Valor da terra', 'tb': 'Cultura',
            'alt': 'Os mapas de valor da terra e de equipamentos culturais sobrepostos, com um controle para passar de um ao outro.',
            'x': 'Arraste para passar de um mapa ao outro: onde o valor da terra é alto, a oferta cultural também é; o Campo Limpo fica fora das duas manchas.'}

# percurso a pé (folha "Partido"): da via alta ao vale, pelos patamares
PERCURSO = {'t': 'percurso', 'tit': 'Da via alta ao vale, a pé', 'passos': [
    {'tit': 'Via alta, +30,00', 'x': 'A barra de acervo e leitura chega em nível à rua de cima: a entrada fica no hall do +30,00.', 'vista': vista([62, 139, 31], 250, 16, 34)},
    {'tit': 'Pátio-jardim e rampa', 'x': 'No centro da barra, o pátio-jardim (+22,00) traz luz e ar; a rampa contorna o pátio e liga o +22,00, o +26,00 e o +30,00.', 'vista': vista([80, 138, 25], 160, 22, 30), 'corte': CORTE_AA},
    {'tit': 'Terraços-jardim, +26,00', 'x': 'Ao lado das salas de educação, os terraços-jardim se abrem para a encosta; a rua norte chega aqui pela passarela.', 'vista': vista([100, 110, 27], 150, 28, 46)},
    {'tit': 'Praça coberta, +18,00', 'x': 'Sob a barra, a praça coberta recebe quem chega pela rua do vale, junto às galerias, às oficinas e ao foyer do auditório.', 'vista': vista([118, 138, 19], 120, 14, 36), 'corte': CORTE_AA},
    {'tit': 'Vale e arena, +14,00', 'x': 'No fim da descida ficam a arena com arquibancada ao ar livre e a bacia do jardim de chuva.', 'vista': vista([128, 165, 15], 120, 24, 70)}],
    'nota': 'A câmera passa pelos patamares na ordem de quem desce a pé; as vistas são aproximadas.'}

# sequência do modo apresentação (endereços do site)
APRESENTACAO = ['', 'projeto-motivacao', 'projeto-terreno', 'estudos-visao', 'estudos-leon', 'estudos-botero', 'estudos-bsp',
                'projeto-partido', 'planta-15', 'planta-18', 'planta-22', 'planta-26', 'planta-30', 'planta-34', 'corte-aa', 'corte-bb',
                'd1', 'd2', 'd3', 'd4', 'projeto-estrutura', 'projeto-conforto', 'explodida', 'projeto-areas', 'projeto-numeros',
                'projeto-imagens', 'projeto-conclusao']

# ---------------- bibliografia completa (caderno p. 121-124) ----------------
_LEG = 'https://legislacao.prefeitura.sp.gov.br/leis/'
BIBLIOGRAFIA = [
    ('Estudos de caso e bibliotecas', [
        'AFLALO/GASPERINI ARQUITETOS. Biblioteca de São Paulo. São Paulo: aflalo/gasperini arquitetos, [s.d.]. Disponível em: https://aflalogasperini.com.br/biblioteca-de-sao-paulo/. Acesso em: 10 jun. 2026.',
        'ARCHDAILY BRASIL. Biblioteca São Paulo / aflalo/gasperini arquitetos. ArchDaily Brasil, 2011. Disponível em: https://www.archdaily.com.br/br/01-38052/biblioteca-sao-paulo-aflalo-e-gasperini-arquitetos. Acesso em: 10 jun. 2026.',
        'ARCHDAILY BRASIL. Parque Biblioteca Fernando Botero / G Ateliers Architecture. ArchDaily Brasil, 2012. Disponível em: https://www.archdaily.com.br/br/01-78071/parque-biblioteca-fernando-botero-g-ateliers-architecture. Acesso em: 10 jun. 2026.',
        'ARCHDAILY COLOMBIA. Parque Biblioteca León de Greiff / Giancarlo Mazzanti. ArchDaily Colombia, 2008. Disponível em: https://www.archdaily.co/co/02-5937/parque-biblioteca-leon-de-greiff-giancarlo-mazzanti. Acesso em: 10 jun. 2026.',
        'ARCHITECTURAL RECORD. Fernando Botero Library Park. Architectural Record, 2012. Disponível em: https://www.architecturalrecord.com/articles/6475-fernando-botero-library-park. Acesso em: 18 jun. 2026.',
        'BIBLIOTECA PARQUE VILLA-LOBOS. A biblioteca. São Paulo: SP Leituras, [s.d.]. Disponível em: https://bvl.org.br/a-biblioteca. Acesso em: 18 jun. 2026.',
        'BIBLIOTECA PARQUE VILLA-LOBOS. Um pouco de história. São Paulo: SP Leituras, [s.d.]. Disponível em: https://bvl.org.br/um-pouco-de-historia/. Acesso em: 18 jun. 2026.',
        'MUSEUM OF MODERN ART. G Ateliers Architecture, Orlando Garcia, Adriana Salazar: Fernando Botero Park Library, San Cristóbal, Medellín, Colombia. New York: MoMA, [s.d.]. Disponível em: https://www.moma.org/collection/works/188304. Acesso em: 18 jun. 2026.',
        'SP LEITURAS. Biblioteca de São Paulo. São Paulo: SP Leituras, [s.d.]. Disponível em: https://bsp.org.br/. Acesso em: 18 jun. 2026.',
        'INTERNATIONAL FEDERATION OF LIBRARY ASSOCIATIONS AND INSTITUTIONS; UNITED NATIONS EDUCATIONAL, SCIENTIFIC AND CULTURAL ORGANIZATION. The IFLA-UNESCO Public Library Manifesto 2022. The Hague: IFLA, 2022. Disponível em: https://www.ifla.org/public-library-manifesto/. Acesso em: 18 jun. 2026.',
    ]),
    ('Cidade, cultura e território', [
        'BORJA, Jordi; MUXÍ, Zaida. El espacio público: ciudad y ciudadanía. Barcelona: Electa, 2003.',
        'CHAUÍ, Marilena. Cidadania cultural: o direito à cultura. São Paulo: Fundação Perseu Abramo, 2006.',
        'FREIRE, Paulo. A importância do ato de ler: em três artigos que se completam. São Paulo: Cortez, 1982.',
        'GEHL, Jan. Cidades para pessoas. São Paulo: Perspectiva, 2013.',
        'HARVEY, David. Cidades rebeldes: do direito à cidade à revolução urbana. São Paulo: Martins Fontes, 2014.',
        'JACOBS, Jane. Morte e vida de grandes cidades. São Paulo: WMF Martins Fontes, 2011.',
        'KLINENBERG, Eric. Palaces for the people: how social infrastructure can help fight inequality, polarization, and the decline of civic life. New York: Crown, 2018.',
        'LEFEBVRE, Henri. O direito à cidade. São Paulo: Centauro, 2001.',
        'LYNCH, Kevin. A imagem da cidade. São Paulo: WMF Martins Fontes, 2011.',
        'MARICATO, Ermínia. Brasil, cidades: alternativas para a crise urbana. Petrópolis: Vozes, 2001.',
        'OLDENBURG, Ray. The great good place. New York: Paragon House, 1989.',
        'ROLNIK, Raquel. A cidade e a lei: legislação, política urbana e territórios na cidade de São Paulo. São Paulo: Studio Nobel: Fapesp, 1997.',
        'SANTOS, Milton. A natureza do espaço: técnica e tempo, razão e emoção. 4. ed. São Paulo: Edusp, 2002.',
        'SANTOS, Milton. O espaço do cidadão. São Paulo: Nobel, 1987.',
        'UN-HABITAT. Public space site-specific assessment: guidelines to achieve quality public spaces at neighbourhood level. Nairobi: United Nations Human Settlements Programme, 2020.',
        'VILLAÇA, Flávio. Espaço intra-urbano no Brasil. São Paulo: Studio Nobel: Fapesp: Lincoln Institute, 2001.',
    ]),
    ('Legislação, planejamento e dados', [
        'BRASIL. Constituição da República Federativa do Brasil de 1988. Brasília, DF: Presidência da República, 1988. Disponível em: https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm. Acesso em: 10 jun. 2026.',
        'BRASIL. Lei nº 10.257, de 10 de julho de 2001 (Estatuto da Cidade). Disponível em: https://www.planalto.gov.br/ccivil_03/leis/leis_2001/l10257.htm. Acesso em: 10 jun. 2026.',
        'BRASIL. Lei nº 12.527, de 18 de novembro de 2011. Disponível em: https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2011/lei/l12527.htm. Acesso em: 10 jun. 2026.',
        'INSTITUTO BRASILEIRO DE GEOGRAFIA E ESTATÍSTICA. Censo demográfico 2022. Rio de Janeiro: IBGE, 2023. Disponível em: https://www.ibge.gov.br/estatisticas/sociais/populacao/22827-censo-2022.html. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Estado). Decreto nº 63.911, de 10 de dezembro de 2018 (Regulamento de Segurança Contra Incêndios). Disponível em: https://www.al.sp.gov.br/repositorio/legislacao/decreto/2018/decreto-63911-10.12.2018.html. Acesso em: 18 jun. 2026.',
        'SÃO PAULO (Estado). Secretaria da Cultura, Economia e Indústria Criativas. Dados abertos. São Paulo, [s.d.]. Disponível em: https://www.cultura.sp.gov.br/sec_cultura/Transpar%C3%AAncia/Dados_Abertos. Acesso em: 18 jun. 2026.',
        'SÃO PAULO (Município). Decreto nº 57.377, de 11 de outubro de 2016 (EHIS, EHMP e ZEIS). Disponível em: ' + _LEG + 'decreto-57377-de-11-de-outubro-de-2016. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). Decreto nº 57.776, de 7 de julho de 2017 (regulamenta o Código de Obras e Edificações). Disponível em: ' + _LEG + 'decreto-57776-de-07-de-julho-de-2017. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). Decreto nº 63.130, de 19 de janeiro de 2024 (HIS e HMP). Disponível em: ' + _LEG + 'decreto-63130-de-19-de-janeiro-de-2024. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). GeoSampa: base de dados geoespaciais do Município de São Paulo. São Paulo: Prefeitura do Município de São Paulo, [s.d.]. Disponível em: https://download.geosampa.prefeitura.sp.gov.br. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). GeoSampa: Mapa Digital da Cidade de São Paulo. São Paulo: Prefeitura do Município de São Paulo, [s.d.]. Disponível em: https://geosampa.prefeitura.sp.gov.br. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). Lei nº 16.050, de 31 de julho de 2014. Aprova a Política de Desenvolvimento Urbano e o Plano Diretor Estratégico do Município de São Paulo. Disponível em: ' + _LEG + 'lei-16050-de-31-de-julho-de-2014/consolidado. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). Lei nº 16.402, de 22 de março de 2016. Disciplina o parcelamento, o uso e a ocupação do solo no Município de São Paulo. Disponível em: ' + _LEG + 'lei-16402-de-22-de-marco-de-2016. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). Lei nº 16.642, de 9 de maio de 2017 (Código de Obras e Edificações). Disponível em: ' + _LEG + 'lei-16642-de-9-de-maio-de-2017. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). Lei nº 17.975, de 8 de julho de 2023 (revisão intermediária do Plano Diretor Estratégico). Disponível em: ' + _LEG + 'lei-17975-de-8-de-julho-de-2023. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). Lei nº 18.081, de 19 de janeiro de 2024 (revisão parcial da Lei de Parcelamento, Uso e Ocupação do Solo). Disponível em: ' + _LEG + 'lei-18081-de-19-de-janeiro-de-2024. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). Lei nº 18.157, de 17 de julho de 2024 (altera dispositivos da Lei nº 16.050/2014). Disponível em: ' + _LEG + 'lei-18157-de-17-de-julho-de-2024. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). Lei nº 18.177, de 25 de julho de 2024 (revisão parcial da Lei nº 16.402/2016, complementar à Lei nº 18.081/2024). Disponível em: ' + _LEG + 'lei-18177-de-25-de-julho-de-2024. Acesso em: 10 jun. 2026.',
        'SÃO PAULO (Município). Secretaria Municipal de Cultura e Economia Criativa. Relatórios: Bibliotecas de São Paulo. São Paulo, 2025. Disponível em: https://prefeitura.sp.gov.br/web/cultura/w/bibliotecas/informacao_publica/20771. Acesso em: 18 jun. 2026.',
    ]),
    ('Normas técnicas', [
        'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 6492: documentação técnica para projetos arquitetônicos e urbanísticos: requisitos. Rio de Janeiro: ABNT, 2021.',
        'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 9050: acessibilidade a edificações, mobiliário, espaços e equipamentos urbanos. Rio de Janeiro: ABNT, 2020.',
        'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 9077: saídas de emergência em edifícios. Rio de Janeiro: ABNT, 2001.',
        'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 10152: acústica: níveis de pressão sonora em ambientes internos a edificações. Rio de Janeiro: ABNT, 2017.',
        'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 15220: desempenho térmico de edificações. Rio de Janeiro: ABNT, 2005.',
        'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 16537: acessibilidade: sinalização tátil no piso: diretrizes para elaboração de projetos e instalação. Rio de Janeiro: ABNT, 2016.',
        'ASSOCIAÇÃO BRASILEIRA DE NORMAS TÉCNICAS. NBR 16636-2: elaboração e desenvolvimento de serviços técnicos especializados de projetos arquitetônicos e urbanísticos: parte 2: projeto arquitetônico. Rio de Janeiro: ABNT, 2017.',
    ]),
]


def folha_bibliografia():
    blocos = []
    for tit, itens in BIBLIOGRAFIA:
        blocos.append({'t': 'h', 'x': tit})
        blocos.append({'t': 'refs', 'itens': itens})
    blocos.append({'t': 'fonte', 'x': 'Do caderno: Referências (p. 121-124), agrupadas por assunto para a tela.'})
    return {'id': 'referencias', 'rot': 'Bibliografia', 'titulo': 'Bibliografia', 'sub': 'as referências do caderno, por assunto', 'vista': None, 'blocos': blocos}
