/* Biblioteca-Parque Campo Limpo: volume interativo.
   O volume vem da geometria do modelo do Revit (lajes, paredes, coberturas, estrutura, terreno) e cada ponto abre as
   pranchas do caderno. Coordenadas do modelo: x leste, y norte, z cota (m). Na cena: X leste, Y cota, Z sul. */
(function () {
  'use strict';
  var T = window.THREE, D = window.BPCL_DADOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var raiz = $('#app'), palco = $('#palco'), tela = $('#tela'), pinosEl = $('#pinos'), painel = $('#painel');
  // estreito: retrato de celular, a prancha sobe de baixo | baixo: celular deitado ou janela baixa, a coluna da esquerda encolhe
  var mq = { estreito: window.matchMedia('(max-width: 820px) and (max-aspect-ratio: 1/1)'), baixo: window.matchMedia('(max-height: 520px) and (min-aspect-ratio: 1001/1000)'),
    toque: window.matchMedia('(pointer: coarse)'), calmo: window.matchMedia('(prefers-reduced-motion: reduce)') };
  var rad = function (g) { return g * Math.PI / 180; };
  var lerp = function (a, b, k) { return a + (b - a) * k; };
  function M(p) { return new T.Vector3(p[0] - 100, p[2], 150 - p[1]); }

  var PONTOS = D.pontos, POR_ID = {};
  PONTOS.forEach(function (p, i) { p.i = i; POR_ID[p.id] = p; });
  // aba "O projeto": os textos do caderno. Abre no mesmo painel das pranchas, mas não é um ponto: não tem marca no volume
  // nem entra na contagem. O endereço é #projeto (primeiro texto) ou #projeto-terreno, #projeto-partido…
  var TXT = D.projeto || null, REF = D.estudos || null, CRD = D.creditos || null, TXTS = [TXT, REF, CRD].filter(Boolean);     // textos do projeto, referências e créditos
  TXTS.forEach(function (d) { d.i = -1; POR_ID[d.id] = d; });
  function achaTexto(id) {
    if (!id) return null;
    for (var q = 0; q < TXTS.length; q++) {
      var d = TXTS[q];
      if (id === d.id) return { p: d, k: 0 };
      if (id.indexOf(d.id + '-') === 0) { var s = id.slice(d.id.length + 1); for (var k = 0; k < d.folhas.length; k++) if (d.folhas[k].id === s) return { p: d, k: k }; }
    }
    return null;
  }
  function existe(id) { return !!POR_ID[id] || !!achaTexto(id); }
  function idAtivo() { var p = S.ativo; if (!p) return null; return p.tipo === 'texto' && S.folha ? p.id + '-' + p.folhas[S.folha].id : p.id; }

  var S = { ativo: null, folha: 0, estrUsuario: false, camadas: { arvores: true, entorno: true, pontos: true, mobiliario: false, luz: false, paisagismo: false }, corte: null, planoAtivo: false, sitioAtivo: false, pronto: false, sem3d: false, desloc: { x: 0, y: 0 } };
  var sujo = true, anims = [];

  /* ---------------- animações ---------------- */
  function suave(k) { return k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; }
  function anima(o) {
    cancela(o.chave);
    o.t0 = performance.now(); o.dur = mq.calmo.matches ? 0 : (o.dur || 600);
    anims.push(o); sujo = true; return o;
  }
  function cancela(chave) { anims = anims.filter(function (a) { return a.chave !== chave; }); }
  function tem(chave) { return anims.some(function (a) { return a.chave === chave; }); }
  function passoAnims(agora) {
    for (var i = anims.length - 1; i >= 0; i--) {
      var a = anims[i], k = a.dur ? Math.min(1, (agora - a.t0) / a.dur) : 1;
      a.passo(suave(k));
      if (k >= 1) { anims.splice(anims.indexOf(a), 1); if (a.fim) a.fim(); }
      sujo = true;
    }
  }

  /* ---------------- cores ---------------- */
  var COR = {
    terreno: 0xE4DED4, entorno_t: 0xE7E2D9, rua: 0xCCCBC7, entorno: 0xD9D4CB, paisagem: 0xF0EDE7, branco: 0xFBFAF8, cobertura: 0xF3F1EC, metal: 0xEFEDE8,
    vidro: 0xB7D0DD, arvores: 0xCFD8C4, aresta: 0x7F7B73, aresta_media: 0xA7A298, aresta_fraca: 0xCBC5BA, aresta_vidro: 0x86A6B8,
    curva: 0xD0C9BD, curva_mestra: 0xB9B1A3, concreto: 0x2F4F7F, aco: 0xBE503A, madeira: 0xD9962B, poche: 0x2A2C30, terra: 0xBDB2A1,
    azul: 0x2F4F7F, terracota: 0xBE503A, aresta_terracota: 0x8E3B2A, entorno_corte: 0xCFC9BF, guarda: 0xA3A19B, tela: 0xB9B6AF,
    tampa_mob: 0x8B8982, luz: 0xFFF1D8, halo: 0xFFBE78, grafite: 0x55585D
  };
  // cor: cor no volume | arestas | sombra [lança, recebe] | tampa: como a peça aparece cortada | estr: papel no modo estrutura
  // po: recuo de profundidade das faces; onde peças de grupos diferentes ficam rentes (o topo do pilar na laje), vence a de menor recuo, sem cintilar
  // sitio: terreno, entorno e paisagem só são cortados nos cortes verticais; nas plantas, só o edifício é cortado
  var CFG = {
    terreno:   { cor: 'terreno',   ar: 'aresta_fraca', sombra: [0, 1], tampa: 'terra',   sitio: 1, oclui: 1 },
    entorno_t: { cor: 'entorno_t', ar: null,           sombra: [0, 1], tampa: 'terra',   sitio: 1, camada: 'entorno' },
    rua:       { cor: 'rua',       ar: null,           sombra: [0, 1], tampa: 'terra',   sitio: 1, camada: 'entorno' },     // o asfalto das ruas do entorno, 15 cm acima do terreno, como no modelo
    entorno:   { cor: 'entorno',   ar: 'aresta_fraca', sombra: [1, 1], tampa: 'entorno', sitio: 1, camada: 'entorno' },
    paisagem:  { cor: 'paisagem',  ar: 'aresta_media', sombra: [1, 1], tampa: 'sitio',   sitio: 1, oclui: 1 },
    lajes:     { cor: 'branco',    ar: 'aresta',       sombra: [1, 1], tampa: 'solido', oclui: 1, estr: 'fantasma', po: 1.25 },
    paredes:   { cor: 'branco',    ar: 'aresta',       sombra: [1, 1], tampa: 'solido', oclui: 1, estr: 'oculto', po: 1.5 },
    escadas:   { cor: 'branco',    ar: 'aresta_media', sombra: [1, 1], tampa: 'solido', estr: 'oculto', po: 1.5 },
    cobertura: { cor: 'cobertura', ar: 'aresta_media', sombra: [1, 1], tampa: 'solido', oclui: 1, estr: 'fantasma' },
    metal:     { cor: 'metal',     ar: 'aresta_media', sombra: [1, 0], tampa: null,     estr: 'oculto' },
    terracota: { cor: 'terracota', ar: 'aresta_terracota', sombra: [1, 0], tampa: null,  estr: 'oculto' },      // aletas dos brises e portão basculante do palco
    guardas:   { cor: 'guarda',    ar: null,           sombra: [0, 0], tampa: null,     estr: 'oculto' },         // guarda-corpos do edifício: tubos e montantes, sem arestas
    guardas_s: { cor: 'guarda',    ar: null,           sombra: [0, 0], tampa: null,     sitio: 1 },               // guarda-corpos e corrimãos dos caminhos
    tela:      { cor: 'tela',      ar: null,           sombra: [0, 0], tampa: null,     estr: 'oculto', vidro: 1 },
    // camadas opcionais (chegam depois, em extras.js): cor por vértice; o plantio fica rente ao que já existe e ganha na profundidade
    mob:       { cor: 'branco',    ar: null,           sombra: [0, 1], tampa: 'mob',    camada: 'mobiliario', estr: 'oculto', cores: 1 },
    mob_s:     { cor: 'branco',    ar: null,           sombra: [0, 1], tampa: null,     camada: 'mobiliario', sitio: 1, cores: 1 },
    veg:       { cor: 'branco',    ar: null,           sombra: [0, 1], tampa: null,     camada: 'paisagismo', estr: 'oculto', cores: 1, sobre: 1 },
    veg_s:     { cor: 'branco',    ar: null,           sombra: [0, 1], tampa: null,     camada: 'paisagismo', sitio: 1, cores: 1, sobre: 1 },
    vidro:     { cor: 'vidro',     ar: 'aresta_vidro', sombra: [0, 0], tampa: null,     estr: 'oculto', vidro: 1 },
    estr_c:    { cor: 'branco',    ar: 'aresta',       sombra: [1, 1], tampa: 'solido', oclui: 1, estr: 'concreto', po: 2 },
    estr_a:    { cor: 'branco',    ar: 'aresta',       sombra: [1, 1], tampa: 'solido', estr: 'aco', po: 2.25 },
    estr_m:    { cor: 'branco',    ar: 'aresta',       sombra: [1, 1], tampa: 'solido', estr: 'madeira', po: 2.25 },
    arvores:   { cor: 'arvores',   ar: null,           sombra: [1, 0], tampa: null,     camada: 'arvores', estr: 'oculto' }
  };

  /* ---------------- cena ---------------- */
  var renderer, scene, camera, controls, sol, hemi, plano, planoS, planoLuz, grupos = {}, tampas = {}, espelho, linhasCorte = [], curvas = [], eixosObj, rtProf, matProf, bufProf;
  var criaGrupoCom = null, naoLit = [];      // naoLit: materiais sem luz (linhas e tampas), que escurecem com o anoitecer
  var CENTRO = M([100, 145, 25]), caixaEd = null;

  function iniciaCena() {
    renderer = new T.WebGLRenderer({ canvas: tela, antialias: true, alpha: true, stencil: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    renderer.localClippingEnabled = true;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;

    scene = new T.Scene();
    camera = new T.PerspectiveCamera(30, 1, 2, 3000);
    controls = new T.OrbitControls(camera, tela);
    controls.enableDamping = true; controls.dampingFactor = .09;
    controls.rotateSpeed = .55; controls.zoomSpeed = .9; controls.panSpeed = .8;
    controls.screenSpacePanning = true; controls.zoomToCursor = true;
    controls.maxPolarAngle = Math.PI / 2 - .02; controls.minDistance = 8; controls.maxDistance = 900;
    controls.addEventListener('change', function () { sujo = true; agendaOclusao(); });
    controls.addEventListener('start', function () { cancela('cam'); S.vistaUlt = null; $('#dica-uso').classList.add('some'); });      // quem lê mexeu no volume: a vista passa a ser dele

    hemi = new T.HemisphereLight(0xffffff, 0xe6e1d8, 1.5); scene.add(hemi);
    sol = new T.DirectionalLight(0xffffff, 2.6);      // sol do nordeste, como numa manhã de inverno em São Paulo
    sol.position.copy(CENTRO).add(new T.Vector3(.46, .80, -.60).normalize().multiplyScalar(420));
    sol.target.position.copy(CENTRO);
    sol.castShadow = true;
    var estreita = mq.estreito.matches || Math.min(window.screen.width, window.screen.height) < 700;
    sol.shadow.mapSize.set(estreita ? 2048 : 4096, estreita ? 2048 : 4096);
    var sc = sol.shadow.camera; sc.left = -185; sc.right = 185; sc.top = 190; sc.bottom = -190; sc.near = 60; sc.far = 900;
    sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.06; sol.shadow.radius = 2.2;
    scene.add(sol); scene.add(sol.target);

    plano = new T.Plane(new T.Vector3(0, -1, 0), 1e4);     // corta o edifício
    planoS = new T.Plane(new T.Vector3(0, -1, 0), 1e4);    // corta terreno, entorno e paisagem
    planoLuz = new T.Plane(new T.Vector3(0, -1, 0), 1e4);  // luminárias: só acompanham os cortes verticais
  }

  function matSolido(cor, extra, pl) {
    var o = { color: cor, flatShading: true, clippingPlanes: [pl || plano], clipShadows: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
    if (extra) for (var k in extra) o[k] = extra[k];
    return new T.MeshLambertMaterial(o);
  }
  function semLuz(m) { naoLit.push({ m: m, c: m.color.clone() }); return m; }
  function matLinha(cor, pl) { return semLuz(new T.LineBasicMaterial({ color: cor, clippingPlanes: [pl || plano] })); }
  function matEstencil(lado, op, pl) {
    return new T.MeshBasicMaterial({ side: lado, clippingPlanes: [pl], depthWrite: false, depthTest: false, colorWrite: false,
      stencilWrite: true, stencilFunc: T.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
  }

  function montaModelo(buf) {
    var dv = new DataView(buf), n = dv.getUint32(8, true);
    var man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, n))), base = 12 + n;
    var ORD = { terra: 10, entorno: 11, sitio: 12, solido: 13, mob: 14 };
    var est = function (pl) { return { tras: matEstencil(T.BackSide, T.IncrementWrapStencilOp, pl), frente: matEstencil(T.FrontSide, T.DecrementWrapStencilOp, pl) }; };
    var estE = est(plano), estS = est(planoS);
    var escuro = function (h, f) { var c = new T.Color(h); return c.multiplyScalar(f); };

    criaGrupoCom = function (g, buf, base) {
      var cfg = CFG[g.id]; if (!cfg || !g.nt) return;
      var geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(new Float32Array(buf, base + g.v, g.nv * 3), 3));
      geo.setIndex(new T.BufferAttribute(new Uint32Array(buf, base + g.t, g.nt * 3), 1));
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      if (cfg.cores && g.c !== undefined) {              // cor por vértice, de sRGB para o espaço linear em que o three trabalha
        var cb = new Uint8Array(buf, base + g.c, g.nv * 3), cf = new Float32Array(g.nv * 3);
        for (var ci = 0; ci < cf.length; ci++) { var u = cb[ci] / 255; cf[ci] = u <= .04045 ? u / 12.92 : Math.pow((u + .055) / 1.055, 2.4); }
        geo.setAttribute('color', new T.BufferAttribute(cf, 3));
      }
      if (g.id === 'paredes' || g.id === 'cobertura' || g.id === 'vidro') { if (!caixaEd) caixaEd = geo.boundingBox.clone(); else caixaEd.union(geo.boundingBox); }
      var G = { id: g.id, cfg: cfg, mats: {}, fx: g.fx }, pl = cfg.sitio ? planoS : plano;
      G.mats.volume = cfg.vidro
        ? matSolido(COR[cfg.cor], { transparent: true, opacity: .40, depthWrite: false, side: T.DoubleSide, polygonOffset: false })
        : matSolido(cfg.cores ? 0xffffff : COR[cfg.cor], g.id === 'entorno' ? { emissive: 0x9a948a, emissiveIntensity: .32 }
            : (cfg.cores ? (cfg.sobre ? { vertexColors: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : { vertexColors: true }) : null), pl);
      if (cfg.po) { G.mats.volume.polygonOffsetFactor = cfg.po; G.mats.volume.polygonOffsetUnits = cfg.po; }
      if (cfg.estr === 'concreto') G.mats.estr = matSolido(COR.concreto);
      if (cfg.estr === 'aco') G.mats.estr = matSolido(COR.aco);
      if (cfg.estr === 'madeira') G.mats.estr = matSolido(COR.madeira);
      if (cfg.estr === 'fantasma') G.mats.estr = matSolido(0xffffff, { transparent: true, opacity: .16, depthWrite: false, polygonOffset: false });
      if (g.pecas) {
        G.mats.volume = new T.MeshLambertMaterial({ color: COR[cfg.cor], flatShading: true });
        G.mesh = new T.Group(); G.pecas = [];
        g.pecas.forEach(function (pc) {
          var gp = new T.BufferGeometry();
          gp.setAttribute('position', geo.getAttribute('position')); gp.setIndex(geo.getIndex()); gp.setDrawRange(pc[0] * 3, pc[1] * 3);
          gp.boundingSphere = new T.Sphere(new T.Vector3(pc[2], pc[3], pc[4]), pc[5]);
          var m = new T.Mesh(gp, G.mats.volume); m.castShadow = true;
          G.mesh.add(m); G.pecas.push({ mesh: m, c: gp.boundingSphere.center, r: pc[5] });
        });
        scene.add(G.mesh); grupos[g.id] = G; return;
      }
      G.mesh = new T.Mesh(geo, G.mats.volume);
      G.mesh.castShadow = !!cfg.sombra[0]; G.mesh.receiveShadow = !!cfg.sombra[1];
      if (cfg.oclui) G.mesh.layers.enable(1);
      if (cfg.vidro) G.mesh.renderOrder = 20;
      scene.add(G.mesh);
      if (cfg.ar && g.ne) {
        var ge = new T.BufferGeometry();
        ge.setAttribute('position', geo.getAttribute('position'));
        // arestas no arquivo: [inteiras que ficam | pedaços das cortadas | originais que saíram ou foram cortadas]. No volume valem as
        // duas primeiras partes (sem as emendas entre componentes); no modo Estrutura, a primeira e a última (o contorno de cada peça)
        var ia = new Uint32Array(buf, base + g.e, (g.ne + (g.nc || 0)) * 2);
        ge.setIndex(new T.BufferAttribute(ia.slice(0, g.ne * 2), 1));
        ge.boundingSphere = geo.boundingSphere;
        if (g.nc) {
          var ie = new Uint32Array((g.na + g.nc) * 2); ie.set(ia.subarray(0, g.na * 2), 0); ie.set(ia.subarray(g.ne * 2), g.na * 2);
          G.geoLin = ge; G.geoLinE = new T.BufferGeometry();
          G.geoLinE.setAttribute('position', geo.getAttribute('position')); G.geoLinE.setIndex(new T.BufferAttribute(ie, 1)); G.geoLinE.boundingSphere = geo.boundingSphere;
        }
        G.lmats = { volume: matLinha(COR[cfg.ar], pl) };
        if (G.mats.estr && cfg.estr !== 'fantasma') G.lmats.estr = matLinha(escuro(COR[cfg.estr], .62));
        if (cfg.estr === 'fantasma') G.lmats.estr = matLinha(0xC9C4BA);
        G.linhas = new T.LineSegments(ge, G.lmats.volume);
        scene.add(G.linhas);
      }
      if (cfg.tampa) {
        G.estT = new T.Mesh(geo, (cfg.sitio ? estS : estE).tras); G.estF = new T.Mesh(geo, (cfg.sitio ? estS : estE).frente);
        G.estT.renderOrder = G.estF.renderOrder = ORD[cfg.tampa]; G.estT.visible = G.estF.visible = false;
        scene.add(G.estT); scene.add(G.estF);
      }
      grupos[g.id] = G;
    };
    man.grupos.forEach(function (g) { criaGrupoCom(g, buf, base); });

    // curvas de nível do terreno (a cada 1 m; mestras a cada 5 m)
    var cv = new Float32Array(buf, base + man.curvas.v, man.curvas.n * 6), ms = new Uint8Array(buf, base + man.curvas.mestra, man.curvas.n);
    [0, 1].forEach(function (qual) {
      var sel = []; for (var i = 0; i < man.curvas.n; i++) if (ms[i] === qual) sel.push(i);
      var arr = new Float32Array(sel.length * 6);
      sel.forEach(function (i, k) { arr.set(cv.subarray(i * 6, i * 6 + 6), k * 6); });
      var gc = new T.BufferGeometry(); gc.setAttribute('position', new T.BufferAttribute(arr, 3));
      var l = new T.LineSegments(gc, matLinha(qual ? COR.curva_mestra : COR.curva, planoS)); scene.add(l); curvas.push(l);
    });

    // tampas dos cortes: terra primeiro, depois o que é construído (poché)
    ['terra', 'entorno', 'sitio', 'solido', 'mob'].forEach(function (k) {
      var m = semLuz(new T.MeshBasicMaterial({ color: k === 'terra' ? COR.terra : (k === 'entorno' ? COR.entorno_corte : (k === 'mob' ? COR.tampa_mob : COR.poche)), side: T.DoubleSide, stencilWrite: true, stencilRef: 0,
        stencilFunc: T.NotEqualStencilFunc, stencilFail: T.ReplaceStencilOp, stencilZFail: T.ReplaceStencilOp, stencilZPass: T.ReplaceStencilOp }));
      var q = new T.Mesh(new T.PlaneGeometry(1500, 1500), m);
      q.renderOrder = ORD[k] + .5; q.visible = false; q.frustumCulled = false;
      q.onAfterRender = function (r) { r.clearStencil(); };
      scene.add(q); tampas[k] = q;
    });

    // plano d'água que marca um nível ao passar o cursor pela régua
    espelho = new T.Mesh(new T.PlaneGeometry(250, 310), new T.MeshBasicMaterial({ color: COR.azul, transparent: true, opacity: .16, depthWrite: false, side: T.DoubleSide }));
    espelho.rotation.x = -Math.PI / 2; espelho.position.set(0, 0, 10); espelho.visible = false; espelho.renderOrder = 30; scene.add(espelho);

    // linhas dos cortes e prumo da explodida, acima da cobertura
    PONTOS.forEach(function (p) {
      var pares = p.linha ? [p.linha] : (p.prumo ? [p.prumo] : []);
      pares.forEach(function (par) {
        var gl = new T.BufferGeometry().setFromPoints([M(par[0]), M(par[1])]);
        var l = new T.LineSegments(gl, new T.LineDashedMaterial({ color: p.tipo === 'corte' ? COR.terracota : COR.azul, dashSize: p.tipo === 'corte' ? 2.4 : .7, gapSize: p.tipo === 'corte' ? 1.1 : .7 }));
        l.computeLineDistances(); l.userData.ponto = p.id; scene.add(l); linhasCorte.push(l);
      });
    });

    // eixos da malha (1 a 9, A a J), como nas plantas: aparecem com as plantas e com a malha estrutural
    var pe = [];
    D.eixos.forEach(function (e) { pe.push(M([e[1], e[2], 0]), M([e[3], e[4], 0])); });
    eixosObj = new T.LineSegments(new T.BufferGeometry().setFromPoints(pe), new T.LineDashedMaterial({ color: 0x8E8A82, dashSize: 2.2, gapSize: .9, transparent: true, opacity: .85, depthTest: false }));
    eixosObj.computeLineDistances(); eixosObj.renderOrder = 40; eixosObj.visible = false; scene.add(eixosObj);

    // passada de profundidade para saber que pontos ficam atrás do volume
    matProf = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, clippingPlanes: [plano], side: T.DoubleSide });
    rtProf = new T.WebGLRenderTarget(4, 4);
  }

  /* ---------------- modos, camadas e corte ---------------- */
  function modoEstrutura() { return S.estrUsuario || (S.ativo && S.ativo.modo === 'estrutura'); }

  function visDe(id) {
    // com um ponto aberto, saem os prédios vizinhos; o chão do entorno fica
    var c = grupos[id].cfg, semEntorno = !!(S.ativo && !S.ativo.entorno);
    return (!c.camada || (S.camadas[c.camada] && !(semEntorno && id === 'entorno'))) && !(modoEstrutura() && c.estr === 'oculto');
  }
  function atualizaVis() {
    var est = modoEstrutura();
    for (var id in grupos) {
      var G = grupos[id], c = G.cfg;
      var vis = visDe(id);
      var usaEstr = est && G.mats.estr;
      G.mesh.visible = vis;
      if (G.pecas) continue;
      G.mesh.material = usaEstr ? G.mats.estr : G.mats.volume;
      G.mesh.castShadow = !!c.sombra[0] && !(est && c.estr === 'fantasma');
      G.mesh.renderOrder = c.vidro ? 20 : (est && c.estr === 'fantasma' ? 19 : 0);
      if (G.linhas) {
        G.linhas.visible = vis; G.linhas.material = (est && G.lmats.estr) ? G.lmats.estr : G.lmats.volume;
        if (G.geoLinE) G.linhas.geometry = est ? G.geoLinE : G.geoLin;
      }
      if (G.estT) { G.estT.visible = G.estF.visible = vis && (c.sitio ? S.sitioAtivo : S.planoAtivo) && !(est && c.estr === 'fantasma'); }
    }
    tampas.solido.visible = S.planoAtivo;
    tampas.terra.visible = tampas.sitio.visible = S.sitioAtivo; tampas.entorno.visible = S.sitioAtivo && grupos.entorno.mesh.visible;
    tampas.mob.visible = S.planoAtivo && S.camadas.mobiliario && !!grupos.mob && !est;
    podaArvores();
    linhasCorte.forEach(function (l) { l.visible = S.camadas.pontos && !S.planoAtivo; });
    var ze = S.ativo && S.ativo.eixos ? S.ativo.eixos + .06 : 0;
    eixosObj.visible = !!ze; eixosObj.position.y = ze;
    poeBolhas(ze);
    raiz.classList.toggle('estrutura', !!est);
    if ($('#legenda-estr').hidden === est) { $('#legenda-estr').hidden = !est; montaRegua(); marcaAtivo(); }
    Z.sujas = true;
    $('#ch-estrutura').setAttribute('aria-pressed', est ? 'true' : 'false');
    sincLuz(); atualizaLegenda();
    if (XP.e > 0) aplicaExplodida();
    renderer.shadowMap.needsUpdate = true; sujo = true; agendaOclusao();
  }

  function defPlano(c) {
    if (c.eixo === 'z') return { n: new T.Vector3(0, -1, 0), d: c.valor, fora: 62 };          // fica o que está abaixo da cota
    if (c.eixo === 'y') return { n: new T.Vector3(0, 0, -1), d: 150 - c.valor, fora: 200 };   // fica o lado norte
    return { n: new T.Vector3(-1, 0, 0), d: c.valor - 100, fora: 130 };                       // fica o lado oeste
  }
  var _v = new T.Vector3(), _z = new T.Vector3(0, 0, 1);
  function podaArvores() {
    var G = grupos.arvores; if (!G) return;
    for (var i = 0; i < G.pecas.length; i++) { var t = G.pecas[i]; t.mesh.visible = !(S.planoAtivo && plano.distanceToPoint(t.c) < t.r); }
  }
  function poeTampas() {
    podaArvores(); sincLuz();
    ['terra', 'entorno', 'sitio', 'solido', 'mob'].forEach(function (k) {
      var pl = (k === 'solido' || k === 'mob') ? plano : planoS;
      _v.copy(pl.normal).multiplyScalar(-pl.distanceToPoint(CENTRO)).add(CENTRO);
      tampas[k].position.copy(_v); tampas[k].quaternion.setFromUnitVectors(_z, pl.normal);
    });
  }
  function poeCorte(c, dur) {
    if (S.sem3d) return;
    var antes = S.corte;
    S.corte = c || null;
    if (!c) {
      if (!S.planoAtivo) return;
      var d0 = plano.constant, fora = defPlano(antes).fora, sit = S.sitioAtivo;
      anima({ chave: 'corte', dur: dur || 650, passo: function (k) { plano.constant = lerp(d0, fora, k); if (sit) planoS.constant = plano.constant; poeTampas(); renderer.shadowMap.needsUpdate = true; },
        fim: function () { S.planoAtivo = S.sitioAtivo = false; plano.constant = planoS.constant = 1e4; atualizaVis(); } });
      return;
    }
    var def = defPlano(c), de, comSitio = c.eixo !== 'z';       // nas plantas, só o edifício é cortado
    if (S.planoAtivo && antes && antes.eixo === c.eixo) de = plano.constant;
    else { plano.normal.copy(def.n); de = def.fora; }
    S.planoAtivo = true; S.sitioAtivo = comSitio;
    plano.constant = de;
    if (comSitio) { planoS.normal.copy(def.n); planoS.constant = de; } else planoS.constant = 1e4;
    poeTampas(); atualizaVis();
    anima({ chave: 'corte', dur: dur || 900, passo: function (k) { plano.constant = lerp(de, def.d, k); if (comSitio) planoS.constant = plano.constant; poeTampas(); renderer.shadowMap.needsUpdate = true; },
      fim: function () { agendaOclusao(); } });
  }


  /* ---------------- camadas opcionais: mobiliário e plantio (extras.js) ---------------- */
  var EX = { estado: 'nada', fila: [] };
  function montaExtras(buf) {
    var dv = new DataView(buf), n = dv.getUint32(8, true);
    var man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, n))), base = 12 + n;
    man.grupos.forEach(function (g) { criaGrupoCom(g, buf, base); });
  }
  function comExtras(feito) {
    if (EX.estado === 'pronto') { feito(true); return; }
    EX.fila.push(feito);
    if (EX.estado === 'carregando') return;
    EX.estado = 'carregando';
    var acaba = function (ok) { EX.estado = ok ? 'pronto' : 'nada'; EX.fila.splice(0).forEach(function (f) { f(ok); }); };
    var abre = function () {
      descomprime(bytesB64(window.BPCL_EXTRAS)).then(function (buf) { window.BPCL_EXTRAS = null; montaExtras(buf); acaba(true); })
        .catch(function (e) { if (window.console) console.error(e); acaba(false); });
    };
    if (window.BPCL_EXTRAS) { abre(); return; }
    // extras.js ainda está chegando: espera o aviso dele (ou desiste em 60 s)
    var t = setTimeout(function () { if (EX.estado === 'carregando' && !window.BPCL_EXTRAS) acaba(false); }, 60000);
    window.addEventListener('bpcl-extras', function () { clearTimeout(t); if (EX.estado === 'carregando') abre(); }, { once: true });
  }

  /* ---------------- axonometria explodida: o edifício em faixas por nível (explodida.js) ---------------- */
  // Ao abrir o ponto da explodida, o volume inteiro some como um fantasma, o terreno e o entorno descem e saem do quadro e as
  // faixas (laje, paredes cortadas a 1,20 m do piso, mobiliário) se afastam 14 m uma da outra, de cima para baixo, como nas duas
  // páginas da explodida do caderno. Ao sair do ponto, tudo volta. XP.e vai de 0 (inteiro) a 1 (explodido).
  var XP = { estado: 'nada', fila: [], e: 0, alvo: 0, t: 0, raiz: null, faixas: [], nf: 0, arv: null, rots: [], extras: [], mob: false, AFAST: 14, DUR: 2700 };
  var PREDIO = ['lajes', 'paredes', 'escadas', 'cobertura', 'metal', 'terracota', 'guardas', 'tela', 'vidro', 'estr_c', 'estr_a', 'estr_m', 'mob', 'veg'];
  var SITIO_XP = ['terreno', 'entorno_t', 'rua', 'entorno', 'paisagem', 'guardas_s', 'mob_s', 'veg_s'];
  function suaveXP(x) { x = Math.max(0, Math.min(1, x)); return x * x * x * (x * (x * 6 - 15) + 10); }
  function montaExplodida(buf) {
    var dv = new DataView(buf), n = dv.getUint32(8, true);
    var man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, n))), base = 12 + n;
    XP.nf = man.niveis.length; XP.arv = man.arv;
    XP.raiz = new T.Group(); XP.raiz.visible = false; scene.add(XP.raiz);
    for (var k = 0; k < XP.nf; k++) { var gk = new T.Group(); XP.raiz.add(gk); XP.faixas.push({ g: gk, z: man.niveis[k].z, y: 0 }); }
    XP.fantasma = matSolido(0xffffff, { transparent: true, opacity: .5, depthWrite: false, polygonOffset: false, clippingPlanes: [] });
    man.grupos.forEach(function (g) {
      var cfg = CFG[g.id], tampa = g.id === 'tampa'; if (!cfg && !tampa) return;
      var pos = new T.BufferAttribute(new Float32Array(buf, base + g.v, g.nv * 3), 3);
      var mat = tampa ? semLuz(new T.MeshBasicMaterial({ color: COR.poche }))
        : (cfg.vidro ? matSolido(COR[cfg.cor], { transparent: true, opacity: .40, depthWrite: false, side: T.DoubleSide, polygonOffset: false, clippingPlanes: [] })
          : matSolido(COR[cfg.cor], { clippingPlanes: [], polygonOffsetFactor: 2, polygonOffsetUnits: 2 }));
      var ml = (!tampa && cfg.ar && g.ne) ? semLuz(new T.LineBasicMaterial({ color: COR[cfg.ar] })) : null;
      g.fx.forEach(function (f, k) {
        if (f[1]) {
          var ge = new T.BufferGeometry(); ge.setAttribute('position', pos);
          ge.setIndex(new T.BufferAttribute(new Uint32Array(buf, base + g.t + f[0] * 12, f[1] * 3), 1));
          var m = new T.Mesh(ge, mat); m.frustumCulled = false; if (!tampa && cfg.vidro) m.renderOrder = 20;
          XP.faixas[k].g.add(m);
        }
        if (ml && f[3]) {
          var gl = new T.BufferGeometry(); gl.setAttribute('position', pos);
          gl.setIndex(new T.BufferAttribute(new Uint32Array(buf, base + g.e + f[2] * 8, f[3] * 2), 1));
          var l = new T.LineSegments(gl, ml); l.frustumCulled = false; XP.faixas[k].g.add(l);
        }
      });
    });
    // rótulos dos níveis, ao lado de cada faixa: abrem a planta do nível
    D.regua.slice().reverse().forEach(function (r, k) {
      var el = document.createElement(r.id ? 'button' : 'span'); el.className = 'rot-niv'; el.hidden = true;
      el.innerHTML = '<b>' + r.rot + '</b><i>' + r.nome + '</i>';
      if (r.id) { el.type = 'button'; el.title = 'Abrir a planta ' + r.rot; el.addEventListener('click', function () { abrir(r.id); }); }
      pinosEl.appendChild(el); XP.rots.push({ el: el, pos: M([100, 140, r.cota + .3]), k: k });
    });
  }
  function montaMobXP() {
    // o mobiliário e os canteiros do edifício entram nas faixas, com a mesma geometria das camadas (ordenada por nível)
    if (XP.mob || !XP.raiz) return;
    ['mob', 'veg'].forEach(function (id) {
      var G = grupos[id]; if (!G || !G.fx) return;
      var geo = G.mesh.geometry, ia = geo.getIndex().array;
      var mat = new T.MeshLambertMaterial({ color: 0xffffff, flatShading: true, vertexColors: true, polygonOffset: true, polygonOffsetFactor: id === 'veg' ? -1 : 1, polygonOffsetUnits: id === 'veg' ? -1 : 1 });
      G.fx.forEach(function (f, k) {
        if (!f[1]) return;
        var ge = new T.BufferGeometry(); ge.setAttribute('position', geo.getAttribute('position')); ge.setAttribute('color', geo.getAttribute('color'));
        ge.setIndex(new T.BufferAttribute(ia.subarray(f[0] * 3, (f[0] + f[1]) * 3), 1));
        var m = new T.Mesh(ge, mat); m.frustumCulled = false; m.userData.camada = G.cfg.camada; XP.faixas[k].g.add(m); XP.extras.push(m);
      });
    });
    XP.mob = true;
  }
  function comExplodida(feito) {
    if (XP.estado === 'pronto') { feito(true); return; }
    XP.fila.push(feito);
    if (XP.estado === 'carregando') return;
    XP.estado = 'carregando';
    var acaba = function (ok) { XP.estado = ok ? 'pronto' : 'nada'; XP.fila.splice(0).forEach(function (f) { f(ok); }); };
    var abre = function () {
      descomprime(bytesB64(window.BPCL_EXPL)).then(function (buf) { window.BPCL_EXPL = null; montaExplodida(buf); acaba(true); })
        .catch(function (e) { if (window.console) console.error(e); acaba(false); });
    };
    if (window.BPCL_EXPL) { abre(); return; }
    var t = setTimeout(function () { if (XP.estado === 'carregando' && !window.BPCL_EXPL) acaba(false); }, 60000);
    window.addEventListener('bpcl-expl', function () { clearTimeout(t); if (XP.estado === 'carregando') abre(); }, { once: true });
  }
  function poeExplodida(sim) {
    if (S.sem3d) return;
    XP.alvo = sim ? 1 : 0; XP.t = 0; sujo = true;
    if (!sim) return;
    comExplodida(function (ok) {
      if (!ok) return;
      comExtras(function () { montaMobXP(); if (XP.e > 0) aplicaExplodida(); sujo = true; });      // o mobiliário entra quando chega
      XP.t = 0; sujo = true;
    });
  }
  function passoExplodida(agora) {
    if (XP.estado !== 'pronto' || XP.e === XP.alvo) return;
    var dt = XP.t ? Math.min(220, agora - XP.t) : 16; XP.t = agora;      // segue o relógio, mesmo com poucos quadros por segundo
    var passo = mq.calmo.matches ? 1 : dt / XP.DUR;
    XP.e = XP.alvo > XP.e ? Math.min(1, XP.e + passo) : Math.max(0, XP.e - passo * 1.2);
    aplicaExplodida();
    if (XP.e === 0) { curvas.forEach(function (l) { l.visible = true; }); atualizaVis(); }
    if (XP.e === XP.alvo) XP.t = 0;
    sujo = true;
  }
  function aplicaExplodida() {
    if (!XP.raiz) return;
    var e = XP.e, on = e > 0, a = 1 - Math.min(1, e / .14), s = suaveXP(e / .62), dy = -170 * s, fora = on && s >= 1;
    XP.raiz.visible = on; raiz.classList.toggle('explodida', on);
    // o volume inteiro vira fantasma e some
    XP.fantasma.opacity = .5 * a;
    if (on) PREDIO.forEach(function (id) {
      var G = grupos[id]; if (!G) return;
      var fant = a > .01 && id !== 'mob' && id !== 'veg' && visDe(id);
      G.mesh.visible = fant; if (fant) { G.mesh.material = XP.fantasma; G.mesh.castShadow = false; G.mesh.renderOrder = 19; }
      if (G.linhas) G.linhas.visible = false;
      if (G.estT) G.estT.visible = G.estF.visible = false;
    });
    // terreno, entorno e paisagem descem e saem do quadro
    SITIO_XP.forEach(function (id) {
      var G = grupos[id]; if (!G) return;
      G.mesh.position.y = dy; if (G.linhas) G.linhas.position.y = dy;
      if (on) { var v = visDe(id) && !fora; G.mesh.visible = v; if (G.linhas) G.linhas.visible = v; if (G.estT) G.estT.visible = G.estF.visible = false; }
    });
    curvas.forEach(function (l) { l.position.y = dy; if (on) l.visible = !fora; });
    // as faixas se afastam, de cima para baixo
    for (var k = 0; k < XP.nf; k++) {
      var y = XP.AFAST * k * suaveXP((e - (.12 + (XP.nf - 1 - k) * .035)) / .6);
      XP.faixas[k].y = y; XP.faixas[k].g.position.y = y;
    }
    // árvores: as do edifício sobem com o seu nível; as do terreno saem com ele
    var A = grupos.arvores;
    if (A && XP.arv) for (var i = 0; i < A.pecas.length; i++) {
      var f = XP.arv[i], m = A.pecas[i].mesh;
      m.position.y = f >= 0 ? XP.faixas[f].y : dy; if (on) m.visible = f >= 0 || !fora;
    }
    XP.extras.forEach(function (m) { m.visible = m.userData.camada === 'mobiliario' || S.camadas.paisagismo; });
    if (on) { linhasCorte.forEach(function (l) { l.visible = false; }); tampas.solido.visible = tampas.mob.visible = tampas.terra.visible = tampas.sitio.visible = tampas.entorno.visible = false; }
    sincLuz();
  }
  function projetaNiveis() {
    // rótulo de cada nível numa coluna à esquerda, na altura da sua faixa (a régua de cotas dá lugar a ela); aparece quando as faixas já se afastaram.
    // A coluna começa abaixo do menu: o rótulo que cairia sobre ele desce, e os seguintes mantêm 25 px de distância
    if (!XP.rots.length) return;
    var vis = XP.e > .55, H = palco.clientHeight, op = Math.min(1, (XP.e - .55) / .3), x = estreita() || mq.baixo.matches ? 12 : 28, ult = -1e9;
    var yMin = Math.max(48, (Z.cab || 0) + 20), yMax = (estreita() ? H - Math.round(H * .62) : H) - 16;
    for (var i = XP.rots.length - 1; i >= 0; i--) {            // de cima para baixo na tela
      var r = XP.rots[i]; if (!vis) { r.el.hidden = true; continue; }
      _v.copy(r.pos); _v.y += XP.faixas[r.k].y; _v.project(camera);
      var yp = (-_v.y * .5 + .5) * H, y = Math.max(yp, yMin, ult + 25), ok = _v.z < 1 && yp > yMin - 110 && y < yMax;
      r.el.hidden = !ok; if (ok) { ult = y; r.el.style.transform = 'translate(' + x + 'px,' + y.toFixed(1) + 'px) translate(0,-50%)'; r.el.style.opacity = op.toFixed(2); }
    }
  }

  /* ---------------- iluminação: as luminárias do modelo e o volume ao anoitecer ---------------- */
  var LZ = null, NOITE = 0;
  function texRadial(paradas) {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    paradas.forEach(function (q) { g.addColorStop(q[0], 'rgba(255,255,255,' + q[1] + ')'); });
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    var t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  function geoCaixas(L) {            // L: [cx, cy, cz, sx, sy, sz] na cena
    var n = L.length, pos = new Float32Array(n * 24), idx = new Uint32Array(n * 36);
    var F = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 1, 5, 6, 1, 6, 2, 2, 6, 7, 2, 7, 3, 3, 7, 4, 3, 4, 0];
    var SX = [-1, 1, 1, -1, -1, 1, 1, -1], SY = [-1, -1, -1, -1, 1, 1, 1, 1], SZ = [-1, -1, 1, 1, -1, -1, 1, 1];
    for (var i = 0; i < n; i++) {
      var c = L[i], o = i * 24;
      for (var k = 0; k < 8; k++) { pos[o + k * 3] = c[0] + SX[k] * c[3] / 2; pos[o + k * 3 + 1] = c[1] + SY[k] * c[4] / 2; pos[o + k * 3 + 2] = c[2] + SZ[k] * c[5] / 2; }
      for (var f = 0; f < 36; f++) idx[i * 36 + f] = i * 8 + F[f];
    }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(new T.BufferAttribute(idx, 1)); return g;
  }
  function geoPocas(L) {             // L: [cx, cy, cz, sx, sz]: quadros deitados, com a mancha de luz
    var n = L.length, pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), idx = new Uint32Array(n * 6);
    var SX = [-1, 1, 1, -1], SZ = [-1, -1, 1, 1], UV = [0, 0, 1, 0, 1, 1, 0, 1];
    for (var i = 0; i < n; i++) {
      var c = L[i];
      for (var k = 0; k < 4; k++) { pos[i * 12 + k * 3] = c[0] + SX[k] * c[3] / 2; pos[i * 12 + k * 3 + 1] = c[1]; pos[i * 12 + k * 3 + 2] = c[2] + SZ[k] * c[4] / 2; }
      uv.set(UV, i * 8); idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3], i * 6);
    }
    var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(idx, 1)); return g;
  }
  function geoPontos(arr) { var g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(arr), 3)); return g; }
  function montaLuz() {
    if (LZ || S.sem3d) return;
    var L = D.camadas.luz, niv = {}, ordem = [];
    var texH = texRadial([[0, 1], [.2, .55], [.5, .12], [1, 0]]), texP = texRadial([[0, 1], [.4, .5], [.75, .14], [1, 0]]);
    LZ = { niveis: [], halos: [], pocas: [], corpos: [] };
    var mCorpo = function (pl) { var m = new T.MeshBasicMaterial({ color: COR.luz, side: T.DoubleSide, clippingPlanes: [pl], transparent: true, opacity: 0 }); LZ.corpos.push(m); return m; };
    var mHalo = function (pl, tam) { var m = new T.PointsMaterial({ map: texH, color: COR.halo, size: tam, sizeAttenuation: true, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, clippingPlanes: [pl] }); LZ.halos.push(m); return m; };
    var mPoca = function (pl) { var m = new T.MeshBasicMaterial({ map: texP, color: COR.halo, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, clippingPlanes: [pl],
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); LZ.pocas.push(m); return m; };
    L.int.forEach(function (p) {
      var k = p[1], g = niv[k];
      if (!g) { g = niv[k] = { z: parseFloat(k.replace('+', '').replace(',', '.')), cx: [], hl: [], pc: [] }; ordem.push(k); }
      var X = p[2] - 100, Y = p[4] + .035, Zc = 150 - p[3], comp = p[5], ns = p[6] === 'NS', linear = p[0] === 'L24' || p[0] === 'L12' || p[0] === 'PONTE';
      if (linear) {
        g.cx.push(ns ? [X, Y, Zc, .07, .07, comp] : [X, Y, Zc, comp, .07, .07]);
        var nh = Math.max(1, Math.round(comp / 1.2));                       // um halo a cada 1,20 m de luminária
        for (var h = 0; h < nh; h++) { var t = ((h + .5) / nh - .5) * comp; g.hl.push(ns ? X : X + t, Y - .06, ns ? Zc + t : Zc); }
        g.pc.push(ns ? [X, g.z + .05, Zc, 2.8, comp + 2.6] : [X, g.z + .05, Zc, comp + 2.6, 2.8]);
      } else {
        g.cx.push([X, Y + .005, Zc, comp, .08, comp]); g.hl.push(X, Y - .06, Zc);
        var r = p[0] === 'A40' ? 7 : 3; g.pc.push([X, g.z + .05, Zc, r, r]);
      }
    });
    ordem.forEach(function (k) {
      var g = niv[k], gr = new T.Group();
      gr.add(new T.Mesh(geoCaixas(g.cx), mCorpo(planoLuz)));
      var pts = new T.Points(geoPontos(g.hl), mHalo(planoLuz, 1.05)); pts.renderOrder = 26; gr.add(pts);
      var pc = new T.Mesh(geoPocas(g.pc), mPoca(planoLuz)); pc.renderOrder = 25; gr.add(pc);
      gr.visible = false; scene.add(gr); LZ.niveis.push({ z: g.z, grupo: gr });
    });
    // externas: postes de 4,40 m e colunas de 1,20 m, em aço grafite, com o facho para baixo
    var hastes = [], cab = [], hl = [], pcs = [];
    L.ext.forEach(function (p) {
      var X = p[2] - 100, Zc = 150 - p[3], z0 = p[4], z1 = p[5], poste = p[0] === 'POSTE';
      hastes.push([X, (z0 + z1) / 2, Zc, poste ? .12 : .14, z1 - z0, poste ? .12 : .14]);
      if (poste) { cab.push([X, z1 - .04, Zc, .62, .1, .26]); hl.push(X, z1 - .2, Zc); pcs.push([X, z0 + .1, Zc, 11, 11]); }
      else { cab.push([X, z1 - .16, Zc, .17, .3, .17]); hl.push(X, z1 - .12, Zc); pcs.push([X, z0 + .1, Zc, 4.6, 4.6]); }
    });
    var ge = new T.Group();
    LZ.matHaste = new T.MeshLambertMaterial({ color: COR.grafite, flatShading: true, clippingPlanes: [planoS], transparent: true, opacity: 0 });
    ge.add(new T.Mesh(geoCaixas(hastes), LZ.matHaste));
    ge.add(new T.Mesh(geoCaixas(cab), mCorpo(planoS)));
    var pe = new T.Points(geoPontos(hl), mHalo(planoS, 3.4)); pe.renderOrder = 26; ge.add(pe);
    var pp = new T.Mesh(geoPocas(pcs), mPoca(planoS)); pp.renderOrder = 25; ge.add(pp);
    ge.visible = false; scene.add(ge); LZ.ext = ge;
  }
  function sincLuz() {
    // nas plantas, as luminárias do nível aberto ficam inteiras acima do corte e as dos níveis de cima somem;
    // nos cortes verticais, acompanham o plano de corte
    if (!LZ) return;
    var on = (S.camadas.luz || NOITE > .01) && !(XP.e > 0), planta = S.planoAtivo && Math.abs(plano.normal.y) > .5;
    if (S.planoAtivo && !planta) { planoLuz.normal.copy(plano.normal); planoLuz.constant = plano.constant; }
    else { planoLuz.normal.set(0, -1, 0); planoLuz.constant = 1e4; }
    for (var i = 0; i < LZ.niveis.length; i++) LZ.niveis[i].grupo.visible = on && !modoEstrutura() && (!planta || LZ.niveis[i].z + 1 < plano.constant);
    LZ.ext.visible = on;
  }
  var _dia = { cH: new T.Color(0xffffff), gH: new T.Color(0xe6e1d8), cS: new T.Color(0xffffff) };
  var _noi = { cH: new T.Color(0x93a7d6), gH: new T.Color(0x2b303b), cS: new T.Color(0xb7c9ff), vid: new T.Color(0xffbe73) };
  function aplicaNoite(k) {          // 0: dia | 1: anoitecer, com as luminárias acesas
    NOITE = k;
    hemi.intensity = lerp(1.5, .7, k); hemi.color.copy(_dia.cH).lerp(_noi.cH, k); hemi.groundColor.copy(_dia.gH).lerp(_noi.gH, k);
    sol.intensity = lerp(2.6, .5, k); sol.color.copy(_dia.cS).lerp(_noi.cS, k);
    if (S.sol) { var ps = posSol(SOL.dia, SOL.hora); sol.intensity *= ps.alt > 0 ? Math.min(1, .35 + ps.alt / rad(25)) : 0; }      // no estudo solar, a hora escolhida manda
    sol.shadow.intensity = lerp(1, 0, k);       // ao anoitecer a sombra do sol some: sem sol, copas e volumes não projetam manchas no piso
    var v = grupos.vidro; if (v) { v.mats.volume.emissive.copy(_noi.vid); v.mats.volume.emissiveIntensity = .95 * k; v.mats.volume.opacity = lerp(.40, .72, k); }
    if (grupos.entorno) grupos.entorno.mats.volume.emissiveIntensity = lerp(.32, .05, k);
    var f = lerp(1, .36, k); for (var i = 0; i < naoLit.length; i++) naoLit[i].m.color.copy(naoLit[i].c).multiplyScalar(f);
    if (LZ) {
      LZ.corpos.forEach(function (m) { m.opacity = Math.min(1, k * 1.6); });
      LZ.halos.forEach(function (m) { m.opacity = .8 * k; });
      LZ.pocas.forEach(function (m) { m.opacity = .6 * k; });
      LZ.matHaste.opacity = Math.min(1, k * 1.6);
    }
    sincLuz(); renderer.shadowMap.needsUpdate = true; sujo = true;
  }
  function poeNoite(sim) {
    if (S.sem3d) return;
    montaLuz();
    raiz.classList.toggle('noite', !!sim);
    var k0 = NOITE, k1 = sim ? 1 : 0;
    anima({ chave: 'noite', dur: mq.calmo.matches ? 1 : 900, passo: function (k) { aplicaNoite(lerp(k0, k1, k)); } });
  }

  /* ---------------- paisagismo: código da espécie em cada árvore e grupo de plantio em cada mancha ---------------- */
  var rot = [];
  function criaRotulos() {
    if (rot.length) return;
    var C = D.camadas, esp = {}, grp = {};
    C.especies.forEach(function (e) { esp[e[0]] = e; }); C.grupos.forEach(function (g) { grp[g[0]] = g; });
    C.setores.forEach(function (q) {
      var el = document.createElement('span'); el.className = 'rot rot-set'; el.textContent = q[0]; el.hidden = true; el.setAttribute('aria-hidden', 'true');
      el.style.setProperty('--c', grp[q[0]][2]); pinosEl.appendChild(el);
      rot.push({ el: el, pos: M([q[1][0], q[1][1], q[1][2] + .5]), tipo: 'set', sitio: !!q[2], pri: 0, on: false });
    });
    C.arvores.forEach(function (a) {
      var el = document.createElement('span'); el.className = 'rot rot-arv'; el.textContent = a[0]; el.hidden = true; el.setAttribute('aria-hidden', 'true');
      pinosEl.appendChild(el);
      rot.push({ el: el, pos: M([a[1][0], a[1][1], a[1][2] + .6]), tipo: 'arv', pc: a[2], pri: 1, on: false });
    });
  }
  var _postos = [];
  function projetaRotulos() {
    if (!rot.length) return;
    var liga = S.camadas.paisagismo && !modoEstrutura(), W = palco.clientWidth, H = palco.clientHeight, A = grupos.arvores, i, r, cand = [];
    for (i = 0; i < rot.length; i++) {
      r = rot[i]; var v = liga;
      if (v && r.tipo === 'arv') v = S.camadas.arvores && !!A && A.mesh.visible && !!A.pecas[r.pc] && A.pecas[r.pc].mesh.visible;
      if (v && r.tipo === 'set') v = r.sitio ? !(S.sitioAtivo && planoS.distanceToPoint(r.pos) < 0) : !(S.planoAtivo && plano.distanceToPoint(r.pos) < 0);
      if (v) {
        _p.copy(r.pos).project(camera);
        if (!(_p.z > -1 && _p.z < 1) || Math.abs(_p.x) > 1.02 || Math.abs(_p.y) > 1.02) v = false;
        else {
          r.sx = (_p.x * .5 + .5) * W; r.sy = (-_p.y * .5 + .5) * H; r.sz = _p.z;
          if (r.sx < 16 || r.sx > W - 16 || r.sy < 10 || r.sy > H - 10 || sobZona(r.sx, r.sy) || r.atras) v = false;
        }
      }
      r.cand = v; if (v) cand.push(r);
    }
    // grupos de plantio primeiro; depois as árvores, da mais próxima para a mais distante. O rótulo que cairia sobre outro fica de fora
    cand.sort(function (a, b) { return a.pri - b.pri || a.sz - b.sz; });
    _postos.length = 0;
    for (i = 0; i < cand.length; i++) {
      r = cand[i]; var livre = true;
      for (var j = 0; j < _postos.length; j++) if (Math.abs(r.sx - _postos[j][0]) < 29 && Math.abs(r.sy - _postos[j][1]) < 15) { livre = false; break; }
      r.cand = livre; if (livre) _postos.push([r.sx, r.sy]);
    }
    for (i = 0; i < rot.length; i++) {
      r = rot[i];
      if (r.cand !== r.on) { r.on = r.cand; r.el.hidden = !r.on; }
      if (r.on) { r.el.style.setProperty('--x', r.sx.toFixed(1) + 'px'); r.el.style.setProperty('--y', r.sy.toFixed(1) + 'px'); }
    }
  }

  /* ---------------- legenda das camadas ligadas ---------------- */
  function montaLegenda() {
    var C = D.camadas, h = '';
    h += '<section id="leg-mob" hidden><h3>Mobiliário, por uso</h3><ul>' + C.usos.map(function (u) { return '<li><i style="background:' + u[2] + '"></i><span>' + u[1] + '</span></li>'; }).join('') +
      '</ul><p class="nota">Volumes básicos, no layout preliminar do modelo.</p></section>';
    h += '<section id="leg-luz" hidden><h3>Iluminação</h3><ul class="leg-luz">' + C.luzes.map(function (l) { return '<li><i class="l-' + l[3] + '"></i><span>' + l[1] + '</span><b>' + l[2] + '</b></li>'; }).join('') +
      '</ul><p class="nota">Pré-dimensionamento, sem cálculo luminotécnico. O +15,00 ainda não tem luminárias no modelo.</p></section>';
    h += '<section id="leg-pais" hidden><h3>Quadro de árvores</h3><ul class="leg-arv">' + C.especies.map(function (e) { return '<li><b>' + e[0] + '</b><span>' + e[1] + ' <em>' + e[2] + '</em></span><b class="q">' + e[3] + '</b></li>'; }).join('') +
      '</ul><h3>Grupos de plantio</h3><ul class="leg-grp">' + C.grupos.map(function (g) { return '<li><i style="background:' + g[2] + '"></i><b>' + g[0] + '</b><span>' + g[1] + '</span></li>'; }).join('') + '</ul></section>';
    $('#leg-corpo').innerHTML = h;
    $('#leg-cab').addEventListener('click', function () { S.legPref = !$('#legenda').classList.contains('fechada'); ajustaLegenda(); sujaZonas(); });
    ajustaLegenda();
  }
  function ajustaLegenda() {
    // fechada quando há prancha aberta ou a tela é pequena; a escolha de quem lê vale até abrir ou fechar uma prancha
    var fech = S.legPref !== undefined ? S.legPref : (!!S.ativo || estreita() || mq.baixo.matches);
    $('#legenda').classList.toggle('fechada', fech); $('#leg-cab').setAttribute('aria-expanded', fech ? 'false' : 'true');
  }
  function atualizaLegenda() {
    var est = modoEstrutura(), xp = XP.alvo === 1, m = xp || (S.camadas.mobiliario && !est), l = S.camadas.luz && !xp, p = S.camadas.paisagismo && !est && !xp, cx = $('#legenda');      // na explodida o mobiliário está sempre à vista
    if (!$('#leg-mob')) return;
    $('#leg-mob').hidden = !m; $('#leg-luz').hidden = !l; $('#leg-pais').hidden = !p;
    var some = !(m || l || p); if (cx.hidden !== some) { cx.hidden = some; Z.sujas = true; }
    ajustaLegenda();
  }

  /* ---------------- câmera ---------------- */
  function estreita() { return mq.estreito.matches; }
  function areaLivre(aberto) {
    var W = palco.clientWidth, H = palco.clientHeight;
    if (S.capa && !aberto && !estreita()) {      // na abertura, o volume fica à direita do texto (também no celular deitado)
      var xc = mq.baixo.matches ? .54 : .47; return { x0: W * xc, y0: 0, w: W * (1 - xc), h: H, W: W, H: H };
    }
    if (estreita()) {
      if (aberto) return { x0: 0, y0: 0, w: W, h: H - Math.round(H * .62), W: W, H: H };
      // fechado: o volume fica na faixa entre o carimbo e as camadas, um pouco acima do meio, e a régua de cotas desce para o canto de baixo
      var topo = Z.topo || 110, faixa = H - topo - (Z.pe || 110);
      return { x0: 0, y0: topo, w: W, h: Math.max(180, faixa * .8), W: W, H: H };
    }
    var pl = aberto ? painel.offsetWidth : 0, esq = aberto ? Math.min(128, W * .1) : Math.min(170, W * .14);
    if (mq.baixo.matches) {
      // tela baixa: fechado, o volume fica entre a régua e a borda direita, acima das camadas; aberto, fica com toda a faixa à esquerda da prancha
      if (aberto) return { x0: 8, y0: 0, w: Math.max(160, W - pl - 16), h: H, W: W, H: H };
      esq = (Z.regua || 96) + 14;
      // o cabeçalho ocupa o alto à esquerda: em tela estreita o volume chega para a direita, para os pontos do alto não nascerem atrás dele
      var hl = Math.max(140, H - (Z.pe || 96));
      esq = Math.max(esq, Math.min(2 * ((Z.cabD || 0) + 22 + .47 * hl) + 8 - W, W * .39));
      return { x0: esq, y0: 0, w: Math.max(160, W - esq - 8), h: hl, W: W, H: H };
    }
    return { x0: esq, y0: 0, w: Math.max(160, W - pl - esq), h: H, W: W, H: H };
  }
  function deslocPara(aberto) {
    var a = areaLivre(aberto);
    return { x: -((a.x0 + a.w / 2) - a.W / 2), y: -((a.y0 + a.h / 2) - a.H / 2) };
  }
  function aplicaDesloc() {
    var W = palco.clientWidth, H = palco.clientHeight;
    if (Math.abs(S.desloc.x) < .5 && Math.abs(S.desloc.y) < .5) camera.clearViewOffset();
    else camera.setViewOffset(W, H, S.desloc.x, S.desloc.y, W, H);
    camera.updateProjectionMatrix();
  }
  function posVista(v, aberto) {
    var a = areaLivre(aberto), t = Math.tan(rad(camera.fov / 2));
    var ang = Math.atan(Math.min(t * (a.h / a.H), t * (a.w / a.H)));
    var fr = estreita() && aberto ? .86 : 1;      // no celular, com a prancha aberta, o volume chega um pouco mais perto
    var d = v.raio * fr / Math.sin(ang), az = rad(v.az), el = rad(v.el), alvo = M(v.alvo);
    if (v.caixa) {
      // vista de cima de um retângulo (o quadro da planta): a câmera se afasta até ele caber na área livre, com uma margem
      // No computador, a margem dos lados afasta a planta da régua de cotas; na altura, ela cabe entre o menu (em cima) e as camadas (embaixo).
      var peq = estreita() || mq.baixo.matches, mg = peq ? 10 : 34, y0 = Math.max(a.y0, Z.cab || 0) + (peq ? 6 : 10), y1 = Math.min(a.y0 + a.h, a.H - (peq ? 0 : Z.pe || 0)) - 6;
      var x0 = a.x0 + mg, x1 = a.x0 + a.w - mg, hud = $('#hud');
      if (!peq && raiz.classList.contains('com-hud') && !hud.hidden) {
        // num roteiro (apresentação), a régua, o menu e as camadas saem de cena: o quadro usa a largura toda e para acima da legenda do roteiro
        var pr = palco.getBoundingClientRect();
        x0 = 20; y0 = raiz.classList.contains('apresentando') ? 14 : y0; y1 = Math.round(hud.getBoundingClientRect().top - pr.top) - 12;
      }
      var lw = Math.max(60, x1 - x0), lh = Math.max(60, y1 - y0), mpp;
      d = Math.max(v.caixa[0] / (t * lw / a.H), v.caixa[1] / (t * lh / a.H)); mpp = 2 * d * t / a.H;      // metros por pixel, no plano do nível
      alvo.z -= ((y0 + y1) / 2 - (a.y0 + a.h / 2)) * mpp;      // o meio do quadro vai para o meio desse espaço: o alvo sobe (norte) o que o quadro precisa descer na tela
      alvo.x -= ((x0 + x1) / 2 - (a.x0 + a.w / 2)) * mpp;      // e vai para leste o que o quadro precisa andar para a esquerda
    }
    var dir = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
    if ((estreita() || mq.baixo.matches) && !aberto && caixaEd) return enquadra(alvo, dir, d, a, t, v.folga || 1);
    return { alvo: alvo, pos: alvo.clone().add(dir.multiplyScalar(d)) };
  }
  function enquadra(alvo, dir, d, a, t, folga) {
    // no celular, as vistas gerais se ajustam para o edifício caber na faixa livre, qualquer que seja a proporção da tela:
    // projeta os oito cantos da caixa do edifício, acerta a distância e leva o alvo ao centro da projeção
    var f = dir.clone().negate(), r = new T.Vector3().crossVectors(f, new T.Vector3(0, 1, 0)).normalize(), u = new T.Vector3().crossVectors(r, f);
    var c = caixaEd, cs = [], q = new T.Vector3(), pos = new T.Vector3(), i, it;
    for (i = 0; i < 8; i++) cs.push(new T.Vector3(i & 1 ? c.max.x : c.min.x, i & 2 ? c.max.y : c.min.y, i & 4 ? c.max.z : c.min.z));
    var aw = Math.max(40, a.w / 2 - 16) * 2 * t / a.H, ah = Math.max(40, a.h / 2 - 10) * 2 * t / a.H;
    alvo = alvo.clone();
    for (it = 0; it < 6; it++) {
      pos.copy(alvo).addScaledVector(dir, d);
      var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (i = 0; i < 8; i++) {
        q.copy(cs[i]).sub(pos); var z = Math.max(1, q.dot(f)), x = q.dot(r) / z, y = q.dot(u) / z;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      alvo.addScaledVector(r, (x0 + x1) / 2 * d).addScaledVector(u, (y0 + y1) / 2 * d);
      d *= Math.max((x1 - x0) / (2 * aw), (y1 - y0) / (2 * ah));
    }
    return { alvo: alvo, pos: alvo.clone().addScaledVector(dir, d * folga) };
  }
  function voar(v, aberto, dur) {
    if (S.sem3d) return;
    S.vistaUlt = { v: v, aberto: !!aberto };      // a vista posta por último, para refazer o enquadramento se a janela mudar de tamanho
    var fim = posVista(v, aberto), a0 = controls.target.clone();
    var s0 = new T.Spherical().setFromVector3(camera.position.clone().sub(a0));
    var s1 = new T.Spherical().setFromVector3(fim.pos.clone().sub(fim.alvo));
    var dth = s1.theta - s0.theta; dth = ((dth + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    var d0 = { x: S.desloc.x, y: S.desloc.y }, d1 = deslocPara(aberto), tmp = new T.Spherical(), alvo = new T.Vector3();
    controls.enableDamping = false; controls.update(); controls.enableDamping = true;
    anima({ chave: 'cam', dur: dur === undefined ? 1100 : dur, passo: function (k) {
      alvo.copy(a0).lerp(fim.alvo, k);
      tmp.set(lerp(s0.radius, s1.radius, k), lerp(s0.phi, s1.phi, k), s0.theta + dth * k);
      camera.position.setFromSpherical(tmp).add(alvo); controls.target.copy(alvo); camera.lookAt(alvo);
      S.desloc.x = lerp(d0.x, d1.x, k); S.desloc.y = lerp(d0.y, d1.y, k); aplicaDesloc();
    }, fim: function () { controls.update(); agendaOclusao(); } });
  }
  function soDesloc(aberto) {
    var d0 = { x: S.desloc.x, y: S.desloc.y }, d1 = deslocPara(aberto);
    anima({ chave: 'desloc', dur: 500, passo: function (k) { S.desloc.x = lerp(d0.x, d1.x, k); S.desloc.y = lerp(d0.y, d1.y, k); aplicaDesloc(); } });
  }

  /* ---------------- pontos sobre o volume ---------------- */
  var pinos = [], bolhas = [], _p = new T.Vector3();
  var Z = { topo: 0, pe: 0, regua: 0, cab: 0, cabD: 0, lista: [], sujas: true, t: 0 };
  function sujaZonas() { Z.sujas = true; sujo = true; clearTimeout(Z.t); Z.t = setTimeout(function () { Z.sujas = true; sujo = true; }, 760); }
  function medeZonas() {
    Z.sujas = false; Z.lista = [];
    var pr = palco.getBoundingClientRect(), pe = $('#pe'), car = $('.carimbo'), rg = $('#regua'), larg = 0;
    raiz.style.setProperty('--pe-h', pe.offsetHeight + 'px');
    rg.querySelectorAll('li').forEach(function (li) { larg = Math.max(larg, li.offsetWidth); });      // a régua fica com a largura do que mostra
    if (larg) rg.style.width = (larg + 2) + 'px';
    [car, $('#regua'), pe, $('#legenda')].forEach(function (el) {
      var cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .5) return;
      var r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      Z.lista.push([r.left - pr.left - 10, r.top - pr.top - 10, r.right - pr.left + 10, r.bottom - pr.top + 10]);
    });
    if ($('#indice').hidden && !raiz.classList.contains('aberto')) Z.topo = Math.round(car.getBoundingClientRect().bottom - pr.top) + 4;
    Z.pe = Math.round(pr.bottom - pe.getBoundingClientRect().top) + 6;
    Z.cabD = Math.round(car.getBoundingClientRect().right - pr.left);
    Z.cab = +getComputedStyle(car).opacity < .5 ? 0 : Math.round($('#menu').getBoundingClientRect().bottom - pr.top);      // pé do menu: os rótulos da explodida começam abaixo dele
    Z.regua = Math.round($('#regua').getBoundingClientRect().right - pr.left);
  }
  function sobZona(x, y) {
    for (var i = 0; i < Z.lista.length; i++) { var r = Z.lista[i]; if (x > r[0] && x < r[2] && y > r[1] && y < r[3]) return true; }
    return false;
  }
  var ICO_AX = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2l6 3-6 3-6-3zM2 8l6 3 6-3M2 11l6 3 6-3"/></svg>';
  function criaPinos() {
    PONTOS.forEach(function (p) {
      p.ancoras.forEach(function (a) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'pino'; b.dataset.tipo = p.tipo; b.dataset.id = p.id;
        var rot = p.tipo === 'explodida' ? ICO_AX : (p.tipo === 'planta' ? '<span>' + p.rot + '</span>' : p.rot);
        var dica = p.tipo === 'planta' ? 'Planta ' + p.rot + ' · ' + p.nome : (p.tipo === 'corte' ? p.nome : p.rot + ' · ' + p.nome);
        if (p.tipo === 'explodida') dica = p.nome;
        b.innerHTML = '<span class="marca">' + rot + '</span><span class="dica">' + dica + '</span>';
        b.setAttribute('aria-label', dica);
        b.addEventListener('click', function () { abrir(p.id); });
        pinosEl.appendChild(b);
        pinos.push({ p: p, el: b, pos: M(a), atras: false });
      });
    });
  }
  function criaBolhas() {
    D.eixos.forEach(function (e) {
      var num = /^[0-9]/.test(e[0]), el = document.createElement('span');
      el.className = 'eixo'; el.textContent = e[0]; el.hidden = true; el.setAttribute('aria-hidden', 'true');
      pinosEl.appendChild(el);
      // fora das plantas (malha estrutural): números ao sul e letras a leste, para não ficarem sob a régua de cotas.
      // Nas plantas, vistas de cima, as bolhas vão para a borda do quadro, como na prancha (ver poeBolhas)
      var p0 = num ? M([e[1], Math.min(e[2], e[4]) - 3.2, 0]) : M([Math.max(e[1], e[3]) + 3.2, e[2], 0]);
      bolhas.push({ el: el, pos: p0.clone(), pos0: p0, num: num, linha: num ? e[1] : e[2], linha2: /'/.test(e[0]) });
    });
  }
  function poeBolhas(ze) {
    var q = S.ativo && S.ativo.quadro, r = 2.7;
    bolhas.forEach(function (b) {
      var fora = !ze;
      if (ze && q) {
        // na planta: a bolha fica dentro do quadro, na borda (números embaixo, letras à esquerda e as linhas D' e E' à direita, como na prancha);
        // o eixo que passa fora do quadro fica sem bolha
        if (b.num) { fora = b.linha < q[0] + 2 * r || b.linha > q[2] - 2 * r; b.pos.copy(M([b.linha, q[1] + r, 0])); }
        else { fora = b.linha < q[1] + 2 * r || b.linha > q[3] - 2 * r; b.pos.copy(M([b.linha2 ? q[2] - r : q[0] + r, b.linha, 0])); }
      } else b.pos.copy(b.pos0);
      b.pos.y = ze; b.el.hidden = fora;
    });
  }
  function projetaPinos() {
    var W = palco.clientWidth, H = palco.clientHeight;
    if (Z.sujas) medeZonas();
    var postas = [];      // bolhas de eixo já postas neste quadro: a que cairia sobre outra fica de fora
    for (var j = 0; j < bolhas.length; j++) {
      var b = bolhas[j]; if (b.el.hidden) continue;
      _p.copy(b.pos).project(camera);
      var bx = (_p.x * .5 + .5) * W, by = (-_p.y * .5 + .5) * H, mostra = _p.z > -1 && _p.z < 1 && !sobZona(bx, by);
      for (var m = 0; mostra && m < postas.length; m++) if (Math.abs(bx - postas[m][0]) < 18 && Math.abs(by - postas[m][1]) < 18) mostra = false;
      if (mostra) postas.push([bx, by]);
      b.el.style.setProperty('--x', bx.toFixed(1) + 'px'); b.el.style.setProperty('--y', by.toFixed(1) + 'px');
      b.el.style.visibility = mostra ? 'visible' : 'hidden';
    }
    for (var i = 0; i < pinos.length; i++) {
      var q = pinos[i]; _p.copy(q.pos).project(camera);
      var fora = !(_p.z > -1 && _p.z < 1) || Math.abs(_p.x) > 1.1 || Math.abs(_p.y) > 1.1;
      if (!fora && S.planoAtivo && q.p !== S.ativo && plano.distanceToPoint(q.pos) < -0.3) fora = true;
      if (fora !== q.fora) { q.fora = fora; q.el.classList.toggle('fora', fora); }
      if (fora) continue;
      q.sx = (_p.x * .5 + .5) * W; q.sy = (-_p.y * .5 + .5) * H; q.sz = _p.z;
      var sob = sobZona(q.sx, q.sy - (q.p.tipo === 'planta' && (!S.ativo || q.p === S.ativo) ? 18 : 0));
      if (sob !== q.sob) { q.sob = sob; q.el.classList.toggle('sob', sob); }
    }
    afasta();
  }
  function afasta() {
    // pontos que caem um sobre o outro na tela se afastam até 13 px, para continuarem legíveis e tocáveis; a âncora no volume não muda
    var L = [], i, j, k, q, est = estreita();
    for (i = 0; i < pinos.length; i++) {
      q = pinos[i]; q.dx = 0; q.dy = 0;
      if (q.fora) continue;
      var at = q.p === S.ativo, pl = q.p.tipo === 'planta', cheio = !S.ativo || at;
      if (!q.sob && (S.camadas.pontos || at) && !(est && !S.ativo && pl)) {
        q.hw = cheio ? (pl ? 36 : 15) : 7; q.hh = cheio ? (pl ? 12 : 14) : 7; q.oy = pl && cheio ? -20 : 0; q.fixo = at;
        L.push(q);
      }
    }
    for (k = 0; k < 4; k++) for (i = 0; i < L.length; i++) for (j = i + 1; j < L.length; j++) {
      var a = L[i], b = L[j];
      var ux = (b.sx + b.dx) - (a.sx + a.dx), uy = (b.sy + b.oy + b.dy) - (a.sy + a.oy + a.dy);
      var ox = a.hw + b.hw + 2 - Math.abs(ux), oy = a.hh + b.hh + 2 - Math.abs(uy);
      if (ox <= 0 || oy <= 0) continue;
      var wa = a.fixo ? 0 : (b.fixo ? 1 : .5), wb = b.fixo ? 0 : (a.fixo ? 1 : .5);
      if (ox < oy) { var sx = ux < 0 ? -1 : 1; a.dx -= sx * ox * wa; b.dx += sx * ox * wb; }
      else { var sy = uy < 0 ? -1 : 1; a.dy -= sy * oy * wa; b.dy += sy * oy * wb; }
    }
    for (i = 0; i < pinos.length; i++) {
      q = pinos[i]; if (q.fora) continue;
      var n = Math.sqrt(q.dx * q.dx + q.dy * q.dy); if (n > 13) { q.dx *= 13 / n; q.dy *= 13 / n; }
      q.el.style.setProperty('--x', (q.sx + q.dx).toFixed(1) + 'px'); q.el.style.setProperty('--y', (q.sy + q.dy).toFixed(1) + 'px');
    }
  }
  var tOcl = 0;
  function agendaOclusao() { clearTimeout(tOcl); tOcl = setTimeout(oclusao, 140); }
  function oclusao() {
    if (!S.pronto || S.sem3d || tem('cam') || tem('corte')) { if (S.pronto && !S.sem3d) agendaOclusao(); return; }
    var W = palco.clientWidth, H = palco.clientHeight; if (!W || !H) return;
    var w = 360, h = Math.max(8, Math.round(w * H / W));
    if (rtProf.width !== w || rtProf.height !== h) { rtProf.setSize(w, h); bufProf = new Uint8Array(w * h * 4); }
    var est = modoEstrutura(), escondidos = [];
    if (est) for (var id in grupos) { var G = grupos[id]; if (G.cfg.estr === 'fantasma' && G.mesh.visible) { G.mesh.visible = false; escondidos.push(G.mesh); } }
    scene.overrideMaterial = matProf; camera.layers.set(1);
    renderer.setRenderTarget(rtProf); renderer.setClearColor(0xffffff, 1); renderer.clear();
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(rtProf, 0, 0, w, h, bufProf);
    renderer.setRenderTarget(null); renderer.setClearColor(0x000000, 0);
    scene.overrideMaterial = null; camera.layers.set(0);
    escondidos.forEach(function (m) { m.visible = true; });
    var n = camera.near, f = camera.far;
    var dist = function (z01) { var zn = z01 * 2 - 1; return (2 * n * f) / ((f + n) - zn * (f - n)); };
    for (var i = 0; i < pinos.length; i++) {
      var q = pinos[i]; if (q.fora) continue;
      var px = Math.round(q.sx / W * (w - 1)), py = Math.round((1 - q.sy / H) * (h - 1)), longe = 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var x = Math.min(w - 1, Math.max(0, px + dx)), y = Math.min(h - 1, Math.max(0, py + dy)), o = (y * w + x) * 4;
        var z = (bufProf[o] + bufProf[o + 1] / 256 + bufProf[o + 2] / 65536) / 256;
        if (bufProf[o] === 255 && bufProf[o + 1] === 255) z = 1;
        if (z > longe) longe = z;
      }
      var dp = dist(q.sz * .5 + .5), db = dist(longe), atras = db < dp - Math.max(.9, dp * .012);
      if (atras !== q.atras) { q.atras = atras; q.el.classList.toggle('atras', atras); }
    }
    if (S.camadas.paisagismo) for (var ri = 0; ri < rot.length; ri++) {
      var rr = rot[ri]; if (rr.sx === undefined) continue;
      _p.copy(rr.pos).project(camera);
      if (!(_p.z > -1 && _p.z < 1) || Math.abs(_p.x) > 1 || Math.abs(_p.y) > 1) { rr.atras = false; continue; }
      var rx = Math.min(w - 1, Math.max(0, Math.round((_p.x * .5 + .5) * (w - 1)))), ry = Math.min(h - 1, Math.max(0, Math.round((_p.y * .5 + .5) * (h - 1)))), ro = (ry * w + rx) * 4;
      var rz = (bufProf[ro] === 255 && bufProf[ro + 1] === 255) ? 1 : (bufProf[ro] + bufProf[ro + 1] / 256 + bufProf[ro + 2] / 65536) / 256;
      var rdp = dist(_p.z * .5 + .5);
      rr.atras = dist(rz) < rdp - Math.max(1.6, rdp * .02);
    }
    sujo = true;
  }

  /* ---------------- desenho ---------------- */
  function desenha() {
    renderer.render(scene, camera);
    projetaPinos(); projetaRotulos(); projetaNiveis();
    var az = Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
    $('#agulha').style.transform = 'rotate(' + (az * 180 / Math.PI).toFixed(1) + 'deg)';
  }
  function laco(t) {
    requestAnimationFrame(laco);
    if (S.sem3d) return;
    passoAnims(t); passoExplodida(t);
    if (!tem('cam')) controls.update();
    if (sujo) { sujo = false; desenha(); }
  }
  function redimensiona() {
    var W = palco.clientWidth, H = palco.clientHeight; if (!W || !H) return;
    montaRegua(); medeZonas();
    if (S.sem3d) return;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    var d = deslocPara(!!S.ativo); S.desloc.x = d.x; S.desloc.y = d.y; aplicaDesloc();
    if (S.ativo) ajustaVisor(true);
    sujo = true; agendaOclusao();
    // de novo depois das transições do painel (tela girando, por exemplo), que mudam a área livre no meio do caminho
    clearTimeout(tRed); tRed = setTimeout(function () {
      if (S.sem3d) return;
      medeZonas();
      if (!tem('cam') && !tem('desloc')) { var d2 = deslocPara(!!S.ativo); S.desloc.x = d2.x; S.desloc.y = d2.y; aplicaDesloc(); }
      // Se a janela mudou de tamanho (tela cheia, celular girado) e ninguém mexeu no volume desde a última vista, ela é enquadrada de novo:
      // a planta, por exemplo, volta a caber inteira entre a régua e a prancha
      var tam = palco.clientWidth + 'x' + palco.clientHeight;
      if (S.pronto && S.vistaUlt && S.tamVista && S.tamVista !== tam && !tem('cam') && !S.capa && S.vistaUlt.aberto === !!S.ativo) voar(S.vistaUlt.v, S.vistaUlt.aberto, mq.calmo.matches ? 0 : 420);      // na abertura o volume gira sozinho: fica como está
      S.tamVista = tam;
      sujo = true; agendaOclusao();
    }, 460);
  }
  var tRed = 0;

  /* ---------------- régua de cotas e índice ---------------- */
  function montaRegua() {
    var el = $('#regua'), H = palco.clientHeight, k = Math.max(6.6, Math.min(10.4, (H - 400) / 26));
    // a régua nunca desce sobre as camadas: a escala se ajusta ao espaço entre o alto e a primeira linha de botões
    var peTopo = $('#pe').getBoundingClientRect().top - palco.getBoundingClientRect().top;
    if (estreita()) k = Math.max(4.6, Math.min(7.4, (H - 440) / 26));
    else if (mq.baixo.matches) k = Math.max(4.2, Math.min(6.6, (peTopo - 138) / 24));
    else { var fr = H <= 640 ? .34 : .42; k = Math.max(5.2, Math.min(k, ((peTopo - 14 - H / 2) / (1 - fr) - 36) / 24)); }
    var topo = D.regua[0].cota, base = D.regua[D.regua.length - 1].cota;
    var h = '<p class="r-tit">cotas</p><ol style="height:' + Math.round((topo - base) * k) + 'px">';
    D.regua.forEach(function (r) {
      var y = Math.round((topo - r.cota) * k);
      if (r.id) h += '<li style="top:' + y + 'px"><button type="button" class="cota" data-id="' + r.id + '" aria-label="Planta ' + r.rot + ', ' + r.nome + '"' + (S.ativo && S.ativo.id === r.id ? ' aria-current="true"' : '') + '><b>' + r.rot + '</b><i>' + r.nome + '</i></button></li>';
      else h += '<li class="ref" style="top:' + y + 'px"><span class="cota"><b>' + r.rot + '</b><i>' + r.nome + '</i></span></li>';
    });
    el.innerHTML = h + '</ol>';
    Z.sujas = true;
    el.querySelectorAll('button').forEach(function (b) {
      var p = POR_ID[b.dataset.id];
      b.addEventListener('click', function () { abrir(p.id); });
      var entra = function () { if (S.sem3d || !espelho || S.planoAtivo) return; espelho.position.y = p.corte.valor; espelho.visible = true; sujo = true; };
      var sai = function () { if (!espelho) return; espelho.visible = false; sujo = true; };
      b.addEventListener('pointerenter', entra); b.addEventListener('focus', entra);
      b.addEventListener('pointerleave', sai); b.addEventListener('blur', sai);
    });
  }
  function montaIndice() {
    var nomes = { planta: 'Plantas', corte: 'Cortes', detalhe: 'Detalhes', estrutura: 'Estrutura', explodida: 'Conjunto' }, h = '', ult = '';
    [TXT, REF].forEach(function (d) {
      if (!d) return;
      h += '<h3>' + d.rot + '</h3>';
      d.folhas.forEach(function (f, k) { h += '<button type="button" data-id="' + d.id + (k ? '-' + f.id : '') + '" data-tipo="texto"><b>' + (k + 1) + '</b><span>' + f.titulo + '</span></button>'; });
    });
    PONTOS.forEach(function (p) {
      if (p.tipo !== ult) { h += '<h3>' + nomes[p.tipo] + '</h3>'; ult = p.tipo; }
      h += '<button type="button" data-id="' + p.id + '" data-tipo="' + p.tipo + '"><b>' + (p.tipo === 'explodida' ? 'AX' : p.rot) + '</b><span>' + (p.tipo === 'planta' ? p.nome : p.nome) + '</span></button>';
    });
    var el = $('#indice'); el.innerHTML = h;
    el.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { abreIndice(false); abrir(b.dataset.id); }); });
    $('#bt-indice-rot').textContent = PONTOS.length + ' pontos';
  }
  function abreIndice(sim) {
    var el = $('#indice'), bt = $('#bt-indice');
    el.hidden = !sim; bt.setAttribute('aria-expanded', sim ? 'true' : 'false');
    raiz.classList.toggle('com-indice', !!sim);      // aberto, o índice passa por cima da prancha (no celular ela cobriria o fim da lista)
    sujaZonas();
  }

  /* ---------------- prancha ---------------- */
  // camada de alta resolução: ladrilhos recortados direto das pranchas A1, que só descem quando o zoom passa da imagem normal.
  // cada imagem com "hq" tem uma pirâmide em img/hq/<chave>/<nível>/<x>_<y>.webp (o último nível é o tamanho cheio)
  function camadaHQ(pai) {
    var el = document.createElement('div'); el.className = 'hq'; el.setAttribute('aria-hidden', 'true'); pai.appendChild(el);
    var C = { k: null, hq: null, iw: 1, ih: 1, nivel: -1, vivos: new Map(), t: 0, ult: null };
    function nivelW(L) { return Math.ceil(C.hq.w / Math.pow(2, C.hq.n - 1 - L)); }
    function nivelH(L) { return Math.ceil(C.hq.h / Math.pow(2, C.hq.n - 1 - L)); }
    function solta(chave) { var im = C.vivos.get(chave); if (im) { im.onload = null; im.src = ''; im.remove(); C.vivos.delete(chave); } }
    function carrega() {
      var u = C.ult; if (!u || !C.hq) return;
      var h = C.hq, dpr = Math.min(window.devicePixelRatio || 1, 2), px = u.s * C.iw * dpr;      // largura da imagem na tela, em pixels do aparelho
      if (px <= C.iw * 1.1) { C.vivos.forEach(function (_, c) { solta(c); }); C.nivel = -1; return; }   // a imagem normal ainda basta
      var L = h.n - 1; while (L > 0 && nivelW(L - 1) >= px) L--;
      var wL = nivelW(L), hL = nivelH(L), f = C.iw / wL, ts = h.t * f;
      var x0 = Math.max(0, -u.x / u.s), y0 = Math.max(0, -u.y / u.s), x1 = Math.min(C.iw, (u.vw - u.x) / u.s), y1 = Math.min(C.ih, (u.vh - u.y) / u.s);
      var nx = Math.ceil(wL / h.t), ny = Math.ceil(hL / h.t), quer = new Set();
      for (var ty = Math.max(0, Math.floor(y0 / ts)); ty <= Math.min(ny - 1, Math.floor(y1 / ts)); ty++)
        for (var tx = Math.max(0, Math.floor(x0 / ts)); tx <= Math.min(nx - 1, Math.floor(x1 / ts)); tx++) {
          var chave = L + '/' + tx + '_' + ty; quer.add(chave);
          if (C.vivos.has(chave)) continue;
          var im = new Image(); im.decoding = 'async'; im.alt = ''; im.draggable = false;
          im.style.left = (tx * ts) + 'px'; im.style.top = (ty * ts) + 'px';
          im.style.width = (Math.min(h.t, wL - tx * h.t) * f) + 'px'; im.style.height = (Math.min(h.t, hL - ty * h.t) * f) + 'px';
          im.style.zIndex = L; im.onload = function () { this.classList.add('ok'); };
          im.src = 'img/hq/' + C.k + '/' + chave + '.webp';
          el.appendChild(im); C.vivos.set(chave, im);
        }
      var troca = L !== C.nivel; C.nivel = L;
      // fora da tela sai na hora; o nível anterior fica por baixo um instante, até o novo chegar
      C.vivos.forEach(function (im, c) {
        if (quer.has(c)) return;
        if (+c.split('/')[0] === L) solta(c);
        else if (troca) setTimeout(function () { if (C.nivel !== +c.split('/')[0]) solta(c); }, 1500);
      });
    }
    return {
      poe: function (k, iw, ih) {
        if (C.k === k && C.iw === iw) return;
        C.vivos.forEach(function (_, c) { solta(c); }); C.nivel = -1;
        C.k = k; C.iw = iw; C.ih = ih; C.hq = (k && D.img[k] && D.img[k].hq) || null;
        el.style.width = iw + 'px'; el.style.height = ih + 'px';
      },
      fator: function () { return C.hq ? C.hq.w / C.iw : 1; },        // quanto a versão da prancha é maior que a imagem normal
      tem: function () { return !!C.hq; },
      atualiza: function (s, x, y, vw, vh) {
        el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px) scale(' + s.toFixed(5) + ')';
        C.ult = { s: s, x: x, y: y, vw: vw, vh: vh };
        clearTimeout(C.t); C.t = setTimeout(carrega, 110);            // espera o gesto assentar antes de pedir ladrilhos
      }
    };
  }

  // visor com arrastar, roda e pinça; serve à prancha do painel e à imagem em tela cheia
  function fazZoom(box, im, op) {
    op = op || {};
    var vz = { s: 1, x: 0, y: 0, iw: 1, ih: 1, min: .1, max: 2, ajustado: true }, ptrs = new Map(), pinch = null, mexeu = 0, hq = camadaHQ(box);
    function poe() {
      im.style.transform = 'translate(' + vz.x.toFixed(1) + 'px,' + vz.y.toFixed(1) + 'px) scale(' + vz.s.toFixed(5) + ')';
      var r = box.getBoundingClientRect(); hq.atualiza(vz.s, vz.x, vz.y, r.width, r.height);
      if (op.aoMudar) op.aoMudar(vz);
    }
    function limita() {
      var r = box.getBoundingClientRect(), w = vz.iw * vz.s, h = vz.ih * vz.s, m = op.margem == null ? 60 : op.margem;
      vz.x = w <= r.width ? (r.width - w) / 2 : Math.min(m, Math.max(r.width - w - m, vz.x));
      vz.y = h <= r.height ? (r.height - h) / 2 : Math.min(m, Math.max(r.height - h - m, vz.y));
    }
    function ajusta(soSeAjustado) {
      var r = box.getBoundingClientRect(); if (!r.width || !r.height) return;
      var folga = op.folga == null ? 20 : op.folga;
      vz.min = Math.min((r.width - folga) / vz.iw, (r.height - folga) / vz.ih);
      // com a versão da prancha, o zoom vai até ela em tamanho real, e um pouco além
      vz.max = Math.max(1.6, vz.min * 8, hq.fator() * 1.5);
      if (soSeAjustado && !vz.ajustado) { vz.s = Math.max(vz.min, Math.min(vz.max, vz.s)); limita(); poe(); return; }
      vz.s = vz.min; vz.x = (r.width - vz.iw * vz.s) / 2; vz.y = (r.height - vz.ih * vz.s) / 2; vz.ajustado = true; poe();
    }
    function zoomEm(cx, cy, f) {
      var s = Math.min(vz.max, Math.max(vz.min, vz.s * f)), k = s / vz.s;
      vz.x = cx - (cx - vz.x) * k; vz.y = cy - (cy - vz.y) * k; vz.s = s; vz.ajustado = s <= vz.min * 1.001; limita(); poe();
    }
    function zoomCentro(f) { var r = box.getBoundingClientRect(); zoomEm(r.width / 2, r.height / 2, f); }
    box.addEventListener('wheel', function (e) {
      e.preventDefault(); var r = box.getBoundingClientRect();
      zoomEm(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0018)));
    }, { passive: false });
    box.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.v-ctl, .bt')) return;
      box.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY });
      if (ptrs.size === 1) mexeu = 0;
      if (ptrs.size === 2) { var a = Array.from(ptrs.values()); pinch = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }; mexeu = 99; }
    });
    box.addEventListener('pointermove', function (e) {
      var p = ptrs.get(e.pointerId); if (!p) return;
      mexeu = Math.max(mexeu, Math.hypot(e.clientX - p.x0, e.clientY - p.y0));
      if (ptrs.size === 1) { vz.x += e.clientX - p.x; vz.y += e.clientY - p.y; limita(); poe(); }
      p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 2 && pinch) {
        var a = Array.from(ptrs.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), r = box.getBoundingClientRect();
        zoomEm((a[0].x + a[1].x) / 2 - r.left, (a[0].y + a[1].y) / 2 - r.top, d / pinch.d); pinch.d = d;
      }
    });
    box.addEventListener('pointerup', function (e) {
      var p = ptrs.get(e.pointerId); ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null;
      // um toque parado (sem arrastar) vale como clique na imagem
      if (p && ptrs.size === 0 && mexeu < 6 && op.aoTocar && !e.target.closest('.v-ctl, .bt')) {
        var r = box.getBoundingClientRect(), bx = (e.clientX - r.left - vz.x) / vz.s, by = (e.clientY - r.top - vz.y) / vz.s;
        op.aoTocar({ cx: e.clientX - r.left, cy: e.clientY - r.top, dentro: bx >= 0 && by >= 0 && bx <= vz.iw && by <= vz.ih });
      }
    });
    box.addEventListener('pointercancel', function (e) { ptrs.delete(e.pointerId); if (ptrs.size < 2) pinch = null; });
    box.addEventListener('keydown', function (e) {
      if (e.key === '+' || e.key === '=') { zoomCentro(1.35); e.preventDefault(); }
      else if (e.key === '-') { zoomCentro(1 / 1.35); e.preventDefault(); }
      else if (e.key === '0') { ajusta(); e.preventDefault(); }
      else if (e.key === 'Enter' && op.aoTocar && e.target === box) { var r = box.getBoundingClientRect(); op.aoTocar({ cx: r.width / 2, cy: r.height / 2, dentro: true }); e.preventDefault(); }
    });
    return {
      vz: vz, ajusta: ajusta, zoomEm: zoomEm, zoomCentro: zoomCentro, hq: hq,
      // troca a imagem: tamanho da imagem normal e chave (a camada de alta resolução usa a chave)
      imagem: function (k, iw, ih) { vz.iw = iw; vz.ih = ih; im.width = iw; im.height = ih; hq.poe(k, iw, ih); }
    };
  }

  var visor = $('#visor'), img = $('#v-img');
  var VZ = fazZoom(visor, img, {
    // clicar na prancha abre a mesma folha em tela cheia, já com a versão de alta resolução por trás
    aoTocar: function (t) { if (t.dentro && S.ativo && S.ativo.tipo !== 'texto') abrePranchaCheia(); }
  });
  var vz = VZ.vz;
  function ajustaVisor(soSeAjustado) { VZ.ajusta(soSeAjustado); }
  function zoomCentro(f) { VZ.zoomCentro(f); }
  $('#v-mais').addEventListener('click', function () { zoomCentro(1.5); });
  $('#v-menos').addEventListener('click', function () { zoomCentro(1 / 1.5); });
  $('#v-ajusta').addEventListener('click', function () { ajustaVisor(); });

  /* ---------------- mapa de aptidão: os lotes de São Paulo cruzados com o zoneamento (aptidao.js) ---------------- */
  // A folha "Aptidão" é um quadro: os passos em cima, o mapa de um lado e o texto do passo do outro. O mapa é desenhado em 2D, num
  // canvas próprio (não depende do volume em 3D): município, zoneamento por grau de aptidão, lotes por aptidão e, de perto, as fotos
  // aéreas das Figuras 24 a 28 do caderno, postas no lugar. Os dados chegam à parte e só são abertos quando a folha é aberta.
  // Unidades: o arquivo guarda meios metros a partir de uma origem; a vista é V.s (px por metro) e V.x, V.y (px).
  var AP = { estado: 'nada', fila: [], d: null, m: null };
  var AP_MODO = {      // o que cada passo mostra: lotes sem classe, zoneamento, lotes por aptidão, marcas e fotos das áreas escolhidas
    lotes: { neutro: 1, zon: 0, cls: 0, marc: 0 }, zonas: { neutro: 0, zon: 1, cls: 0, marc: 0 }, aptidao: { neutro: 0, zon: 0, cls: 1, marc: 0 },
    areas: { neutro: 0, zon: 0, cls: 1, marc: 1 }, terreno: { neutro: 0, zon: 0, cls: 1, marc: 1 }
  };
  function leAneis(buf, base, c) {
    // anéis: o primeiro ponto inteiro e os demais em diferenças; devolve os pontos já somados
    var f = new Uint32Array(buf, base + c.f, c.na), n = new Uint32Array(buf, base + c.n, c.na), p0 = new Int32Array(buf, base + c.p0, c.na * 2), d = new Int16Array(buf, base + c.d, c.nd * 2);
    var tot = 0, k, j; for (k = 0; k < c.na; k++) tot += n[k];
    var xy = new Int32Array(tot * 2), ini = new Uint32Array(c.na + 1), o = 0, q = 0;
    for (k = 0; k < c.na; k++) {
      ini[k] = q; var x = p0[k * 2], y = p0[k * 2 + 1]; xy[q * 2] = x; xy[q * 2 + 1] = y; q++;
      for (j = 1; j < n[k]; j++) { x += d[o * 2]; y += d[o * 2 + 1]; o++; xy[q * 2] = x; xy[q * 2 + 1] = y; q++; }
    }
    ini[c.na] = q; return { f: f, xy: xy, ini: ini, na: c.na };
  }
  function caminhoDe(A, filtro, aberto) {
    var p = new Path2D(), xy = A.xy;
    for (var k = 0; k < A.na; k++) {
      if (filtro && !filtro(A.f[k])) continue;
      var a = A.ini[k], b = A.ini[k + 1];
      p.moveTo(xy[a * 2], xy[a * 2 + 1]);
      for (var j = a + 1; j < b; j++) p.lineTo(xy[j * 2], xy[j * 2 + 1]);
      if (!aberto) p.closePath();
    }
    return p;
  }
  function montaAptidao(buf) {
    var dv = new DataView(buf), n = dv.getUint32(8, true);
    var man = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 12, n))), base = 12 + n;
    var L = leAneis(buf, base, man.lotes), nl = man.lotes.nl, k, j;
    var cls = new Uint8Array(buf, base + man.lotes.c, nl), zon = new Uint8Array(buf, base + man.lotes.z, nl);
    // os anéis de cada lote vêm seguidos: r0[lote] é o primeiro; cx guarda a caixa de cada lote
    var r0 = new Uint32Array(nl + 1), cx = new Int32Array(nl * 4), ult = -1;
    for (k = 0; k < nl; k++) { cx[k * 4] = cx[k * 4 + 1] = 2147483647; cx[k * 4 + 2] = cx[k * 4 + 3] = -2147483647; }
    for (k = 0; k < L.na; k++) {
      var f = L.f[k]; if (f !== ult) { for (j = ult + 1; j <= f; j++) r0[j] = k; ult = f; }
      for (j = L.ini[k]; j < L.ini[k + 1]; j++) {
        var x = L.xy[j * 2], y = L.xy[j * 2 + 1], o = f * 4;
        if (x < cx[o]) cx[o] = x; if (y < cx[o + 1]) cx[o + 1] = y; if (x > cx[o + 2]) cx[o + 2] = x; if (y > cx[o + 3]) cx[o + 3] = y;
      }
    }
    for (j = ult + 1; j <= nl; j++) r0[j] = L.na;
    var escol = {}; man.selecionados.forEach(function (q, i) { q.lotes.forEach(function (l) { escol[l] = i; }); });      // lotes das cinco áreas
    var P = { lote: [], sel: [], zona: [] };
    var por = function (c) { return function (f) { return cls[f] === c && escol[f] === undefined; }; };
    for (k = 0; k < 6; k++) P.lote.push(caminhoDe(L, por(k)));
    man.selecionados.forEach(function (q, i) { P.sel.push(caminhoDe(L, function (f) { return escol[f] === i; })); });
    P.mun = caminhoDe(leAneis(buf, base, man.mun)); P.div = caminhoDe(leAneis(buf, base, man.dist_lin), null, true);
    var Zn = leAneis(buf, base, man.zon), zc = function (c) { return function (f) { return f === c; }; };
    for (k = 0; k < 4; k++) P.zona.push(caminhoDe(Zn, zc(k)));
    // grade de 1 km com os lotes aptos, para achar o lote sob o cursor
    var CEL = 2000, grade = new Map();
    for (k = 0; k < nl; k++) {
      if (cls[k] > 2) continue;
      for (var gy = Math.floor(cx[k * 4 + 1] / CEL); gy <= Math.floor(cx[k * 4 + 3] / CEL); gy++) for (var gx = Math.floor(cx[k * 4] / CEL); gx <= Math.floor(cx[k * 4 + 2] / CEL); gx++) {
        var ch = gx + gy * 4096, a = grade.get(ch); if (!a) grade.set(ch, a = []); a.push(k);
      }
    }
    AP.d = { man: man, un: man.un, L: L, cls: cls, zon: zon, r0: r0, cx: cx, P: P, grade: grade, CEL: CEL, escol: escol };
  }
  function comAptidao(feito) {
    if (AP.estado === 'pronto') { feito(true); return; }
    AP.fila.push(feito);
    if (AP.estado === 'carregando') return;
    AP.estado = 'carregando';
    var acaba = function (ok) { AP.estado = ok ? 'pronto' : 'nada'; AP.fila.splice(0).forEach(function (f) { f(ok); }); };
    var abre = function () {
      descomprime(bytesB64(window.BPCL_APT)).then(function (buf) { window.BPCL_APT = null; montaAptidao(buf); acaba(true); })
        .catch(function (e) { if (window.console) console.error(e); acaba(false); });
    };
    if (window.BPCL_APT) { abre(); return; }
    var t = setTimeout(function () { if (AP.estado === 'carregando' && !window.BPCL_APT) acaba(false); }, 60000);
    window.addEventListener('bpcl-apt', function () { clearTimeout(t); if (AP.estado === 'carregando') abre(); }, { once: true });
  }
  function htmlAptidao(bl) {
    var h = '<div class="apt" data-apt><div class="apt-passos" role="tablist" aria-label="Passos do mapa de aptidão">';
    bl.passos.forEach(function (ps, k) { h += '<button type="button" role="tab" data-passo="' + k + '" aria-selected="false"><b>' + (k + 1) + '</b><span>' + esc(ps.rot) + '</span></button>'; });
    h += '</div><div class="apt-mapa" tabindex="0" aria-label="Mapa de aptidão. Arraste para mover e role para aproximar."><canvas role="img"></canvas><p class="apt-espera">Carregando o mapa…</p>' +
      '<div class="apt-norte" aria-hidden="true"><svg viewBox="0 0 20 26"><path d="M10 2 L15 15 H11.2 V24 H8.8 V15 H5 Z"/></svg><span>N</span></div>' +
      '<div class="apt-esc" aria-hidden="true"><span></span><i></i></div><div class="apt-dica" hidden></div>' +
      (bl.credito ? '<p class="apt-cred" hidden>' + esc(bl.credito) + '</p>' : '') +
      '<div class="v-ctl" role="group" aria-label="Zoom do mapa">' +
      '<button class="bt bt-ico" type="button" data-z="-1" title="Afastar" aria-label="Afastar"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10"/></svg></button>' +
      '<button class="bt bt-ico" type="button" data-z="1" title="Aproximar" aria-label="Aproximar"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h10M8 3v10"/></svg></button>' +
      '<button class="bt bt-txt" type="button" data-z="0" title="Ver a cidade inteira">cidade</button>' +
      '<button class="bt bt-ico apt-amp" type="button" data-amp="1" title="Ampliar o mapa" aria-label="Ampliar o mapa"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 2H2v4M10 2h4v4M6 14H2v-4M10 14h4v-4"/></svg></button></div></div>' +
      '<div class="apt-txt"><div class="apt-rola" aria-live="polite"></div><div class="apt-nav"></div></div></div>';
    return h;
  }
  function ligaMapa(el, bl, noFim) {
    if (AP.m) AP.m.solta();
    var PS = bl.passos, CO = bl.cores, area = el.querySelector('.apt-mapa'), cv = area.querySelector('canvas'), c = cv.getContext('2d');
    var abas = [].slice.call(el.querySelectorAll('.apt-passos button')), rola = el.querySelector('.apt-rola'), nav = el.querySelector('.apt-nav');
    var dica = area.querySelector('.apt-dica'), escEl = area.querySelector('.apt-esc'), cred = area.querySelector('.apt-cred'), vivo = true, D0 = null, dpr = 1, W = 0, H = 0;
    var V = { s: .01, x: 0, y: 0, aj: true }, A = { neutro: 0, zon: 0, cls: 0, marc: 0 }, an = null, av = null, raf = 0, passo = -1, areaAtiva = -1, rots = [], fotos = [], visto = 0, sob = -1;
    var calmo = function () { return mq.calmo.matches; };
    function poeAj(v) { V.aj = v; area.classList.toggle('solto', !v); }

    /* ----- vista ----- */
    function caixaCidade() { var m = D0.man.caixa; return [m[0], m[1], m[2], m[3]]; }
    // Na apresentação, a legenda do roteiro fica por cima do canto de baixo do mapa. O que é enquadrado (a cidade, uma área, o terreno)
    // vai para a parte do quadro que continua à vista: acima da legenda ou ao lado dela, onde couber maior.
    function hudSobre() {
      var h = document.getElementById('hud'); if (!h || h.hidden) return null;
      var a = area.getBoundingClientRect(), r = h.getBoundingClientRect();
      return r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top ? { x0: r.left - a.left, x1: r.right - a.left, y0: r.top - a.top } : null;
    }
    function livres() {
      var o = hudSobre(); if (!o) return [[0, 0, W, H]];
      var L = [[0, 0, W, Math.max(80, o.y0 - 8)]];
      if (W - o.x1 > 200) L.push([o.x1 + 8, 0, W, H]);
      if (o.x0 > 200) L.push([0, 0, o.x0 - 8, H]);
      return L;
    }
    function melhor(w, h, f) {      // o retângulo livre em que uma caixa de w por h metros fica maior, com a folga f
      var m = null;
      livres().forEach(function (q) { var e = Math.min((q[2] - q[0] - 2 * f) / w, (q[3] - q[1] - 2 * f) / h); if (!m || e > m.s) m = { s: e, q: q }; });
      return m;
    }
    function acomoda() {      // a escala e os botões de zoom sobem quando ficariam atrás da legenda do roteiro
      var o = hudSobre(), a = area.getBoundingClientRect();
      [escEl, area.querySelector('.v-ctl')].forEach(function (e) {
        var r = e.getBoundingClientRect(), atras = o && r.left - a.left < o.x1 && r.right - a.left > o.x0;
        e.style.bottom = atras ? Math.round(H - o.y0 + 10) + 'px' : '';
      });
    }
    function vistaDe(cx, modo, folga) {
      // contém: a caixa inteira cabe na parte livre do quadro | cobre: a caixa enche o quadro
      var f = folga === undefined ? 22 : folga, w = cx[2] - cx[0], h = cx[3] - cx[1];
      if (modo === 'cobre') { var s = Math.max(W / w, H / h); return { s: s, x: W / 2 - (cx[0] + cx[2]) / 2 * s, y: H / 2 - (cx[1] + cx[3]) / 2 * s }; }
      var m = melhor(w, h, f), q = m.q;
      return { s: m.s, x: (q[0] + q[2]) / 2 - (cx[0] + cx[2]) / 2 * m.s, y: (q[1] + q[3]) / 2 - (cx[1] + cx[3]) / 2 * m.s };
    }
    function vistaCidade() { return vistaDe(caixaCidade(), 'contem', Math.max(14, Math.min(W, H) * .04)); }
    function vistaArea(i) {
      if (i === 0) {      // Campo Limpo: a foto da Figura 28 enche o quadro, sem cortar o lote
        var r = bl.terreno.r, q = D0.man.selecionados[0].bb, v = vistaDe(r, 'cobre'), m = melhor(q[2] - q[0] + 90, q[3] - q[1] + 90, 0), lv = m.q;
        var s = Math.min(v.s, m.s), mw = W / s / 2, mh = H / s / 2;
        // o lote vai para o meio da parte livre do quadro; o centro do quadro fica preso, para a foto não acabar antes da borda
        var dx = (W / 2 - (lv[0] + lv[2]) / 2) / s, dy = (H / 2 - (lv[1] + lv[3]) / 2) / s;
        var cxm = r[2] - r[0] > 2 * mw ? Math.max(r[0] + mw, Math.min(r[2] - mw, (q[0] + q[2]) / 2 + dx)) : (r[0] + r[2]) / 2;
        var cym = r[3] - r[1] > 2 * mh ? Math.max(r[1] + mh, Math.min(r[3] - mh, (q[1] + q[3]) / 2 + dy)) : (r[1] + r[3]) / 2;
        return { s: s, x: W / 2 - cxm * s, y: H / 2 - cym * s };
      }
      return vistaDe(bl.areas[i].r, 'contem', Math.max(18, Math.min(W, H) * .07));
    }
    function limites() {
      var v0 = vistaCidade(); V.s = Math.max(v0.s * .8, Math.min(3.2, V.s));
      var m = caixaCidade(), mx = (W / 2 - V.x) / V.s, my = (H / 2 - V.y) / V.s;      // o centro do quadro não sai da caixa do município
      if (mx < m[0]) V.x = W / 2 - m[0] * V.s; if (mx > m[2]) V.x = W / 2 - m[2] * V.s;
      if (my < m[1]) V.y = H / 2 - m[1] * V.s; if (my > m[3]) V.y = H / 2 - m[3] * V.s;
    }
    function voa(v, dur) {
      if (calmo() || !dur) { V.s = v.s; V.x = v.x; V.y = v.y; av = null; pede(); return; }
      // voo suave entre duas vistas (van Wijk e Nuij, 2003): afasta, desloca e aproxima numa curva só. c: centro do quadro no mapa; w: largura do quadro, em metros
      var c0 = [(W / 2 - V.x) / V.s, (H / 2 - V.y) / V.s], c1 = [(W / 2 - v.x) / v.s, (H / 2 - v.y) / v.s], w0 = W / V.s, w1 = W / v.s, RO = 1.42;
      var u1 = Math.hypot(c1[0] - c0[0], c1[1] - c0[1]), o = { t0: performance.now(), c0: c0, c1: c1, w0: w0, w1: w1, u1: u1, RO: RO };
      if (u1 < 1e-6 * Math.max(w0, w1)) { o.S = Math.abs(Math.log(w1 / w0)) / RO; o.reto = true; }
      else {
        var b0 = (w1 * w1 - w0 * w0 + RO * RO * RO * RO * u1 * u1) / (2 * w0 * RO * RO * u1), b1 = (w1 * w1 - w0 * w0 - RO * RO * RO * RO * u1 * u1) / (2 * w1 * RO * RO * u1);
        o.r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0); o.r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1); o.S = (o.r1 - o.r0) / RO;
      }
      if (!(o.S > 1e-4)) { V.s = v.s; V.x = v.x; V.y = v.y; av = null; pede(); return; }
      o.dur = Math.max(dur * .5, Math.min(dur * 1.6, dur * o.S / 3.4)); av = o; pede();
    }
    function zoomEm(px, py, f) {
      var s = V.s * f, v0 = vistaCidade(); s = Math.max(v0.s * .8, Math.min(3.2, s)); var k = s / V.s;
      V.x = px - (px - V.x) * k; V.y = py - (py - V.y) * k; V.s = s; poeAj(false); av = null; areaAtiva = -1; limites(); marcaAreas(); pede();
    }

    /* ----- desenho ----- */
    // O que pertence ao mapa (município, zoneamento, lotes, fotos) é desenhado numa folha à parte (buf) e só é refeito quando a vista ou as
    // camadas mudam. Em movimento (arrasto, pinça, roda, voo), o quadro mostra essa folha deslocada e ampliada, e ela é refeita no ritmo que
    // a máquina aguenta; parado, o mapa sai nítido. Trocar de passo sem mudar de vista é uma fusão entre a folha de antes e a de depois.
    // Por cima, a cada quadro, vão o lote sob o cursor, o contorno dos lotes escolhidos, as marcas, os nomes e a escala.
    var buf = document.createElement('canvas'), bc = buf.getContext('2d'), bufA = document.createElement('canvas'), ac = bufA.getContext('2d');
    var CV = null, suja = true, tUlt = 0, custo = 0, fus = null, tRoda = -1e9;      // CV: a vista em que buf foi desenhado | fus: fusão em curso
    function pede() { if (!raf && vivo) raf = requestAnimationFrame(quadro); }
    function quadro(t) {
      raf = 0; if (!vivo || !D0) return;
      var mais = false, k, agora = performance.now(), mov = pts.size > 0 || agora - tRoda < 160;
      if (an) { k = Math.max(0, Math.min(1, (t - an.t0) / an.dur)); A.marc = lerp(an.de, an.para, suave(k)); if (deperto() > 0) suja = true; if (k >= 1) an = null; else mais = true; }
      if (av) {
        k = Math.max(0, Math.min(1, (t - av.t0) / av.dur)); var sv = suave(k) * av.S, wv, uv;
        if (av.reto) { wv = av.w0 * Math.exp((av.w1 < av.w0 ? -1 : 1) * av.RO * sv); uv = 0; }
        else { var ch0 = Math.cosh(av.r0), q0 = av.RO * sv + av.r0; wv = av.w0 * ch0 / Math.cosh(q0); uv = av.w0 / (av.RO * av.RO) * (ch0 * Math.tanh(q0) - Math.sinh(av.r0)) / av.u1; }
        if (k >= 1) { wv = av.w1; uv = 1; }
        V.s = W / wv; V.x = W / 2 - lerp(av.c0[0], av.c1[0], uv) * V.s; V.y = H / 2 - lerp(av.c0[1], av.c1[1], uv) * V.s;
        if (k >= 1) av = null; else { mais = true; mov = true; }
      }
      var igual = !!CV && CV.s === V.s && CV.x === V.x && CV.y === V.y && buf.width === cv.width && buf.height === cv.height;
      if (suja || !igual) {
        if (!mov || !CV || buf.width !== cv.width || agora - tUlt >= custo * 1.5) { refazBase(); igual = true; }      // em movimento, só refaz se der tempo
        else mais = true;
      }
      compoe(t, igual);
      if (fus || mov && !igual) mais = true;
      if (mais) pede();
    }
    function deperto() { return Math.max(0, Math.min(1, (V.s - .1) / .14)); }      // 0 na escala da cidade, 1 de perto (fotos e contorno dos lotes escolhidos)
    function refazBase() {
      var t0 = performance.now();
      if (buf.width !== cv.width || buf.height !== cv.height) { buf.width = cv.width; buf.height = cv.height; fus = null; }
      else if (fus && CV && (CV.s !== V.s || CV.x !== V.x || CV.y !== V.y)) fus = null;      // a vista mudou no meio da fusão: a folha de antes já não serve
      desenhaBase(bc); CV = { s: V.s, x: V.x, y: V.y }; suja = false;
      tUlt = performance.now(); custo = tUlt - t0;
    }
    function compoe(t, igual) {
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cv.width, cv.height);
      var f = 1; if (fus) { if (!fus.t0) fus.t0 = t; f = Math.max(0, Math.min(1, (t - fus.t0) / fus.dur)); if (f >= 1) fus = null; else f = suave(f); }
      if (!igual && CV) { var k = V.s / CV.s; c.setTransform(k, 0, 0, k, (V.x - CV.x * k) * dpr, (V.y - CV.y * k) * dpr); }
      if (fus) { c.drawImage(bufA, 0, 0); c.globalAlpha = f; c.drawImage(buf, 0, 0); c.globalAlpha = 1; } else c.drawImage(buf, 0, 0);
      // por cima da folha
      var P = D0.P, un = D0.un, px = 1 / (V.s * un), af = A.marc * deperto();
      c.setTransform(V.s * un * dpr, 0, 0, V.s * un * dpr, V.x * dpr, V.y * dpr); c.lineJoin = 'round';
      if (sob >= 0 && A.cls > .6) {      // o lote sob o cursor
        c.beginPath();
        for (var rr = D0.r0[sob]; rr < D0.r0[sob + 1]; rr++) { var a0 = D0.L.ini[rr], a1 = D0.L.ini[rr + 1], xy = D0.L.xy; c.moveTo(xy[a0 * 2], xy[a0 * 2 + 1]); for (var jj = a0 + 1; jj < a1; jj++) c.lineTo(xy[jj * 2], xy[jj * 2 + 1]); c.closePath(); }
        c.lineWidth = 3.2 * px; c.strokeStyle = 'rgba(255,255,255,.95)'; c.stroke(); c.lineWidth = 1.4 * px; c.strokeStyle = '#20242B'; c.stroke();
      }
      if (af > .004) { c.globalAlpha = af; c.lineWidth = 2.2 * px; c.strokeStyle = CO.marca; P.sel.forEach(function (p, j) { if (passo < PS.length - 1 || j === 0) c.stroke(p); }); c.globalAlpha = 1; }      // contorno dos lotes escolhidos, de perto
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      rots.length = 0;
      if (A.marc > .004) desenhaMarcas(deperto());
      escala();
      if (cred) { var comFoto = af > .06 && fotos.some(function (o) { return o && o.ok; }); if (cred.hidden === comFoto) cred.hidden = !comFoto; }      // o crédito da foto aparece com ela
    }
    function desenhaBase(g) {
      var P = D0.P, un = D0.un, k = V.s * un * dpr, px = 1 / (V.s * un), i, nl = D0.cls.length, cxs = D0.cx, cls = D0.cls;
      var mundo = function () { g.setTransform(k, 0, 0, k, V.x * dpr, V.y * dpr); };
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, buf.width, buf.height); mundo(); g.lineJoin = 'round'; g.globalAlpha = 1;
      g.fillStyle = '#ECE8E0'; g.fill(P.mun);
      var perto = deperto(), fz = 1 - Math.max(0, Math.min(1, (V.s - .05) / .1));      // o zoneamento é uma mancha para a escala da cidade: de perto, some
      if (A.zon > .004 && fz > .004) {
        g.globalAlpha = A.zon * fz;
        [[2, CO.z_cond], [3, CO.z_resid], [1, CO.z_alta], [0, CO.z_altissima]].forEach(function (q) { g.fillStyle = q[1]; g.fill(P.zona[q[0]]); });
        g.globalAlpha = 1;
      }
      g.lineWidth = .7 * px; g.strokeStyle = 'rgba(160,152,138,' + (.55 * (1 - perto)).toFixed(3) + ')'; if (perto < 1) g.stroke(P.div);
      g.lineWidth = 1.2 * px; g.strokeStyle = '#8A857C'; g.stroke(P.mun);
      // foto do Campo Limpo (Figura 28): por baixo dos lotes, para os vizinhos continuarem à vista
      var af = A.marc * perto, temFoto = af > .004 && fotos[0] && fotos[0].ok;
      if (temFoto) { var r = bl.terreno.r; g.globalAlpha = af; g.drawImage(fotos[0].im, r[0] / un, r[1] / un, (r[2] - r[0]) / un, (r[3] - r[1]) / un); g.globalAlpha = 1; }
      // Lotes: o contorno é um fio de 1 px do aparelho (traço mais largo que isso, em 120 mil vértices, custa caro). Na escala da cidade,
      // o lote que caberia em menos de 2,4 px ganha um ponto de 1,5 px no meio, para não sumir.
      var fio = Math.min(.9, 1 / dpr) * px, lim = 2.4 / (V.s * un), dp = 1.5 * dpr, pontos = lim > 60;
      var poePontos = function (quais) {
        if (!pontos) return;
        g.setTransform(1, 0, 0, 1, 0, 0);
        for (var j = 0; j < nl; j++) {
          if (!quais(cls[j])) continue; var o = j * 4; if (cxs[o + 2] - cxs[o] > lim || cxs[o + 3] - cxs[o + 1] > lim) continue;
          g.fillRect((cxs[o] + cxs[o + 2]) / 2 * k + V.x * dpr - dp / 2, (cxs[o + 1] + cxs[o + 3]) / 2 * k + V.y * dpr - dp / 2, dp, dp);
        }
        mundo();
      };
      g.lineWidth = fio;
      if (A.neutro > .004) {
        g.globalAlpha = A.neutro; g.fillStyle = g.strokeStyle = CO.neutro;
        for (i = 5; i >= 0; i--) { g.fill(P.lote[i]); g.stroke(P.lote[i]); } P.sel.forEach(function (p) { g.fill(p); g.stroke(p); });
        poePontos(function () { return true; }); g.globalAlpha = 1;
      }
      if (A.cls > .004) {
        var porCls = function (alfa, comPontos) {
          g.globalAlpha = alfa;
          [[2, CO.cond], [1, CO.alta], [0, CO.altissima]].forEach(function (q) {
            g.fillStyle = g.strokeStyle = q[1]; g.fill(P.lote[q[0]]); g.stroke(P.lote[q[0]]);
            if (comPontos) poePontos(function (cl) { return cl === q[0]; });
          });
        };
        if (temFoto) {
          // sobre a foto do Campo Limpo, os lotes vizinhos ficam translúcidos, para a cidade continuar à vista; fora dela, como no resto do mapa
          var rf = bl.terreno.r, fx = rf[0] / un, fy = rf[1] / un, fw = (rf[2] - rf[0]) / un, fh = (rf[3] - rf[1]) / un;
          g.save(); g.beginPath(); g.rect(-4e6, -4e6, 8e6, 8e6); g.rect(fx, fy, fw, fh); g.clip('evenodd'); porCls(A.cls, false); g.restore();
          g.save(); g.beginPath(); g.rect(fx, fy, fw, fh); g.clip(); porCls(A.cls * lerp(1, .58, af), false); g.restore();
        } else porCls(A.cls, true);
        g.fillStyle = g.strokeStyle = CO.altissima;
        P.sel.forEach(function (p, j) { g.globalAlpha = A.cls * (j === 0 && temFoto ? 1 - af : 1); g.fill(p); g.stroke(p); });
        g.globalAlpha = 1;
      }
      // fotos das outras quatro áreas (Figuras 24 a 27): por cima, porque os lotes já estão pintados nelas
      if (af > .004) for (i = 1; i < fotos.length; i++) if (fotos[i] && fotos[i].ok) {
        var q = bl.areas[i].r; g.globalAlpha = af; g.drawImage(fotos[i].im, q[0] / un, q[1] / un, (q[2] - q[0]) / un, (q[3] - q[1]) / un);
        g.lineWidth = 1 * px; g.strokeStyle = 'rgba(32,36,43,.35)'; g.strokeRect(q[0] / un, q[1] / un, (q[2] - q[0]) / un, (q[3] - q[1]) / un); g.globalAlpha = 1;
      }
    }
    function desenhaMarcas(perto) {
      var S5 = D0.man.selecionados, so = passo === PS.length - 1 ? 0 : -1, lon = 1 - perto, i, L = [], meioX = V.x + (D0.man.caixa[0] + D0.man.caixa[2]) / 2 * V.s;
      c.font = '500 11.5px Poppins, "Segoe UI", sans-serif'; c.textBaseline = 'middle'; c.textAlign = 'left';
      for (i = 0; i < S5.length; i++) {
        if (so >= 0 && i !== so) continue;
        var q = S5[i], x = V.x + q.c[0] * V.s, y = V.y + q.c[1] * V.s, nome = bl.areas[i].nome + (so === 0 ? ' · ' + q.zona : '');
        L.push({ i: i, x: x, y: y, nome: nome, w: c.measureText(nome).width, topo: V.y + q.bb[1] * V.s });
      }
      if (lon > .004) {
        // de longe: um disco numerado em cada área, na ordem das figuras do caderno. Os que cairiam um sobre o outro se afastam, com um fio até o lugar.
        // O nome vai ao lado, fora da mancha da cidade (do lado do contorno mais próximo), quando há espaço para todos; senão ficam só os números
        c.globalAlpha = A.marc * lon;
        var R = 8, it, a, b2;
        L.forEach(function (o) {
          var b = D0.man.selecionados[o.i].borda, longe = Math.hypot(b[0], b[1]) > 3000;
          o.lado = !longe && Math.abs(b[1]) > Math.abs(b[0]) ? (b[1] < 0 ? 'cima' : 'baixo') : ((longe ? o.x < meioX : b[0] < 0) ? 'esq' : 'dir');
          o.bx = o.x + (longe ? 0 : b[0] * V.s); o.by = o.y + (longe ? 0 : b[1] * V.s); o.dx = o.x; o.dy = o.y;
        });
        for (it = 0; it < 8; it++) for (a = 0; a < L.length; a++) for (b2 = a + 1; b2 < L.length; b2++) {
          var ux = L[b2].dx - L[a].dx, uy = L[b2].dy - L[a].dy, d = Math.hypot(ux, uy), falta = 2 * R + 3 - d;
          if (falta <= 0) continue; if (d < .01) { ux = 1; uy = 0; d = 1; }
          L[a].dx -= ux / d * falta / 2; L[a].dy -= uy / d * falta / 2; L[b2].dx += ux / d * falta / 2; L[b2].dy += uy / d * falta / 2;
        }
        var nomes = [], cabe = true;
        ['esq', 'dir'].forEach(function (lado) {
          var G = L.filter(function (o) { return o.lado === lado; }).sort(function (p1, p2) { return p1.dy - p2.dy; }); if (!G.length) return;
          var e = lado === 'esq', xc = e ? Math.min.apply(null, G.map(function (o) { return Math.min(o.bx, o.dx - R); })) - 12 : Math.max.apply(null, G.map(function (o) { return Math.max(o.bx, o.dx + R); })) + 12;
          var maxw = Math.max.apply(null, G.map(function (o) { return o.w; })), j, soma = 0;
          if ((e && xc - maxw < 6) || (!e && xc + maxw > W - 6)) { cabe = false; return; }
          for (j = 0; j < G.length; j++) { G[j].ly = j ? Math.max(G[j].dy, G[j - 1].ly + 18) : G[j].dy; soma += G[j].ly - G[j].dy; }
          var sobe = soma / G.length; for (j = 0; j < G.length; j++) G[j].ly -= sobe;
          G.forEach(function (o) { nomes.push([o, e ? xc - o.w : xc, o.ly, e ? xc + 5 : xc - 5, o.ly]); });
        });
        L.forEach(function (o) {
          if (o.lado !== 'cima' && o.lado !== 'baixo') return;
          var ci = o.lado === 'cima', ly = Math.min(o.by, o.dy - R) + (ci ? -16 : 16), lx = Math.max(6, Math.min(W - o.w - 6, o.bx - o.w / 2));
          if (!ci) ly = Math.max(o.by, o.dy + R) + 16;
          if (ly < 12 || ly > H - 12) { cabe = false; return; }
          nomes.push([o, lx, ly, Math.max(lx, Math.min(lx + o.w, o.dx)), ly + (ci ? 9 : -9)]);
        });
        if (cabe) nomes.forEach(function (q) {
          var o = q[0];
          c.strokeStyle = CO.marca; c.lineWidth = .9; c.beginPath(); c.moveTo(q[3], q[4]); c.lineTo(o.dx, o.dy); c.stroke();
          c.fillStyle = 'rgba(251,250,248,.9)'; c.fillRect(q[1] - 4, q[2] - 9, o.w + 8, 18);
          c.fillStyle = '#20242B'; c.textAlign = 'left'; c.fillText(o.nome, q[1], q[2] + .5);
          rots.push([q[1] - 6, q[2] - 11, q[1] + o.w + 6, q[2] + 11, o.i]);
        });
        L.forEach(function (o) {
          if (Math.hypot(o.dx - o.x, o.dy - o.y) > 1.5) {
            c.strokeStyle = CO.marca; c.lineWidth = 1.1; c.beginPath(); c.moveTo(o.dx, o.dy); c.lineTo(o.x, o.y); c.stroke();
            c.fillStyle = CO.marca; c.beginPath(); c.arc(o.x, o.y, 2, 0, 6.2832); c.fill();
          }
          c.fillStyle = CO.marca; c.strokeStyle = '#fff'; c.lineWidth = 1.6; c.beginPath(); c.arc(o.dx, o.dy, R, 0, 6.2832); c.fill(); c.stroke();
          c.fillStyle = '#fff'; c.font = '600 10.5px Poppins, "Segoe UI", sans-serif'; c.textAlign = 'center'; c.fillText(String(o.i + 1), o.dx, o.dy + .8);
          c.textAlign = 'left'; c.font = '500 11.5px Poppins, "Segoe UI", sans-serif';
          rots.push([o.dx - 11, o.dy - 11, o.dx + 11, o.dy + 11, o.i]);
        });
        c.globalAlpha = 1;
      }
      if (perto > .004) {    // de perto: o nome acima do lote
        c.globalAlpha = A.marc * perto; c.font = '600 12.5px Poppins, "Segoe UI", sans-serif';
        L.forEach(function (o) {
          var w = c.measureText(o.nome).width, lx = Math.max(8, Math.min(W - w - 20, o.x - w / 2 - 6)), ly = Math.max(16, o.topo - 20);
          if (o.x < -200 || o.x > W + 200 || o.topo < -200 || o.topo > H + 200) return;
          c.fillStyle = 'rgba(255,255,255,.94)'; c.strokeStyle = CO.marca; c.lineWidth = 1.2;
          if (c.roundRect) { c.beginPath(); c.roundRect(lx, ly - 12, w + 16, 24, 12); c.fill(); c.stroke(); } else { c.fillRect(lx, ly - 12, w + 16, 24); c.strokeRect(lx, ly - 12, w + 16, 24); }
          c.fillStyle = '#20242B'; c.fillText(o.nome, lx + 8, ly + .5);
        });
        c.globalAlpha = 1;
      }
    }
    var ESC = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
    function escala() {
      var m = ESC[0], lim = Math.max(48, Math.min(120, W * .24)); for (var i = 0; i < ESC.length; i++) if (ESC[i] * V.s <= lim) m = ESC[i];      // em mapa estreito a barra encolhe, para não chegar aos botões
      var chave = m + '/' + Math.round(m * V.s); if (escEl.dataset.k === chave) return; escEl.dataset.k = chave;
      escEl.firstChild.textContent = m >= 1000 ? (m / 1000) + ' km' : m + ' m'; escEl.lastChild.style.width = Math.round(m * V.s) + 'px';
    }

    /* ----- passos ----- */
    function textoPasso(ps, i) {
      var h = '<p class="apt-n">Passo ' + (i + 1) + ' de ' + PS.length + '</p><h3>' + esc(ps.tit) + '</h3>' + ps.x.map(function (x) { return '<p>' + esc(x) + '</p>'; }).join('');
      if (ps.num) h += '<dl class="apt-num">' + ps.num.map(function (q) { return '<div><dt>' + esc(q[0]) + '</dt><dd>' + esc(q[1]) + '</dd></div>'; }).join('') + '</dl>';
      if (ps.leg) h += '<ul class="apt-leg' + (ps.det ? ' det' : '') + '">' + ps.leg.map(function (q) {
        return '<li><i class="' + (q[0] === 'marca' ? 'disco' : '') + '" style="--c:' + CO[q[0]] + '"></i><span><b>' + esc(q[1]) + '</b>' + (q[2] ? '<small>' + esc(q[2]) + '</small>' : '') + '</span></li>';
      }).join('') + '</ul>';
      if (ps.areas) h += '<ol class="apt-areas" aria-label="As cinco áreas escolhidas">' + bl.areas.map(function (a, k) {
        return '<li><button type="button" data-area="' + k + '" aria-pressed="false" title="Ver de perto"><b>' + (k + 1) + '</b><span>' + esc(a.nome) + '</span><i aria-hidden="true">›</i></button></li>';
      }).join('') + '</ol>';
      return h;
    }
    function marcaAreas() { [].forEach.call(rola.querySelectorAll('[data-area]'), function (b) { b.setAttribute('aria-pressed', +b.dataset.area === areaAtiva ? 'true' : 'false'); }); }
    function poePasso(i, direto) {
      i = Math.max(0, Math.min(PS.length - 1, i)); var ps = PS[i], antes = passo < 0 ? null : PS[passo].id; passo = i; visto = Math.max(visto, i);
      abas.forEach(function (b, k) { b.setAttribute('aria-selected', k === i ? 'true' : 'false'); b.tabIndex = k === i ? 0 : -1; b.classList.toggle('feito', k < i); });
      rola.innerHTML = textoPasso(ps, i); rola.scrollTop = 0;
      var ant = i > 0 ? '<button class="bt bt-txt" type="button" data-anda="-1">‹ ' + esc(PS[i - 1].rot) + '</button>' : '<span></span>';
      var prox = i < PS.length - 1 ? '<button class="bt bt-txt apt-prox" type="button" data-anda="1">' + esc(PS[i + 1].rot) + ' ›</button>'
        : (ps.ir || []).map(function (q) { return '<button class="bt bt-txt apt-prox" type="button" data-apt-ir="' + esc(q[0]) + '">' + esc(q[1]) + ' ›</button>'; }).join('');
      nav.innerHTML = ant + prox;
      cv.setAttribute('aria-label', ps.alt || ps.tit);
      if (ps.areas || ps.id === 'terreno') carregaFotos();
      areaAtiva = ps.id === 'terreno' ? 0 : -1; marcaAreas();
      if (AP.aoPasso) { AP.aoPasso(); acomoda(); }      // num roteiro, a legenda acompanha o passo do mapa
      if (!D0) return;
      // a vista: o terreno de perto; as cinco áreas e a volta dos passos de perto, a cidade inteira; entre os três primeiros, fica onde o leitor deixou
      var alvo = AP_MODO[ps.id], praCidade = ps.id !== 'terreno' && (ps.id === 'areas' || antes === 'areas' || antes === 'terreno' || direto);
      var voara = ps.id === 'terreno' || (praCidade && !V.aj), mudaBase = alvo.neutro !== A.neutro || alvo.zon !== A.zon || alvo.cls !== A.cls;
      if (mudaBase && !direto && !calmo() && !voara && CV && !suja && !av) {      // fusão: a folha de agora passa a ser a "de antes"
        if (bufA.width !== buf.width || bufA.height !== buf.height) { bufA.width = buf.width; bufA.height = buf.height; }
        ac.setTransform(1, 0, 0, 1, 0, 0); ac.clearRect(0, 0, bufA.width, bufA.height); ac.drawImage(buf, 0, 0);
        fus = { t0: 0, dur: 700 };      // o relógio da fusão só parte quando a folha nova estiver pronta
      } else if (mudaBase) fus = null;
      A.neutro = alvo.neutro; A.zon = alvo.zon; A.cls = alvo.cls; suja = true;
      if (direto || calmo() || alvo.marc === A.marc) { A.marc = alvo.marc; an = null; } else an = { t0: performance.now(), dur: 620, de: A.marc, para: alvo.marc };
      if (ps.id === 'terreno') { poeAj(false); voa(vistaArea(0), direto ? 0 : 1700); }
      else if (praCidade) { poeAj(true); voa(vistaCidade(), direto ? 0 : 1300); }
      pede();
    }
    function carregaFotos() {
      if (fotos.length) return;
      [bl.terreno].concat(bl.areas.slice(1)).forEach(function (a, i) {
        var o = { im: new Image(), ok: false }; fotos[i] = o;
        if (!a.img || !D.img[a.img]) return;            // montado sem as fotos aéreas, o mapa fica só com os lotes
        o.im.onload = function () { o.ok = true; suja = true; pede(); };
        o.im.src = (window.BPCL_IMG && window.BPCL_IMG[a.img]) || D.img[a.img].src;
      });
    }

    /* ----- lote sob o cursor ----- */
    function loteEm(px, py) {
      var un = D0.un, mx = (px - V.x) / V.s / un, my = (py - V.y) / V.s / un, tol = 5 / V.s / un, CEL = D0.CEL, cxs = D0.cx, xy = D0.L.xy, ini = D0.L.ini, melhor = -1, dm = 1e18, visto2 = {};
      for (var gy = Math.floor((my - tol) / CEL); gy <= Math.floor((my + tol) / CEL); gy++) for (var gx = Math.floor((mx - tol) / CEL); gx <= Math.floor((mx + tol) / CEL); gx++) {
        var lst = D0.grade.get(gx + gy * 4096); if (!lst) continue;
        for (var q = 0; q < lst.length; q++) {
          var k = lst[q]; if (visto2[k]) continue; visto2[k] = 1;
          var o = k * 4, dx = Math.max(cxs[o] - mx, 0, mx - cxs[o + 2]), dy = Math.max(cxs[o + 1] - my, 0, my - cxs[o + 3]); if (dx > tol || dy > tol) continue;
          var dentro = false;
          if (dx === 0 && dy === 0) for (var r = D0.r0[k]; r < D0.r0[k + 1]; r++) for (var a = ini[r], b = ini[r + 1], i = a, j = b - 1; i < b; j = i++) {
            var xi = xy[i * 2], yi = xy[i * 2 + 1], xj = xy[j * 2], yj = xy[j * 2 + 1];
            if ((yi > my) !== (yj > my) && mx < (xj - xi) * (my - yi) / (yj - yi) + xi) dentro = !dentro;
          }
          // dentro do lote vale mais que perto; entre dois, o de maior aptidão (é o que está desenhado por cima)
          var d = dentro ? -1000 + D0.cls[k] : Math.max(dx, dy) + (dx === 0 && dy === 0 ? tol * .5 : 0);
          if (d < dm) { dm = d; melhor = k; }
        }
      }
      return melhor;
    }
    var NOME_CLS = ['altíssima aptidão', 'alta aptidão', 'aptidão condicionada'];
    function poeDica(px, py) {
      if (!D0 || A.cls < .6 || av) { tiraDica(); return; }
      var k = loteEm(px, py); if (k < 0) { tiraDica(); return; }
      if (k !== sob) { sob = k; pede(); }
      var z = D0.man.zonas[D0.zon[k]] || '', i = D0.escol[k], t = (i !== undefined ? '<b>' + esc(bl.areas[i].nome) + '</b>' : '') + '<span>' + esc(z) + ' · ' + NOME_CLS[D0.cls[k]] + '</span>';
      if (dica.dataset.t !== t) { dica.dataset.t = t; dica.innerHTML = t; }
      dica.hidden = false; var lw = dica.offsetWidth, lh = dica.offsetHeight;
      dica.style.left = Math.max(4, Math.min(W - lw - 4, px + 14)) + 'px'; dica.style.top = Math.max(4, Math.min(H - lh - 4, py + 16)) + 'px';
      area.classList.toggle('sobre', i !== undefined);
    }
    function tiraDica() { dica.hidden = true; area.classList.remove('sobre'); if (sob >= 0) { sob = -1; pede(); } }
    function rotuloEm(px, py) { for (var i = rots.length - 1; i >= 0; i--) { var r = rots[i]; if (px >= r[0] && px <= r[2] && py >= r[1] && py <= r[3]) return r[4]; } return -1; }
    function vaiArea(i) {
      if (!D0) return; carregaFotos();
      if (PS[passo].id !== 'areas' && PS[passo].id !== 'terreno') poePasso(PS.map(function (q) { return q.id; }).indexOf('areas'));
      areaAtiva = i; marcaAreas(); poeAj(false); voa(vistaArea(i), 1500);
    }

    /* ----- gestos ----- */
    var pts = new Map(), pin = null, arrasto = 0, ini0 = null;
    var rolaFolha = function () { var tx = $('#p-texto'); return tx.scrollHeight > tx.clientHeight + 4; };
    function aoRodar(e) {
      if (!D0) return;
      if (!e.ctrlKey && rolaFolha()) return;            // se a folha rola, a roda sozinha rola a folha; com Ctrl (ou o gesto de pinça do touchpad), aproxima
      e.preventDefault(); var r = area.getBoundingClientRect();
      tRoda = performance.now(); clearTimeout(aoRodar.t); aoRodar.t = setTimeout(pede, 190);      // parada a roda, o mapa é refeito nítido
      zoomEm(e.clientX - r.left, e.clientY - r.top, Math.exp(-e.deltaY * (e.ctrlKey ? .012 : .0022)));
    }
    function aoBaixar(e) {
      if (e.target.closest('.v-ctl') || !D0) return;
      area.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); arrasto = 0; ini0 = { x: e.clientX, y: e.clientY };
      if (pts.size === 2) { var a = Array.from(pts.values()); pin = { d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) }; }
      tiraDica();
    }
    function aoMover(e) {
      var r = area.getBoundingClientRect(), p = pts.get(e.pointerId);
      if (!p) { if (e.pointerType === 'mouse') { poeDica(e.clientX - r.left, e.clientY - r.top); area.classList.toggle('mao', rotuloEm(e.clientX - r.left, e.clientY - r.top) >= 0); } return; }
      if (pts.size === 1) { V.x += e.clientX - p.x; V.y += e.clientY - p.y; arrasto += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y); if (arrasto > 3) { poeAj(false); av = null; areaAtiva = -1; marcaAreas(); } limites(); pede(); }
      p.x = e.clientX; p.y = e.clientY;
      if (pts.size === 2 && pin) { var a = Array.from(pts.values()), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); zoomEm((a[0].x + a[1].x) / 2 - r.left, (a[0].y + a[1].y) / 2 - r.top, d / pin.d); pin.d = d; arrasto = 99; }
    }
    function aoSoltar(e) {
      var tinha = pts.has(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) pin = null;
      if (tinha) pede();      // solto o mapa, ele é refeito nítido
      if (!tinha || e.type !== 'pointerup' || arrasto > 5 || !D0) return;
      var r = area.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, i = rotuloEm(px, py);
      if (i >= 0) { vaiArea(i); return; }
      if (e.pointerType !== 'mouse') { poeDica(px, py); clearTimeout(poeDica.t); poeDica.t = setTimeout(tiraDica, 2600); }      // no toque, o lote tocado diz a zona
    }
    function aoDuplo(e) { if (e.target.closest('.v-ctl') || !D0) return; var r = area.getBoundingClientRect(); zoomEm(e.clientX - r.left, e.clientY - r.top, 2.4); }
    function aoTeclar(e) {
      if (!D0) return;
      if (e.key === '+' || e.key === '=') { zoomEm(W / 2, H / 2, 1.5); e.preventDefault(); }
      else if (e.key === '-') { zoomEm(W / 2, H / 2, 1 / 1.5); e.preventDefault(); }
      else if (e.key === '0') { poeAj(true); areaAtiva = -1; marcaAreas(); voa(vistaCidade(), 900); e.preventDefault(); }
    }
    function aoClicar(e) {
      var b = e.target.closest('button'); if (!b || !el.contains(b)) return;
      if (b.dataset.passo !== undefined) poePasso(+b.dataset.passo);
      else if (b.dataset.anda) poePasso(passo + (+b.dataset.anda));
      else if (b.dataset.area !== undefined) vaiArea(+b.dataset.area);
      else if (b.dataset.aptIr) abrir(b.dataset.aptIr);
      else if (b.dataset.amp) $('#p-cheio').click();
      else if (b.dataset.z !== undefined && D0) { if (b.dataset.z === '0') { poeAj(true); areaAtiva = -1; marcaAreas(); voa(vistaCidade(), 900); } else zoomEm(W / 2, H / 2, b.dataset.z === '1' ? 1.6 : 1 / 1.6); }
    }
    function mede() {
      var r = area.getBoundingClientRect(); if (!r.width || !r.height) return;
      var w0 = W, h0 = H; W = r.width; H = r.height; dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
      area.classList.toggle('rola', rolaFolha()); acomoda();
      if (!D0) return;
      if (V.aj || !w0) { var v = vistaCidade(); V.s = v.s; V.x = v.x; V.y = v.y; av = null; }
      else if (areaAtiva >= 0 && !av) { var va = vistaArea(areaAtiva); V.s = va.s; V.x = va.x; V.y = va.y; }
      else { V.x += (W - w0) / 2; V.y += (H - h0) / 2; limites(); }
      suja = true; if (raf) { cancelAnimationFrame(raf); raf = 0; } quadro(performance.now());      // já, para o mapa não piscar quando o quadro muda de tamanho
    }
    area.addEventListener('wheel', aoRodar, { passive: false }); area.addEventListener('pointerdown', aoBaixar); area.addEventListener('pointermove', aoMover);
    area.addEventListener('pointerup', aoSoltar); area.addEventListener('pointercancel', aoSoltar); area.addEventListener('dblclick', aoDuplo); area.addEventListener('keydown', aoTeclar);
    area.addEventListener('pointerleave', tiraDica);
    el.addEventListener('click', aoClicar);
    var ro = 'ResizeObserver' in window ? new ResizeObserver(mede) : null; if (ro) ro.observe(area);

    var I = AP.m = {
      el: el,
      anda: function (d) { var i = passo + d; if (i < 0 || i >= PS.length) return false; poePasso(i); return true; },      // as setas do teclado passam pelos passos antes de trocar de folha
      solta: function () { vivo = false; if (raf) cancelAnimationFrame(raf); if (ro) ro.disconnect(); if (AP.m === I) { AP.m = null; if (AP.aoSoltar) AP.aoSoltar(); } },
      onde: function () { return { i: passo, n: PS.length, tit: PS[passo].tit }; }, mede: mede,
      desenha: function () { if (D0) { suja = true; quadro(performance.now()); } }, vista: V      // para os testes
    };
    poePasso(noFim ? PS.length - 1 : 0, true);
    comAptidao(function (ok) {
      if (!vivo) return;
      if (!ok) { area.querySelector('.apt-espera').textContent = 'O mapa não carregou. Feche e abra esta folha de novo.'; return; }
      D0 = AP.d; area.classList.add('pronto');
      var al = AP_MODO[PS[passo].id]; A.neutro = al.neutro; A.zon = al.zon; A.cls = al.cls; A.marc = al.marc;      // as camadas do passo já valem no primeiro desenho
      mede(); poePasso(passo, true);
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (vivo) pede(); });
    });
    return I;
  }

  /* ---------------- textos do projeto ---------------- */
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function figura(k, alt) {
    var info = D.img[k], src = (window.BPCL_IMG && window.BPCL_IMG[k]) || info.src;
    return '<img src="' + src + '" width="' + info.w + '" height="' + info.h + '" alt="' + esc(alt || '') + '" loading="lazy" decoding="async">';
  }
  // figura que abre em tela cheia (caixa de imagem) com um toque
  function amplia(k, alt, leg) {
    return '<button type="button" class="t-amplia" data-caixa="' + esc(k) + '" data-leg="' + esc(leg || '') + '" data-alt="' + esc(alt || '') + '" aria-label="Ampliar: ' + esc(leg || alt || 'imagem') + '">' + figura(k, alt) + '</button>';
  }
  function proporcao(k) { var i = D.img[k]; return (i.w / i.h).toFixed(3); }
  function htmlTexto(f) {
    // a folha que só tem a dedicatória fica em branco, com o texto embaixo, à direita, como a página do caderno
    var h = '<div class="t-corpo' + (f.blocos.length && f.blocos.every(function (b) { return b.t === 'ded'; }) ? ' t-folha' : '') + (f.blocos.length && f.blocos[0].t === 'aptidao' ? ' t-quadro' : '') + '">';
    f.blocos.forEach(function (b) {
      if (b.t === 'p') h += '<p' + (b.forte ? ' class="forte"' : '') + '>' + esc(b.x) + '</p>';
      else if (b.t === 'h') h += '<h3>' + esc(b.x) + '</h3>';
      else if (b.t === 'nota') h += '<p class="nota">' + esc(b.x) + '</p>';
      else if (b.t === 'fonte') h += '<p class="fonte">' + esc(b.x) + '</p>';
      else if (b.t === 'ded') h += '<p class="t-ded">' + esc(b.x).replace(/in memoriam/g, '<span class="lat">in memoriam</span>') + '</p>';      // a expressão latina fica em pé dentro do itálico
      else if (b.t === 'ficha') h += '<dl class="t-ficha">' + b.itens.map(function (q) { return '<dt>' + esc(q[0]) + '</dt><dd>' + esc(q[1]) + '</dd>'; }).join('') + '</dl>';
      else if (b.t === 'refs') h += '<ul class="t-refs">' + b.itens.map(function (q) { return '<li>' + esc(q) + '</li>'; }).join('') + '</ul>';
      else if (b.t === 'aptidao') h += htmlAptidao(b);
      else if (b.t === 'mapas') {
        h += '<div class="t-mapas">' + b.itens.map(function (m) {
          return '<figure>' + amplia(m.img, m.alt, m.tit) + '<figcaption><b>' + esc(m.tit) + '</b>' + esc(m.leg) +
            '<span class="t-rampa" style="background:linear-gradient(90deg,' + m.rampa.join(',') + ')"></span><span class="t-esc"><span>' + esc(m.esc[0]) + '</span><span>' + esc(m.esc[1]) + '</span></span></figcaption></figure>';
        }).join('') + (b.nota ? '<p class="t-nota">' + esc(b.nota) + '</p>' : '') + '</div>';
      } else if (b.t === 'passos') {
        h += '<ol class="t-passos">' + b.itens.map(function (q, k) {
          return '<li>' + amplia(q.img, 'Diagrama do passo ' + (k + 1) + ': ' + q.tit + '.', (k + 1) + '. ' + q.tit) + '<h4>' + esc(q.tit) + '</h4><p>' + esc(q.x) + '</p></li>';
        }).join('') + '</ol>';
      } else if (b.t === 'num') {
        h += '<dl class="t-num">' + b.itens.map(function (q) { return '<div><dt>' + esc(q[0]) + '</dt><dd>' + esc(q[1]) + '</dd></div>'; }).join('') + '</dl>';
      } else if (b.t === 'ir') {
        h += '<div class="t-ir">' + b.itens.map(function (q) { return '<button type="button" class="bt bt-txt" data-ir="' + esc(q[0]) + '">' + esc(q[1]) + '</button>'; }).join('') + '</div>';
      } else if (b.t === 'cit') {
        h += '<blockquote class="t-cit"><p>' + esc(b.x) + '</p><cite>' + esc(b.fonte) + '</cite></blockquote>';
      } else if (b.t === 'tabela') {
        h += '<div class="t-tab"><table><thead><tr>' + b.cab.map(function (c) { return '<th scope="col">' + esc(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          b.linhas.map(function (l) { return '<tr>' + l.map(function (c, k) { return k ? '<td>' + esc(c) + '</td>' : '<th scope="row">' + esc(c) + '</th>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
      } else if (b.t === 'escala') {
        h += '<div class="t-escala">' + b.grupos.map(function (g) {
          var mx = Math.max.apply(null, g.itens.map(function (q) { return q[1]; }));
          return '<div class="e-g"><h4>' + esc(g.tit) + '</h4>' + g.itens.map(function (q, k) {
            return '<div class="e-l' + (k ? '' : ' e-cl') + '"><span>' + esc(q[0]) + '</span><i style="width:' + (q[1] / mx * 100).toFixed(1) + '%"></i><b>' + fmt(q[1]) + ' ' + esc(g.un) + '</b></div>';
          }).join('') + '</div>';
        }).join('') + (b.nota ? '<p class="t-nota">' + esc(b.nota) + '</p>' : '') + '</div>';
      } else if (b.t === 'figura') {
        h += '<figure class="t-fig"><button type="button" class="t-amplia" data-caixa="' + esc(b.img) + '" data-leg="' + esc(b.leg) + '" data-alt="' + esc(b.alt) + '" aria-label="Ampliar a imagem">' + figura(b.img, b.alt) + '</button><figcaption>' + esc(b.leg) + '</figcaption></figure>';
      } else if (b.t === 'lista') {
        h += '<ol class="t-lista">' + b.itens.map(function (q) { return '<li><b>' + esc(q[0]) + ':</b> ' + esc(q[1]) + '</li>'; }).join('') + '</ol>';
      } else if (b.t === 'fotos') {
        // fileira justificada: cada figura cresce na proporção da imagem, e as alturas ficam iguais
        h += '<div class="t-fotos">' + b.itens.map(function (q) { return '<figure style="flex:' + proporcao(q.img) + ' 1 0">' + amplia(q.img, q.alt, q.leg) + '<figcaption>' + esc(q.leg) + '</figcaption></figure>'; }).join('') + '</div>';
      } else if (b.t === 'galeria') {
        h += '<div class="t-galeria">' + b.itens.map(function (q, k) {
          return '<figure><button type="button" class="t-amplia" data-gal="' + k + '" aria-label="Ampliar: ' + esc(q.tit) + '">' + figura(q.img, q.alt) + '</button><figcaption><b>' + esc(q.tit) + '</b>' + esc(q.leg) + '</figcaption></figure>';
        }).join('') + '</div>';
      } else if (b.t === 'sobrepor') {
        h += '<figure class="t-sobre"><div class="s-img">' + figura(b.a, b.alt) + '<span class="s-b">' + figura(b.b, '') + '</span></div>' +
          '<label class="s-ctl"><span>' + esc(b.ta) + '</span><input type="range" min="0" max="100" value="50" aria-label="Passar do mapa de ' + esc(b.ta.toLowerCase()) + ' ao de ' + esc(b.tb.toLowerCase()) + '"><span>' + esc(b.tb) + '</span></label>' +
          '<figcaption>' + esc(b.x) + ' <button type="button" class="lk" data-par="1">Ver os dois mapas em tela cheia</button></figcaption></figure>';
      } else if (b.t === 'areas') {
        h += htmlAreas();
      } else if (b.t === 'programa') {
        h += htmlPrograma();
      } else if (b.t === 'percurso') {
        h += '<div class="t-perc"><button type="button" class="bt capa-ir" data-perc="0">' + esc(b.tit) + ' <span aria-hidden="true">→</span></button><ol>' +
          b.passos.map(function (q, k) { return '<li><button type="button" data-perc="' + k + '"><b>' + esc(q.tit) + '</b></button></li>'; }).join('') + '</ol>' +
          (b.nota ? '<p class="t-nota">' + esc(b.nota) + '</p>' : '') + '</div>';
      }
    });
    return h + '</div>';
  }
  function fmt(n) { return Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 1 }); }
  var SETOR = {}; (D.setores || []).forEach(function (q) { SETOR[q[0]] = { nome: q[1], cor: q[2] }; });
  if (SETOR.G) SETOR.GH = { nome: 'Circulação, sanitários e apoio', cor: '#DCDCD3' };
  function idDoNivel(niv) { for (var i = 0; i < D.regua.length; i++) if (D.regua[i].rot === niv && D.regua[i].id) return D.regua[i].id; return null; }
  function htmlAreas() {
    var L = D.areas_nivel || [], mx = Math.max.apply(null, L.map(function (q) { return q.tot; })), usados = {};
    var h = '<div class="t-areas" role="list">' + L.map(function (q) {
      var id = idDoNivel(q.niv), bar = q.set.map(function (s) {
        usados[s[0]] = 1;
        return '<i style="width:' + (s[1] / mx * 100).toFixed(2) + '%;background:' + SETOR[s[0]].cor + '" title="' + esc(SETOR[s[0]].nome + ': ' + fmt(s[1]) + ' m²') + '"></i>';
      }).join(''), desc = q.set.map(function (s) { return SETOR[s[0]].nome + ' ' + fmt(s[1]) + ' m²'; }).join('; ');
      var rot = '<b>' + esc(q.niv) + '</b>';
      return '<div class="a-l" role="listitem">' + (id ? '<button type="button" data-ir="' + id + '" title="Abrir a planta ' + esc(q.niv) + '">' + rot + '</button>' : '<span>' + rot + '</span>') +
        '<span class="a-bar" role="img" aria-label="' + esc(q.niv + ': ' + fmt(q.tot) + ' m². ' + desc) + '">' + bar + '</span><span class="a-tot">' + fmt(q.tot) + ' m²</span></div>';
    }).join('') + '</div>';
    h += '<ul class="t-leg">' + Object.keys(SETOR).filter(function (k) { return usados[k]; }).map(function (k) { return '<li><i style="background:' + SETOR[k].cor + '"></i>' + esc(SETOR[k].nome) + '</li>'; }).join('') + '</ul>';
    return h;
  }
  function htmlPrograma() {
    var A = D.ambientes || [], h = '<div class="t-prog">';
    'ABCDEFGH'.split('').forEach(function (k) {
      var it = A.filter(function (a) { return a[1] === k; }); if (!it.length || !SETOR[k]) return;
      var sub = it.reduce(function (t, a) { return t + a[3]; }, 0);
      h += '<details><summary><i style="background:' + SETOR[k].cor + '"></i><span>' + esc(SETOR[k].nome) + '</span><b>' + fmt(Math.round(sub * 10) / 10) + ' m²</b></summary><table><tbody>' +
        it.map(function (a) { var id = idDoNivel(a[2]); return '<tr><td>' + esc(a[0]) + '</td><td>' + (id ? '<button type="button" data-ir="' + id + '">' + esc(a[2]) + '</button>' : esc(a[2])) + '</td><td>' + fmt(a[3]) + '</td></tr>'; }).join('') +
        '</tbody></table></details>';
    });
    return h + '</div>';
  }
  function htmlAmbientes(L) {
    var tot = L.reduce(function (t, a) { return t + a[2]; }, 0);
    return '<details class="amb-d"><summary class="amb-tit">Ambientes do nível <span>' + L.length + ' ambientes, ' + fmt(Math.round(tot * 10) / 10) + ' m²</span></summary><ul class="amb">' + L.map(function (a) {
      return '<li><i style="background:' + (SETOR[a[1]] ? SETOR[a[1]].cor : '#ccc') + '" title="' + esc(SETOR[a[1]] ? SETOR[a[1]].nome : '') + '"></i><span>' + esc(a[0]) + '</span><b>' + fmt(a[2]) + ' m²</b></li>';
    }).join('') + '</ul><p class="amb-nota">A circulação, os núcleos e os sanitários públicos ficam no total do nível. <button type="button" class="lk" data-ir="projeto-areas">Áreas e programa</button></p></details>';
  }
  /* liga os blocos que reagem: galeria e figuras ampliáveis, mapas sobrepostos, percurso */
  function ligaBlocos(tx, f) {
    var gal = null;
    f.blocos.forEach(function (b) { if (b.t === 'galeria') gal = b.itens; });
    tx.querySelectorAll('[data-gal]').forEach(function (bt) { bt.addEventListener('click', function () { abreCaixa(gal, +bt.dataset.gal); }); });
    // as figuras ampliáveis da folha formam uma sequência: na caixa, as setas passam de uma para a outra
    var amp = Array.prototype.slice.call(tx.querySelectorAll('[data-caixa]'));
    var itens = amp.map(function (bt) { return { img: bt.dataset.caixa, tit: '', leg: bt.dataset.leg, alt: bt.dataset.alt }; });
    amp.forEach(function (bt, k) { bt.addEventListener('click', function () { abreCaixa(itens, k); }); });
    tx.querySelectorAll('.t-sobre').forEach(function (fg) {
      var r = fg.querySelector('input'), bb = fg.querySelector('.s-b');
      var poe = function () { bb.style.opacity = (r.value / 100).toFixed(2); };
      r.addEventListener('input', poe); poe();
    });
    var sob = null; f.blocos.forEach(function (b) { if (b.t === 'sobrepor') sob = b; });
    tx.querySelectorAll('[data-par]').forEach(function (bt) { bt.addEventListener('click', function () { abreCaixa([{ img: sob.a, tit: sob.ta, leg: '', alt: sob.alt }, { img: sob.b, tit: sob.tb, leg: '', alt: sob.alt }], 0); }); });
    var perc = null; f.blocos.forEach(function (b) { if (b.t === 'percurso') perc = b; });
    tx.querySelectorAll('[data-perc]').forEach(function (bt) { bt.addEventListener('click', function () { iniciaPercurso(perc, +bt.dataset.perc); }); });
  }
  // Na apresentação, em tela larga, a folha do mapa de aptidão abre ampliada (o mapa ocupa a tela; o volume não tem o que mostrar ali) e o painel
  // volta ao tamanho normal ao sair dela. A volta é sem transição de largura: a vista seguinte já é calculada com o painel no lugar.
  function cheioAuto(sim) {
    if (sim) {
      if (!S.apres || raiz.classList.contains('cheio') || !window.matchMedia('(min-width: 1100px) and (min-aspect-ratio: 1/1) and (min-height: 521px)').matches) return;
      S.cheioAuto = true; raiz.classList.add('cheio'); $('#p-cheio').setAttribute('aria-pressed', 'true');
    } else if (S.cheioAuto) {
      S.cheioAuto = false;
      painel.style.transition = 'none'; raiz.classList.remove('cheio'); $('#p-cheio').setAttribute('aria-pressed', 'false');
      void painel.offsetWidth; painel.style.transition = '';
    }
  }
  function poeTexto(i, semVoo, dur, noFim) {
    var p = S.ativo, n = p.folhas.length; S.folha = ((i % n) + n) % n;
    var f = p.folhas[S.folha];
    $('#p-abas').querySelectorAll('button').forEach(function (b, k) { b.setAttribute('aria-selected', k === S.folha ? 'true' : 'false'); b.tabIndex = k === S.folha ? 0 : -1; });
    // em tela pequena as abas rolam de lado: a aba aberta vem para o meio da faixa
    var ab = $('#p-abas'), bs = ab.children[S.folha];
    if (bs && ab.scrollWidth > ab.clientWidth + 1) { var ra = ab.getBoundingClientRect(), rb = bs.getBoundingClientRect(); ab.scrollLeft += (rb.left + rb.width / 2) - (ra.left + ra.width / 2); }
    $('#p-titulo').textContent = f.titulo; $('#p-sub').textContent = f.sub || '';
    $('#p-conta').textContent = (S.folha + 1) + ' / ' + n;
    var tx = $('#p-texto'); tx.innerHTML = htmlTexto(f); tx.scrollTop = 0;
    tx.querySelectorAll('[data-ir]').forEach(function (b) { b.addEventListener('click', function () { abrir(b.dataset.ir); }); });
    ligaBlocos(tx, f);
    var qa = tx.querySelector('[data-apt]');    // a folha do mapa de aptidão: liga o mapa (noFim: chegou voltando, abre no último passo)
    if (qa) { painel.dataset.quadro = '1'; ligaMapa(qa, f.blocos[0], noFim || AP.noFim); } else { delete painel.dataset.quadro; if (AP.m) AP.m.solta(); }
    cheioAuto(!!qa);
    $('#p-cheio').title = qa ? 'Ampliar o mapa' : 'Ampliar o texto'; $('#p-cheio').setAttribute('aria-label', $('#p-cheio').title);
    p.modo = f.modo || null;                    // o texto da estrutura mostra o esqueleto no volume
    marcaAtivo(); poeHash(idAtivo());
    if (!S.sem3d) {
      atualizaVis(); poeCorte(f.corte || null, semVoo ? 1 : undefined);
      if (f.vista) voar(f.vista, true, semVoo ? 0 : (dur || 1000));
    }
  }

  function poeFolha(i) {
    var p = S.ativo; if (!p) return;
    if (p.tipo === 'texto') { poeTexto(i); return; }
    delete painel.dataset.quadro; if (AP.m) AP.m.solta(); cheioAuto(false);
    S.folha = Math.max(0, Math.min(p.folhas.length - 1, i));
    var f = p.folhas[S.folha], info = D.img[f.img];
    $('#p-abas').querySelectorAll('button').forEach(function (b, k) { b.setAttribute('aria-selected', k === S.folha ? 'true' : 'false'); b.tabIndex = k === S.folha ? 0 : -1; });
    var h = '';
    if (f.titulo) h += '<h3>' + f.titulo + '</h3>';
    if (f.texto) f.texto.forEach(function (t) { h += '<p>' + t.replace(/\n/g, '<br>') + '</p>'; });
    if (f.nota) h += '<p>' + f.nota + '</p>';
    if (f.ambientes && f.ambientes.length) h += htmlAmbientes(f.ambientes);
    h += '<p class="fonte">Fonte: elaborado pelo autor, a partir do modelo do Revit.</p>';
    var tx = $('#p-texto'); tx.innerHTML = h; tx.scrollTop = 0;
    tx.querySelectorAll('[data-ir]').forEach(function (b) { b.addEventListener('click', function () { abrir(b.dataset.ir); }); });
    visor.classList.remove('pronto');
    VZ.imagem(null, info.w, info.h);      // no painel fica a figura do caderno; a versão da prancha abre na tela cheia
    img.alt = (f.titulo || p.titulo) + (p.tipo === 'planta' ? ', planta do nível' : '');
    var src = (window.BPCL_IMG && window.BPCL_IMG[f.img]) || info.src, chave = p.id + '/' + S.folha;
    img.dataset.chave = chave;
    img.onload = function () { if (img.dataset.chave === chave) { visor.classList.add('pronto'); } };
    img.onerror = function () { $('#v-espera').textContent = 'A prancha não abriu. Feche e abra o ponto de novo.'; };
    $('#v-espera').textContent = 'Abrindo a prancha…';
    img.src = src;
    requestAnimationFrame(function () { ajustaVisor(); });
  }
  function preenche(p) {
    var tx = p.tipo === 'texto';
    painel.dataset.tipo = p.tipo; painel.dataset.doc = tx ? p.id : ''; painel.setAttribute('aria-label', tx ? (p === CRD ? 'Créditos' : (p === REF ? 'Referências: estudos de caso' : 'Textos do projeto')) : 'Prancha do ponto selecionado');
    $('#p-ant').setAttribute('aria-label', tx ? 'Texto anterior' : 'Ponto anterior'); $('#p-prox').setAttribute('aria-label', tx ? 'Próximo texto' : 'Próximo ponto');
    $('#p-cheio').title = tx ? 'Ampliar o texto' : 'Ampliar a prancha'; $('#p-cheio').setAttribute('aria-label', $('#p-cheio').title);
    $('#p-olho').textContent = { planta: 'Planta', corte: 'Corte', detalhe: 'Detalhe ' + p.rot, estrutura: 'Estrutura', explodida: 'Conjunto', texto: p.rot }[p.tipo];
    $('#p-titulo').textContent = p.titulo; $('#p-sub').textContent = p.sub;
    var abas = $('#p-abas'); abas.innerHTML = '';
    if (p.folhas.length > 1) p.folhas.forEach(function (f, k) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = f.rot;
      b.addEventListener('click', function () { poeFolha(k); }); abas.appendChild(b);
    });
    $('#p-conta').textContent = (p.i + 1) + ' / ' + PONTOS.length;
  }

  /* ---------------- abertura (capa): título, autoria e resumo sobre o volume, que gira devagar ao lado ---------------- */
  function montaCapa() {
    var c = D.capa, el = $('#capa'); if (!c) { el.hidden = true; return; }
    el.innerHTML = '<div class="capa-in"><p class="olho">' + esc(c.olho) + '</p><h2 class="capa-tit">' + c.titulo.map(esc).join('<br>') + '</h2><p class="capa-sub">' + esc(c.sub) + '</p>' +
      '<p class="capa-cham">' + esc(c.chamada) + '</p><p class="capa-txt">' + esc(c.texto) + '</p>' +
      '<dl class="capa-num">' + c.numeros.map(function (q) { return '<div><dt>' + esc(q[0]) + '</dt><dd>' + esc(q[1]) + '</dd></div>'; }).join('') + '</dl>' +
      '<div class="capa-acoes"><button class="bt capa-ir" id="capa-ir" type="button">Explorar o modelo <span aria-hidden="true">→</span></button><button class="bt bt-txt" id="capa-ler" type="button">Ler o projeto</button>' +
      (REF ? '<button class="bt bt-txt" id="capa-ref" type="button">Referências</button>' : '') +
      (CRD ? '<button class="bt bt-txt" id="capa-cred" type="button">Créditos</button>' : '') + '</div>' +
      '<p class="capa-aut">' + c.autoria.map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</p></div>';
    $('#capa-ir').addEventListener('click', function () { poeCapa(false); });
    $('#capa-ler').addEventListener('click', function () { abrir('projeto'); });
    if (CRD) $('#capa-cred').addEventListener('click', function () { abrir(CRD.id); });
    if (REF) $('#capa-ref').addEventListener('click', function () { abrir(REF.id); });
  }
  function poeCapa(sim, deAbrir) {
    // deAbrir: a capa sai porque um ponto ou um texto vai abrir (quem abre cuida do endereço e da câmera)
    if (!D.capa || !!S.capa === !!sim) return;
    S.capa = !!sim;
    if (sim && S.ativo) fechar();
    raiz.classList.toggle('na-capa', S.capa); $('#capa').setAttribute('aria-hidden', sim ? 'false' : 'true');
    palco.inert = S.capa; painel.inert = S.capa;                 // com a capa aberta, o que está por baixo não recebe foco
    if (sim) { abreIndice(false); setTimeout(function () { var b = $('#capa-ir'); if (b && S.capa) b.focus({ preventScroll: true }); }, 80); }
    marcaAtivo(); sujaZonas();
    if (!deAbrir) poeHash(null);
    if (S.sem3d || !S.pronto) return;
    controls.autoRotate = S.capa && !mq.calmo.matches;
    if (!deAbrir) voar(D.inicio, false, 1300);
    sujo = true;
  }

  /* ---------------- abrir e fechar pontos ---------------- */
  function marcaAtivo() {
    var id = idAtivo();
    var sec = S.capa ? 'inicio' : (S.ativo === TXT ? 'projeto' : (S.ativo === CRD ? 'creditos' : (S.ativo === REF ? 'referencias' : 'modelo')));
    $('#bt-projeto').setAttribute('aria-expanded', sec === 'projeto' ? 'true' : 'false'); $('#mi-creditos').setAttribute('aria-expanded', sec === 'creditos' ? 'true' : 'false');
    $('#mi-referencias').setAttribute('aria-expanded', sec === 'referencias' ? 'true' : 'false');
    [['mi-inicio', 'inicio'], ['bt-projeto', 'projeto'], ['mi-referencias', 'referencias'], ['mi-modelo', 'modelo'], ['mi-creditos', 'creditos']].forEach(function (q) {
      if (q[1] === sec) $('#' + q[0]).setAttribute('aria-current', 'page'); else $('#' + q[0]).removeAttribute('aria-current');
    });
    pinos.forEach(function (q) { q.el.classList.toggle('ativo', q.p.id === id); });
    document.querySelectorAll('.regua button.cota').forEach(function (b) { if (b.dataset.id === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    document.querySelectorAll('.indice button').forEach(function (b) { if (b.dataset.id === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    raiz.classList.toggle('tem-ativo', !!id);
    raiz.classList.toggle('em-planta', !!(S.ativo && S.ativo.tipo === 'planta'));      // planta aberta: o volume é visto de cima
  }
  function poeHash(id) {
    // o endereço acompanha o estado, para o link poder apontar para ele e o "voltar" do navegador andar pelo site:
    // sem nada, a abertura; #modelo, o volume; #planta-22, #corte-aa, #projeto-partido…, o ponto ou o texto aberto
    try {
      var alvo = id || (D.capa && !S.capa ? 'modelo' : '');
      if (alvo) { if (location.hash !== '#' + alvo) location.hash = alvo; }
      else if (location.hash && location.hash !== '#') location.hash = '';
    } catch (e) { /* sem endereço: segue sem ele */ }
  }
  function abrir(id, semVoo) {
    var at = achaTexto(id), kt = at ? at.k : -1, p = at ? at.p : POR_ID[id]; if (!p) return;
    if (S.corteU) poeCorteU(false, true);
    if (S.perc && !S.apres) paraRoteiro(true);
    if (S.capa) poeCapa(false, true);
    var jaAberto = !!S.ativo;
    if (!jaAberto) S.legPref = undefined;
    if (S.ativo && S.ativo.tipo === 'texto' && S.ativo !== p) S.ativo.modo = null;
    S.ativo = p; S.folha = 0;
    poeExplodida(p.tipo === 'explodida');
    if (espelho) espelho.visible = false;
    $('#dica-uso').classList.add('some');
    preenche(p); raiz.classList.add('aberto'); painel.setAttribute('aria-hidden', 'false');
    if (p.tipo === 'texto') { sujaZonas(); poeTexto(kt, semVoo, jaAberto ? 1000 : 1200); return; }
    marcaAtivo(); poeHash(p.id); sujaZonas();
    poeFolha(0);
    if (!S.sem3d) {
      atualizaVis();
      poeCorte(p.corte || null, semVoo ? 1 : undefined);
      voar(p.vista, true, semVoo ? 0 : (jaAberto ? 1000 : 1200));
    }
    setTimeout(function () { ajustaVisor(true); }, 560);
  }
  function fechar() {
    if (!S.ativo) return;
    if (S.ativo.tipo === 'texto') S.ativo.modo = null;
    delete painel.dataset.quadro; if (AP.m) AP.m.solta(); S.cheioAuto = false;
    var eraXP = S.ativo.tipo === 'explodida'; poeExplodida(false);
    S.ativo = null; S.legPref = undefined; raiz.classList.remove('aberto', 'cheio'); painel.setAttribute('aria-hidden', 'true'); $('#p-cheio').setAttribute('aria-pressed', 'false');
    marcaAtivo(); poeHash(null); sujaZonas();
    if (!S.sem3d) { atualizaVis(); poeCorte(null); soDesloc(false); if (eraXP) voar(D.inicio, false, 2300); }
  }
  function vizinho(d) {
    if (S.ativo && S.ativo.tipo === 'texto') {
      if (AP.m && AP.m.anda(d)) return;      // na folha do mapa de aptidão, "anterior" e "próximo" passam antes pelos passos do mapa
      poeTexto(S.folha + d, false, undefined, d < 0); return;      // voltando, a folha do mapa abre no último passo
    }
    var i = S.ativo ? S.ativo.i + d : (d > 0 ? 0 : PONTOS.length - 1);
    abrir(PONTOS[(i + PONTOS.length) % PONTOS.length].id);
  }
  function inicio(v) { fechar(); voar(v || D.inicio, false, 1100); }

  /* ---------------- caixa de imagem: galeria e figuras ampliadas ---------------- */
  var CX = { itens: null, i: 0, z: null };
  function abreCaixa(itens, i) {
    var dl = $('#caixa'); if (!dl || !itens) return;
    CX.itens = itens;
    if (dl.showModal) { if (!dl.open) dl.showModal(); } else dl.setAttribute('open', '');
    poeCaixa(i); $('#cx-palco').focus({ preventScroll: true });
  }
  function poeCaixa(i) {
    if (!CX.itens || !CX.itens.length) return;
    var n = CX.itens.length; CX.i = ((i % n) + n) % n;
    var q = CX.itens[CX.i], info = D.img[q.img], im = $('#cx-img'), hq = info.hq;
    // com versão da prancha A1, a tela cheia mostra o recorte da prancha (abertura leve + ladrilhos ao aproximar)
    if (hq) { CX.z.imagem(q.img, hq.bw, hq.bh); im.src = 'img/hq/' + q.img + '/base.webp'; }
    else { CX.z.imagem(null, info.w, info.h); im.src = (window.BPCL_IMG && window.BPCL_IMG[q.img]) || info.src; }
    im.alt = q.alt || ''; $('#cx-hq').hidden = !hq;
    $('#cx-leg').innerHTML = (q.tit ? '<b>' + esc(q.tit) + '</b> ' : '') + esc(q.leg || '');
    $('#cx-conta').textContent = n > 1 ? (CX.i + 1) + ' / ' + n : '';
    $('#cx-ant').hidden = $('#cx-prox').hidden = n < 2;
    requestAnimationFrame(function () { CX.z.ajusta(); });
  }
  // a prancha do painel em tela cheia: todas as folhas do ponto, começando pela que está aberta
  function abrePranchaCheia() {
    var p = S.ativo; if (!p || !p.folhas) return;
    abreCaixa(p.folhas.map(function (f) {
      return { img: f.img, tit: p.titulo + (f.titulo && f.titulo !== p.titulo ? ' · ' + f.titulo : ''), leg: '', alt: (f.titulo || p.titulo) + (p.tipo === 'planta' ? ', planta do nível' : '') };
    }), S.folha);
  }
  function fechaCaixa() { var dl = $('#caixa'); if (dl.close) dl.close(); else dl.removeAttribute('open'); }
  function caixaAberta() { var dl = $('#caixa'); return !!(dl && dl.open); }

  /* ---------------- corte deslizante: um plano que o leitor arrasta pelo volume ---------------- */
  var CU = { eixo: 'y', faixa: { y: [95, 205], x: [55, 155], z: [15, 41] }, marcas: { y: [[138, 'AA']], x: [[120, 'BB']], z: [] }, valor: { y: 138, x: 120, z: 31.2 } };
  D.pontos.forEach(function (p) { if (p.tipo === 'planta') CU.marcas.z.push([p.corte.valor, p.rot]); });
  function poeCorteU(sim, semFechar) {
    S.corteU = !!sim;
    $('#ch-corte').setAttribute('aria-pressed', sim ? 'true' : 'false');
    $('#corte-ctl').hidden = !sim; Z.sujas = true; sujaZonas();
    if (S.sem3d) return;
    if (sim) { if (S.ativo && !semFechar) fechar(); montaCorteU(); aplicaCorteU(true); }
    else if (!semFechar) poeCorte(null);
  }
  function montaCorteU() {
    var e = CU.eixo, f = CU.faixa[e], r = $('#cu-faixa');
    r.min = f[0]; r.max = f[1]; r.step = .1; r.value = CU.valor[e];
    document.querySelectorAll('#corte-ctl [data-eixo]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.eixo === e ? 'true' : 'false'); });
    $('#cu-marcas').innerHTML = CU.marcas[e].map(function (m) { return '<button type="button" class="bt bt-txt" data-v="' + m[0] + '">' + esc(m[1]) + '</button>'; }).join('');
    $('#cu-marcas').querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { r.value = b.dataset.v; CU.valor[e] = +r.value; aplicaCorteU(true); }); });
    poeLeituraCorte();
  }
  function poeLeituraCorte() {
    var e = CU.eixo, v = CU.valor[e];
    $('#cu-valor').textContent = e === 'z' ? 'cota ' + fmt(Math.round(v * 10) / 10) : (e === 'y' ? 'y ' : 'x ') + Math.round(v) + ' m';
    $('#cu-faixa').setAttribute('aria-valuetext', $('#cu-valor').textContent);
  }
  function aplicaCorteU(anim) { poeLeituraCorte(); poeCorte({ eixo: CU.eixo, valor: CU.valor[CU.eixo] }, anim ? 500 : 1); }

  /* ---------------- estudo solar: o sol calculado para o Campo Limpo, no dia e na hora escolhidos ---------------- */
  var SOL = { lat: -23.65, lon: -46.77, fuso: -3, dia: 172, hora: 9 };
  function posSol(dia, hora) {
    // posição aproximada (fórmulas da NOAA): declinação e equação do tempo pelo dia do ano; hora legal de Brasília (UTC-3, sem horário de verão)
    var g = 2 * Math.PI / 365 * (dia - 1 + (hora - 12) / 24);
    var eqt = 229.18 * (.000075 + .001868 * Math.cos(g) - .032077 * Math.sin(g) - .014615 * Math.cos(2 * g) - .040849 * Math.sin(2 * g));
    var dec = .006918 - .399912 * Math.cos(g) + .070257 * Math.sin(g) - .006758 * Math.cos(2 * g) + .000907 * Math.sin(2 * g) - .002697 * Math.cos(3 * g) + .00148 * Math.sin(3 * g);
    var tst = hora * 60 + eqt + 4 * SOL.lon - 60 * SOL.fuso, ha = rad(tst / 4 - 180), fi = rad(SOL.lat);
    var cz = Math.sin(fi) * Math.sin(dec) + Math.cos(fi) * Math.cos(dec) * Math.cos(ha), zen = Math.acos(Math.max(-1, Math.min(1, cz)));
    var az = Math.atan2(Math.sin(ha), Math.cos(ha) * Math.sin(fi) - Math.tan(dec) * Math.cos(fi)) + Math.PI;     // a partir do norte, sentido horário
    return { alt: Math.PI / 2 - zen, az: az };
  }
  function aplicaSol() {
    if (S.sem3d) return;
    var p = posSol(SOL.dia, SOL.hora), ce = Math.cos(Math.max(p.alt, rad(1.5)));
    var dir = new T.Vector3(Math.sin(p.az) * ce, Math.sin(Math.max(p.alt, rad(1.5))), -Math.cos(p.az) * ce);     // na cena: X leste, Y alto, Z sul
    sol.position.copy(CENTRO).add(dir.multiplyScalar(420));
    var acima = p.alt > 0;
    sol.intensity = acima ? lerp(2.6, .5, NOITE) * Math.min(1, .35 + p.alt / rad(25)) : 0;
    sol.shadow.intensity = acima ? lerp(1, 0, NOITE) : 0;
    var hh = Math.floor(SOL.hora), mm = Math.round((SOL.hora - hh) * 60);
    $('#sol-leitura').textContent = (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm + ' · ' +
      (acima ? 'altura ' + Math.round(p.alt * 180 / Math.PI) + '°, azimute ' + Math.round(p.az * 180 / Math.PI) + '°' : 'sol abaixo do horizonte');
    renderer.shadowMap.needsUpdate = true; sujo = true;
  }
  function poeSol(sim) {
    S.sol = !!sim; $('#ch-sol').setAttribute('aria-pressed', sim ? 'true' : 'false'); $('#sol-ctl').hidden = !sim; Z.sujas = true; sujaZonas();
    if (S.sem3d) return;
    if (sim) aplicaSol();
    else { sol.position.copy(CENTRO).add(new T.Vector3(.46, .80, -.60).normalize().multiplyScalar(420)); aplicaNoite(NOITE); }
  }

  /* ---------------- roteiros: percurso a pé e modo apresentação ---------------- */
  function poeHud(tit, x, i, n) {
    var h = $('#hud'); h.hidden = false; raiz.classList.add('com-hud');
    $('#hud-tit').textContent = tit; $('#hud-x').textContent = x || ''; $('#hud-x').hidden = !x;
    $('#hud-conta').textContent = (i + 1) + ' / ' + n;
    $('#hud-ant').disabled = i <= 0; $('#hud-prox').disabled = i >= n - 1;
  }
  function iniciaPercurso(b, i) {
    if (!b || S.sem3d) return;
    S.apres = null; S.perc = { tipo: 'perc', passos: b.passos, i: 0 };
    if (S.ativo) fechar();
    passoRoteiro(i || 0);
    setTimeout(function () { var bt = $('#hud-prox'); if (bt && !bt.disabled) bt.focus({ preventScroll: true }); }, 60);
  }
  function passoRoteiro(i) {
    var R = S.perc; if (!R) return;
    var n = R.tipo === 'perc' ? R.passos.length : D.apresentacao.length; i = Math.max(0, Math.min(n - 1, i)); R.i = i;
    if (R.tipo === 'perc') {
      var q = R.passos[i];
      poeHud(q.tit, q.x, i, n);
      poeCorte(q.corte || null); voar(q.vista, false, mq.calmo.matches ? 0 : 1600);
    } else {
      var id = D.apresentacao[i];
      poeHud(tituloDe(id), '', i, n);
      if (!id) { if (S.ativo) fechar(); poeCapa(true); }
      else abrir(id);
      hudMapa();
    }
  }
  function tituloDe(id) {
    if (!id) return 'Abertura';
    var at = achaTexto(id); if (at) return at.p.rot + ' · ' + at.p.folhas[at.k].titulo;
    var p = POR_ID[id]; return p ? (p.tipo === 'planta' ? 'Planta ' + p.rot : p.titulo) : id;
  }
  // Na apresentação, a folha do mapa de aptidão mostra os seus passos um a um antes de o roteiro seguir, e a legenda diz em qual está
  function hudMapa() {
    var q = S.apres && AP.m ? AP.m.onde() : null; if (!q) return;
    var x = $('#hud-x'); x.textContent = 'Passo ' + (q.i + 1) + ' de ' + q.n + ' · ' + q.tit; x.hidden = false;
  }
  AP.aoPasso = hudMapa;
  AP.aoSoltar = function () { if (S.apres) { var x = $('#hud-x'); x.textContent = ''; x.hidden = true; } };      // saiu da folha do mapa: a linha do passo sai junto
  function andaRoteiro(d) {
    var R = S.perc; if (!R) return;
    if (R.tipo === 'apres' && AP.m && AP.m.anda(d)) return;
    AP.noFim = R.tipo === 'apres' && d < 0;      // voltando, a folha do mapa abre no último passo
    passoRoteiro(R.i + d); AP.noFim = false;
  }
  function paraRoteiro(semVolta) {
    var era = S.perc; S.perc = null; S.apres = null; S.cheioAuto = false;
    $('#hud').hidden = true; raiz.classList.remove('com-hud', 'apresentando'); if (AP.m) AP.m.mede();
    $('#bt-apres').setAttribute('aria-pressed', 'false');
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    if (era && era.tipo === 'perc' && !semVolta) { poeCorte(null); voar(D.inicio, false, 1200); }
  }
  function iniciaApresentacao() {
    if (S.perc) paraRoteiro(true);
    S.perc = { tipo: 'apres', i: 0 }; S.apres = true;
    raiz.classList.add('apresentando'); $('#bt-apres').setAttribute('aria-pressed', 'true'); abreIndice(false);
    var el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) el.requestFullscreen().catch(function () {});
    passoRoteiro(0);
  }

  /* ---------------- link do que está aberto ---------------- */
  function copiaLink() {
    var url = location.href, ok = function () { avisa('Link copiado: ' + url); }, mostra = function () { avisa('Link deste ponto: ' + url); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(ok, mostra);
    else mostra();
  }
  var tAvisa = 0;
  function avisa(msg) { var el = $('#recado'); el.textContent = msg; el.classList.add('vis'); clearTimeout(tAvisa); tAvisa = setTimeout(function () { el.classList.remove('vis'); }, 2600); }

  /* ---------------- comandos ---------------- */
  function ligaComandos() {
    $('#p-fechar').addEventListener('click', fechar);
    $('#p-ant').addEventListener('click', function () { vizinho(-1); });
    $('#p-prox').addEventListener('click', function () { vizinho(1); });
    $('#p-cheio').addEventListener('click', function () {
      var on = !raiz.classList.contains('cheio'); raiz.classList.toggle('cheio', on); this.setAttribute('aria-pressed', on ? 'true' : 'false');
      S.cheioAuto = false;      // quem lê escolheu: a apresentação não mexe mais na ampliação desta folha
      setTimeout(function () { ajustaVisor(true); }, 380);
    });
    $('#bt-indice').addEventListener('click', function () { abreIndice($('#indice').hidden); });
    if (TXT) $('#bt-projeto').addEventListener('click', function () { abreIndice(false); if (S.ativo === TXT) fechar(); else abrir(TXT.id); });
    else $('#bt-projeto').hidden = true;
    if (CRD) $('#mi-creditos').addEventListener('click', function () { abreIndice(false); if (S.ativo === CRD) fechar(); else abrir(CRD.id); });
    else $('#mi-creditos').hidden = true;
    if (REF) $('#mi-referencias').addEventListener('click', function () { abreIndice(false); if (S.ativo === REF) fechar(); else abrir(REF.id); });
    else $('#mi-referencias').hidden = true;
    $('#mi-modelo').addEventListener('click', function () { abreIndice(false); if (S.capa) poeCapa(false); else if (S.ativo) fechar(); });
    if (D.capa) $('#mi-inicio').addEventListener('click', function () { poeCapa(true); }); else $('#mi-inicio').hidden = true;
    document.addEventListener('pointerdown', function (e) { if (!$('#indice').hidden && !e.target.closest('.carimbo')) abreIndice(false); });
    $('#bt-inicio').addEventListener('click', function () { inicio(D.inicio); });
    $('#bt-norte').addEventListener('click', function () { inicio(D.inicio); });
    $('#bt-topo').addEventListener('click', function () { fechar(); voar(D.topo, false, 1100); });
    $('#ch-estrutura').addEventListener('click', function () {
      if (S.ativo && S.ativo.modo === 'estrutura') return;
      S.estrUsuario = !S.estrUsuario; atualizaVis();
    });
    [['arvores', '#ch-arvores'], ['entorno', '#ch-entorno'], ['pontos', '#ch-pontos']].forEach(function (c) {
      $(c[1]).addEventListener('click', function () {
        S.camadas[c[0]] = !S.camadas[c[0]]; this.setAttribute('aria-pressed', S.camadas[c[0]] ? 'true' : 'false');
        raiz.classList.toggle('sem-pontos', !S.camadas.pontos);
        if (!S.sem3d) atualizaVis();
      });
    });
    [['mobiliario', '#ch-mobiliario'], ['paisagismo', '#ch-paisagismo']].forEach(function (c) {
      $(c[1]).addEventListener('click', function () {
        var bt = this; if (S.sem3d || bt.getAttribute('aria-busy') === 'true') return;
        if (S.camadas[c[0]]) { S.camadas[c[0]] = false; bt.setAttribute('aria-pressed', 'false'); atualizaVis(); return; }
        bt.setAttribute('aria-busy', 'true'); bt.removeAttribute('title');
        comExtras(function (ok) {
          bt.removeAttribute('aria-busy');
          if (!ok) { bt.title = 'Esta camada não carregou. Clique para tentar de novo.'; return; }
          S.camadas[c[0]] = true; bt.setAttribute('aria-pressed', 'true');
          if (c[0] === 'paisagismo') criaRotulos();
          atualizaVis();
        });
      });
    });
    $('#ch-luz').addEventListener('click', function () {
      if (S.sem3d) return;
      S.camadas.luz = !S.camadas.luz; this.setAttribute('aria-pressed', S.camadas.luz ? 'true' : 'false');
      poeNoite(S.camadas.luz); atualizaVis();
    });
    $('#ch-corte').addEventListener('click', function () { poeCorteU(!S.corteU); });
    document.querySelectorAll('#corte-ctl [data-eixo]').forEach(function (b) { b.addEventListener('click', function () { CU.eixo = b.dataset.eixo; montaCorteU(); aplicaCorteU(true); }); });
    $('#cu-faixa').addEventListener('input', function () { CU.valor[CU.eixo] = +this.value; aplicaCorteU(false); });
    $('#ch-sol').addEventListener('click', function () { poeSol(!S.sol); });
    $('#sol-dia').addEventListener('change', function () { SOL.dia = +this.value; aplicaSol(); });
    $('#sol-hora').addEventListener('input', function () { SOL.hora = +this.value; aplicaSol(); });
    $('#p-link').addEventListener('click', copiaLink);
    $('#bt-apres').addEventListener('click', function () { if (S.apres) paraRoteiro(); else iniciaApresentacao(); });
    $('#hud-ant').addEventListener('click', function () { andaRoteiro(-1); });
    $('#hud-prox').addEventListener('click', function () { andaRoteiro(1); });
    $('#hud-sair').addEventListener('click', function () { paraRoteiro(); });
    $('#cx-fechar').addEventListener('click', fechaCaixa);
    $('#cx-ant').addEventListener('click', function () { poeCaixa(CX.i - 1); });
    $('#cx-prox').addEventListener('click', function () { poeCaixa(CX.i + 1); });
    $('#caixa').addEventListener('click', function (e) { if (e.target === this) fechaCaixa(); });     // clique fora da imagem fecha
    CX.z = fazZoom($('#cx-palco'), $('#cx-img'), {
      folga: 0, margem: 40,
      // toque na imagem aproxima no ponto tocado (até a prancha em tamanho real); no zoom máximo, volta a ajustar; fora dela, fecha
      aoTocar: function (t) {
        var v = CX.z.vz;
        if (!t.dentro) { if (v.ajustado) fechaCaixa(); return; }
        if (v.s >= v.max * .98) CX.z.ajusta(); else CX.z.zoomEm(t.cx, t.cy, 2.5);
      },
      aoMudar: function (v) { $('#cx-palco').style.cursor = v.s >= v.max * .98 ? 'zoom-out' : ''; }
    });
    $('#cx-mais').addEventListener('click', function () { CX.z.zoomCentro(1.6); });
    $('#cx-menos').addEventListener('click', function () { CX.z.zoomCentro(1 / 1.6); });
    $('#cx-ajusta').addEventListener('click', function () { CX.z.ajusta(); });
    if (window.ResizeObserver) new ResizeObserver(function () { if (caixaAberta()) CX.z.ajusta(true); }).observe($('#cx-palco'));
    document.addEventListener('fullscreenchange', function () { if (!document.fullscreenElement && S.apres) paraRoteiro(); });
    document.addEventListener('keydown', function (e) {
      if (caixaAberta()) {
        if (e.key === 'ArrowRight') { poeCaixa(CX.i + 1); e.preventDefault(); } else if (e.key === 'ArrowLeft') { poeCaixa(CX.i - 1); e.preventDefault(); }
        else if (e.target !== $('#cx-palco')) {      // + − 0 também funcionam sem o foco na imagem
          if (e.key === '+' || e.key === '=') { CX.z.zoomCentro(1.35); e.preventDefault(); }
          else if (e.key === '-') { CX.z.zoomCentro(1 / 1.35); e.preventDefault(); }
          else if (e.key === '0') { CX.z.ajusta(); e.preventDefault(); }
        }
        return;                                    // o Esc fecha o diálogo sozinho
      }
      if (e.target.closest && e.target.closest('input, textarea, select')) return;
      if (S.perc) {
        if (e.key === 'Escape') { paraRoteiro(); e.preventDefault(); return; }
        if (e.key === 'ArrowRight' || e.key === 'PageDown') { andaRoteiro(1); e.preventDefault(); return; }
        if (e.key === 'ArrowLeft' || e.key === 'PageUp') { andaRoteiro(-1); e.preventDefault(); return; }
      }
      if (S.capa) { if (e.key === 'Escape') poeCapa(false); return; }            // na abertura, só o Esc: entra no modelo
      if (e.key === 'Escape') { if (!$('#indice').hidden) abreIndice(false); else if (raiz.classList.contains('cheio')) $('#p-cheio').click(); else fechar(); }
      else if (S.ativo && S.ativo.tipo === 'texto' && (e.key === 'PageDown' || e.key === 'PageUp')) return;      // no texto, essas teclas rolam a folha
      else if (e.key === 'ArrowRight' || e.key === 'PageDown') { vizinho(1); e.preventDefault(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { vizinho(-1); e.preventDefault(); }
    });
    window.addEventListener('hashchange', function () {
      var id = location.hash.replace('#', '');
      if (existe(id)) { if (idAtivo() !== id) abrir(id); } else if (!id && D.capa) poeCapa(true); else { poeCapa(false); fechar(); poeHash(null); }
    });
    if ('ResizeObserver' in window) {
      new ResizeObserver(redimensiona).observe(palco);
      // a prancha se reajusta sempre que a área dela muda (painel abrindo, tela girando, modo ampliado), se o leitor não tiver dado zoom
      new ResizeObserver(function () { if (S.ativo) ajustaVisor(true); }).observe(visor);
    } else window.addEventListener('resize', redimensiona);
  }

  /* ---------------- partida ---------------- */
  function bytesB64(b64) { var s = atob(b64), n = s.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = s.charCodeAt(i); return u; }
  function descomprime(u8) {
    if (!('DecompressionStream' in window)) return Promise.reject(new Error('navegador sem DecompressionStream'));
    return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  function semVolume(msg) {
    S.sem3d = true; raiz.dataset.estado = 'erro';
    $('#aviso').textContent = msg + ' As pranchas continuam abrindo pela régua de cotas e pelo índice.';
  }
  function parte() {
    montaRegua(); montaIndice(); montaLegenda(); montaCapa(); ligaComandos(); medeZonas();
    if (mq.toque.matches) $('#dica-uso').textContent = 'Arraste para girar, afaste dois dedos para aproximar e toque num ponto.';
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { montaRegua(); sujaZonas(); });
    var hash = location.hash.replace('#', '');
    if (!hash && D.capa) { S.capa = true; raiz.classList.add('na-capa'); $('#capa').setAttribute('aria-hidden', 'false'); palco.inert = true; painel.inert = true; }      // sem endereço, o site abre pela capa
    marcaAtivo();
    try { iniciaCena(); } catch (e) { semVolume('Este navegador não abriu o volume em 3D.'); if (existe(hash)) abrir(hash, true); return; }
    criaPinos(); criaBolhas();
    descomprime(bytesB64(window.BPCL_MODELO)).then(function (buf) {
      window.BPCL_MODELO = null;
      montaModelo(buf);
      var W = palco.clientWidth, H = palco.clientHeight;
      renderer.setSize(W, H, false); camera.aspect = W / H;
      var d = deslocPara(false); S.desloc.x = d.x; S.desloc.y = d.y; aplicaDesloc();
      // chegada: a câmera desce de um pouco mais longe até a vista inicial (ou vai direto ao ponto do endereço)
      var chegada = { alvo: D.inicio.alvo, az: D.inicio.az + 16, el: D.inicio.el + 9, raio: D.inicio.raio * 1.22, folga: 1.22 };
      var v = posVista(existe(hash) || mq.calmo.matches ? D.inicio : chegada, false);
      camera.position.copy(v.pos); controls.target.copy(v.alvo); camera.lookAt(v.alvo); controls.update();
      S.pronto = true; atualizaVis();
      raiz.dataset.estado = 'pronto';
      requestAnimationFrame(laco);
      if (existe(hash)) abrir(hash, true); else voar(D.inicio, false, 1900);
      controls.autoRotate = !!S.capa && !mq.calmo.matches; controls.autoRotateSpeed = .32;
      window.BPCL_DEPURA = { S: S, camera: camera, controls: controls, grupos: grupos, plano: plano, abrir: abrir, fechar: fechar, renderer: renderer, rot: rot, luz: function () { return LZ; }, pede: function () { sujo = true; }, sol: sol, xp: XP, apt: AP };
    }).catch(function (e) {
      semVolume('O volume em 3D não carregou neste navegador.'); if (window.console) console.error(e);
      if (existe(hash)) abrir(hash, true);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', parte); else parte();
})();
